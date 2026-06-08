# Quickstart: Verifying "Add Year Field to Product Catalog"

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

This is the hands-on validation script for confirming the feature works end-to-end once implemented and deployed to the `ebikes` scratch org. Each step maps back to an acceptance scenario or functional requirement in `spec.md`.

## Prerequisites

- Scratch org `ebikes` is created, the app is deployed (`sf project deploy start`), permission sets assigned, and sample data imported (Phase 1 setup — already complete)
- This feature's metadata changes have been deployed: `Year__c` field + validation rule, updated `Product__c` page layout, updated `ebikes` permission set, updated `ProductController`/`TestProductController`, updated `productCard`/`productFilter` LWC bundles
- Existing `Product__c` records have been backfilled with `Year__c` values spanning at least 2–3 distinct years (so filtering is demonstrable) — see Step 6 below if not yet done
- You are logged into the org as a user assigned the `ebikes` permission set (`sf org open --target-org ebikes`)

## Step 1 — Confirm the field, layout, and permissions deployed (FR-007, FR-008)

1. In Setup, go to Object Manager → Product → Fields & Relationships → confirm `Year__c` ("Year") exists, type Number(4,0)
2. Open Object Manager → Product → Validation Rules → confirm `Year_In_Valid_Range` is Active
3. Open Object Manager → Product → Page Layouts → `Product Layout` → confirm "Year" appears in the same section as Category/Level/Material
4. Open Setup → Permission Sets → `ebikes` → Object Settings → Product → confirm "Year" shows Read and Edit checked

**Expected**: All four checks pass — confirms US3 Acceptance Scenario 1 (field visible on layout) is satisfiable and FR-008 (permission grants) is in place.

## Step 2 — Edit a record's Year and confirm it persists (US3 Acceptance Scenario 2)

1. Open the EBikes Lightning app → Products tab → open any product record
2. Click into the "Year" field on the layout, enter a valid 4-digit year (e.g., `2024`), save
3. Refresh the page — confirm the value persisted
4. Try entering an out-of-range value (e.g., `1899` or `2099`) — confirm the validation rule blocks save with the message "Year must be between 2015 and 2035."

**Expected**: Valid years save and persist via the standard record-edit experience (LDS-backed — no custom code in the write path); out-of-range years are rejected — confirms FR-001 and FR-007/US3-Scenario-2.

## Step 3 — Confirm the year displays on product cards (US1, FR-002, FR-003)

1. Navigate to the Product Explorer (internal Lightning app or the E-Bikes Experience Cloud site)
2. Visually scan the product cards/tiles:
    - Products **with** a `Year__c` value show the year clearly on the card (US1 Scenario 1 / SC-001)
    - Products **without** a `Year__c` value (not yet backfilled) render cleanly — no "null", "0", "undefined", or broken layout (US1 Scenario 2 / FR-003)

**Expected**: Year is visibly present where populated, gracefully absent where not.

## Step 4 — Filter the catalog by year (US2, FR-004, FR-005, FR-006, SC-002, SC-003)

1. Open the product filter panel in the Product Explorer
2. Locate the new Year filter control; select a specific year known to match at least one backfilled product
3. Confirm the catalog list updates to show only products with that year (US2 Scenario 1)
4. With the year filter still applied, also apply a second filter (e.g., Category = "Mountain"); confirm results satisfy **both** criteria simultaneously — i.e., AND logic, not OR (US2 Scenario 2 / FR-005)
5. Clear the year filter only; confirm results return to reflecting just the remaining active filter(s) — not an unfiltered full list if other filters remain active (US2 Scenario 3 / FR-006)
6. Select a year for which zero products exist (e.g., a valid-but-unused year like 2016, assuming no backfilled record uses it); confirm a clear "no matching products" state renders — consistent with how other zero-match filter combinations behave today (FR-009, Edge Case "zero filter results")

**Expected**: All five interactions behave as specified; combined with Step 1–3, this satisfies SC-002 ("3 or fewer interactions to narrow by year") and SC-003 ("100% accurate filtering, no false positives/negatives").

## Step 5 — Confirm existing/unpopulated records don't break the experience (Edge Case, SC-005)

1. If any `Product__c` records remain with `Year__c` unpopulated (e.g., backfill was partial by design to test this), confirm:
    - They still appear in the unfiltered catalog view, with cards rendering gracefully (re-confirms Step 3's null-handling check at scale)
    - They are correctly **excluded** when a specific-year filter is active (a null year should never match an `=`/`IN` year predicate) — and this exclusion does not produce an error or break pagination

**Expected**: No errors, no broken UI — null years behave as "doesn't match any specific-year filter" without surfacing as a bug.

## Step 6 — (If not already done) Perform the data backfill

1. Export existing products: `sf data export tree --query "SELECT Id, Name, Product_Family__c, Year__c FROM Product__c" --output-dir data/year-backfill --target-org ebikes`
2. Edit the generated JSON/CSV to populate `Year__c` with plausible values across at least 2–3 distinct years (so Step 4's filter test is meaningful)
3. Re-import: `sf data import tree --plan data/year-backfill/Product__c-plan.json --target-org ebikes` (or `sf data upsert bulk --sobject Product__c --file <csv> --external-id Id --target-org ebikes`)
4. Re-run Steps 3–5 to confirm the now-populated catalog displays/filters correctly

## Step 7 — Run automated checks before sign-off

1. Apex: `sf apex run test --target-org ebikes --class-names TestProductController --result-format human` — confirm all tests pass, including the new year-filter coverage
2. Jest: `npm run test:unit` — confirm `productCard` and `productFilter` test suites pass, including new year-related assertions
3. Run `/lwc-reviewer` (or the equivalent dev-framework review skill) against the modified `productCard`/`productFilter` bundles before committing

## Sign-off Checklist

- [ ] Step 1 — field/layout/permissions deployed and visible
- [ ] Step 2 — Year is editable, persists, and is range-validated
- [ ] Step 3 — Year displays on cards (populated and unpopulated cases)
- [ ] Step 4 — filtering works, combines with AND logic, clears correctly, handles zero-results
- [ ] Step 5 — unpopulated records behave gracefully throughout
- [ ] Step 6 — backfill completed (multi-year spread present in org)
- [ ] Step 7 — Apex tests, Jest tests, and `/lwc-reviewer` all pass clean

Once all boxes are checked, the feature is ready to commit to a feature branch (Task #8 / spec.md Success Criteria fully demonstrated).
