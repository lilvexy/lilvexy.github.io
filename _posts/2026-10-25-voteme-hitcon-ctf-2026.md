---
title: VoteMe
lang: sv
section: writeups
summary: Weak TLS and predictable randomness in a voting app with PLONK proofs.
event: HITCON CTF 2026
discipline: Crypto
files_note: I don't have the original challenge files.
---

## Översikt

VoteMe är en crypto-challenge byggd kring ett litet röstnings-API. Vi får källkoden till API:et (Node med en snarkjs PLONK-bevisare), en egenskriven TLS-gateway skriven i Ruby, och en `traffic.pcap` som fångat all trafik mot gatewayen.

Den korta versionen av vad som händer: flaggan kodas om till röster och röstas in innan inspelningen börjar, och capturen avslutas med ett `GET /votes` som dumpar samtliga 1000 valsedlar. Problemet är att allt är dubbelt skyddat. Trafiken är TLS-krypterad, och varje röst är en privat insignal i ett zero-knowledge-bevis, så själva valsedeln avslöjar den inte. Men det finns en svaghet i varje lager. Kurvan i gatewayens TLS har en liten delgrupp och skalären dras ur Rubys `Random`, vilket räcker för att återskapa varje sessionsnyckel. Och bevisaren körs i en sandlåda utan `crypto`, så samma `Math.random`-ström matar både den publika kvitto-UUID:n och bevisets blindning. Det gör att det öppet synliga UUID:t röjer den hemliga rösten.

Flagga: `hitcon{cuz_@_the_end_of_the_day_,_it_s_me_myself_and_sqrt(-1)_..._...}`

## Var flaggan bor

Jag började i `record.rb` och `server.mjs`, för innan man rör kryptot vill man veta var flaggan faktiskt hamnar. `initialize.rb` visade sig koda om varje flaggbyte till sex bas-3-siffror och lägga en röst per siffra (0 = Me, 1 = Myself, 2 = I). De rösterna (`seed`) läggs innan tcpdump startar. Sedan spelas utfyllnadsrösterna in, och till sist hämtar `finish` hela listan via `/votes`, som returnerar varje valsedel som `{uuid, proof, public_signals}`. I `vote.circom` är `vote` en privat insignal.

Slutsatsen gav hela planen. Flaggan finns bara i det krypterade `/votes`-svaret, så jag måste först knäcka TLS och sedan dra ut den dolda rösten ur varje bevis.

## TLS: en svag kurva och en förutsägbar RNG

### Kurvan läcker 16 bitar

En egenskriven kurva är nästan alltid den svaga punkten, så `ruby/lib/vote_me/curve.rb` var nästa anhalt. Konstanterna är hårdkodade, och när jag faktoriserade `ORDER` föll den isär i `2^16 · q`, där q är ett 224-bitars primtal. En diskret logaritm i en så liten delgrupp är trivial. Multiplicerar man den publika nyckeln och G med `ORDER / 2^16` kan man plocka fram skalären bit för bit, så varje servers publika nyckel ger `scalar mod 2^16`. Resten av skalären är fortfarande svår, så det här ensamt räcker inte, men det är en början.

Själva skalären byggs i samma fil:

```ruby
def scalar(data)            # data = 32 byte
  value = data.reverse.unpack1("H*").to_i(16) % ORDER
```

`data.reverse` följt av hex betyder att byten tolkas som ett little-endian-heltal. Eftersom `2^16` delar `ORDER` rör reduktionen inte de låga 16 bitarna, så `scalar mod 2^16` är helt enkelt `byte0 + 256·byte1`.

### Bitarna kommer från MT19937

Frågan var då var de 32 byten föds. I `tls.rb` skapar servern sin skalär med `Curve.scalar(@source.bytes(32))`, där `@source` är en vanlig Ruby-`Random`, alltså MT19937, inte `SecureRandom`. (Klienten använder faktiskt `SecureRandom`, så det är bara servern som är sårbar.) `Random#bytes(32)` anropar generatorn åtta gånger och skriver varje ord little-endian, så de två första byten är de låga 16 bitarna av MT:s första output i varje handshake. Det är exakt det som kurvan läcker. Och eftersom MT19937 är linjär över GF(2) är varje läckt bit en linjär ekvation i generatorns interna tillstånd.

### Samla ekvationerna ur pcap:en

Här gick jag först i en fälla. Jag byggde om TCP-strömmarna genom att gruppera på portnummer, och det blev fel, för portarna återanvänds och strömmarna flöt ihop. När jag i stället började en ny ström vid varje klient-SYN fick jag 1741 rena anslutningar. Som bonus avslöjade det antalet att flaggan är 70 tecken, eftersom `record.rb` kräver `(1000 − 6·len)·3 + 1` anslutningar.

Nästa stöt kom när jag skulle läsa ut serverns punkt ur ServerKeyExchange. En byte-mönstersökning efter punkten sprack på en av anslutningarna. Ett fast offset efter det konstanta parameterprefixet fungerade på alla. Med en punkt per anslutning och 16 lösta bitar var fick jag 27 856 ekvationer, gott och väl mer än de 19 937 bitarna i MT-tillståndet.

