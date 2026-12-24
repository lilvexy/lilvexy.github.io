---
title: SQL-injektion mot REST-API (SQLite)
lang: sv
section: web-security
summary: SQL injection in a small REST API, and how to fix it.
files: https://github.com/lilvexy/Utmaningar/tree/main/Workshop1-SQL%20injection
---

## Förutsättningar

Utgångspunkten var att applikationen använde en SQLite‑databas. Ingen tillgång till backend‑koden användes under steg 1–4, enligt instruktionerna i utmaningen.

---

## Steg 1 – Lista alla tabeller och vyer

Initialt testades olika URL‑manipulationer mot endpointen `/api/products/1`. Tidiga försök med flera SQL‑kommandon (t.ex. semikolon följt av ny SELECT) misslyckades eftersom flera statements inte tilläts.

Istället användes `UNION`, vilket möjliggör sammanslagning av resultat från två SELECT‑satser. Ett första försök gav felmeddelande om att antalet kolumner inte matchade mellan SELECT‑satserna. Genom att kontrollera hur många kolumner `/products/1` returnerade (fyra stycken) kunde en korrekt UNION‑sats konstrueras.

Följande payload fungerade:

`http://localhost:3003/api/products/1 UNION SELECT name, tbl_name, rootpage, sql FROM sqlite_master WHERE type='table'`

Detta returnerade information från `sqlite_master`, vilket är SQLite:s systemtabell som innehåller metadata om databasen.

![Screenshot 1, SQL-injektion mot REST-API (SQLite)](/assets/img/sql-injection/01.png)

Resultatet visade bl.a. tabellerna:

* products  
* users  
* sqlite\_master  
* sqlite\_sequence

För att även lista vyer ändrades villkoret till:

`WHERE type='view'`

![Screenshot 2, SQL-injektion mot REST-API (SQLite)](/assets/img/sql-injection/02.png)

  

## Steg 2 – Lista alla kolumner och datatyper

Genom att läsa `sql`‑kolumnen i resultatet från `sqlite_master` kunde CREATE TABLE‑satserna analyseras. Där framgick samtliga kolumner och deras datatyper.

Identifierade kolumner inkluderade bland annat:

* id  
* description  
* price  
* type  
* firstname  
* lastname  
* password  
* email  
* userrole

Identifierade datatyper inkluderade:

* integer  
* text  
* string

---

## Steg 3 – Lista alla användare i databasen

För att extrahera användardata användes återigen `UNION`, denna gång mot tabellen `users`.

Ett första försök med kolumnen `username` gav felmeddelandet *no such column*. Efter att ha identifierat rätt kolumnnamn justerades frågan till:

`http://localhost:3003/api/products/1 UNION SELECT id, firstname, password, id FROM users`

![Screenshot 3, SQL-injektion mot REST-API (SQLite)](/assets/img/sql-injection/03.png)

Resultatet visade två användare:

* Adam Ant (adam@gmail.com)  
* Anna Larsson (anna.larsson@gmail.com)

Båda lösenorden var hashade (Detta går använda john the ripper or hashcat för att jämföra hashen mot massa hashade lösenord för att få fram någon potentiell match, en match innebär lösenordet är hittad)

---

## Steg 4 – Radera alla produkter med en enda fråga

Enligt uppgiften skulle en DELETE‑request skickas via webbläsarens Console.

En normal DELETE‑request för en enskild produkt fungerar enligt:

`await fetch('/api/products/5', { method: 'DELETE' })`

Genom att utnyttja samma sårbarhet som tidigare (logisk SQL‑injektion via `OR 1=1`) kunde WHERE‑villkoret manipuleras.

Följande kommando kördes i Console:

`await fetch('/api/products/1 OR 1=1', { method: 'DELETE' })`

Detta resulterade i statuskod 200, vilket indikerade att förfrågan lyckades.

Den bakomliggande SQL‑frågan motsvarade:

`DELETE FROM Products WHERE id = 1 OR 1=1`

