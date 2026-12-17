# ADR 0023 — Sanitization pass: the owner's apps in D:\server may be edited

- **Status:** accepted (2026-12-17).
- **Context:** the hard rule (CLAUDE.md, [01-project-overview.md](../01-project-overview.md)) says Nexus
  Traffic never edits the apps in `D:\server`; [ADR 0003](0003-ebo-sales-reference-integration.md) made
  `EBO_SALES` the one exception. On 2026-12-17 the owner started a "sanitization" of the Libas apps: read the
  production errors from the Nexus Traffic database, rank the apps, then fix them phase by phase. The owner gave
  full access to `D:\server` for this ("i give you full access", "baaki error resolve karna pade to karo") and
  took two folders out of scope ("fast fashion wala cancel kro, reporting main wala bhi").
- **Decision:**
  1. For the sanitization pass, these folders may be edited: `stockapp`, `EBO_SALES`, `EBO_STOCK_AUDIT`,
     `finance-tool`, `agreementvault`, `ClickPOST`, `Finance_recon`, `Logistics_STA_AWB_Tracker`.
  2. `fast-fashion-analysis-master` and `Libas_Reporting-main` (the portal) stay read-only.
  3. **No authentication or authorisation work.** The owner's business rule: the Nexus portal / gateway decides who
     gets in, and every app trusts whoever the portal lets in. Findings about header-based identity, published
     ports or missing role checks are not acted on.
  4. **Secrets in git:** remove them from history **without** changing them (owner's choice). History rewrites and
     force pushes are done only after the owner has run the server checks the rewrite depends on, because a
     server checkout that still holds the old history must be re-synced.
  5. **Slow queries:** the 30-second limits become 60 seconds, and the apps show a friendly, non-blocking message
     ("this query takes time — we'll show the data as soon as it is fetched; meanwhile browse other pages")
     instead of a bare 500. A database statement timeout is answered as `504 QUERY_TIMEOUT`, a busy pool as
     `503 DB_BUSY`, and both codes are sent to Nexus Traffic.
  6. Changes in other apps are left **uncommitted** for the owner to review and push (several apps deploy on push).
  7. Fixes to the Nexus reference snippets/SDKs go into this repo first and are then copied verbatim into the apps
     that vendor them (same rule as ADR 0003, decision 2).
- **Consequences:**
  - A future session must not "fix" these edits as a rule violation. The exception covers the sanitization pass
    only; new feature work in another team's app still needs the owner's word and, if lasting, a new ADR.
  - The audit behind this pass (2026-12-17) found the Express snippet files server errors under the wrong route
    template, a false Aadhaar detection on UUIDs, and snippets that send HTTP methods outside the contract; those
    are fixed here before the apps are touched.
- **Amendments (same day, owner's later words):**
  - Decision 5: the database limit is **55 s** in stockapp, EBO_SALES and the STA tracker (and ClickPOST's lookup
    budget), not 60 s. The gateway config (`D:\Projects\nginx\conf.d\default.conf` on the server) sets no timeout
    for `/virtual-stock`, `/ebo-sales`, `/ebo-audit` or `/logistic-ops`, so nginx's 60 s default applies there (the
    Nexus data agrees: `/ebo-audit` uploads cut at 60.0–62.2 s). The app answers its own `504 QUERY_TIMEOUT` just
    before that. `/sta-tracker` and `/ai-agreement/api` allow 120 s, `/finance-gst-tracker` and `/finance-reco/api`
    800 s. The copy still says "up to a minute".
  - Decision 6: the owner then said "agar sab thik hai, build ho raha, to push kar do main pe" — so each app whose
    typecheck, tests and build pass is committed (our fixes only, never the owner's own uncommitted edits) and
    pushed to `main`; apps with a runner deploy themselves, the rest the owner deploys by hand.
  - Decision 4: the server app-folder check could not be run; the history rewrite is pushed with the same commit
    (one force push per repo, `--force-with-lease` on the old tip). A server checkout then needs
    `git fetch` + `git reset --hard origin/main` once; an untracked `.env` is not touched by that.
