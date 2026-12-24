---
title: Kapten Sträng
lang: sv
section: writeups
summary: Extracting a password-protected RAR file from a pcap.
event: Undut 2026
discipline: Forensics
files: https://github.com/lilvexy/Utmaningar/tree/main/Kapten%20Str%C3%A4ng
---

## Teknisk beskrivning

**Kapten Sträng** är en forensisk nätverksutmaning här får vi `.pcap`\-fil och behöver analysera trafiken för att extrahera relevant information.

Vid analys av nätverkstrafiken går det att identifiera en TCP-ström som innehåller vad som ser ut att vara en filöverföring. I samma dataström förekommer flaggan `-p`, vilket betyder att filen är lösenordsskyddad. Det går även att urskilja ett lösenord, ett hashvärde samt referenser till filer och kataloger, vilket innebär att överföringen rör ett arkiv.

![Screenshot 1, Kapten Sträng](/assets/img/kaptenstrang-undut2026-writeup/01.png)

Efter att ha extraherat datan från TCP-strömmen bekräftas detta antagande: innehållet visar sig vara ett lösenordsskyddat RAR-arkiv. Vid unpacking avslöjas två kataloger, “`FROM_HQ”` och “`TO_HQ”`, som innehåller material för vidare analys.

* `TO_HQ` innehåller en bildfil med synlig text.

![Screenshot 2, Kapten Sträng](/assets/img/kaptenstrang-undut2026-writeup/02.png)

* `FROM_HQ` innehåller en fil med koordinater som pekar på en geografisk plats (Central Valley, Kalifornien)

![Screenshot 3, Kapten Sträng](/assets/img/kaptenstrang-undut2026-writeup/03.png)

Vid vidare analys av bildfilen, går det att hitta den slutgiltiga flaggan i dess metadata.

---

## Lösningsförslag

### 1\. Analysera nätverkstrafiken

Öppna `.pcap`\-filen i Wireshark och börja med att identifiera intressanta TCP-strömmar.

* Högerklicka på ett paket och välj **“Follow TCP Stream”**  
* I den återgivna datan syns:  
  * En filöverföring  
  * Flaggan “`-p”`, vilket indikerar lösenordsskydd  
  * Lösenordet: `qazxswedc123`  
  * Hashvärdet: `464e63529654bb705fd60841021abce5`  
  * Filreferenser: `ocrscan.png`, `FROM_HQ`, `TO_HQ`

Detta pekar tydligt på att ett arkiv har överförts och att vi har allt vi behöver för att extrahera det.

---

### 2\. Extrahera filen

Ändra visningsläget i TCP-strömmen till **Raw** och spara ner innehållet som en fil, exempelvis `exfil.rar`.

Extrahera arkivet med det identifierade lösenordet:

```bash
unrar x -pqazxswedc123 exfil.rar
```

---

### 3\. Undersök innehållet

Efter extrahering får vi två kataloger:

* `TO_HQ` → innehåller en PNG-bild  
* `FROM_HQ` → innehåller en textfil med koordinater

Koordinaterna kan verifieras och leder till Central Valley i Kalifornien, men ger ingen direkt flagga.

---

### 4\. Analysera bildfilen

Bildfilen verkar vid första anblick innehålla någon form av text i flaggan, vi tittar på metadatan efter ledtrådar.

Använd ExifTool för att analysera bilden:

```bash
exiftool OPTI_CAM_01_OCRSCAN_000001.png
```

I metadata hittas den slutgiltiga flaggan.

![Screenshot 4, Kapten Sträng](/assets/img/kaptenstrang-undut2026-writeup/04.png)

---

### 5\. Hämta flaggan

Flaggan återfinns i bildens metadata under Optics pov frame:

undut{periskopdjup\_-8m}
