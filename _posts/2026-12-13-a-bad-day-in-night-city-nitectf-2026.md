---
title: A Bad Day in Night City
lang: en
section: writeups
summary: Android forensics with Aegis, KeePassDX and a TOTP code from a deleted QR image.
event: niteCTF 2026
discipline: DFIR
files_note: I don't have the original challenge files.
---

Category DFIR. Author parmesan. Event niteCTF 2026.

Flag `nite{microsoft_6947849385_n3tw4tch_w1ll_c4tch_y0u_097047}`

Flag format `nite{cloud-service_phone-num_cloud-service-password_cloud-service-otp}`

## 1. Scenario

An independent journalist was writing a report exposing "Company X." A second
"whistleblower" told him to install an official looking Company X app. It asked
for various permissions on first launch, then vanished, and so did all his
report files from his cloud service. He handed over his phone's files to find
out what happened and to recover the account the attacker hit.

We are given a full Android `/data` filesystem image (`handout.7z`). The four
flag fields are the credentials needed to log into that cloud account. The
service name, the account phone number, the password, and the 2FA one time
password.

## 2. What happened (the attack chain)

Reconstructed from the on device artifacts.

1. The journalist moved his credentials into security apps he installed himself
   via the Aurora Store. Aegis (2FA authenticator) and KeePassDX (password
   manager).
2. The fake "Company X" app tricked him into enabling wireless debugging (ADB
   over the network). His own Chrome history gives it away, "I gave wireless
   debug access to an app and it vanished what to do."
3. With ADB access, the attacker pushed a frida-server into `/data/local/tmp`
   and dumped KeePassDX's process memory while it was unlocked, recovering the
   vault master password.
4. Master password opens the vault and exposes the Microsoft/Outlook account
   password. Combined with the account's TOTP seed, the attacker signed into the
   cloud and wiped the report.
5. The app uninstalled itself ("the app was gone"), which is why no malicious
   package remains on the device and the installed app ID sequence has no gap.

## 3. Recovering each flag component

### Setup

```bash
# handout.7z is an Android /data tree; no 7z binary, so use py7zr
pip install --user py7zr pykeepass pyotp pycryptodomex opencv-python-headless zxing-cpp
python3 -m py7zr x handout.7z .
```

Key apps found under `data/data/`.
`com.beemdevelopment.aegis` (authenticator), `com.kunzisoft.keepass.free`
(password manager), `com.palmtronix.shreddit.v1` (secure file deleter),
`com.emanuelef.remote_capture` (PCAPdroid), plus a frida-server tree and a
`dump.7z` in `data/local/tmp/`.

### 3a. The Aegis vault password, `w3lc0m3_t0_n1ght_c1ty`

A file sat in the trash of the camera roll,
`data/media/0/DCIM/.trashed-...-delete_this_after_using.png`. Rendering it shows
the text `w3lc0m3_t0_n1ght_c1ty` labelled "auth password." It was owned by
`com.android.shell`, meaning it was placed via ADB.

### 3b. Decrypt Aegis for the phone number and a TOTP

`aegis.json` is a scrypt derived key wrapping an AES-GCM master key, which wraps
the vault. Decrypt with the password above.
```python
import json,base64,hashlib
from Cryptodome.Cipher import AES
d=json.load(open('aegis.json')); pw=b'w3lc0m3_t0_n1ght_c1ty'
s=d['header']['slots'][0]
k=hashlib.scrypt(pw,salt=bytes.fromhex(s['salt']),n=s['n'],r=s['r'],p=s['p'],dklen=32,maxmem=2**30)
mk=AES.new(k,AES.MODE_GCM,nonce=bytes.fromhex(s['key_params']['nonce'])).decrypt_and_verify(
     bytes.fromhex(s['key']),bytes.fromhex(s['key_params']['tag']))
p=d['header']['params']
db=AES.new(mk,AES.MODE_GCM,nonce=bytes.fromhex(p['nonce'])).decrypt_and_verify(
     base64.b64decode(d['db']),bytes.fromhex(p['tag']))
```
The surviving entry has name `6947849385`, issuer `Google`, secret
`VDKKYARP4HAEWP2LTKMQUWK4BHE2LV43`.

`6947849385` is the `phone-num`. It is the only hand entered phone number on the
device (also confirmed in the Gboard learning cache) and is used verbatim, with
no `+` or country code.

