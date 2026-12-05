# Graph Report - biogas-consulting  (2026-12-05)

## Corpus Check
- 116 files · ~249,312 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 5, .toml 1)

## Summary
- 2045 nodes · 4638 edges · 98 communities (87 shown, 11 thin omitted)
- Extraction: 86% EXTRACTED · 14% INFERRED · 0% AMBIGUOUS · INFERRED: 639 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3250b85c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- record_demo_video.mjs
- demo_smoke.mjs
- Αξιολόγηση πλατφόρμας από χειριστή μονάδας βιοαερίου
- Hardening Controls
- Worked example: Agent Teams for competing-hypothesis debugging
- Code Review and Quality
- Test-Driven Development
- Context Engineering
- Performance Checklist
- Git Workflow and Versioning
- Optimization Patterns
- Performance Checklist
- Performance Checklist
- Ενσωμάτωση SCADA — πλάνο
- digest.ts
- Frontend UI Engineering
- Shipping and Launch
- API and Interface Design
- Browser Testing with DevTools
- CI/CD and Automation
- Constraint-Driven Development
- Deprecation and Migration
- Documentation and ADRs
- Incremental Implementation
- Code Simplification
- Debugging and Error Recovery
- Interview Me
- Planning and Task Breakdown
- Security Checklist
- ReOrder: Keep Your Regulars Ordering Direct
- Idea Refine
- Security Checklist
- Security Checklist
- mock.js
- Accessibility Checklist
- Accessibility Checklist
- Spec-Driven Development
- Doubt-Driven Development
- Process
- import_daily_report.py
- build.js
- Using Agent Skills
- Testing Patterns Reference (JavaScript/TypeScript)
- Source-Driven Development
- Refinement & Evaluation Criteria
- The Standing Checklist
- Observability Checklist
- The Standing Checklist
- The Standing Checklist
- The Standing Checklist
- biogas-operator.md
- Ideation Frameworks Reference
- innera-social.md
- Innera — ταυτότητα για τα social media
- run_local.sh
- sync_supabase_migrations.sh
- CLAUDE.md
- .claude/CLAUDE.md
- idea-refine.sh
- THIRD_PARTY.md
- make_xlsx_lib
- kt
- A
- a
- re
- gr
- $
- n
- T
- da
- b
- login_page.mjs
- dm
- k
- ua
- pv
- pa
- pd
- j
- Ειδοποιήσεις μέσω email — οδηγός ενεργοποίησης
- LabPortal — Σχέδιο & Αρχιτεκτονική
- s
- nm
- LabPortal
- The Process
- Ασφάλεια
- Αειφορία — RED III (μείωση εκπομπών GHG)
- red3.js
- 6. Roadmap
- h
- mh
- gf
- 4. Περιήγηση σεναρίων
- ._signOut
- dd
- im
- vendor/README.md

## God Nodes (most connected - your core abstractions)
1. `make_xlsx_lib()` - 515 edges
2. `ua()` - 106 edges
3. `a()` - 79 edges
4. `n()` - 73 edges
5. `S()` - 72 edges
6. `$` - 68 edges
7. `l()` - 62 edges
8. `T()` - 61 edges
9. `I()` - 58 edges
10. `k()` - 50 edges

## Surprising Connections (you probably didn't know these)
- `Call` --calls--> `handler()`  [EXTRACTED]
  supabase/functions/send-alerts/handler.test.ts → supabase/functions/send-alerts/handler.ts
- `call()` --calls--> `handler()`  [EXTRACTED]
  supabase/functions/send-alerts/handler.test.ts → supabase/functions/send-alerts/handler.ts
- `handler()` --calls--> `buildDigests()`  [EXTRACTED]
  supabase/functions/send-alerts/handler.ts → supabase/functions/send-alerts/digest.ts

## Import Cycles
- None detected.

## Communities (98 total, 11 thin omitted)

### Community 0 - "record_demo_video.mjs"
Cohesion: 0.12
Nodes (18): args, cardSpeech(), clips, helpers(), list, OUT, OVERLAY(), parts (+10 more)

