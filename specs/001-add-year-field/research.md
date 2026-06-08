# Phase 0 Research: Add Year Field to Product Catalog

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

This document resolves the implementation-level decisions the spec deliberately deferred (see spec.md "Assumptions"), grounded in the existing codebase conventions documented in `.claude/rules/`.

---

## Decision 1: Field type — Number vs. Picklist

**Decision**: `Number(4, 0)` — a numeric field with precision 4 and scale 0 (e.g., `2024`).

**Rationale**:

- The spec's user story explicitly allows either ("Number or Picklist, year values") and frames the need as filtering/presenting "by model year" — a numeric value supports natural ordering, range queries, and `=`/`IN` filter predicates without any picklist-value-set maintenance burden as new model years are released each year.
- The existing `Product__c` object already mixes field types purposefully: `MSRP__c` (Currency), `Category__c`/`Level__c`/`Material__c` (Picklist — used for filters with a small, stable set of values), and free-text spec fields (`Battery__c`, `Motor__c`, etc.). Picklists in this schema are reserved for **stable, enumerable categorical sets** (5–6 values that rarely change). Model years are an **open-ended, ever-incrementing numeric series** — the opposite shape — making Number the better structural fit and avoiding an annual admin chore of adding new picklist values.
- A Number field maps cleanly to a JS `Number`/`Decimal` in Apex (`Decimal` via `@AuraEnabled`), requiring no special handling in `ProductController.Filters` beyond what `maxPrice` (also `Decimal`) already demonstrates.

**Alternatives considered**:

- _Picklist (restricted, e.g., "2015"–"2035")_: Rejected — would require periodic metadata updates to add new years (operational overhead with no UX benefit over a bounded Number), and picklist values are strings, requiring string→number conversion for any "filter by range" extension later.
- _Date field ("model year" as Jan 1 of that year)_: Rejected — over-models the concept (a model year is not a calendar date; storing a synthetic date invites confusion in reports/list views) and the user story explicitly frames it as a "Number or Picklist… year value", ruling out Date.

---

## Decision 2: Valid range bounds

**Decision**: 2015–2035 (a 20-year window: ~10 years of plausible historical catalog data through ~10 years of plausible future model-year planning), enforced by a single validation rule `Year_In_Valid_Range`.

**Rationale**:

- FR-001 requires the system to "store a model year value... restricted to a sensible range of realistic model years (not arbitrary free-form numbers)" and the Edge Cases section calls out "model years outside a reasonable range (e.g., far future or far past values entered by mistake)".
- E-Bikes is a fictitious _current-generation_ e-bike manufacturer (per `business.md`/`project.md` — a modern Trailhead sample, not a vintage/classic catalog), so the realistic range is centered on "now" with headroom in both directions for legacy SKUs still in the catalog and next-model-year previews.
- A Salesforce **validation rule** is the standard, lightweight, declarative mechanism for this kind of guardrail — it does not conflict with `data-model.md`'s observation that the org has "no declarative automation (no Triggers, Flows, Process Builder, or Validation Rules)"; that note describes _business-process_ automation (order-status transitions, calculations), whereas a single-field range check is a **data-integrity constraint**, the standard, expected mechanism for FR-001-style requirements, and the least-code (zero-Apex) way to satisfy it consistent with the "thin Apex" philosophy in `apex.md`.
- Formula: `OR(Year__c < 2015, Year__c > 2035)` → error "Year must be between 2015 and 2035."

**Alternatives considered**:

- _No bound (free-form Number)_: Rejected — directly contradicts FR-001 ("not arbitrary free-form numbers").
- _Apex-trigger-based validation_: Rejected — would introduce the codebase's first trigger, a much larger architectural footprint than a declarative validation rule for a single-field range check; violates the "keep Apex thin" / "prefer declarative" spirit even though `data-model.md` notes no triggers exist today (adding the _first_ one for a simple range check would be disproportionate).
- _Picklist (which inherently bounds values)_: Considered as a side-effect benefit but rejected per Decision 1's reasoning (operational overhead of annual value maintenance outweighs the "free" bounding).

---

## Decision 3: Filter UI pattern (how the year filter is presented in `productFilter`)

**Decision**: A `lightning-combobox` (single-select dropdown) populated with the distinct years present in the catalog (or a generated range), mirroring the existing `Category__c`/`Level__c`/`Material__c` filter controls, which use `getPicklistValues`-driven combobox/checkbox-group UI in `productFilter`.

**Rationale**:

- `lwc.md` documents `productFilter` as a **container** that already wires up `getPicklistValues` for its existing categorical filters and debounces free-text/numeric input (`DELAY = 350`) before publishing `ProductsFiltered`. The most consistent extension is to add the year control using the **same interaction shape** users already know from category/level/material — a dropdown/picklist-style selector — rather than introducing a new control paradigm (e.g., a slider or date-range picker) that would be inconsistent with the rest of the panel and harder to test with the existing Jest patterns.
- Because `Year__c` is a Number (not a real picklist), its options must be derived at runtime — either from `ProductController` (a small new `getProductYears`-style cacheable method returning distinct years) or, more simply and with zero new Apex surface, from a fixed generated sequence matching the validation-rule bounds (2015–2035). The latter avoids adding any new `@AuraEnabled` endpoint and keeps the change footprint minimal — **chosen approach**: generate the option list client-side from the same bounds as the validation rule, keeping the two in sync by sharing the constant range in code comments/documentation.
- Acceptance Scenario 2 of US2 requires the year filter to combine with other filters using AND logic and Scenario 3 requires it to be clearable — both are handled naturally by adding one more key to the existing `Filters` object published on `ProductsFiltered` (clearing = omitting/nulling that key, exactly like the existing filters already behave).

