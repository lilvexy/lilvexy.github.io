---
title: Monkeypatching av en webbshop
lang: sv
section: web-security
summary: Changing prices and discounts in a web shop from the browser console.
files: https://github.com/lilvexy/Utmaningar/tree/main/Workshop4-%20Monkeypatching
---

## Introduktion

Den här rapporten analyserar två sårbarheter på samma webapplication:

1. **Rabattkod (frontend-manipulation)**

2. **Produktdata (manipulering av priser)**

Rapporten visar hur attackerna utfördes, vilka sårbarheter som möjliggjorde dem, försvarsåtgärder, riskbedömning och verifiering.

---

## Attacken

### Utmaning 1 – Rabattkod

1. Gick till hemsidan, tryckte **F12** och öppnade fliken **Network**.

2. Letade efter en **GET-request**, kollade sedan **Request/Response-flikarna** för att se frontend‑koden.

Koden som hanterar rabattkod

![Screenshot 1, Monkeypatching av en webbshop](/assets/img/monkeypatch-workshop4/01.png)

```js
let code = await Modal.prompt('Do you have a rebate/promo code (enter it):'); // Tar input från prompten och sparar i variabeln "code"
this.codeOk = (await (await fetch('/api/check-rebate-code/' + code)).json()).ok; // Skickar request till servern och konverterar svaret från JSON till JS-objekt.
```

Rabatten appliceras i frontend

![Screenshot 2, Monkeypatching av en webbshop](/assets/img/monkeypatch-workshop4/02.png)

Om codeOk \= true → pris \* 0.8

Om codeOk \= false → pris \* 1

För oss betyder det att vi **inte behöver veta rabattkoden**, utan bara få ok \= true.

### Monkeypatching av fetch

![Screenshot 3, Monkeypatching av en webbshop](/assets/img/monkeypatch-workshop4/03.png)

Bekräftelse i console visar att funktionen fungerar.

![Screenshot 4, Monkeypatching av en webbshop](/assets/img/monkeypatch-workshop4/04.png)

Även om rabattkoden är felaktig kommer sidan att applicera rabatt. Viktigt: funktionen måste ändras innan man slår in rabbatkoden, att refresha sidan återställer koden.

---

### Utmaning 2 – Produktdata

Frontend hämtar produktdata från product-data.json via fetch.

Vi manipulerar datan **innan den används** för att skapa produktobjekt

![Screenshot 5, Monkeypatching av en webbshop](/assets/img/monkeypatch-workshop4/05.png)

Alla produkter får nu priset **1**, vilket gör att de kan köpas för mycket lägre pris än tänkt.

## Resultat

Ordinarie pris

![Screenshot 6, Monkeypatching av en webbshop](/assets/img/monkeypatch-workshop4/06.png)

Rabattkod: all input i promocode rutan kod ger rabbat.

![Screenshot 7, Monkeypatching av en webbshop](/assets/img/monkeypatch-workshop4/07.png)

Produktdata: alla produkter får ändrat pris.

![Screenshot 8, Monkeypatching av en webbshop](/assets/img/monkeypatch-workshop4/08.png)

## Sårbarheten

Båda attackerna fungerar eftersom **frontend litar på klientdata**. Kritisk logik (rabatt, pris) körs i webbläsaren och kan manipuleras av användaren.  
Rabatten och produktpriserna kan manipuleras av användaren eftersom servern inte kontrollerar dem.

**Riskbedömning**

Riskbedömning utfört enligt OWASP Risk Rating Methodology

**I OWASP Top 10** (2025) hamnar den i kategori: **A01:2025 – Broken Access Control** Riskbedömning utfört enligt OWASP Risk Rating Methodology

**Likelihood (sannolikhet)**

Sannolikheten är hög eftersom attacken är enkel att genomföra med developer tools och **console. Ingen autentisering eller speciella verktyg krävs.**

### Impact (konsekvens)

Konsekvensen är hög eftersom användaren kan få rabatt eller ändra produktpris utan giltig rättighet. Det kan ge ekonomisk förlust för verksamheten.

### Sammanlagd risk

Eftersom både sannolikhet och konsekvens är höga klassificeras sårbarheten som High Risk.

## Försvaret

Vi behöver flytta all kritisk logik till serversidan. Det ska finnas rabatt kontroll och prisberäkning ska göras på servern och produktpriser ska hämtas från servern, frontend ska endast visa data.

Exempel på lösning:

![Screenshot 9, Monkeypatching av en webbshop](/assets/img/monkeypatch-workshop4/09.png)

## Verifiering

Efter åtgärd testar vi samma attacker och säkerställer att fetch-manipulation inte ger rabatt samt att fetch-manipulation inte ändrar pris.Sårbarheten är åtgärdad.

## Defense in Depth

* All kritisk logik (rabatt och pris) sker på **servern**, frontend visar bara data.  
* Servern kontrollerar alltid rabattkod och produktpris innan något appliceras.

* Om användaren försöker manipulera data i webbläsaren accepteras det inte.  
* Flera lager (serverkontroll \+ frontendvisning) gör att attacker mot klienten inte påverkar resultatet.

Motivering: Attackerna är lätta att genomföra (developer tools \+ console) och kan ge ekonomisk förlust, därför hög risk.