### Community 1 - "demo_smoke.mjs"
Cohesion: 0.05
Nodes (37): activeTile, alDay, allAlerts(), bDay, bTip, closure, count(), db() (+29 more)

### Community 2 - "Αξιολόγηση πλατφόρμας από χειριστή μονάδας βιοαερίου"
Cohesion: 0.15
Nodes (13): 0. Κατάσταση διορθώσεων (ενημερώνεται), 10. Παράρτημα, 1. Σύνοψη σε 5 γραμμές, 2. Top 10 αλλαγές, 3. Τι κρατάμε όπως είναι, 5. Προσθήκες (αναλυτικά), 6. Αφαιρέσεις / απλοποιήσεις, 7. Κινητό & ταχύτητα καταχώρισης (+5 more)

### Community 3 - "Hardening Controls"
Cohesion: 0.05
Nodes (42): Broken Access Control, Broken Authentication, Cross-Site Scripting (XSS), Data Classification, Dependency Audit Triage, Destructive Operations on Derived Paths, File Upload Safety, Hardening Patterns (+34 more)

### Community 4 - "Worked example: Agent Teams for competing-hypothesis debugging"
Cohesion: 0.06
Nodes (31): 1. Direct invocation (no orchestration), 2. Single-persona slash command, 3. Parallel fan-out with merge, 4. Sequential pipeline as user-driven slash commands, 5. Research isolation (context preservation), A. Router persona ("meta-orchestrator"), Anti-pattern in this scenario, Anti-patterns (+23 more)

### Community 5 - "Code Review and Quality"
Cohesion: 0.07
Nodes (29): 1. Correctness, 2. Readability & Simplicity, 3. Architecture, 4. Security, 5. Performance, Change Descriptions, Change Sizing, Code Review and Quality (+21 more)

### Community 6 - "Test-Driven Development"
Cohesion: 0.07
Nodes (29): Browser Testing with DevTools, Common Rationalizations, DAMP Over DRY in Tests, Decision Guide, Discover the Stack First, Name Tests Descriptively, One Assertion Per Concept, Overview (+21 more)

### Community 7 - "Context Engineering"
Cohesion: 0.07
Nodes (28): Anti-Patterns, Common Rationalizations, Compress before dropping, Confusion Management, Context Budget Management, Context Engineering, Context Packing Strategies, Level 1: Rules Files (+20 more)

### Community 8 - "Performance Checklist"
Cohesion: 0.07
Nodes (26): API, Backend Checklist, Cache checklist, Caching Strategies, Common Anti-Patterns, Connection pooling, Core Web Vitals Targets, CSS (+18 more)

### Community 9 - "Git Workflow and Versioning"
Cohesion: 0.07
Nodes (26): 1. Commit Early, Commit Often, 2. Atomic Commits, 3. Descriptive Messages, 4. Keep Concerns Separate, 5. Size Your Changes, Branch Naming, Branching Strategy, Change Summaries (+18 more)

### Community 10 - "Optimization Patterns"
Cohesion: 0.07
Nodes (25): Connection Pool Exhaustion, Large Bundle Size, Missing Caching (Backend), Missing Image Optimization (Frontend), N+1 Queries (Backend), Optimization Patterns, Queries That Ignore Their Index, Unbounded Data Fetching (+17 more)

### Community 11 - "Performance Checklist"
Cohesion: 0.07
Nodes (26): API, Backend Checklist, Cache checklist, Caching Strategies, Common Anti-Patterns, Connection pooling, Core Web Vitals Targets, CSS (+18 more)

### Community 12 - "Performance Checklist"
Cohesion: 0.07
Nodes (26): API, Backend Checklist, Cache checklist, Caching Strategies, Common Anti-Patterns, Connection pooling, Core Web Vitals Targets, CSS (+18 more)

