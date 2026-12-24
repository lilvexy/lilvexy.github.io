---
title: Stored XSS och broken access control
lang: sv
section: web-security
summary: Stored XSS and a missing permission check in a user portal.
files: https://github.com/lilvexy/Utmaningar/tree/main/Workshop2-XSS%20Attack
---

## Förutsättningar

Credulous Web Devs utvecklar en webbapplikation med två roller: `user` och `superadmin`. Alla nya användare får `user`\-rollen. Endpointen `/api/edit-my-user-info` tillåter uppdatering av användaruppgifter. Backend validerar inte input eller behörighet fullt ut.

Vi kunde registrera egna användare och logga in som superadmin enligt uppdragsgivaren.

---

## Attack 1 – Stored XSS

**Vad gjorde vi?**

1. Skapade en användare med följande användarnamn:  
    \<img src="x" onerror="location.href='https://www.expressen.se'"\>

2. Loggade in som superadmin. Payloaden exekverades direkt, sidan omdirigerades till Expressen.

* Detta bekräftar att stored XSS fungerar: skadlig JavaScript-kod lagras i databasen och körs varje gång sidan laddas.  
* Superadmin drabbades utan egen interaktion.

**Sårbarheten**

* Input renderas som HTML i frontend utan sanering.  
* Backend saknar validering/sanering och leder till att JavaScript exekveras direkt.

**Förbättringsförslag.**

All användarinmatning saneras innan den renderas i frontend, vilket blockerar lagrad XSS och förhindrar att skadlig JavaScript körs.

Exempelkod på kodändring i `special-rest-routes.js`:

![Screenshot 1, Stored XSS och broken access control](/assets/img/xss-scripting-privledge-esc/01.png)

**I OWASP Top 10** hamnar den i kategori A05:2025 **– Injection (XSS)**.  
I detta fall handlar det om Cross-Site Scripting (XSS) där användarinput inte saneras innan den skrivs ut i HTML. En angripare kan därför injicera JavaScript-kod som körs i andra användares webbläsare.

**Riskbedömning**
* Likelihood: Hög – alla användare kan registrera sig.

* Impact: Hög – påverkar superadmin och andra användare.

Risknivå: Kritisk.  

---

## Attack 2 – Broken Access Control / Privilege Escalation

**Vad gjorde vi?  Vi** använde endpoint `/api/edit-my-user-info`, i webbläsarens Console skickar vi en PUT request:

![Screenshot 2, Stored XSS och broken access control](/assets/img/xss-scripting-privledge-esc/02.png)

  
Vi slår F5 för att ladda om sidan, bilden bekräftar att vanliga användare kan höja sin role till superadmin, Detta är möjligt för att de saknas backend-validering.

![Screenshot 3, Stored XSS och broken access control](/assets/img/xss-scripting-privledge-esc/03.png)

**Sårbarheten** som upptäcktes är att backend inte kontrollerar att en användare får ändra `userRole`.

**Förbättringsförslag**

Vanliga PUT/PATCH på `/api/edit-my-user-info`  fungerar fortfarande, men `userRole` ignoreras eller blockeras. Ändringen förhindrar vanliga användare från att eskalera roller.

![Screenshot 4, Stored XSS och broken access control](/assets/img/xss-scripting-privledge-esc/04.png)

**I OWASP Top 10** (2025) hamnar den i kategori A01:2025 **– Broken Access Control**.

**Riskbedömning**

* Likelihood: Medelhög, för att attackern måste känna till endpointen.

* Impact: Hög, Då det är möjligt att få full kontroll över systemet.

Risknivå: Kritisk.  

---

## Försvar och säkerhetsprinciper

* **Fail-safe defaults:** Ogiltig input stoppas genom sanering och inga privilegier ändras.

* **Separation of duties:** Superadmin-behörighet styrs strikt via backend och vanliga users får ingen åtkomst.

* **Defense in depth:** Kombination av input validering, output encoding och strikt access control ger flera lager av skydd.
