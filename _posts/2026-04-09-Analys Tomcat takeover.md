---
title: PCAP-analys av Tomcat takeover
lang: sv
section: incident-response
summary: Pcap analysis of an attack on a Tomcat server, from port scan to persistence in crontab.
files: https://github.com/lilvexy/Utmaningar/tree/main/Tomcat%20takeover%20pcap
---

## Inledande översikt och trafikmönster

Vilken tidsperiod täcker fångsten? Fångsten täcker perioden 2023-09-10 Tid 18:27:37 till 20:13:06. Tid perioden baseras på arrival time på first and last packets.

![Screenshot 1, PCAP-analys av Tomcat takeover](/assets/img/analys-tomcat-takeover/01.png)

Först går jag till *Statistics → Protocol Hierarchy*, där det framgår att IPv4, TCP och SSH är de protokoll som förekommer mest i fångsten. Detta ger en övergripande bild av vilken typ av trafik som dominerar i nätverket.

![Screenshot 2, PCAP-analys av Tomcat takeover](/assets/img/analys-tomcat-takeover/02.png)

Därefter går jag vidare till *Statistics → Conversations*. Där visas att det finns cirka 19 000 paket mellan IP‑adresserna 10.0.0.112 och 14.0.0.120, vilket är en onaturligt hög mängd paket under en relativt kort tidsperiod. Detta indikerar att någon av dessa parter antingen är angripare eller offer.

## Identifiering av normal vs onormal trafik

![Screenshot 3, PCAP-analys av Tomcat takeover](/assets/img/analys-tomcat-takeover/03.png)

Bilden ovan visar kommunikationen mellan 10.0.0.115 och 10.0.0.112, som framstår som normal trafik. Packet storlekarna varierar, kommunikationen sker över konsekvent använda portar och mönstret är stabilt. Detta tyder på normal användning av tjänster på 10.0.0.112.

Samtidigt syns att 14.0.0.120 skickar paket mot många olika portar på 10.0.0.112, med paketstorlekar på cirka 60–120 bytes, vilket är ovanligt litet jämfört med den trafik som bedöms som normal. Kombinationen av små paketstorlekar och snabba portbyten indikerar port scanning.

Utifrån detta drar jag antar jag att 10.0.0.112 är offret, medan 14.0.0.120 är angriparen.

## Vem initierar kommunikationen?

![Screenshot 4, PCAP-analys av Tomcat takeover](/assets/img/analys-tomcat-takeover/04.png)

För att bekräfta antagandet kontrollerar jag vilken part som initierar TCP‑sessionerna. Detta görs genom filtret:

```text
tcp.flags.syn == 1 && tcp.flags.ack == 0
```

Detta filter visar alla första paket i varje TCP‑session. Resultatet visar att samtliga SYN‑paket skickas från 14.0.0.120, vilket bekräftar att denna adress initierar anslutningarna mot 10.0.0.112.

## Port scanning och identifiering av öppen tjänst

![Screenshot 5, PCAP-analys av Tomcat takeover](/assets/img/analys-tomcat-takeover/05.png)

Vid analys av TCP‑fliken ser vi att 14.0.0.120 först testar kända portar såsom 80 och 443, och sedan på bilden ser vi även port 15-9516 mot 10.0.0.112. Paketstorlekarna ligger konsekvent mellan 60–120 bytes, vilket ytterligare styrker att detta rör sig om en reconnaissance-scan.

![Screenshot 6, PCAP-analys av Tomcat takeover](/assets/img/analys-tomcat-takeover/06.png)

När angriparen når port 8080 förändras beteendet som visas på bilden ovan. Istället för att scanna från samma källport börjar angriparen använda flera olika källportar mot destination 8080, vilket tyder på att porten är öppen. Detta bekräftas även av tidigare kommunikation mellan 10.0.0.115 och 10.0.0.112 på port 8080\.

Vid analys av bytes B → A‑trafik (där B \= 10.0.0.112 och A \= 14.0.0.120) syns svar med Bytes \= 0, vilket indikerar respons på scannen. Portarna 379, 2585, 3190, 3839, 4137, 6180 och 8592 svarar på scannen från angriparens källport 51985\.

## HTTP‑analys mot port 8080 (Tomcat)

![Screenshot 7, PCAP-analys av Tomcat takeover](/assets/img/analys-tomcat-takeover/07.png)

Nästa steg är att analysera trafiken mot den öppna tjänsten på port 8080\. Följande filter appliceras i Wireshark:

```text
ip.src == 14.0.0.120 && ip.dst== 10.0.0.112 && tcp.dstport == 8080
```

Efter filtrering scrollade jag igenom paketlistan och observerar i Infofältet att angriparen skickar flera HTTP‑requests, bland annat Host-manager HTTP/1.1, som ser intressant ut då manager låter synonymt till admin.