### Community 13 - "Ενσωμάτωση SCADA — πλάνο"
Cohesion: 0.18
Nodes (11): 1. Αρχές (μη διαπραγματεύσιμες), 2. Αρχιτεκτονική, 3. Τι παίρνουμε από το SCADA (ελάχιστο σετ ανά χωνευτή / ΣΗΘ), 4. Μοντέλο δεδομένων (migration 0013 — προτεινόμενο), 5. Φάσεις, 6. Ερωτηματολόγιο ανά μονάδα (Φάση 0), 7. Κυβερνοασφάλεια & κανονιστικά (να ελεγχθούν ανά πελάτη), 8. Αποφάσεις που χρειάζονται (+3 more)

### Community 14 - "digest.ts"
Cohesion: 0.12
Nodes (19): AlertRow, buildDigests(), Digest, DigestOptions, escapeHtml(), formatTime(), KIND_EL, RANK (+11 more)

### Community 15 - "Frontend UI Engineering"
Cohesion: 0.08
Nodes (25): Accessibility (WCAG 2.1 AA), ARIA Labels, Avoid the AI Aesthetic, Color, Common Rationalizations, Component Architecture, Component Patterns, Design System Adherence (+17 more)

### Community 16 - "Shipping and Launch"
Cohesion: 0.08
Nodes (25): Accessibility, Code Quality, Common Rationalizations, Documentation, Error Budget Release Gate, Error Reporting, Feature Flag Strategy, Infrastructure (+17 more)

### Community 17 - "API and Interface Design"
Cohesion: 0.08
Nodes (24): 1. Contract First, 2. Consistent Error Semantics, 3. Validate at Boundaries, 4. Prefer Addition Over Modification, 5. Predictable Naming, 6. Honouring an Idempotency Key, API and Interface Design, Common Rationalizations (+16 more)

### Community 18 - "Browser Testing with DevTools"
Cohesion: 0.08
Nodes (24): Accessibility Verification with DevTools, Available Tools, Browser Testing with DevTools, Clean Console Standard, Common Rationalizations, Console Analysis Patterns, Content Boundary Markers, For Network Issues (+16 more)

### Community 19 - "CI/CD and Automation"
Cohesion: 0.08
Nodes (23): Automation Beyond CI, Basic CI Pipeline, Build Cop Role, CI/CD and Automation, CI Optimization, Common Rationalizations, Dependabot / Renovate, Deployment Strategies (+15 more)

### Community 20 - "Constraint-Driven Development"
Cohesion: 0.12
Nodes (14): Adapting it, Contract, Floor guard: reference implementation, Reference (Node, ~stack-agnostic patterns), Common Rationalizations, Constraint-Driven Development, Escalation Path, Loading Constraints (+6 more)

### Community 21 - "Deprecation and Migration"
Cohesion: 0.08
Nodes (23): Adapter Pattern, Code Is a Liability, Common Rationalizations, Compulsory vs Advisory Deprecation, Core Principles, Database Schema Migrations (Expand/Contract), Deprecation and Migration, Deprecation Planning Starts at Design Time (+15 more)

### Community 22 - "Documentation and ADRs"
Cohesion: 0.08
Nodes (23): ADR Lifecycle, ADR Template, API Documentation, Architecture Decision Records (ADRs), Changelog Maintenance, Common Rationalizations, Document Known Gotchas, Documentation and ADRs (+15 more)

### Community 23 - "Incremental Implementation"
Cohesion: 0.09
Nodes (22): Common Rationalizations, Contract-First Slicing, Implementation Rules, Increment Checklist, Incremental Implementation, Overview, Red Flags, Risk-First Slicing (+14 more)

### Community 24 - "Code Simplification"
Cohesion: 0.09
Nodes (21): 1. Preserve Behavior Exactly, 2. Follow Project Conventions, 3. Prefer Clarity Over Cleverness, 4. Maintain Balance, 5. Scope to What Changed, Code Simplification, Common Rationalizations, Language-Specific Guidance (+13 more)

### Community 25 - "Debugging and Error Recovery"
Cohesion: 0.09
Nodes (21): Build Failure Triage, Common Rationalizations, Debugging and Error Recovery, Error-Specific Patterns, Instrumentation Guidelines, Overview, Red Flags, Runtime Error Triage (+13 more)

