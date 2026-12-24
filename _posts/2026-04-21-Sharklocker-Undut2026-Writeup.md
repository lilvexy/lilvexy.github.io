---
title: SharkLocker
lang: sv
section: writeups
summary: 'Finding the parts of a BitLocker recovery key in a copy of a C: drive.'
event: Undut 2026
discipline: Forensics
files: https://github.com/lilvexy/Utmaningar/tree/main/Sharklocker
---

## Teknisk beskrivning

**SharkLocker** är en ctf utmaning inom forensik, här får vi en kopia av en C-drive och ska återskapa en BitLocker recovery key genom att samla fragment utspridda i filsystemet.

![Screenshot 1, SharkLocker](/assets/img/sharklocker-undut2026-writeup/01.png)

Utifrån den givna informationen finns ett identifierings-värde och början av en recovery key (`674806-0`). Detta indikerar att disken är BitLocker-krypterad och att resterande delar av nyckeln behöver hittas i filsystemet vi har fått till oss.

Vid analys av den extraherade filstrukturen framgår det att flera filer potentiellt innehåller numeriska värden. Eftersom BitLocker recovery keys består av block om sex siffror blir det naturligt att leta efter just sådana mönster i hela filsystemet.

Genom att kombinera flera forensiska tekniker — lösenordsknäckning, metadataanalys, ljudanalys och textutvinning — kan samtliga fragment identifieras och sättas ihop till en komplett recovery key. Denna kan sedan användas för att låsa upp den virtuella disken och hämta flaggan.

## Lösning

### 1\. Extrahera och kartlägg filsystemet

Packa upp den givna diskavbildningen:

```bash
unzip C-drive.zip
```

Utforska strukturen:

```bash
ls -R
```

På skrivbordet hittas filen `Sharksecret.vhd`, nyckeln används sannolikt på denna disk.

---

### 2\. Identifiera relevanta filer

Flera filer ser intressanta ut från outputen av ls \-R, bland annat:

* `hash.txt`  
* `part4.7z`  
* `Part6.pdf`, `document.pdf`  
* `Hajmat.docx`  
* en `.mp3`\-fil  
* en `.jpeg`\-bild

Eftersom vi letar efter 6-siffriga segment används en generell sökning:

```bash
grep -R "[0-9]\{6\}" .
```

Detta ger flera träffar, inklusive ett värde från en google query: “`219769`” samt en hash i `hash.txt`.

---

### 3\. Knäck lösenordsskyddat arkiv

Hashen i `hash.txt` är kopplad till `part4.7z`. Knäck lösenordet med John the Ripper:

```bash
john --wordlist=rockyou-65.txt hash.txt
```

Resultat:

```text
nokia5200
```

Extrahera arkivet:

```bash
7z x part4.7z
```

I `part4.txt` hittas:

308396

---

### 4\. Analysera ljudfil

I `/Music` finns en `.mp3`\-fil som låter baklänges. Reversera ljudet med FFmpeg:

```bash
ffmpeg -i 'P[A]rt$_Warmup^.mp3' -af areverse reversed.mp3
```

I slutet av den reverserade filen hörs :

244310  

---

### 5\. Analysera bild

I `/Pictures` finns en bild (`part7.jpeg`) Position 7, där ett nummer är synligt:

411587

![Screenshot 2, SharkLocker](/assets/img/sharklocker-undut2026-writeup/02.png)

  

---

### 6\. Metadataanalys av dokument

Analysera `.docx`\-filen med ExifTool:

```bash
exiftool Hajmat.docx
```

Titel-fältet innehåller:

092587  

---

### 7\. Extrahera data från PDF-filer

För `document.pdf`:

```bash
cat document.pdf
```

Ger `position 8`:

406120

![Screenshot 3, SharkLocker](/assets/img/sharklocker-undut2026-writeup/03.png)

För `Part6.pdf körs`:  

```bash
pdftotext Part6.pdf
```

Detta ger Position 6:

199694

![Screenshot 4, SharkLocker](/assets/img/sharklocker-undut2026-writeup/04.png)

  

---

### 8\. Sammanställ recovery key

Från tidigare steg:

1. 674806 (given)  
2. 092587   
3. 219769  
4. 308396  
5. 244310  
6. 199694  
7. 411587  
8. 406120

Slutgiltig recovery key:

674806-092587-219769-308396-244310-199694-411587-406120  

---

### 9\. Lås upp disken och hämta flaggan

Använd recovery keyn för att montera/låsa upp `Sharksecret.vhd`.

I den upplåsta disken hittas flaggan i en textfil: undut{edb9f52488e26bed40bd070437541ca90883628f0890eaf4c0fecbb30ccfbb6317ff4a95c4663668f37414673631e80e1223b4d8574377cbd9515262144e452a}
