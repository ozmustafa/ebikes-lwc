---
description: 'Task list template for feature implementation'
---

# Tasks: Add Year Field to Product Catalog

**Input**: Design documents from `/specs/001-add-year-field/`

**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/ ✅, quickstart.md ✅

**Tests**: This feature's spec implies acceptance via Apex unit tests (`TestProductController`) and Jest tests (`productCard`/`productFilter`) — both already exist as conventions in this codebase (see `apex.md`/`lwc.md`), so test tasks ARE included per-story, following the existing test patterns (extend, don't replace).

**Organization**: Tasks are grouped by user story (US1/US2/US3, matching spec.md priorities P1/P2/P3) so each can be implemented, deployed, and demoed independently — exactly as the spec's "Independent Test" sections describe.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1/US2/US3), or `SETUP`/`FOUND`/`POLISH` for cross-cutting phases
- File paths are relative to the repo root (`/Users/mustafa_oz/Documents/Claude Outputs/ebikes-lwc/`)

## Path Conventions

Single Salesforce DX project — all paths are under `force-app/main/default/` (metadata, Apex, LWC) or `data/` (sample data), per `plan.md` → Project Structure → Source Code.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the field-level metadata that every other phase depends on.

- [ ] T001 [SETUP] Create custom field metadata `force-app/main/default/objects/Product__c/fields/Year__c.field-meta.xml` — Number, length 4, scale 0, label "Year", description and help text per `data-model.md` (not required, no default value)
- [ ] T002 [SETUP] Create validation rule metadata `force-app/main/default/objects/Product__c/validationRules/Year_In_Valid_Range.validationRule-meta.xml` — formula `OR(Year__c < 2015, Year__c > 2035)`, error message "Year must be between 2015 and 2035.", error location = field (`Year__c`), active = true (per `research.md` Decision 2)
- [ ] T003 [SETUP] Deploy the new field + validation rule to the `ebikes` scratch org: `sf project deploy start --source-dir force-app/main/default/objects/Product__c --target-org ebikes` and confirm `Status: Succeeded`

**Checkpoint**: `Year__c` exists on `Product__c` in the org, range-validated, ready for layout/permissions/UI work.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Wiring that every user story's "real, end-to-end" demo depends on — without this, US1/US2 can be coded but not meaningfully shown working with real data.

**⚠️ CRITICAL**: T004–T005 (permission grant + SOQL projection) block all three stories' independent-test demos in the org; T006 blocks US1/US2's _visual/filtering_ demos specifically (without data, cards show nothing and filters return everything-or-nothing).

- [ ] T004 [FOUND] Add `Year__c` `fieldPermissions` entry (`editable=true readable=true`) to `force-app/main/default/permissionsets/ebikes.permissionset-meta.xml`, matching the existing per-field grant pattern documented in `security.md` (alphabetical/grouped placement consistent with neighboring `Product__c` field entries)
- [ ] T005 [FOUND] Add `Year__c` to the static SOQL `SELECT` field list in `ProductController.getProducts` (`force-app/main/default/classes/ProductController.cls`) so every queried `Product__c` record carries its year to the client — required before US1 can render anything real
- [ ] T006 [FOUND] Perform the one-time data backfill for existing `Product__c` records (per `research.md` Decision 5 / `data-model.md` "Data Backfill Shape" / `quickstart.md` Step 6): export via `sf data export tree --query "SELECT Id, Name, Product_Family__c, Year__c FROM Product__c" --output-dir data/year-backfill --target-org ebikes`, hand-edit `Year__c` values across ≥2–3 distinct years, re-import via `sf data import tree --plan data/year-backfill/Product__c-plan.json --target-org ebikes`
- [ ] T007 [FOUND] Deploy the permission set + Apex change: `sf project deploy start --source-dir force-app/main/default/permissionsets/ebikes.permissionset-meta.xml --source-dir force-app/main/default/classes/ProductController.cls --target-org ebikes` and confirm success; re-run `sf org assign permset -n ebikes --target-org ebikes` if the permset was already assigned (idempotent) to ensure the new FLS grant applies to the test user

**Checkpoint**: Org now has `Year__c` populated on real records, queryable end-to-end, with internal users able to read/edit it. US1 and US2 can now be demoed against real data the moment their UI lands.

---

## Phase 3: User Story 1 — Browse and identify products by model year (Priority: P1) 🎯 MVP

**Goal**: Display each product's model year on its catalog card, gracefully handling missing values (FR-002, FR-003, SC-001).

**Independent Test**: Open the Product Explorer; observe each card shows its year (when populated) and renders cleanly (when not) — per spec.md "Independent Test" for US1, and `quickstart.md` Step 3.