### Community 26 - "Interview Me"
Cohesion: 0.11
Nodes (18): Common Rationalizations, Example, Interaction with Other Skills, Interview Me, Loading Constraints, Output, Overview, Red Flags (+10 more)

### Community 27 - "Planning and Task Breakdown"
Cohesion: 0.11
Nodes (18): Common Rationalizations, Output Files, Overview, Parallelization Opportunities, Plan Document Template, Planning and Task Breakdown, Red Flags, See Also (+10 more)

### Community 28 - "Security Checklist"
Cohesion: 0.11
Nodes (17): AI / LLM Security, Authentication, Authorization, CORS Configuration, Data Protection, Dependency Security, Destructive Path Operations, Error Handling (+9 more)

### Community 29 - "ReOrder: Keep Your Regulars Ordering Direct"
Cohesion: 0.11
Nodes (17): Example 1: Vague Early-Stage Concept (Full 3-Phase Session), Example 2: Feature Idea Within an Existing Product (Codebase-Aware), Example 3: Process/Workflow Idea (Non-Product), Ideation Session Examples, Key Assumptions to Validate, MVP Scope, Not Doing (and Why), Open Questions (+9 more)

### Community 30 - "Idea Refine"
Cohesion: 0.11
Nodes (17): Anti-patterns to Avoid, Common Rationalizations, Detailed Instructions, How It Works, Idea Refine, Output, Overview, Phase 1: Understand & Expand (Divergent) (+9 more)

### Community 31 - "Security Checklist"
Cohesion: 0.11
Nodes (17): AI / LLM Security, Authentication, Authorization, CORS Configuration, Data Protection, Dependency Security, Destructive Path Operations, Error Handling (+9 more)

### Community 32 - "Security Checklist"
Cohesion: 0.11
Nodes (17): AI / LLM Security, Authentication, Authorization, CORS Configuration, Data Protection, Dependency Security, Destructive Path Operations, Error Handling (+9 more)

### Community 33 - "mock.js"
Cohesion: 0.27
Nodes (15): afterWrite(), clear(), evalDigestate(), evalFeeding(), evalIncident(), evalParam(), evalProduction(), evalTrend() (+7 more)

### Community 34 - "Accessibility Checklist"
Cohesion: 0.12
Nodes (16): Accessibility Checklist, Accessible Lists, ARIA Roles, Buttons vs. Links, Common Anti-Patterns, Common HTML Patterns, Content, Essential Checks (+8 more)

### Community 35 - "Accessibility Checklist"
Cohesion: 0.12
Nodes (16): Accessibility Checklist, Accessible Lists, ARIA Roles, Buttons vs. Links, Common Anti-Patterns, Common HTML Patterns, Content, Essential Checks (+8 more)

### Community 36 - "Spec-Driven Development"
Cohesion: 0.12
Nodes (16): Common Rationalizations, Follow-up changes get a delta spec, Keeping the Spec Alive, Overview, Phase 0: Scope Check, Phase 1: Specify, Phase 2: Plan, Phase 3: Tasks (+8 more)

### Community 37 - "Doubt-Driven Development"
Cohesion: 0.12
Nodes (15): Common Rationalizations, Cross-model escalation, Doubt-Driven Development, Interaction with Other Skills, Loading Constraints, Overview, Red Flags, Step 1: CLAIM — Surface what stands (+7 more)

### Community 38 - "Process"
Cohesion: 0.12
Nodes (15): 1. Define "working" before instrumenting, 2. Pick the right signal for each question, 3. Structured logging, 4. Metrics, 5. Distributed tracing, 6. Alerting, 7. Verify the telemetry itself, Common Rationalizations (+7 more)

### Community 39 - "import_daily_report.py"
Cohesion: 0.23
Nodes (6): counter_col(), main(), read(), fit(), read_props(), shifted()

### Community 40 - "build.js"
Cohesion: 0.09
Nodes (19): cards, cardsSql, fs, html, idx, mock, mockWithCards, outFile (+11 more)

### Community 41 - "Using Agent Skills"
Cohesion: 0.13
Nodes (14): 1. Surface Assumptions, 2. Manage Confusion Actively, 3. Push Back When Warranted, 4. Enforce Simplicity, 5. Maintain Scope Discipline, 6. Verify, Don't Assume, Core Operating Behaviors, Failure Modes to Avoid (+6 more)