Eftersom villkoret alltid är sant raderades samtliga produkter i tabellen.

![Screenshot 4, SQL-injektion mot REST-API (SQLite)](/assets/img/sql-injection/04.png)

### Rekommendationer och förbättringar

Efter testerna kan vi konstatera att kommunikationen mellan webbapplikationen och SQLite-databasen inte är helt säker. Problemet är att användarens input sätts direkt in i SQL-frågan, vilket gör att databasen kan tolka input som kod istället för enbart data.

Nuvarande implementation ser ut så här:

![Screenshot 5, SQL-injektion mot REST-API (SQLite)](/assets/img/sql-injection/05.png)

Här infogas req.params.id direkt i SQL-strängen. Det gör att en användare kan manipulera URL:en och påverka SQL-kommandot, vilket demonstrerades under SQL injection-testet. Även om det inte gick att köra flera SQL-kommandon samtidigt är lösningen fortfarande sårbar.

### Vad bör ändras?

**1\. Använd prepared statements**

Istället för att infoga värdet direkt i SQL-strängen bör en placeholder användas:

```sql
SELECT * FROM products WHERE id = ?
```

Värdet skickas då separat till databasen och behandlas som data istället för SQL-kod, vilket förhindrar SQL injection.

---

**2\. Byt från all till get**

Eftersom varje produkt har ett unikt id behövs endast en rad tillbaka. Därför är det mer korrekt att använda get istället för all.

![Screenshot 6, SQL-injektion mot REST-API (SQLite)](/assets/img/sql-injection/06.png)

---

**3\. Validera input**

Alla id i databasen är heltal, därför bör input begränsas till integer.Detta minskar attackytan ytterligare.

![Screenshot 7, SQL-injektion mot REST-API (SQLite)](/assets/img/sql-injection/07.png)

---

### DELETE-endpoint

DELETE-endpointen har samma sårbarhet eftersom input sätts direkt i SQL-frågan och dessutom saknar behörighetskontroll.

En enkel förbättring är att lägga till en middleware som kontrollerar behörighet via en token, detta är en enkel lösning men visar principen att endast behöriga användare ska kunna radera data.

![Screenshot 8, SQL-injektion mot REST-API (SQLite)](/assets/img/sql-injection/08.png)

### I OWASP Top 10 (2025) motsvarar det:

**A05:2025 – Injection**
eftersom användarinput skickas direkt till databasen, vilket gör att en angripare kan manipulera SQL-frågan genom att infoga egen SQL-kod.

**Likelihood (sannolikhet)** Hög, eftersom input kommer direkt från användaren via URL och det är enkelt att testa.

**Impact (konsekvens)** Hög, eftersom en lyckad attack kan:

* Läsa alla produkter (SELECT \*)  
* Ändra eller radera data (DELETE)  
* I värsta fall eskalera om databasen innehåller känslig information

**Risknivå \= High / Critical**  
Kombination av hög sannolikhet \+ hög konsekvens ger kritisk risknivå

**Inputvalidering:** Vi begränsar id till heltal → reducerar attackyta. Om ett ogiltigt värde skickas stoppas requesten direkt, vilket uppfyller **fail-safe defaults**.

* **Prepared statements:** Stoppar SQL injection på kodnivå → fungerar som ett säkerhetslager som hindrar att skadlig input exekveras som SQL, vilket bidrar till **defense in depth**.

* **Autentisering och behörighet:** DELETE-endpointen kräver admin-token, vilket innebär att inte alla användare kan radera data. Tillsammans med olika privilegier för GET vs DELETE implementerar vi **separation of duties**.

* **Principen om minsta privilegium:** Databasanvändaren har endast de rättigheter som behövs (read-only för GET, delete för admin), vilket ytterligare minskar riskerna även om andra skydd kringgås.

* **Defense in depth:** Kombinationen av inputvalidering, prepared statements, autentisering och minsta privilegium utgör flera lager av skydd. Om ett lager misslyckas, finns ytterligare skydd som minskar sannolikheten för en lyckad attack.