### Tests for User Story 1

- [ ] T008 [P] [US1] Add/extend Jest assertions in `force-app/main/default/lwc/productCard/__tests__/productCard.test.js`: (a) a fixture product WITH `Year__c` renders the year text on the card, (b) a fixture product WITHOUT `Year__c` (use/extend an "empty data" style fixture per existing `similarProductsWithoutData.json` convention) renders without showing "null"/"undefined"/"0" or breaking. **Write these first; confirm they fail** (component doesn't yet expose/render year).

### Implementation for User Story 1

- [ ] T009 [US1] In `force-app/main/default/lwc/productCard/productCard.js`, import the field reference constant (e.g., `import YEAR_FIELD from '@salesforce/schema/Product__c.Year__c'` or read `this.product.Year__c` directly per how the component already receives its `@api product` record — follow whichever existing pattern `productCard.js` uses for other displayed fields like `MSRP__c`/`Category__c`) and expose a getter that returns the year value or `undefined`/`null` when absent (presentational component — no `@wire`/Apex/LDS additions, per `lwc.md` container/presentational split)
- [ ] T010 [US1] In `force-app/main/default/lwc/productCard/productCard.html`, render the year inline alongside existing secondary spec details (placement per spec Assumption "Display placement" / `data-model.md`), using a conditional template directive (`lwc:if`/`template if:true`) so the year segment is fully omitted — not blank/zero — when absent (FR-003)
- [ ] T011 [US1] Run `npm run test:unit -- productCard` and confirm T008's tests now pass

**Checkpoint**: User Story 1 is fully functional and independently demoable — open the Product Explorer (already populated by Phase 2's backfill) and visually confirm years appear/are gracefully absent on cards. **This alone is a shippable MVP increment.**

---

## Phase 4: User Story 2 — Filter the product catalog by model year (Priority: P2)

**Goal**: Let sales reps filter the catalog by model year, combined with existing filters via AND logic, clearable, with correct zero-result handling (FR-004, FR-005, FR-006, FR-009, SC-002, SC-003).

**Independent Test**: Open the filter panel, select year(s), confirm results narrow correctly and combine with other active filters — per spec.md US2 "Independent Test" and `quickstart.md` Step 4. (Builds on US1 being visible so reps can _confirm_ filtered results show the right years — but is implementable/testable even if US1 weren't done, since the controller-level filtering is independently verifiable via Apex tests.)

### Tests for User Story 2

- [ ] T012 [P] [US2] Add `getProducts_filtersByYear_works` to `force-app/main/default/classes/TestProductController.cls` per the **Test Contract** in `contracts/product-controller-filters.md`: extend `@testSetup` data to span ≥2 distinct `Year__c` values, then assert (a) filtering by one year returns only matching records, (b) `years = null`/empty returns the unfiltered set (regression/back-compat), (c) combining `years` with `categories` returns the AND-intersection, not the union. Use `Assert.areEqual`, not `System.assertEquals`. **Write first; confirm it fails** (no `years` property exists yet).
- [ ] T013 [P] [US2] Add/extend Jest assertions in `force-app/main/default/lwc/productFilter/__tests__/productFilter.test.js`: selecting a year in the new filter control causes `productFilter` to `publish` a `ProductsFiltered` message whose payload includes `years: [<selected>]`; clearing the year selection republishes with `years: []`/omitted (per `data-model.md` "ProductsFiltered LMS payload" contract). **Write first; confirm it fails.**

### Implementation for User Story 2

- [ ] T014 [US2] In `force-app/main/default/classes/ProductController.cls`, add `@AuraEnabled public Decimal[] years { get; set; }` to the `Filters` inner class, and append `criteria.add('Year__c IN :years')` (guarded by `filters.years != null && !filters.years.isEmpty()`) to the existing dynamic WHERE-clause builder in `getProducts` — exactly mirroring the `categories`/`materials`/`levels` pattern; do NOT alter the `WITH USER_MODE` clause or bind-variable discipline (see Contract "SOQL Contract" — non-negotiable)
- [ ] T015 [US2] Run `sf apex run test --target-org ebikes --class-names TestProductController --result-format human` and confirm T012's new test (and all existing tests) pass
- [ ] T016 [US2] In `force-app/main/default/lwc/productFilter/productFilter.js`, add a year filter control matching the existing category/level/material control pattern (per `research.md` Decision 3 — `lightning-combobox` single-select or checkbox-group multi-select, populated from a generated 2015–2035 range matching the validation rule's bounds), and include the selected value(s) as `years` (array) in the object published via `publish(this.messageContext, PRODUCTS_FILTERED_MESSAGE, {...})`
- [ ] T017 [US2] In `force-app/main/default/lwc/productFilter/productFilter.html`, add the markup for the new year filter control, positioned alongside the existing category/level/material controls for UI consistency
- [ ] T018 [US2] Run `npm run test:unit -- productFilter` and confirm T013's tests now pass
- [ ] T019 [US2] Manually verify FR-009 ("no matching products" state): in the deployed org, select a valid-but-unused year (e.g., one outside the backfilled spread) and confirm the catalog shows the same empty/zero-results state (`placeholder`/`errorPanel`) that other zero-match filter combinations already produce — no new empty-state component should be needed; if one IS needed, that indicates `productTileList`'s existing empty-state handling doesn't generalize and must be extended (flag for review)

**Checkpoint**: User Stories 1 AND 2 both work independently and together — reps can see years on cards AND narrow the catalog by year, with AND-combination, clearing, and zero-results all behaving correctly (`quickstart.md` Step 4 fully passes).

---

## Phase 5: User Story 3 — Maintain accurate model-year data on product records (Priority: P3)

**Goal**: Make `Year__c` a properly managed record field — visible on the page layout, governed by the `ebikes` permission set — so admins/ops can maintain it through normal record workflows (FR-007, FR-008, SC-004).

**Independent Test**: Open a product record, confirm the year field appears on the layout in a logical position and can be viewed/edited per the user's permission level — per spec.md US3 "Independent Test" and `quickstart.md` Steps 1–2. (Note: T002–T004/T007 already deployed the validation rule and permission grant as Setup/Foundational prerequisites — those are _infrastructure_ this story's user-facing layout placement now completes and makes externally verifiable.)

### Tests for User Story 3

- [ ] T020 [US3] No new automated test framework applies to page-layout placement (Salesforce layouts aren't unit-testable via Apex/Jest); instead, this story's verification is the manual `quickstart.md` Steps 1–2 walkthrough (field/layout/permission visibility + edit-and-persist + validation-rule rejection). Record the walkthrough outcome in the PR description / commit notes per Task #8 of the overall plan.

### Implementation for User Story 3

- [ ] T021 [US3] Retrieve the current layout metadata if not already present locally: `sf project retrieve start --metadata Layout:Product__c-Product\ Layout --target-org ebikes` (skip if `force-app/main/default/objects/Product__c/layouts/Product__c-Product Layout.layout-meta.xml` is already up to date in the local source)
- [ ] T022 [US3] Edit `force-app/main/default/objects/Product__c/layouts/Product__c-Product Layout.layout-meta.xml` to add a `<layoutItems>` entry for `Year__c` inside the existing field section/grouping that contains `Category__c`/`Level__c`/`Material__c` (per `data-model.md` "Modified Artifact: Product**c Page Layout" — adjacent to `Category**c`, same logical grouping, no new sections)
- [ ] T023 [US3] Deploy the layout change: `sf project deploy start --source-dir force-app/main/default/objects/Product__c/layouts --target-org ebikes` and confirm `Status: Succeeded`
- [ ] T024 [US3] Walk through `quickstart.md` Steps 1–2 in the browser: confirm field/layout/permission visibility (Step 1), confirm a valid year saves & persists and an out-of-range year is rejected by `Year_In_Valid_Range` with the expected message (Step 2)

**Checkpoint**: All three user stories are independently functional — `quickstart.md` Steps 1–5 all pass. The feature is feature-complete pending final polish/verification.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final whole-feature verification, review, and sign-off — spans all three stories.

- [ ] T025 [POLISH] Run the full `quickstart.md` sign-off checklist end-to-end (Steps 1–7) in the browser against the deployed `ebikes` org; capture screenshots/notes of card display, filter behavior (incl. AND-combination and zero-results), and record edit/validation
- [ ] T026 [POLISH] [P] Run `sf apex run test --target-org ebikes --class-names TestProductController --result-format human` (full class) and `npm run test:unit` (full Jest suite) — confirm all pass, not just the new assertions (regression safety)
- [ ] T027 [POLISH] Run `/lwc-reviewer` (or the dev-framework's equivalent LWC review skill) against the modified `productCard` and `productFilter` bundles; address any findings before proceeding
- [ ] T028 [POLISH] Re-confirm guest-user behavior is unchanged: open the E-Bikes Experience Cloud Product Explorer as a guest and confirm the catalog still loads/filters correctly (guest FLS on `Year__c` is intentionally NOT granted per `plan.md` Constraints — guests simply won't see the year value/filter, which must not produce errors)
- [ ] T029 [POLISH] Create feature branch and commit all changes (metadata, Apex, LWC, data backfill plan files) with a descriptive message — per Task #8 of the overall implementation plan; this is the final step before opening a PR

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately (T001 → T002 → T003, sequential: validation rule references the field)
- **Foundational (Phase 2)**: Depends on Setup (T003) completing — the field must exist in-org before permissions/SOQL/data can reference it. **BLOCKS** all user stories' _real-data_ demos (code can be written in parallel, but can't be meaningfully verified until Phase 2 completes)
- **User Story 1 (Phase 3)**: Can start coding (T008–T010) in parallel with Phase 2, but T011's verification and the story's "independent test" require Phase 2 (T005, T007) to be done first
- **User Story 2 (Phase 4)**: T012/T014/T015 (Apex layer) only depend on Phase 1 (field must exist) — can proceed in parallel with US1. T016–T019 (LWC layer) similarly. Full independent-test demo requires Phase 2 complete (real backfilled data to filter against)
- **User Story 3 (Phase 5)**: T021–T023 (layout) only depend on Phase 1 (field must exist). T024's walkthrough additionally exercises the permission grant from T004/T007 — so full completion depends on Phase 2
- **Polish (Phase 6)**: Depends on ALL of Phases 3–5 being complete

### User Story Dependencies

- **US1 (P1)**: No dependency on US2/US3 — independently testable the moment Phase 2 lands real data and T008–T011 land code
- **US2 (P2)**: No hard dependency on US1's code, but its _demo_ is more meaningful with US1 visible (reps can visually confirm filtered results show the selected year) — independently testable via Apex tests (T012) regardless
- **US3 (P3)**: Fully independent of US1/US2's UI — only shares the field/permset/validation-rule infrastructure laid down in Phases 1–2

### Parallel Opportunities

- T001/T002 are sequential (validation rule depends on the field existing in the same deploy unit) — but both can be authored as files in parallel before the single T003 deploy
- T008 [P] and T012/T013 [P] (test-writing for different stories/files) can all be written in parallel by different agents/sessions
- T009/T010 (US1 JS+HTML) and T014/T016/T017 (US2 Apex+JS+HTML) touch entirely different files and can proceed in parallel
- T021–T023 (US3 layout) touch files untouched by US1/US2 and can proceed in parallel with both

---

## Parallel Example: Cross-Story Kickoff (after Phase 1 + T004/T005 land)

```bash
# Three independent workstreams can proceed simultaneously:
Track A (US1):  T008 (write Jest tests) → T009 (productCard.js) → T010 (productCard.html) → T011 (verify)
Track B (US2):  T012 (write Apex test) → T014 (Filters + WHERE clause) → T015 (verify) ;  T013 (write Jest tests) → T016/T017 (productFilter) → T018 (verify)
Track C (US3):  T021 (retrieve layout) → T022 (edit layout) → T023 (deploy) → T024 (walkthrough)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (Setup) — field + validation rule deployed
2. Complete Phase 2 (Foundational) — permission grant, SOQL projection, data backfill all in place
3. Complete Phase 3 (US1) — years visible on cards
4. **STOP and VALIDATE**: Run `quickstart.md` Step 3 — confirm cards display years correctly and gracefully handle nulls
5. This alone is a demoable, shippable increment: "reps can now see model years in the catalog"

### Incremental Delivery (Recommended Order)

1. Setup + Foundational → real `Year__c` data exists and is queryable/permissioned end-to-end
2. Add US1 (cards show years) → validate independently → demo "visibility" win
3. Add US2 (filter by year) → validate independently → demo "find by year" win — the user story's headline "filter and present by model year" capability is now complete
4. Add US3 (layout + permissions surfaced for maintenance) → validate independently → demo "self-service data upkeep" win — completes long-term sustainability
5. Phase 6 Polish → full regression, review, browser walkthrough, commit

This order matches the spec's own priority rationale exactly: US1 (P1) is the foundational visibility requirement that US2 (P2) builds on, and US3 (P3) "rounds out the feature for long-term sustainability" without blocking the core "filter and present" value delivered by US1+US2.

---

## Notes

- [P] tasks = different files, no dependencies — safe to parallelize across agents/sessions
- [Story] label maps each task to US1/US2/US3/SETUP/FOUND/POLISH for traceability back to spec.md
- Tests are written first per story and must be confirmed failing before implementation (T008/T012/T013)
- Commit logically (e.g., per phase or per story) rather than only at the very end — though the final feature-branch commit (T029) is the formal "done" checkpoint per the overall plan's Task #8
- Avoid: editing `ProductController`'s WHERE-builder via any path other than the existing `criteria` list (Contract requirement); introducing Apex DML for any `Year__c` write path (LDS/page-layout only); granting guest-profile FLS on `Year__c` (explicitly out of scope per `plan.md`)
