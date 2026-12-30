# School ERP — chalu karne ka tareeka

Ek simple school app: students, parents, staff, attendance, marks, fees, library, transport, notices, aur WhatsApp se entry. 13 bhashayein. Ek hi app mein **kai school** aur har school ke **kai session** (saal). Phone, tablet aur computer, sab par.

Pehle page par **school chuno** (drop-down), phir **username ya email** aur password se sign in. Sign in ke baad upar **📅 saal** dabao: purane saal sirf dekhne ke liye khulte hain.

App do tarike se chalta hai:

| Mode | Data kahan rehta hai | Kab use karein |
|---|---|---|
| **Browser mode** (default) | Sirf usi phone/computer ke browser mein | Dekhne aur seekhne ke liye |
| **Database mode** | Online Supabase database mein, sab devices par ek jaisa | Asli school ke liye |

`js/config.js` khaali hai to browser mode. Usme 2 values daalte hi database mode. Neeche ke steps database mode ke liye hain.

## Phone ya computer par app ki tarah lagana

Page ke neeche **📲 Install app** dabao. iPhone par Safari ka **Share** button → **Add to Home Screen**. Internet kamzor ho tab bhi app khul jaata hai; database wala data dekhne/badalne ke liye internet chahiye.

---

## Step 1. GitHub par daalo (website live)