### 3c. Frida dump for the KeePass master password, `y0u_byp4ss3d_th3_bl4ckw4ll`

`data/local/tmp/frida-server/com.kunzisoft.keepass.free/dump.7z` is a Frida
memory dump of the password manager. Extract and string search it.
```bash
python3 -m py7zr x dump.7z .   # ~2.9 GB of region dumps
cat dump/* > all.bin
strings -n6 all.bin | grep -i blackwall   # y0u_byp4ss3d_th3_bl4ckw4ll
```
Only the master password is in memory (the entries themselves stay protected),
which fits a dump taken at the unlock moment.

### 3d. Open the KeePass vault for service, username, and password

```python
from pykeepass import PyKeePass
k=PyKeePass('data/media/0/Documents/keepass.kdbx', password='y0u_byp4ss3d_th3_bl4ckw4ll')
# Entry "Microsoft": iwilljournalyou@outlook.com / n3tw4tch_w1ll_c4tch_y0u
```
`cloud-service-password` is `n3tw4tch_w1ll_c4tch_y0u` ("netwatch will catch
you"). The account is Microsoft, and every service name in the traffic is a
Microsoft product, so `cloud-service` is `microsoft`.

### 3e. The shredder for the OTP seed (from a surviving thumbnail)

The journalist securely deleted a QR image with Shreddit, but its thumbnail
survived in Glide's disk cache,
`com.palmtronix.shreddit.v1/cache/image_manager_disk_cache/<hash>.0` (a 96x96
JPEG). Decoding that QR.
```python
import zxingcpp, cv2
cv2.imread('thumb.jpg')  # upscale, then zxingcpp.read_barcodes(...)
# otpauth-migration://offline?data=...
```
The `otpauth-migration` payload (protobuf) holds one entry,
`iwilljournalyou@outlook.com`, issuer Microsoft, SHA1 6 digit 30s, secret
`RZSVSUSPXEO6SBQU6T2LFQTDVNYQNIEI`. This is the cloud account's 2FA seed.

### 3f. The OTP, the code at the time of the event, `097047`

This was the crux. Three realizations, each one correcting a wrong assumption.

1. A seed is not an OTP. `RZSV...` is the secret; base32 decoding it gives 20
   random bytes, not readable text. The `cloud-service-otp` field wants the 6
   digit one time password the seed produces.
2. It cannot be a live rotating code. A static flag is matched against a static
   string, so the code must be frozen at a specific moment, the OTP at the time
   of the event, not "right now."
3. The event is the cloud login captured in the PCAP. PCAPdroid's capture
   (`data/media/0/Download/PCAPdroid/*.pcap`) shows the Microsoft sign in flow
   (`login.live.com`, `account.microsoft.com`) beginning at 13:14:02 UTC. The
   TOTP code for `RZSV...` in that 30 second window is `097047`.
```python
import pyotp
pyotp.TOTP('RZSVSUSPXEO6SBQU6T2LFQTDVNYQNIEI').at(1796130842)  # 13:14:02 UTC -> 097047
```

## 4. Final flag

```
nite{microsoft_6947849385_n3tw4tch_w1ll_c4tch_y0u_097047}
```

| Field | Value | Source |
|---|---|---|
| cloud-service | `microsoft` | KeePass entry title and Outlook account |
| phone-num | `6947849385` | Aegis entry name (no country code) |
| cloud-service-password | `n3tw4tch_w1ll_c4tch_y0u` | KeePass vault via Frida dumped master pw |
| cloud-service-otp | `097047` | TOTP of the shredded QR seed at the PCAP login time (13:14:02) |

## 5. Lessons learned

The phone number is `6947849385`, the one starting with 6, used exactly as
stored. Before that landed we tried the device SIM `+15551234567` (and
`5551234567`) and we tried the 6 number with a country code. Neither was right;
the plain `6947849385` was.

We attempted every service name that appeared in the captured traffic
(`onedrive`, `live`, `sharepoint`, `office`, `office365`) before realizing they
are all Microsoft 365 domains. The single answer that collects them all is
`microsoft`. The authenticator is the same story, a Microsoft product, so the
service stays `microsoft`.

The OTP is the 6 digit code, not the seed, and it is frozen at the event time,
the login window in the PCAP (13:14:02), which gives `097047`. We first tried the
seed itself, then codes at other timestamps (`815075` at Aegis last used,
`055215` the last code generated during the capture, `887431` at the Frida dump)
before settling on the login moment.
