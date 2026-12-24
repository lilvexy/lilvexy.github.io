---
title: Silent Tone
lang: sv
section: writeups
summary: Decoding three overlapping QPSK signals from an I/Q recording.
event: Securinets CTF 2026
discipline: Signals
files_note: I don't have the original challenge files.
---

Python (numpy, scipy, reedsolo) och strings.

## USB-loggen

bench.pcap är usbmon: 16 B pcap-header + 64 B usbmon-header per paket, sedan data.

- dev 5, debugkonsol: QPSK 125 ksym/s, RRC 0.35, Zadoff-Chu N=127 med u = 1 + crc8(uid) % 126, ram 127 + 16 uid + 1020 data, RS(255,223), LFSR7 poly 0x91 seed crc8(uid), interleaver 51x40, ks = sha256-ctr av uid:erna.
- dev 6, DFU: `strings` ger fw 2.4.0: seed crc8(uid) ^ 0xa5, interleaver 40x51.

## I/Q-filen

capture.sal är en zip. analog-2/3.bin = I och Q, 8 MS/s, chunkar med u64 start, end, count + int16.

```python
x = load('analog-2.bin') + 1j*load('analog-3.bin'); x -= x.mean()
y = ss.fftconvolve(x, ss.firwin(513, 300e3, fs=8e6), 'same')[::8]   # 8 sps
```

## Sändarna

Korrelation mot preamblen för alla u 1..126:

```python
ref = np.zeros(127*8, complex); ref[::8] = zc(u); ref = np.convolve(ref, rrc(0.35, 8, 8))
c = np.abs(ss.fftconvolve(y, np.conj(ref[::-1]), 'valid'))
```

- A: u=29, uid C1E20DC4, +22 kHz, starkast.
- B: u=104, uid 145D75BF, -9.3 kHz.
- C: u=47, uid C0F4E5B2, ca +4 kHz (från fft(y\*\*4), preamble-sökningen ger falskt 17.8 kHz).

## Avkodning

Per ram: derotera, RRC-filter, timing och fas från preamblen, PLL. Bitordning och LFSR-variant brute force:ade mot reedsolo på A:s ramar.

```python
x = qpsk_bits(S[143:]).reshape(40, 51).T.reshape(-1) ^ lfsr(seed, 2040)
m = RS.decode(bytearray(np.packbits(x).tobytes()))[0]
```

B och C går inte att avkoda med A kvar. A (båda fw-versionerna) avkodad, återskapad och subtraherad med gain per block om 32 samples. Därefter:

- B: seed 0x67, part 2.
- C: seed 0x2e, part 1 (ram 19 eller 20).

## Flaggan

```python
key = bytes.fromhex('145d75bf' 'c0f4e5b2' 'c1e20dc4')   # B, C, A (brute force:ad ordning)
ks = b''.join(hashlib.sha256(key + struct.pack('>I', i)).digest() for i in range(2))
flag = bytes(a ^ b for a, b in zip(dataC + dataB, ks))
```

Securinets{d0ppl3r\_w13n3r\_r4pp\_rlc\_g4rdn3r\_3kf\_rs255\_ph4nt0m}
