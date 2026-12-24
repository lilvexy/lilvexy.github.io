---
title: Gelatino
lang: sv
section: writeups
summary: A disk image with a custom EFI loader and a LUKS2 partition.
event: Securinets CTF 2026
discipline: Forensics
files_note: I don't have the original challenge files.
---

## Disk

GPT, två partitioner:

- p1: LUKS2, valvet.
- p2: EFI, FAT16.

## Startpartitionen

p2 utklippt med dd, FAT16 läst med Python. Filer: EFI/BOOT/BOOTX64.EFI, JUKEBOX/memdisk.pack.

## Loadern

objdump -d -M intel BOOTX64.EFI, efi_main:

- Öppnar memdisk.pack, kräver header GLT1.
- Header: längd, CRC32, blockstorlek n.
- Per byte: läs position (i·13) mod n, rotera höger i&7 bitar, xor med (i·0x3d − 0x59) & 0xff.
- Resultat: 070701 (cpio) + CRC-check.

```python
ror = lambda x, r: ((x >> r) | (x << (8 - r))) & 0xff if r else x
out = bytes(ror(b[(i*13) % n], i & 7) ^ ((i*0x3d - 0x59) & 0xff) for i in range(n))
```

→ order_history.txt

## Orderhistoriken

- Pistage = ägarens favorit.
- Kvitton skrivs "smak-kvittonummer". → lösenord: pistachio-.

## Valvet

LUKS2: PBKDF2-SHA256, 3000 iterationer. Brute force pistachio-0..9999 → pistachio-37.

ext2 "recipe" → recipe.enc (Salted\_\_, openssl).

## Receptet

```
openssl enc -d -aes-256-cbc -md sha256 -in recipe.enc -pass pass:pistachio-37
```

Flagga: Securinets{n3xt_time_buy_s0m3th1ng_h34lthy}
