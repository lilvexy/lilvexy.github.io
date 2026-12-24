---
title: Micro Notes
lang: en
section: writeups
summary: Use-after-free in a heap allocator with 4-bit pointer tags.
event: bi0sCTF 2026
discipline: Pwn
files_note: I don't have the original challenge files.
---

**Flag:** `bi0sctf{XDEeMbItM9Hl5SbDE9aN6Q==}`

Static only (no source). `nm` gives the symbols, `objdump -d -M intel` the code.
checksec: PIE, Full RELRO, canary, NX — but none of that matters, the bug is logic.

## How the allocator works (from the disassembly)

**Flag is a `.bss` global at 0x5080.** `nm chall` lists `5080 b flag` (lowercase `b` =
.bss). At startup `main` loads `lea rbp,[rip+...] # 5080 <flag>`, opens "flag.txt", and
`fread`s 0x50 bytes straight into it, then null-terminates. So the flag lives at a fixed
offset in the binary's memory and never moves on its own.

**Pointers carry a 4-bit tag.** Everywhere a note pointer is used it's AND-ed with
`0x0fffffffffffffff` (that constant is `movabs ...,0xfffffffffffffff` in add/edit/etc) —
that's 60 one-bits, i.e. the low 60 bits are the real address and the top 4 bits are a tag.
`tagmalloc` builds its return value as `shl rax,0x3c ; or rax,rbx` → `(tag << 60) | addr`.
0x3c = 60, so the tag is exactly bits 60–63: **4 bits, 16 values.**

**The tag table.** `slot_array` (0x51a0) is 60 entries of 16 bytes each: `{ addr (8),
tag (1) }`. Given an address, the code linear-scans for the matching `addr` and reads the
tag byte at `+8`. `tagcheck` (called by Read/Edit) recomputes `addr = ptr & mask`, finds
its slot, and compares the slot's tag byte against `ptr >> 0x3c`. Mismatch → prints
"UAF detected" and `exit`. That's the whole defense.

**Sync is the only path that exposes the flag.** Option 6 → `sync_note`: guarded by a
`synced` global (runs once), it does `tagmalloc(0x50)`, copies the flag into that chunk
with five `movdqa`/`movups` from 0x5080, prints "Synced to cloud", and **returns without
storing or freeing the pointer.** So after Sync the flag is in a heap chunk that nothing
references — we need a note pointing at that exact chunk to read it.

## The two bugs

**1. Delete never clears the slot.** `delete_note` reads `notes[idx]`, calls `tagfree`,
and returns — it never writes `notes[idx] = 0`. The stale (now wrong-tag) pointer stays
in the array.

**2. free increments the tag, mod 16.** In `tagfree`: `movzx edx,[slot+8] ; add eax,1 ;
and eax,0xf ; mov [slot+8],al` → `tag = (tag + 1) & 0xf`. Nothing ever decrements it, and
it's only 4 bits, so freeing the same chunk **16 times** cycles the tag `0→1→…→15→0` right
back to the original value. `tagmalloc`, when it reuses an address, keeps the slot's
existing tag (it only resets to 0 when creating a brand-new slot).

Put together: a pointer we saved at tag 0 fails the check right after one free (slot is
now 1), but if we drive the slot's tag all the way around back to 0, that same old pointer
passes again. Deterministic use-after-free.

## The plan

Every Add is `tagmalloc(0x50)` → the same 0x60 chunk size, and the allocator reuses the
first free chunk that fits. In our sequence only one chunk (call it **A**) is ever free,
so every Add gets A back. The target state: a note we kept points at A, A's slot reads
tag 0, and A is free. Then **Sync** mallocs → reuses A, keeps tag 0, writes the flag in;
our saved tag-0 pointer still matches, so Read dumps it.

## Steps

1. **Add note 0** → chunk **A**, tag 0, `notes[0]=A|0`. Never touch slot 0 again — this is the pointer we preserve.
2. **Delete note 0** → frees A, tag 0→1. Bug #1: `notes[0]` still holds `A|0`.
3. **Add note 1** → reuses A, `notes[1]=A|1`. A working handle that always matches the current tag.
4. **Repeat 14×: Delete 1, Add 1** → each delete bumps the tag, each add re-grabs A at the current tag. Walks the tag 1→15.
5. **Delete note 1 once more** → tag 15→0 (the wrap). A is free, slot reads 0, `notes[0]=A|0` is valid again.
6. **Sync** → `tagmalloc(0x50)` reuses A, keeps tag 0, writes the flag in.
7. **Read note 0** → tag check passes (0==0), dumps A = the flag.

16 frees total (step 2 + 14 + step 5). No brute force — the tag space is only 16 wide, so we just walk it around once.

## Running it

```
python3 solve.py <HOST> <PORT>     # remote — socat merges stderr, so prompts show up
python3 solve.py                   # local — against ./chall with a local flag.txt
```