1. [github.com](https://github.com) par account banao, phir **New repository**. Naam jaise `school-erp`, **Public** rakho, **Create repository**.
2. **uploading an existing file** (ya **Add file → Upload files**) dabao.
3. Zip ko computer par extract karo. Folder ke **andar ki saari cheezein** (index.html, css, js, ...) drag karke page par chhodo. Phir **Commit changes**.
4. Repo ki **Settings → Pages** kholo. Source: **Deploy from a branch**, Branch: **main**, folder **/ (root)**, **Save**.
5. 10 minute tak ruko. Website ka pata hoga: `https://TUMHARA-USERNAME.github.io/school-erp/`

Abhi ye browser mode mein chalegi. Agla step database ka hai.

## Step 2. Database banao (Supabase)

1. [supabase.com](https://supabase.com) par account banao, **New project**. Database password kahin likh lo. Region mein Mumbai (South Asia) chuno.
2. Left mein **SQL Editor → New query**. File `supabase/schema.sql` ka **poora** text paste karo, **Run**. "Success" aana chahiye. (Dobara chalane se kuch kharab nahi hota.) Agar database pehle se is app ke purane version se bana hai, to uski jagah `supabase/migrate-multischool.sql` chalao.
3. **Authentication → Sign In / Providers → Email**: **Confirm email** ko **band** karo. Kyun: Supabase ka default email sirf tumhari Supabase team ko mail bhejta hai aur bahut kam bhejta hai ([detail](https://supabase.com/docs/guides/auth/auth-smtp)). Naye log fir bhi "waiting" mein rahenge jab tak school approve na kare.
4. **Authentication → URL Configuration**: **Site URL** mein apni website ka pata daalo, aur **Redirect URLs** mein bhi wahi jodo.
5. Project mein **Connect** button dabao aur **Project URL** (`https://xxxx.supabase.co`) aur **Publishable key** (`sb_publishable_...`) copy karo. Saari keys **Settings → API Keys** mein bhi milti hain ([detail](https://supabase.com/docs/guides/getting-started/api-keys)).
6. GitHub par `js/config.js` kholo, pencil (edit) dabao, dono values daalo, **Commit changes**:

```js
window.CONFIG = {
  SUPABASE_URL: 'https://xxxx.supabase.co',
  SUPABASE_KEY: 'sb_publishable_xxxxxxxx'
};
```

> ⚠️ **Secret key (`sb_secret_...` ya `service_role`) kabhi bhi GitHub ya config.js mein mat daalo.** Usse koi bhi sara data padh aur mita sakta hai. Galti ho jaye to turant hatao aur Supabase mein nayi key banao.

## Step 3. Pehla owner (super admin)

1. Website kholo (2-3 minute baad, ek baar refresh), **Sign up** karo apne email se.
2. Supabase → **SQL Editor** mein ye chalao (apna email likho):

```sql
update public.profiles set role = 'super_admin', status = 'active'
where email = 'tumhara@email.com';
```

3. Website par **Sign in** karo.

## Step 3b. Login banane wala function

Iske bina **User access** aur sample school kaam nahi karte.

Supabase → **Edge Functions → Deploy a new function → Via Editor**. Naam **`office`** hi rakho. File `supabase/functions/office/index.ts` ka poora text paste karo, **Deploy**. Phir us function mein **JWT verification band** karo (function khud check karta hai ki maangne wala super admin ya school admin hai).

## Step 4. School ka data

**Do mein se ek hi rasta chuno.**

- **Naye sire se:** home par **Aage ke kaam → Easy school setup** dabao. Ek-ek aasaan sawaal: school ka naam, classes, sections, subjects, fees, teachers, bachche.
- **Phone wala data laana ho:** pehle phone wali app mein **All work → System → Backup → Download backup** dabao. Computer par database wali app mein wahi **Backup → Restore from backup** karo. **Easy school setup pehle mat chalana**, restore sirf khaali database mein hota hai.

Restore logins ko chhod deta hai: har insaan ko database mode mein ek baar Sign up karna hota hai.

**3 sample school (dekhne ke liye):** Super Admin se sign in karo, home par **Set up sample schools** dabao. Unke logins usi waqt ek baar dikhte hain, copy ya print kar lo. Tumhare apne school ko ye nahi chhedta.

## Step 5. Baaki logon ko jodna

**Sabse aasaan:** school admin ya owner **All work → People → Logins** kholo.

- **New login:** role chuno, record se naam chuno. Username aur password ban jaate hain (email ki zaroorat nahi).
- **Logins for a class:** poori class (chaaho to parents bhi) ke login ek saath, print parchi ke saath.
- Koi password bhool jaaye to **Logins** mein uska naam kholo aur **🔑 New password** dabao. Purana password turant band ho jaata hai.

Password sirf banate waqt dikhte hain; app unhe kahin se dobara nahi padh sakta. Galat password 3 baar daalne par wo naam 5 minute ke liye lock ho jaata hai.

**Email wale log** khud bhi **Sign up** kar sakte hain. Wo "waiting" mein rehte hain jab tak tum **Logins** mein role, record aur **Status: Active** na chuno.

Parent ko sirf apne bachche aur student ko sirf apna data dikhta hai. Teacher, office staff aur admin ko apne role ke hisaab se. Ye niyam database ke andar lage hain, sirf screen par nahi.

## Ek se zyada school

Owner: **All work → Masters → Schools → Add school**, naam likho, phir wahi aasaan setup. Upar school ke naam par tap karke ek school se doosre mein jao. Har school ka data alag rehta hai; ek school ka admin doosre school ka kuch nahi dekh sakta. Naya school pehle page ki list mein apne aap aa jaata hai.

Har school ka ek **school code** hota hai (Schools page par dikhta hai). Email se Sign up karne wale ye code daalte hain, ya unhe school ka link bhejo: `https://TUMHARA-USERNAME.github.io/school-erp/?school=CODE`.

---

## Step 6. WhatsApp (optional, website chalne ke baad)

Log WhatsApp par message bhej kar entry kar sakte hain: `help`, `fees 101`, `absent 101 102`, `pay 101 500 upi`, `add student Riya, 1A, Sunil, 9876543210`, `disable student 101`. Hindi bhi: `मदद`, `फीस 101`, `गैरहाज़िर 101`.

**Meta mein** ([official guide](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started/)):

1. [developers.facebook.com](https://developers.facebook.com) → app banao → **WhatsApp** product jodo (Meta Business account chahiye).
2. **WhatsApp → API Setup** se **Phone number ID** aur **access token** lo. Testing mein **Manage phone number list** mein apna number jodo (test number sirf 5 numbers ko message kar sakta hai). Ye token thode samay ka hota hai; asli use ke liye Business settings mein **System user** ka permanent token banao.
3. **App settings → Basic** se **App secret** lo.

**Supabase mein** ([guide](https://supabase.com/docs/guides/functions/quickstart-dashboard)):

4. **Edge Functions → Deploy a new function → Via Editor**. Naam **`whatsapp`** hi rakho. File `supabase/functions/whatsapp/index.ts` ka poora text paste karo, **Deploy**.
5. Us function ki details mein **JWT verification band** karo (Meta Supabase ka login token nahi bhejta; hamara function khud Meta ka signature check karta hai).
6. **Edge Functions → Secrets** mein ye jodo:

| Naam | Kya daalna hai |
|---|---|
| `WA_VERIFY_TOKEN` | koi bhi lamba shabd jo tum khud socho |
| `WA_APP_SECRET` | Meta ka App secret |
| `WA_TOKEN` | Meta ka access token |
| `WA_PHONE_ID` | Phone number ID |
| `WA_LANG` | (optional) jawab ki bhasha, jaise `hi` |

**Wapas Meta mein:**

7. **WhatsApp → Configuration**: Callback URL `https://xxxx.supabase.co/functions/v1/whatsapp`, Verify token = wahi `WA_VERIFY_TOKEN`, **Verify and save**. Phir webhook fields mein **messages** ko subscribe karo.
8. Apne number se `help` bhejo.

**Kaun message kar sakta hai:** sirf wo jinka app mein **active login** hai aur login mein wahi **10 digit mobile** hai jisse message aaya. Jo kaam app mein nahi kar sakte, wo WhatsApp se bhi nahi. Payment aur delete se pehle app "haan / yes" poochti hai.

---

## Kharcha

| Cheez | Free kitna |
|---|---|
| GitHub Pages | Public repo ke liye free ([docs](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)) |
| Supabase | Free plan: 500 MB database. **1 hafta koi use na kare to project pause** ho jaata hai; dashboard se dobara chalu karo ([pricing](https://supabase.com/pricing)) |
| WhatsApp | Aane wale message free. 1 October 2026 se jawab wale message har number par mahine ke 1,000 tak free, uske baad paid (payment method chahiye) ([detail](https://distk.in/blog/whatsapp-service-message-pricing-october-2026.html)). India ka rate Meta ke pricing page par dekh lo. |

## Suraksha ke niyam

- Har hafte **Backup** lo. Backup file mein private data hota hai: **GitHub par kabhi upload mat karna.**
- Aadhaar ke sirf **aakhri 4 ank** rakhe jaate hain. Aadhaar ki photocopy mat rakhna.
- Bachchon ka data jama karne se pehle parents ko batao ki kya aur kyun rakh rahe ho (DPDP kanoon).
- Jiska kaam khatam, uska login **Disable** karo.

## Dikkat aaye to

| Dikkat | Kya karein |
|---|---|
| "Invalid API key" | `config.js` mein URL aur publishable key dobara check karo |
| Sign up ke baad sign in nahi hota | Owner ke liye Step 3 wali SQL line chalao; baaki logon ko **Logins** mein approve karo |
| "New login" mein error | Step 3b wala `office` function deploy hai? JWT verification band hai? |
| "Forgot password" ka email nahi aata | Supabase mein apna SMTP (jaise Brevo, Resend) lagana padega |
| WhatsApp jawab nahi deta | Edge Function ke **Logs** dekho; JWT switch band hai? mobile number login wala hi hai? |
| Website purani dikh rahi | 10 minute ruko, phir hard refresh |

## Badlav karne wale ke liye

Shabd `i18n/*.tsv` mein hain (har line: key | 13 bhashayein). Fields aur roles `js/schema.js` mein. Badalne ke baad:

```bash
node tools/build.mjs
```

Isse `js/i18n-data.js`, `supabase/schema.sql` aur dono functions (`whatsapp`, `office`) dobara ban jaate hain. Schema badla ho to `schema.sql` phir chalao (naya column purani table mein apne aap nahi judta; uske liye `alter table` likhna hoga) aur function phir deploy karo.

**Translations** machine se likhe gaye hain. Bade paimane par use se pehle har bhasha kisi jaankar se ek baar padhwa lo.