**Alternatives considered**:

- _Free-text numeric input with debounce (like `searchKey`/`maxPrice`)_: Rejected — a free-text year field re-opens the "arbitrary value" problem FR-001 guards against at the data layer; a constrained dropdown prevents invalid filter values from ever being constructible in the UI, which is better UX (no "0 results because of a typo" dead-ends — directly supporting FR-009's "no results" requirement being reserved for _legitimate_ zero-match scenarios).
- _Multi-select checkbox group (matching `categories`/`materials`/`levels` arrays in `Filters`)_: Considered viable and consistent with FR-005's "AND-combination" framing generalized to "any of these years AND other filters" — left as an **implementation option** for the dev agent to choose (single-select dropdown is the simpler MVP satisfying all acceptance scenarios literally; multi-select is a strict superset). Documented here so the implementing agent can pick either without re-deriving this analysis; either satisfies FR-004–FR-006.

---

## Decision 4: `ProductController` change shape

**Decision**: Add a `year` (or `years`, if multi-select is chosen per Decision 3) property to the existing `ProductController.Filters` inner DTO class, and append one bind-variable predicate to the existing `criteria` list in `getProducts`, exactly mirroring how `categories`/`materials`/`levels` (array, `IN :categories`) or `maxPrice` (scalar, `MSRP__c <= :maxPrice`) are already appended.

**Rationale**:

- `apex.md` documents the `Filters` inner-class-with-`@AuraEnabled`-properties pattern and the `criteria.add('... :bindVar ...')` dynamic-WHERE-builder pattern as the established, singular way new filter dimensions are added — there is exactly one extension point and this feature uses it as-is.
- No new `@AuraEnabled` method, no new DTO, no change to `PagedResult`, no change to the `WITH USER_MODE` clause structure — the single dynamic query keeps its existing security posture untouched.

**Alternatives considered**:

- _New dedicated `getProductsByYear` endpoint_: Rejected — fragments the single-source-of-truth filtering logic, duplicates pagination/security code, and contradicts the "one filterable query, one `Filters` DTO" shape that is this controller's entire reason for existing.

---

## Decision 5: Data backfill mechanism for existing records

**Decision**: Export existing `Product__c` records via `sf data export tree` (or query + CSV export), populate `Year__c` values offline (e.g., spreadsheet edit informed by each product's `Name`/`Product_Family__c`/release-era), then re-import via `sf data import tree` (matching the existing `data/sample-data-plan.json` SObject Tree plan format already used by this project's install process) or `sf data upsert bulk` keyed on an external/record ID.

**Rationale**:

- `project.md` documents that sample data is seeded via `data/sample-data-plan.json` (SObject Tree format) as part of the standard install — reusing the **same tooling and format** the project already standardizes on (rather than introducing a new data-loading mechanism) is the path of least surprise for anyone maintaining this org later, and directly satisfies the spec's Assumption: "A one-time data backfill (export, populate, re-import) is assumed to be performed as part of rollout."
- This also directly operationalizes spec Edge Case #4 / SC-005 ("existing records... display and filter correctly even while their model year remains unpopulated") — the backfill is what moves the org from "technically correct with nulls" to "meaningfully demonstrable", but the feature's code must independently tolerate null `Year__c` regardless (cards render gracefully per FR-003; filter excludes null-year records from a specific-year match without erroring, per FR-004/FR-009).

**Alternatives considered**:

- _Manual UI-based record edits_: Rejected as the primary mechanism (too slow/error-prone for even a small sample set) but remains a valid fallback/spot-check method for a handful of records — noted in `quickstart.md` as an acceptable verification-time alternative.
- _Anonymous Apex batch update script_: Rejected — introduces one-off, throwaway Apex into a codebase that deliberately has none beyond controllers/tests/DTOs (`apex.md` class inventory is exhaustive and intentional); CSV-based export/import is a zero-code, repeatable, and auditable operation better matching this org's "config + LDS over code" philosophy.

---

## Summary of Resolved Unknowns

| Topic              | Resolution                                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Field type         | `Number(4, 0)`                                                                                                                           |
| Valid range        | 2015–2035, enforced via validation rule `Year_In_Valid_Range`                                                                            |
| Filter UI          | `lightning-combobox` (or checkbox-group) populated from a generated 2015–2035 range, matching existing `productFilter` controls          |
| Apex change shape  | Extend existing `Filters` DTO + `criteria` list in `ProductController.getProducts` (no new endpoint)                                     |
| Backfill mechanism | `sf data export tree` → manual value population → `sf data import tree` (reusing `data/sample-data-plan.json`-style SObject Tree format) |

No `[NEEDS CLARIFICATION]` markers remain — all decisions have documented rationale grounded in existing, observable codebase conventions.
