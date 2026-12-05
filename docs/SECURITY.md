# Ασφάλεια

Τι προστατεύει την πλατφόρμα, πώς ελέγχεται και τι ρυθμίζεται χειροκίνητα στο Supabase.
Η απομόνωση των πελατών επιβάλλεται **στη βάση** (Row-Level Security), όχι στην οθόνη: ό,τι κι αν
στείλει κάποιος απευθείας στο API, βλέπει μόνο τα δεδομένα του πελάτη του.

## Έλεγχοι στον κώδικα

| Απειλή | Μέτρο | Πού |
|---|---|---|
| Χρήστης βλέπει / γράφει άλλον πελάτη | RLS σε **κάθε** πίνακα, views με `security_invoker`, συναρτήσεις που ελέγχουν πελάτη, φάκελος ανά πελάτη στο Storage | `db/schema.sql`, `0004` |
| Χρήστης αλλάζει μόνος του πελάτη / ρόλο / γίνεται platform admin | trigger `profiles_guard` | `0015` |
| Κάποιος παίρνει πρόσκληση άλλου με εγγραφή στο email του | η πρόσκληση ισχύει μόνο με **επιβεβαιωμένο** email | `0015` |
| Κλεμμένος κωδικός λογαριασμού με 2FA | η βάση δεν δίνει δεδομένα / δικαιώματα χωρίς συνεδρία **aal2** — δεν αρκεί ο κωδικός | `0016` |
| Ανώνυμες κλήσεις στο API | ο ρόλος `anon` δεν έχει κανένα δικαίωμα σε πίνακα, sequence ή συνάρτηση | `0016` |
| Πλαστές γραμμές στο Αρχείο ενεργειών | γράφουν μόνο οι triggers της βάσης | `0016` |
| Search-path hijacking σε συναρτήσεις | `search_path` σταθερό σε όλες | `0016` |
| Κακόβουλα συνημμένα (HTML / SVG με script) | bucket: μόνο PDF, φωτογραφίες, Excel/CSV, Word, κείμενο · ≤ 25 MB · έλεγχος και στην εφαρμογή | `0016`, `index.html` |
| XSS (κείμενο χρήστη που εκτελείται) | ό,τι γράφει χρήστης περνά από `esc()` / `textContent` · **CSP**: τρέχουν μόνο τα scripts της σελίδας (hash) — όχι injected `<script>`, `onclick=`, `eval` | `index.html`, `tools/security_headers.js` |
| Αλλοιωμένη βιβλιοθήκη από CDN | καμία βιβλιοθήκη από τρίτο server: `lib/vendor/` (επαληθευμένα με το npm) + **SRI** | `lib/vendor/README.md` |
| Clickjacking (η σελίδα μέσα σε ξένο frame) | η σελίδα μένει κρυφή και «σπάει» το frame | `index.html` |
| Διαρροή URL / tokens σε τρίτους | `referrer: no-referrer` · καμία γραμματοσειρά / analytics τρίτων | `index.html` |
| Η εφαρμογή στρέφεται σε ψεύτικο server | δεν υπάρχει οθόνη ρυθμίσεων· το project είναι ενσωματωμένο | `index.html` |
| Μυστικό κλειδί στον browser | μόνο το publishable key· τεστ που αποτυγχάνει αν μπει `sb_secret_` / `service_role` | `tests/security.test.mjs` |
| Edge function `send-alerts` | μυστικό ≥ 32 χαρακτήρες, σύγκριση σταθερού χρόνου, μόνο POST, HTML email με escape | `supabase/functions/send-alerts/` |

Μετά από κάθε αλλαγή στο `index.html`: `node tools/security_headers.js` (ξαναϋπολογίζει CSP / SRI —
αλλιώς ο browser **δεν** εκτελεί το νέο script και το `tests/security.test.mjs` αποτυγχάνει).

## Τεστ

```bash
bash tests/sql/run_local.sh                       # RLS, απομόνωση, 0015 / 0016
```
```bash
node --test tests/security.test.mjs               # CSP, SRI, inline handlers, κλειδιά
```
```bash
node tests/e2e/login_page.mjs                     # πραγματική σελίδα: CSP χωρίς παραβιάσεις, frame, username
```
```bash
node demo/build.js && node tests/e2e/demo_smoke.mjs   # injected script δεν τρέχει, όλη η εφαρμογή
```

## Ρυθμίσεις στο Supabase (χειροκίνητα, μία φορά)

Ο κώδικας δεν μπορεί να τις αλλάξει· γίνονται από το dashboard του project.

1. **2FA στον λογαριασμό του διαχειριστή πλατφόρμας** (ο δικός σου βλέπει όλους τους πελάτες):
   εφαρμογή → Ασφάλεια → «Ενεργοποίηση 2FA». Μετά το `0016`, χωρίς τον 6ψήφιο κωδικό η βάση δεν δίνει τίποτα.
2. **Authentication → Sign In / Providers → Email**
   - *Confirm email*: **ενεργό**.
   - *Allow new users to sign up*: κλειστό αν τους λογαριασμούς τους φτιάχνεις μόνο εσύ· ανοιχτό μόνο αν θέλεις
     οι πελάτες να προσκαλούν δικούς τους χρήστες (με το `0015` ένας άγνωστος που γράφεται δεν βλέπει τίποτα).
   - *Secure email change*: ενεργό.
3. **Authentication → Policies / Password**: ελάχιστο μήκος **12**, πεζά + κεφαλαία + ψηφία·
   *Leaked password protection* (έλεγχος σε λίστες διαρροών) αν το πακέτο το επιτρέπει.
4. **Authentication → Rate Limits**: άφησε τα προεπιλεγμένα ή χαμήλωσε τα sign-in / OTP.
5. **Authentication → URL Configuration**: *Site URL* = η διεύθυνση της πλατφόρμας· στα *Redirect URLs*
   **μόνο** αυτή (όχι `*`, όχι localhost).
6. **Authentication → Sessions** (αν υπάρχει στο πακέτο): λήξη συνεδρίας λόγω αδράνειας, π.χ. 12 ώρες.
7. **Project Settings → API Keys**: το *secret / service_role* δεν μπαίνει ποτέ σε browser, email ή chat· αν
   εκτέθηκε ποτέ, **Roll**.
8. **Database → Settings**: *Enforce SSL* ενεργό. **Database → Backups**: έλεγξε ότι γίνονται (PITR αν γίνεται).
9. **Advisors → Security Advisor**: να μη δείχνει σφάλματα (τρέξε το μετά από κάθε migration).
10. **Storage → attachments**: *Public* = **όχι**.
11. **Λογαριασμοί Supabase / GitHub**: 2FA και στους δύο· στο GitHub branch protection στο `main`.

## Τι δεν καλύπτεται από κώδικα
- Ένας χρήστης με σωστά στοιχεία κάνει ό,τι επιτρέπει ο ρόλος του: δώσε **viewer** όπου αρκεί.
- Ασφάλεια των συσκευών (κινητά / PC χειριστών): κλείδωμα οθόνης, ενημερώσεις.
- Το repo είναι δημόσιο: ο κώδικας και το publishable key φαίνονται (είναι σχεδιασμένα να είναι δημόσια)·
  **ποτέ** δεδομένα πελατών — αυτά μένουν στο `demo/private/` (git-ignored).
