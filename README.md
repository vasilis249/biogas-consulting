# LabPortal

Πολυ-πελατειακή (multi-tenant) πλατφόρμα εργαστηριακών αναλύσεων για αγροδιατροφή:
δείγματα, μετρήσεις (pH / EC / NPK…), μονάδες, reports με Excel export, αρχεία ανά
δείγμα, οικονομικά, ρόλοι & προσκλήσεις χρηστών, 2FA και audit log.

> Πρωτότυπο προϊόν. Σχεδιασμένο από γενικές έννοιες του χώρου — δεν αντιγράφει
> κώδικα, UI ή branding τρίτων.

## 🔎 Live demo (χωρίς backend)
Το [`demo/index.html`](demo/index.html) τρέχει ολόκληρη την εφαρμογή με **mock
δεδομένα** (in-memory) — χωρίς Supabase. Ιδανικό για γρήγορη περιήγηση. Μπαίνει
αυτόματα σαν platform admin· οι αλλαγές δεν αποθηκεύονται (reset στο refresh).
Ανέβασέ το σε Netlify/Vercel/Cloudflare Pages ή GitHub Pages για online link
(π.χ. `…/demo/`).

## Stack
- **Frontend:** ένα `index.html` + vanilla JS (ESM), χωρίς build.
- **Backend:** [Supabase](https://supabase.com) — PostgreSQL + Auth + Storage + Row-Level Security.
- **Libs:** `@supabase/supabase-js`, `xlsx` (SheetJS) — στο `lib/vendor/`, όχι από CDN (επαληθευμένα με το npm, SRI).

Η απομόνωση των πελατών επιβάλλεται στη **βάση** (RLS), όχι στο frontend. Ασφάλεια, έλεγχοι και
ρυθμίσεις Supabase: [`docs/SECURITY.md`](docs/SECURITY.md).

## Δομή
```
index.html                      # όλη η εφαρμογή
lib/red3.js                     # RED III υπολογιστής GHG (καθαρό module, χωρίς DOM)
lib/vendor/                     # supabase-js, xlsx (αντίγραφα του npm, βλ. README εκεί)
tools/security_headers.js       # CSP + SRI στο index.html — τρέξε μετά από κάθε αλλαγή του
db/schema.sql                   # schema + RLS (Φάσεις 1–4, εκτός Storage)
db/seed.sql                     # default παράμετροι
db/migrations/0003_phase3.sql   # invitations + audit triggers
db/migrations/0004_phase4_storage.sql  # Storage bucket + policies (Supabase-only)
db/migrations/0010_production_integrity_roles.sql  # 1 εγγραφή παραγωγής/χωνευτή/ημέρα, όρια, admin-only ρυθμίσεις
db/migrations/0011_trends_daily_readings.sql      # συναγερμοί τάσης, ημερήσια θερμοκρασία, προγρ. στάση ΣΗΘ, σημειώσεις τροφοδοσίας
db/migrations/0012_shift_incidents_maintenance.sql # βάρδια, συμβάντα, επαφές & κάρτες έκτακτης ανάγκης, συντήρηση ΣΗΘ
db/migrations/0013_unit_chp_efficiency.sql       # η_el ΣΗΘ ανά μονάδα (αντί για σταθερό 40%)
db/migrations/0014_unit_digesters.sql            # λίστα χωνευτών ανά μονάδα (εικόνα 3D, συνολικός όγκος)
db/migrations/0015_account_guard.sql             # ο χρήστης μένει στον πελάτη του· πρόσκληση μόνο με επιβεβαιωμένο email
db/migrations/0016_hardening.sql                 # 2FA επιβάλλεται από τη βάση, τίποτα για anon, αρχείο ενεργειών, όρια συνημμένων
docs/DESIGN.md                  # αρχιτεκτονική, data model, roadmap
```

## Deploy
- **Repo:** `vasilis249/biogas-consulting`.
- **Frontend:** GitHub Pages από το `main` (root) — εφαρμογή στο
  `https://vasilis249.github.io/biogas-consulting/`, demo στο `…/demo/`.
- **Βάση:** Supabase GitHub integration (Project Settings → Integrations → GitHub, working
  directory `.`, production branch `main`, «Deploy to production»). Σε κάθε push στο `main`
  εφαρμόζει όσα αρχεία του `supabase/migrations/` δεν έχουν τρέξει και κάνει deploy τη function
  `send-alerts`. Τα αρχεία αυτά **παράγονται** από το `db/` — μην τα επεξεργάζεσαι με το χέρι:
  ```bash
  tools/sync_supabase_migrations.sh      # μετά από κάθε νέο db/migrations/00NN_*.sql
  ```
  Το `tests/sql/run_local.sh` αποτυγχάνει αν δεν είναι συγχρονισμένα. Το cron των email
  (`0008`) τρέχει χειροκίνητα, αφού μπουν τα secrets — βλ. `docs/ALERTS_EMAIL.md`.

## Setup (χειροκίνητα, χωρίς GitHub integration)
1. Supabase project → `Project URL` + `anon key`.
2. SQL editor: τρέξε `db/schema.sql`, μετά `db/seed.sql`, μετά `db/migrations/0004_phase4_storage.sql`.
   Υπάρχουσα εγκατάσταση: τρέξε μόνο τις νέες migrations με τη σειρά (π.χ. `db/migrations/0010_production_integrity_roles.sql`) — είναι idempotent.
3. Signup τον εαυτό σου· `update public.profiles set is_platform_admin = true where email = '…';`
4. Στο `index.html` βάλε `HARDCODED_URL` / `HARDCODED_KEY` (publishable key), τρέξε `node tools/security_headers.js`, login.

Αναλυτικά: [`docs/DESIGN.md`](docs/DESIGN.md).

## Κατάσταση
- ✅ Φάση 1 — Auth, Dashboard, Δείγματα/Αναλύσεις, Μαζική καταχώρηση
- ✅ Φάση 2 — Reports + Excel/CSV, διαχείριση Μονάδων & Παραμέτρων
- ✅ Φάση 3 — Χρήστες & προσκλήσεις, 2FA (TOTP), Audit log
- ✅ Φάση 4 — Αρχεία ανά δείγμα (Storage), Οικονομικά, Branding, EL/EN
- ✅ Φάση 5 — forgot-password / email-OTP login, presence, Backup, Μηνιαία αναφορά
- ✅ Φάση 6 — BioGas edition: biogas παράμετροι, μονάδες/χωνευτές, Παραγωγή + KPIs
- ✅ Φάση 7 — Υποστρώματα, Τροφοδοσία (OLR/HRT), Χώνευμα (ΖΕΝ), Ειδοποιήσεις + email
- ✅ Φάση 8 — Ισοζύγιο μάζας & ενέργειας (κλείσιμο, Van Kleeck VSR, η_el/η_th)
- ✅ Φάση 9 — Αειφορία RED III: μείωση GHG (Παράρτημα VI) έναντι ορίου άρθρου 29(10) — βλ. [`docs/RED3.md`](docs/RED3.md)
- ✅ Φάση 10 — Διορθώσεις P1 από την αξιολόγηση χειριστή (παραγωγή, σιτηρέσιο, χώνευμα, ρόλοι, ημερομηνίες) — βλ. [`docs/OPERATOR_REVIEW.md`](docs/OPERATOR_REVIEW.md) §0
- ✅ Φάση 11 — Αρχική «Σήμερα» ανά χωνευτή, διαγράμματα & συναγερμοί τάσης, σχεδιασμός που ξέρει την κατάσταση του χωνευτή
- ✅ Φάση 12 — Βάρδια & εκκρεμότητες, συμβάντα (αναφορά PDF), 🆘 έκτακτα (τηλέφωνα, κάρτες ενεργειών), συντήρηση ΣΗΘ ανά ώρες
- ✅ Φάση 13 — Κινητό (κάρτες, ≥ 44 px), μενού σε ομάδες «Βάρδια / Ανάλυση / Διαχείριση», μηνιαία αναφορά λειτουργίας
- ✅ Διαγράμματα χρόνου σε κάθε καταχώρηση — τροφοδοσία, παραγωγή, αναλύσεις, χώνευμα, συναγερμοί, βάρδια, συμβάντα, συντήρηση (πάντα ανά ημέρα· 30 ημ. / 90 ημ. / 12 μήνες / Όλα — όλες οι χρονιές — με οριζόντια κύλιση, tooltip, πληκτρολόγιο, πίνακας)· πάτημα σε ημέρα (τροφοδοσία, παραγωγή, αναλύσεις, χώνευμα, συναγερμοί) ή σε κουκκίδα/μπάρα (βάρδια, εκκρεμότητα, συμβάν, συντήρηση) → παράθυρο με όλα τα στοιχεία, αλλαγή & διαγραφή επί τόπου
- ✅ Πρόβλεψη παραγωγής ανά ημέρα (παράθυρο τροφοδοσίας, σχεδιασμός σιτηρεσίου): πρόσφατη παραγωγή × αλλαγή του μέσου 30 ημερών της τροφοδοσίας, όριο της μηχανής, εύρος από τα σφάλματα του τελευταίου μήνα
- ✅ Επεξεργασία & διαγραφή σε κάθε καταχώρηση — τροφοδοσία, παραγωγή, δείγματα & αναλύσεις, χώνευμα, βάρδια, εκκρεμότητες (και ξανά-άνοιγμα), συμβάντα, ιστορικό συντήρησης, κάρτες έκτακτης ανάγκης, συναγερμοί (σχόλιο· διαγραφή από διαχειριστή)· τα ✎ / ✕ μένουν πάντα ορατά στη δεξιά άκρη του πίνακα· κάθε αλλαγή στο Αρχείο ενεργειών

## Tests
```bash
tests/sql/run_local.sh                               # schema, RLS, alarm engine (PostgreSQL ≥ 15)
```
```bash
node --experimental-strip-types --test tests/digest.test.mjs   # alert e-mail digest
```
```bash
node --test tests/red3.test.mjs                      # RED III calculator vs official Annex VI tables
```
```bash
deno test --allow-env supabase/functions/send-alerts/handler.test.ts   # ή: npx -y deno@2 test …
```
```bash
node --test tests/security.test.mjs                  # CSP, SRI, χωρίς inline handlers / μυστικά κλειδιά
```
```bash
node tests/e2e/login_page.mjs                        # η πραγματική σελίδα: CSP, frame, όνομα χρήστη
```
```bash
node demo/build.js && node tests/e2e/demo_smoke.mjs  # UI end-to-end (needs: npm i -D playwright)
```
```bash
node --test tests/demo_real_data.test.mjs            # demo built from a plant's daily report (fake fixture)
```

### Demo με πραγματικά δεδομένα μονάδας
Το ημερήσιο report μιας μονάδας (Excel, ένα φύλλο ανά μήνα) μετατρέπεται σε JSON και φορτώνεται
στο demo αντί για τα συνθετικά δεδομένα. Τα παράγωγα μεγέθη (VS, OLR, αναμενόμενο CH₄, απόδοση,
KPIs, RED III) υπολογίζονται από τους τύπους της εφαρμογής. **Το αποτέλεσμα περιέχει ιδιωτικά
δεδομένα:** γράφεται στο `demo/private/` (git-ignored) ή όπου ορίσει το `DEMO_OUT`.
```bash
python3 -I tools/import_daily_report.py REPORT.xlsx /κάπου/εκτός/repo/plant.json --name "Επωνυμία" \
  --digesters 3000,3000,2000 --eta-el 0.40 --substrates ΙΔΙΟΤΗΤΕΣ.xlsx
```
```bash
DEMO_DATA=/κάπου/εκτός/repo/plant.json node demo/build.js
```