## Credential brute force och intrång

Jag använder därefter *Follow TCP Stream* för att analysera HTTP‑kommunikationen mer detaljerat. Tidigare i flödet syns flera HTTP 401‑responser(unauthorized), vilket indikerar fel credentials. HTTP‑headers syns även Authorization: Basic med Base64‑kodade värden.

Genom att söka efter användarnamn i strömmen hittar jag först autentiseringar som misslyckas (401), och därefter en autentisering som returnerar HTTP 200\. Detta indikerar att angriparen lyckats med en brute force‑attack och autentiserat sig med: basic YWRtaW46dG9tY2F0  decode från base 64 omvandlas detta till “ admin:tomcat ” som servern accepterar enligt bilden nedan.

![Screenshot 8, PCAP-analys av Tomcat takeover](/assets/img/analys-tomcat-takeover/08.png)

Angriparen har nu giltiga inloggningsuppgifter till Tomcat Manager.

**Exploatering och persistens**

I nästa del av TCP‑strömmen syns hur angriparen laddar upp en .war‑fil, vilket är ett vanligt sätt att distribuera en web‑shell eller bakdörr i Tomcat‑miljöer.

![Screenshot 9, PCAP-analys av Tomcat takeover](/assets/img/analys-tomcat-takeover/09.png)

Efter uppladdningen visar nästa del av strömmen att angriparen schemalägger en uppgift i crontab, vilket används för att skapa persistens och säkerställa fortsatt åtkomst till systemet även efter omstart.

![Screenshot 10, PCAP-analys av Tomcat takeover](/assets/img/analys-tomcat-takeover/10.png)

## Del 3: Skyddsåtgärder med IDS/IPS

### Hur ett IDS/IPS upptäcker attacken

Ett IDS (Intrusion Detection System) analyserar nätverkstrafik eller systemhändelser i realtid och jämför dem mot kända attackmönster (signaturer) eller avvikande beteenden. I denna attack hade ett IDS kunnat upptäcka flera steg i angreppet.

Under den inledande fasen skickar angriparen (14.0.0.120) ett stort antal TCP SYN-paket mot många olika portar på offret (10.0.0.112). Detta avviker tydligt från normalt trafikmönster och är typiskt för port scanning. IDS:et kan identifiera detta genom att upptäcka många halvöppna TCP-sessioner från samma källa under kort tid.

När angriparen hittar den öppna tjänsten på port 8080 förändras trafiken till HTTP-förfrågningar mot Tomcat Manager. IDS:et kan då upptäcka upprepade HTTP 401-svar följt av ett HTTP 200-svar, vilket indikerar en lyckad brute force-attack. Dessutom kan förekomsten av HTTP-headern Authorization: Basic med Base64-kodade credentials trigga larm.

I ett senare steg kan IDS/IPS upptäcka uppladdning av en .war\-fil via HTTP POST, vilket är ett välkänt mönster vid exploatering av Apache Tomcat. Ett IPS hade dessutom kunnat blockera trafiken i realtid och stoppa attacken innan uppladdningen slutfördes.

### Vilken typ av IDS är lämplig? (NIDS eller HIDS)

I detta fall är ett **NIDS (Network-based Intrusion Detection System)** mest lämpligt.

**Motivering:**

Attacken sker över nätverket och är tydligt synlig i trafiken  
Port scanning, brute force och HTTP-förfrågningar kan detekteras utan åtkomst till servern  
Ett NIDS kan placeras vid gateway eller switch och skydda flera system samtidigt.  
Exempel på NIDS är **Snort**, **Suricata** och **Zeek**.

Ett HIDS hade varit ett bra komplement (t.ex. för att upptäcka ändringar i crontab eller nya filer), men main attack sker på nätverksnivå och upptäcks bäst där.

**Vad är snort?**

Snort är en av de mest använda IDS-lösningarna (Intrusion Detection Systems) med öppen källkod och utvecklades 1998\. Verktyget använder både signaturbaserad och anomalibaserad detektering för att identifiera kända hot. Dessa detekterings metoder definieras i Snorts regel­filer. Flera färdiga regel­filer ingår i standardinstallationen av Snort, och det finns även möjlighet att skapa egna anpassade regler. Format för regler visas i bilden nedan.

![Screenshot 11, PCAP-analys av Tomcat takeover](/assets/img/analys-tomcat-takeover/11.png)

vi öppnar  "local.rules" file i en texteditor och appendar vår regel:sudo nano /etc/snort/rules/local.rules

```text
alert icmp any any -> 127.0.0.1 any (msg:"Loopback Ping Detected"; sid:10003; rev:1;)
```

"ctrl+o" sparar ändringen och “ctr+x” stänger nano. Denna regel skulle varnat oss via alert redan vid port scan fasen av attacken.