### Återskapa tillståndet

Jag lät de okända vara 624 på varandra följande otempererade outputs räknat från första infångade värdet. Det gör att jag slipper gissa var i generatorns 624-ordscykel jag landar, eller hur många värden flaggrösterna före inspelningen hann förbruka. Sedan propagerade jag dem symboliskt genom MT-rekursionen, applicerade tempereringen och satte de låga 16 bitarna lika med varje läcka. En gausselimination i C landade på rang 19953 och var konsistent, på ungefär sju sekunder. De få fria bitarna hamnade i oanvända delar av första ordet och rörde bara en ofarlig GET.

### Dekryptera

Med tillståndet återskapat körde jag generatorn framåt, byggde om varje handshakes skalär och verifierade den mot den infångade publika nyckeln. 1740 av 1741 stämde. Därifrån var det bara att följa gatewayens eget nyckelschema: dela nyckel, kör TLS-PRF:en med SHA-384 för master och nyckelblock, och dekryptera AES-256-GCM. Sista sessionen innehöll `/votes`-svaret med alla tusen valsedlar.

## Zero-knowledge: förutsägbar blindning

Det här var den klurigaste delen att förstå, kopplingen mellan den publika UUID:n och den hemliga rösten.

### Slumpen kommer från Math.random

`worker.mjs` kör snarkjs och uuid-biblioteket inne i en `vm`-kontext vars globaler saknar `crypto`. Det betyder att snarkjs faller tillbaka på en gren man annars aldrig ser:

```js
if (typeof globalThis.crypto !== "undefined") ... getRandomValues
else for (...) array[i] = (Math.random()*4294967296)>>>0;   // den här tas
```

Den grenen matar ChaCha-fröet bakom `Fr.random()`, alltså PLONK:s blindningsfaktorer. Och uuid-biblioteket, i sitt icke-säkra bygge, fyller sin buffer med `256 * Math.random() | 0`. Eftersom varje valsedel bevisas i en ny process har varje valsedel sitt eget färska V8-tillstånd.

Jag försökte först gissa ordningen som anropen sker i, och det blev fel. I stället wrappade jag `Math.random` och räknade. UUID:t tar anrop 0 till 255, ChaCha-fröet tar 256 till 287, och inget sker före. Då såg jag att det publika kvitto-id:t och den hemliga blindningen dras ur samma ström, så UUID:t läcker precis de faktorer som skulle ha skyddat rösten.

### Från UUID till tillstånd

V8 fyller en cache på 64 värden från sin xorshift128+ och plockar bakifrån. uuid-buffern fylls baklänges, och de byte som faktiskt skrivs i ett UUID visar sig motsvara steg 193 till 208 i generatorn, inte de första stegen. Det var lätt att missa. Varje byte är de översta bitarna av ett tillståndsord, och sedan döljer version- och variant-nibblarna sex bitar, så ett UUID ger 122 kända bitar. Xorshift128+ är också linjär, så ett system med 128 variabler lämnar 64 kandidattillstånd per valsedel.

### Från kandidat till röst

Tre möjliga röster gånger 64 tillstånd är ett litet sökrum, så i stället för att återimplementera bevisets commitments körde jag den riktiga bevisaren. Jag patchade snarkjs så dess cachade RNG kan nollställas, bytte in en V8-exakt emulator av `Math.random`, hoppade över de 256 UUID-anropen och bevisade varje kombination av tillstånd och röst. Sedan jämförde jag `proof.A` med den infångade. Jag validerade riggen mot de kända utfyllnadsrösterna, som följer `(2i+1) mod 3`, och fick 1, 0, 2 precis som väntat. För att snabba på utnyttjade jag att flaggan är utskrivbar ASCII, vilket gör att den första bas-3-siffran i varje byte alltid är 0 och den andra 0 eller 1. Med två processer tog det omkring tjugo minuter.

## Avkoda

```python
flag = bytes(sum(v[6*k+j] * 3**(5-j) for j in range(6)) for k in range(70))
```

Ger `hitcon{cuz_@_the_end_of_the_day_,_it_s_me_myself_and_sqrt(-1)_..._...}`.

## Vad som ställde till det för mig

Tre vanor är värda att minnas till nästa gång.

Att gruppera TCP-strömmarna på port kändes självklart men var fel, eftersom portar återanvänds. Att i stället ankra på varje klient-SYN gav rena strömmar och på köpet flagglängden. Lärdomen är att inte lita på att ett portnummer identifierar en session.

Jag försökte ett par gånger läsa värden genom mönstermatchning i stället för att följa hur koden bygger dem. Byte-mönstersökningen efter serverpunkten sprack på en anslutning, och gissad anropsordning för `Math.random` ledde fel. Båda löste sig när jag följde strukturen direkt, ett fast offset respektive en räknare på anropen.

Den svåraste insikten var att UUID:t och blindningen delar RNG-ström. Det är lätt att tänka på kvitto-id:t som ofarlig metadata, men i en sandlåda utan `crypto` blev det nyckeln till hela zero-knowledge-delen.
