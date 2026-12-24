# lilvexy.github.io

The source for my blog, where I post CTF writeups, labs and notes.

**Read it at [lilvexy.github.io](https://lilvexy.github.io)**

Files for the challenges I can share are in [Utmaningar](https://github.com/lilvexy/Utmaningar).

## Adding a post

Create `_posts/YYYY-MM-DD-name.md` and start it like this:

```yaml
---
title: Name of the challenge
lang: en                  # en or sv
section: writeups         # writeups, incident-response, web-security or infrastructure
summary: One sentence in English about the post.
event: niteCTF 2026       # writeups only
discipline: Forensics     # writeups only
files: https://github.com/lilvexy/Utmaningar/tree/main/folder   # optional
---
```

Start headings at `##`, because the title is already the top heading. Save screenshots in `assets/img/post-name/` and link to them with `![What it shows](/assets/img/post-name/01.png)`.

Questions or corrections: vexy1430 on Discord.