**Vad letar vi efter i trafiken?**

IDS/IPS skulle leta efter följande indikatorer:

* Många TCP SYN-paket mot olika portar från samma IP (port scanning)

* Massvis små paketstorlekar (60–120 bytes)

* HTTP 401 (flertal Unauthorized) följt av HTTP 200

* HTTP POST-förfrågningar som innehåller .war .py .sh etc.

* Avvikande mängd anslutningar under kort tid

## Del 4: Kortfrågor

**Wireless**  
WEP krypteringen går att knäcka på några minuter med dagens verktyg för att slump numren är korta och samma nummer återanvänds vid högre trafik, och anses därför vara svag, tänk dig om du bara har 24 möjliga lås och efter en stund återanvänder du dem första låsen, dvs låsen är finite och därför kan angriparen bara samla in tillräckligt många paket och få nog information för att knäcka den kryptering. idag används WPA2 och WPA3 som har betydligt starkare kryptering och bättre skydd mot attacker. WPA3 ger även bättre skydd mot brute force attacker även vid svaga lösenord.

**Juridik (GDPR)**  
Om ett företag drabbas av ett dataintrång där personuppgifter läcker måste incidenten rapporteras till Integritetsskyddsmyndigheten inom 72 timmar. Om intrånget innebär hög risk för de drabbade måste även kunderna informeras. Företaget ska också dokumentera vad som hänt och vilka åtgärder som har vidtagits.

**Säkerhetsstandarder**  
ISO 27001 är en standard som beskriver hur organisationer ska arbeta strukturerat med informationssäkerhet. Den handlar bland annat om riskhantering, säkerhetspolicyer och tekniska skydd. Standarden är viktig eftersom den hjälper organisationer att skydda information och minska risken för säkerhetsincidenter.

## Del 5: Incidentrapport (10%)

## Incidentrapport – Obehörigt intrång i IT-system

### Sammanfattning

Vi har upptäckt att en obehörig person har tagit sig in i ett av våra IT-system via internet. Angriparen testade sig fram tills rätt inloggningsuppgifter hittades och fick därefter full åtkomst till systemet. Efter intrånget installerades programvara som lämnar en bakdörr i vårt system till angriparen för senare användning .

## Allvarlighetsgraden är Hög

### Motivering

Angriparen har haft **administrativ åtkomst** till ett centralt IT-system, vilket innebär att denne i praktiken haft samma behörighet som organisationen själv. Med denna nivå av åtkomst kan angriparen läsa, ändra eller radera information, installera skadlig programvara samt skapa dolda vägar in i systemet för framtida intrång som nu har hänt.

Intrånget innebär även **brott mot grundläggande säkerhetskrav** för hantering av IT-system, såsom användning av svaga inloggningsuppgifter och exponerade administration funktioner. Detta kan få allvarliga följder ur både **juridiskt, ekonomiskt och förtroendemässigt perspektiv**.

Om personuppgifter eller affärskritisk information har exponerats kan detta innebära:

* Brott mot dataskyddslagstiftning (t.ex. GDPR)  
* Risk för sanktionsavgifter, tillsyn eller krav på incidentrapportering  
* Skadat förtroende hos kunder, partners och anställda  
* Risk för driftstörningar eller fortsatt obehörig åtkomst

  **Rekommenderade åtgärder**  
* Omedelbart blockera angriparens åtkomst  
* Byta **samtliga lösenord** kopplade till det påverkade systemet  
* Informera den användare vars konto har komprometterats  
* Granska vilka system, filer och resurser denna användare haft tillgång till  
* Kontrollera loggar för att identifiera:  
* Vad angriparen haft åtkomst till  
* Vilka delar av systemet som besökts  
* Om data har laddats ner, ändras eller raderas  
* Ta bort all obehörig programvara som installeras  
* Uppdatera och härda systemet innan det sätts i full drift igen  
* Bedöma om incidenten behöver rapporteras vidare enligt gällande regelverk  
    
  **Lärdomar och förebyggande åtgärder**  
* Administrativa funktioner ska aldrig vara öppna mot internet utan extra skydd  
* Standard- eller svaga lösenord får inte förekomma  
* Begränsa användarens åtkomst till endast det som krävs för deras roll  
* Införa bättre övervakning för att upptäcka avvikande beteende i tid  
* Regelbundna säkerhetsgranskningar för att identifiera sårbarheter innan de utnyttjas

**Källhänvisning**

Viss information kommer från tryhackme rooms inkluderad snort format bilden.   
[https://www.imy.se/verksamhet/dataskydd/det-har-galler-enligt-gdpr/informationssakerhet/att-hantera-incidenter/](https://www.imy.se/verksamhet/dataskydd/det-har-galler-enligt-gdpr/informationssakerhet/att-hantera-incidenter/)