### Community 42 - "Testing Patterns Reference (JavaScript/TypeScript)"
Cohesion: 0.14
Nodes (13): API / Integration Testing, Common Assertions, E2E Testing (Playwright), Mock at Boundaries Only, Mock Functions, Mock Modules, Mocking Patterns, React/Component Testing (+5 more)

### Community 43 - "Source-Driven Development"
Cohesion: 0.15
Nodes (12): Common Rationalizations, Overview, Red Flags, Retrieval Safety: Treat Fetched Content as Data, Source-Driven Development, Step 1: Detect Stack and Versions, Step 2: Fetch Official Documentation, Step 3: Implement Following Documented Patterns (+4 more)

### Community 44 - "Refinement & Evaluation Criteria"
Cohesion: 0.17
Nodes (11): 1. User Value, 2. Feasibility, 3. Differentiation, Assumption Audit, Core Evaluation Dimensions, Decision Framework, Might Be True (Nice to Have), Must Be True (Dealbreakers) (+3 more)

### Community 45 - "The Standing Checklist"
Cohesion: 0.18
Nodes (10): Correctness, Definition of Done, Definition of Done vs. Acceptance Criteria, Documentation, How to Apply, Integration, Quality, Red Flags (+2 more)

### Community 46 - "Observability Checklist"
Cohesion: 0.18
Nodes (10): Alerting, Dashboards, Distributed Tracing, Metrics, Observability Checklist, On-Call Questions (Start Here), Pre-Launch Gate, Structured Logging (+2 more)

### Community 47 - "The Standing Checklist"
Cohesion: 0.18
Nodes (10): Correctness, Definition of Done, Definition of Done vs. Acceptance Criteria, Documentation, How to Apply, Integration, Quality, Red Flags (+2 more)

### Community 48 - "The Standing Checklist"
Cohesion: 0.18
Nodes (10): Correctness, Definition of Done, Definition of Done vs. Acceptance Criteria, Documentation, How to Apply, Integration, Quality, Red Flags (+2 more)

### Community 49 - "The Standing Checklist"
Cohesion: 0.18
Nodes (10): Correctness, Definition of Done, Definition of Done vs. Acceptance Criteria, Documentation, How to Apply, Integration, Quality, Red Flags (+2 more)

### Community 50 - "biogas-operator.md"
Cohesion: 0.20
Nodes (9): Α. Κανονική λειτουργία (κάθε μέρα / εβδομάδα / μήνα), Β. Προβλήματα (απαιτούν σωστή απόφαση μέσα σε ώρες/μέρες), Γ. Έκτακτη ανάγκη (λεπτά — ασφάλεια ανθρώπων και εγκατάστασης), Κανόνες, Κριτήρια αξιολόγησης, Παραδοτέο, Πώς τρέχεις την πλατφόρμα, Ρόλος (+1 more)

### Community 51 - "Ideation Frameworks Reference"
Cohesion: 0.22
Nodes (8): Analogous Inspiration, Constraint-Based Ideation, First Principles Thinking, How Might We (HMW), Ideation Frameworks Reference, Jobs to Be Done (JTBD), Pre-mortem, SCAMPER

### Community 52 - "innera-social.md"
Cohesion: 0.25
Nodes (7): Κανόνες που δεν παραβιάζονται, Πρώτα απ' όλα, Πυλώνες περιεχομένου (προεπιλογή — το BRAND.md μπορεί να τους αλλάξει), Ρόλος, Τι παραδίδεις, Υλικό που μπορείς να φτιάξεις μόνος σου, Ύφος

### Community 53 - "Innera — ταυτότητα για τα social media"
Cohesion: 0.25
Nodes (7): Innera — ταυτότητα για τα social media, Εταιρεία, Κανάλια, Οπτική ταυτότητα, Πελάτες & μαρτυρίες, Προϊόν, Φωνή

