---
title: Knappast lätt
lang: sv
section: writeups
summary: An HTML keypad lock with T9 codes and SHA-512.
event: Undut 2026
discipline: Forensics
files: https://github.com/lilvexy/Utmaningar/tree/main/Knappast_L%C3%A4tt
---

## Teknisk beskrivning

**Knappast lätt** är en forensisk ctf utmaning där vi fick tillgång till en HTML-fil som simulerar ett knappsatslås. Målet är att identifiera sifferkod för att låsa upp en disk.

Vid analys av HTML- och JavaScript-koden framgår att användarinput hash:as med SHA-512 och jämförs mot ett fördefinierat värde. Samtidigt innehåller sidan både en lista med potentiella lösenord (på ett “klistermärke”) och en implementation av en T9-knappsats. Detta indikerar att lösningen bygger på att konvertera textbaserade lösenordet till siffror enligt T9-standarden som användes på knapptelefoner.

När korrekt siffersekvens matas in genereras flaggan som SHA-1-hashen av den inmatade koden.

---

## Lösningsförslag

### 1\. Identifiera kandidater och logik

På klisterlappen finns en lista med potentiella lösenord:

sharkysharky1988

greatwhite88

sharkattack88

bullshark1988

greatwhite1988

cascadashark88

whalesharkcascada1988

hammercascada1988

cascada1988

![Screenshot 1, Knappast lätt](/assets/img/knappast-latt-undut2026-writeup/01.png)

Samt en T9-mappning i htmlen:

2:"ABC", 3:"DEF", 4:"GHI",

5:"JKL", 6:"MNO", 7:"PQRS",

8:"TUV", 9:"WXYZ"

Detta visar att lösenorden ska översättas från text till siffror enligt T9-systemet.

---

### 2\. Konvertera till siffersekvenser

Genom att applicera T9-konvertering på lösenorden fås flera möjliga koder.

Exempel:

cascada1988 → 22722321988

hammercascada1988 → 42663722722321988

---

### 3\. Identifiera korrekt kod

Vid testning av koden som omvandlades från lösenorden accepteras följande siffersekvens tillhörande hammercascada1988 av systemet:

42663722722321988

---

**Flagga**

När rätt kod matas in visas flaggan:

undut{99fd5378b42993139ec5042b02cc30b83df786ed}
