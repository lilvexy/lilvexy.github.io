---
title: Kattastrofen
lang: sv
section: writeups
summary: Pcap analysis with DNS tunnelling, XOR and JSFuck.
event: FRA challenge
discipline: Forensics
files: https://github.com/lilvexy/Utmaningar/tree/main/FRA-Kattastrofen
---

I Protocol Hierarchy i Wireshark framgår att UDP är det primära protokollet, tillsammans med DNS. Cirka 6 % av paketen använder Hypertext Transfer Protocol (HTTP), där både text och JPEG-filer (bilder) förekommer. SSDP förekommer också.

Under Conversations identifieras följande involverade IP-adresser: 10.0.0.10, 10.0.0.1, 10.0.0.20 samt 172.16.58.1 och 239.255.255.250 (multicast-adress).

Utifrån TCP Conversations kan man dra slutsatsen att adressen 10.0.0.1 hostar en webbserver på port 80, då majoriteten av trafiken är riktad dit. Eftersom adressen 239.255.255.250 är en multicast-adress är det sannolikt att den används av SSDP (Simple Service Discovery Protocol).

---

Hemsidan som användaren har hämtat söta kattbilder från är: **cute0verload.com**

De nedladdade filerna inkluderar *kitten-01.jpg* samt flera andra bilder. Det observeras även en HTTP-request:  
 `GET /img/kittens.zip HTTP/1.1`, som resulterar i svaret `200 content-type application/zip`.

Denna händelse sker vid paket nummer 685 (2024-02-05 14:56:49). Första paketets ankomsttid är 14:50:06, vilket innebär att hela pcap-filen omfattar ett tidsintervall på cirka 6 minuter.

(Jag exporterar zip-filen och bilderna från trafiken genom att välja paketet och använda *File → Export HTTP → Save all*.)

Både flaggfilen och kattbilderna är lösenordsskyddade. Lösenordet återfinns i `%5c`\-filen:  
 `pass="hunter2"`

**flagga1{klassiska\_lösenord\_för\_100}**

---

Även bilderna i zip-filen är lösenordsskyddade, vilket indikerar att de kan innehålla mer än endast visuellt innehåll.

Genom att använda `exiftool kitten-3.jpg` analyseras bildens metadata. Filen *kitten-3.jpg* visar MIME-typen `text/x-bash`, till skillnad från de övriga bilderna som har typen `image/jpeg`.

Vidare visar `strings kitten-3.jpg` att filen innehåller ett bash-script som exfiltrerar data från `$HOME/Documents` och sparar det i `/tmp/exfil.tar`. Därefter används en dekodad nyckel i skriptet för att XOR-kryptera datan, varefter den encodas med base64.

Nyckel:

key="P1yq59jxFvIGgyebMmzgQIx6f/ng0fmK+N5+kDdBcgU="  

---

Skriptet innehåller även en inbäddad binär fil som skrivs till filen `mjau`. Denna ges exekveringsrättigheter via kommandot `chmod +x mjau`.

Skriptet avslutas med att exekvera:

```bash
./mjau cutekittenzz.xyz
```

Den binära filen `mjau` extraherades och kördes. Vid exekvering genereras ett DNS name error, vilket stärker misstanken om DNS-tunneling baserat på det mönster som observerades i pcap-filen.

---

Initialt användes Wireshark med filtret:

```text
dns.qry.name contains "cutekittenzz.xyz"
```

Detta visade sig vara svårhanterligt i VS Code, varför istället tshark användes:

```
tshark -r kattastrofen.pcap \
  -T fields -e dns.qry.name \
  -Y "ip.src == 10.0.0.10 and dns" > dnsq.txt
```

Datan tolkas därefter med hjälp av Python kod.

---

Domännamnet `cutekittenzz.xyz` utgör inte en del av datan och skulle därför förvränga resultatet vid decoding och XOR-avkryptering. Av denna anledning rensas domännamnet bort. De första 18 bitarna tas också bort, då dessa representerar DNS-headers och inte den överförda datan i tunneln.

![Screenshot 1, Kattastrofen](/assets/img/writeup-kattastrofen/01.png)

![Screenshot 2, Kattastrofen](/assets/img/writeup-kattastrofen/02.png)

  

---

Därefter extraheras base64-datan mellan *begin* och *end data* för vidare dekodning.

![Screenshot 3, Kattastrofen](/assets/img/writeup-kattastrofen/03.png)

  

---

Nyckeln dekodas och appliceras iterativt över datan, vilket motsvarar en omvändning av skriptets ursprungliga funktion.

![Screenshot 4, Kattastrofen](/assets/img/writeup-kattastrofen/04.png)

  

---

Resultatet blir filen `out.tar`, som innehåller:  
 `home/user/Documents/topphemlig.pdf`

PDF-filen innehåller en bild av en katt samt texten:  
**flagga2 {every\_day\_is\_caturday}**

---

Precis som med kitten-bilderna analyseras metadatan för `topphemlig.pdf`, där MIME-typen identifieras som `application/pdf`.

```bash
strings topphemligt.pdf | less
```

![Screenshot 5, Kattastrofen](/assets/img/writeup-kattastrofen/05.png)

  

---

Därefter extraheras JavaScript-hexkoden till en separat fil.

![Screenshot 6, Kattastrofen](/assets/img/writeup-kattastrofen/06.png)

  

---

Hexdumpen omvandlas, vilket resulterar i en representation som initialt inte är igenkännbar.

![Screenshot 7, Kattastrofen](/assets/img/writeup-kattastrofen/07.png)

---

En online-tjänst (“jsfuck decoder”) används för att dekoda innehållet. Det visar sig att koden är skriven i JSFuck, och dekodningen resulterar i läsbar JavaScript-kod enligt nedanstående bild.

![Screenshot 8, Kattastrofen](/assets/img/writeup-kattastrofen/08.png)

---

En annan tjänst används för att omvandla den modifierade JavaScript-koden tillbaka till JSFuck-format.

![Screenshot 8, Kattastrofen](/assets/img/writeup-kattastrofen/08.png)

  

---

Den modifierade JSFuck-koden sparas som en `.js`\-fil och exekveras.

![Screenshot 9, Kattastrofen](/assets/img/writeup-kattastrofen/09.png)

![Screenshot 10, Kattastrofen](/assets/img/writeup-kattastrofen/10.png)

---

**Flagga3 {mj4u\!}**