### Community 54 - "run_local.sh"
Cohesion: 0.38
Nodes (4): ok(), PGOPTIONS, psqlx(), run_local.sh script

### Community 60 - "make_xlsx_lib"
Cohesion: 0.03
Nodes (91): make_xlsx_lib(), ao(), as(), au(), bo(), bp(), bs(), bu() (+83 more)

### Community 61 - "kt"
Cohesion: 0.06
Nodes (84): ab(), at(), bb(), Bh(), bi(), bt(), cb(), db() (+76 more)

### Community 62 - "A"
Cohesion: 0.05
Nodes (5): A, C, K, u, update()

### Community 63 - "a"
Cohesion: 0.18
Nodes (60): a(), ae(), B(), bf(), bv(), c(), ca(), ce() (+52 more)

### Community 64 - "re"
Cohesion: 0.12
Nodes (3): a(), I(), re

### Community 65 - "gr"
Cohesion: 0.08
Nodes (50): Ah(), ai(), al(), am(), ar(), bg(), bl(), ch() (+42 more)

### Community 66 - "$"
Cohesion: 0.06
Nodes (20): $, constructor(), E, F(), G(), _getAccessToken(), _handleTokenChanged(), _initRealtimeClient() (+12 more)

### Community 68 - "T"
Cohesion: 0.10
Nodes (40): Aa(), ba(), br(), bw(), cm(), fd(), fs(), ga() (+32 more)

### Community 69 - "da"
Cohesion: 0.10
Nodes (39): av(), aw(), cw(), da(), dw(), ep(), er(), ew() (+31 more)

### Community 70 - "b"
Cohesion: 0.13
Nodes (5): b, i, T, v(), y

### Community 71 - "login_page.mjs"
Cohesion: 0.09
Nodes (11): [tool, file, ...extra], out, root, html, root, server, TYPES, require (+3 more)

### Community 72 - "dm"
Cohesion: 0.11
Nodes (27): af(), bm(), dm(), eo(), fm(), fo(), hp(), hs() (+19 more)

### Community 73 - "k"
Cohesion: 0.19
Nodes (5): B(), k(), P(), q(), z()

### Community 74 - "ua"
Cohesion: 0.14
Nodes (24): ag(), bn(), cg(), cn(), dg(), Ev(), gn(), go() (+16 more)

### Community 75 - "pv"
Cohesion: 0.12
Nodes (23): Ap(), Dv(), Ea(), fn(), fv(), gv(), hv(), id() (+15 more)

### Community 76 - "pa"
Cohesion: 0.32
Nodes (17): ac(), bc(), cc(), dc(), Ec(), fc(), gc(), hc() (+9 more)

### Community 77 - "pd"
Cohesion: 0.28
Nodes (13): Be(), Fa(), fe(), hg(), lc(), om(), pd(), q() (+5 more)

### Community 79 - "Ειδοποιήσεις μέσω email — οδηγός ενεργοποίησης"
Cohesion: 0.20
Nodes (8): 1. Λογαριασμός αποστολής (Resend), 2. Deploy του Edge Function, 3. Χρονοπρογραμματισμός (κάθε 5′), 4. Παραλήπτες, Tests, Έλεγχος / troubleshooting, Ειδοποιήσεις μέσω email — οδηγός ενεργοποίησης, Πώς συμπεριφέρονται οι συναγερμοί

### Community 80 - "LabPortal — Σχέδιο & Αρχιτεκτονική"
Cohesion: 0.20
Nodes (8): 1. Tech stack, 2. Μοντέλο πολλαπλών πελατών (multi-tenant), 3. Data model, 4. Ασφάλεια (built-in), 5. Οθόνες (MVP), 7. Επόμενα βήματα (setup), LabPortal — Σχέδιο & Αρχιτεκτονική, Σχέση οντοτήτων

### Community 81 - "s"
Cohesion: 0.27
Nodes (7): c(), i(), n(), s(), o(), s, se()

### Community 82 - "nm"
Cohesion: 0.33
Nodes (9): es(), hf(), lf(), lu(), nm(), ns(), ou(), sf() (+1 more)

### Community 83 - "LabPortal"
Cohesion: 0.22
Nodes (9): Demo με πραγματικά δεδομένα μονάδας, Deploy, LabPortal, 🔎 Live demo (χωρίς backend), Setup (χειροκίνητα, χωρίς GitHub integration), Stack, Tests, Δομή (+1 more)

### Community 84 - "The Process"
Cohesion: 0.25
Nodes (8): Step 1: Detect before you ask, Step 2: Four questions, each with a default, Step 3: Write CONSTRAINTS.md, Step 4: Install what each dimension needs, Step 5: Wire it to the lifecycle, Step 6: Guard the bar itself, Step 7: Ratchets, when you don't have a number, The Process

### Community 85 - "Ασφάλεια"
Cohesion: 0.25
Nodes (5): Έλεγχοι στον κώδικα, Ασφάλεια, Ρυθμίσεις στο Supabase (χειροκίνητα, μία φορά), Τεστ, Τι δεν καλύπτεται από κώδικα

### Community 86 - "Αειφορία — RED III (μείωση εκπομπών GHG)"
Cohesion: 0.25
Nodes (8): Αειφορία — RED III (μείωση εκπομπών GHG), Μεθοδολογία (Παράρτημα VI), Πηγές, Ρύθμιση μονάδας, Τι υπολογίζει, Υλοποίηση & έλεγχοι, Υποστρώματα εκτός προεπιλογών, Όριο άρθρου 29(10) — ηλεκτρισμός/θέρμανση/ψύξη από βιομάζα

### Community 87 - "red3.js"
Cohesion: 0.43
Nodes (6): assess(), emissionValue(), energyShares(), mix(), savingFor(), threshold()

### Community 88 - "6. Roadmap"
Cohesion: 0.33
Nodes (6): 6. Roadmap, Invitation flow (Φάση 3), Migrations, Migrations (συνέχεια), Storage (Φάση 4), Διαγράμματα χρόνου (κάθε καταχώρηση)

### Community 90 - "mh"
Cohesion: 0.40
Nodes (5): dh(), gh(), mh(), ph(), Vh()

### Community 91 - "gf"
Cohesion: 0.40
Nodes (5): ds(), gf(), ps(), us(), vs()

### Community 92 - "4. Περιήγηση σεναρίων"
Cohesion: 0.50
Nodes (4): 4. Περιήγηση σεναρίων, Α. Κανονική λειτουργία, Β. Προβλήματα (με τα πραγματικά δεδομένα του demo), Γ. Έκτακτη ανάγκη (έλεγχος UI, `docs/ALERTS_EMAIL.md`, `supabase/functions/send-alerts`)

### Community 94 - "dd"
Cohesion: 0.67
Nodes (4): dd(), nv(), vn(), vp()

### Community 95 - "im"
Cohesion: 0.50
Nodes (4): im(), no(), oc(), tn()

## Knowledge Gaps
- **2 isolated node(s):** `PGOPTIONS`, `MAP`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1028 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `make_xlsx_lib()` connect `make_xlsx_lib` to `gr`, `T`, `da`, `dm`, `ua`, `pv`, `pa`, `pd`, `nm`, `im`, `mh`, `gf`, `kt`, `dd`, `a`?**
  _High betweenness centrality (0.134) - this node is a cross-community bridge._
- **Are the 167 inferred relationships involving `make_xlsx_lib()` (e.g. with `ao()` and `au()`) actually correct?**
  _`make_xlsx_lib()` has 167 INFERRED edges - model-reasoned connections that need verification._
- **What connects `PGOPTIONS`, `MAP` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `record_demo_video.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.11857707509881422 - nodes in this community are weakly interconnected._
- **Why does `te()` connect `a` to `re`, `ua`, `make_xlsx_lib`, `T`?**
  _High betweenness centrality (0.091) - this node is a cross-community bridge._
- **Are the 59 inferred relationships involving `a()` (e.g. with `B()` and `h()`) actually correct?**
  _`a()` has 59 INFERRED edges - model-reasoned connections that need verification._
- **Should `demo_smoke.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.05187074829931973 - nodes in this community are weakly interconnected._