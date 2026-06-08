# Phase 1 Data Model: Add Year Field to Product Catalog

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Research**: [research.md](./research.md)

> **Scope note**: This document describes only the **delta** introduced by this feature on top of the project-wide data model already documented in `.claude/rules/data-model.md`. It does not restate the full ERD — see that file for `Product__c`'s existing fields and relationships.

---

## Modified Entity: `Product__c`

### New Field: `Year__c`

| Property             | Value                                                                                                                              |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Field Label          | Year                                                                                                                               |
| API Name             | `Year__c`                                                                                                                          |
| Data Type            | Number                                                                                                                             |
| Precision            | 4                                                                                                                                  |
| Scale                | 0                                                                                                                                  |
| Required             | No (nullable — existing records will be null until backfilled; spec FR-003/SC-005 require graceful handling of unpopulated values) |
| Default Value        | none                                                                                                                               |
| Description          | The model/manufacturing year of the e-bike (e.g., 2024) — displayed on the product card and usable as a catalog filter criterion   |
| Help Text            | "Enter the model year as a 4-digit number (e.g., 2024). Must be between 2015 and 2035."                                            |
| External ID / Unique | No                                                                                                                                 |
| Track History        | No (consistent with other `Product__c` spec fields — none track history today)                                                     |

**Validation**

| Rule                                   | API Name              | Formula                              | Error Message                         | Error Location  |
| -------------------------------------- | --------------------- | ------------------------------------ | ------------------------------------- | --------------- |
| Bounds check (FR-001 "sensible range") | `Year_In_Valid_Range` | `OR(Year__c < 2015, Year__c > 2035)` | "Year must be between 2015 and 2035." | `Year__c` field |

**Relationships**: None — `Year__c` is a scalar attribute of `Product__c`, not a relationship field. It does not change the ERD shape documented in `.claude/rules/data-model.md`.

**Field-Level Security / Permission Grants**

| Permission Set                         | Readable                                               | Editable |
| -------------------------------------- | ------------------------------------------------------ | -------- |
| `ebikes`                               | ✅                                                     | ✅       |
| Guest User Profile (`E-Bikes Profile`) | ❌ (unchanged — out of scope; see plan.md Constraints) | ❌       |

This mirrors every other `Product__c` spec field's grant in `ebikes` (per `.claude/rules/security.md`: "Field-level permissions granted individually... All listed fields are `editable=true, readable=true`").

---

## Modified Artifact: `Product__c` Page Layout

**Layout**: `Product__c-Product Layout`

**Change**: Add `Year__c` to the existing field section that already groups `Category__c`, `Level__c`, `Material__c` (the "specification" grouping) — placed immediately adjacent to `Category__c` so model-year sits logically alongside the other catalog-classification attributes a product-data maintainer edits together (per spec Assumption: "the field is assumed to belong in the same logical grouping as other product specification attributes... rather than in a separate or new section").

No new sections, related lists, or layout-level behavior changes are introduced.

---

## Modified Entity (DTO): `ProductController.Filters` (Apex inner class)

This is an Apex DTO, not an sObject, but it is the controller-side "shape" that the catalog's filter data flows through — documented here because this feature extends it.

| Property (existing) | Type            | Notes                                                                                                                                                                                                                                                      |
| ------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `searchKey`         | String          | unchanged                                                                                                                                                                                                                                                  |
| `maxPrice`          | Decimal         | unchanged                                                                                                                                                                                                                                                  |
| `categories`        | String[]        | unchanged                                                                                                                                                                                                                                                  |
| `materials`         | String[]        | unchanged                                                                                                                                                                                                                                                  |
| `levels`            | String[]        | unchanged                                                                                                                                                                                                                                                  |
| **`years`** _(NEW)_ | **`Decimal[]`** | New filter dimension — list of selected model years; when present and non-empty, results are constrained to `Year__c IN :years`, AND-combined with all other active criteria (FR-005). Empty/absent → no year constraint applied (FR-006, "clear filter"). |

> Naming/shape choice: plural `years` (array) is selected over a scalar `year` to natively support either the single-select-dropdown or multi-select-checkbox-group UI variants left open in `research.md` Decision 3 — an array trivially supports a single selection (`[2024]`) while also allowing future multi-year selection without another DTO change. This mirrors the existing `categories`/`materials`/`levels` array-typed, `IN`-filtered properties exactly.

**Apex / SOQL change** (illustrative, not prescriptive of exact code — for the implementing agent's reference):

```apex
// In Filters inner class:
@AuraEnabled
public Decimal[] years { get; set; }

// In getProducts(), alongside the existing criteria.add(...) calls:
if (filters.years != null && !filters.years.isEmpty()) {
    criteria.add('Year__c IN :years');
}
```

The bind variable `years` follows the exact same in-scope-bind-variable convention already used for `categories`/`materials`/`levels`/`key`/`maxPrice` — no string concatenation of user input, `WITH USER_MODE` clause untouched.

---

## New/Changed UI-Facing Data Shapes

### `productFilter` → `ProductsFiltered` LMS payload

The message payload published by `productFilter` (already an object mirroring `ProductController.Filters`) gains the same new key:

```js
{
  searchKey: '...',
  maxPrice: 1500,
  categories: ['Mountain'],
  materials: ['Aluminum'],
  levels: ['Advanced'],
  years: [2024]          // NEW — omitted/empty = no year filter active
}
```

### `productCard` rendering data

`productCard` already receives a full `product` record (a `Product__c`-shaped object including all queried fields) via its `@api product` property. No new `@api` property is needed — the component simply also reads `product.Year__c` (via a `@salesforce/schema/Product__c.Year__c` constant, never a hardcoded string, per `lwc.md` conventions) and renders it conditionally:

- **Populated** (`Year__c` has a value): render the year inline with the other secondary spec details (e.g., "2024 · Mountain · Advanced"), per spec Assumption "Display placement".
- **Not populated** (`Year__c` is `null`): omit the year segment entirely — no "null", "0", or placeholder text (FR-003, US1 Acceptance Scenario 2).

---

## Data Backfill Shape (one-time, operational — not a runtime data model change)

Existing `Product__c` records will be exported (e.g., `sf data export tree --query "SELECT Id, Name, Product_Family__c, Year__c FROM Product__c" --output-dir data/year-backfill`), each record's `Year__c` populated with a plausible value (informed by the product's name/family — e.g., assign recent/current years across the small sample set so filtering is demonstrable across multiple distinct years), and re-imported (`sf data import tree --plan data/year-backfill/Product__c-plan.json` or `sf data upsert bulk` against `Id`). This produces no schema change — it is purely a one-time data-population operation documented for completeness per the spec's Assumptions section and Task #6 of the overall implementation plan.

---

## Summary of Schema Deltas

| Artifact                        | Change Type                                                                        | File                                                                                                    |
| ------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `Product__c.Year__c`            | New custom field (Number 4,0)                                                      | `force-app/main/default/objects/Product__c/fields/Year__c.field-meta.xml`                               |
| `Year_In_Valid_Range`           | New validation rule on `Product__c`                                                | `force-app/main/default/objects/Product__c/validationRules/Year_In_Valid_Range.validationRule-meta.xml` |
| `Product__c-Product Layout`     | Modified — adds `Year__c` to spec field grouping                                   | `force-app/main/default/objects/Product__c/layouts/Product__c-Product Layout.layout-meta.xml`           |
| `ebikes` permission set         | Modified — adds `fieldPermissions` for `Year__c` (read+edit)                       | `force-app/main/default/permissionsets/ebikes.permissionset-meta.xml`                                   |
| `ProductController.Filters`     | Modified — adds `years` (`Decimal[]`) property                                     | `force-app/main/default/classes/ProductController.cls`                                                  |
| `ProductController.getProducts` | Modified — appends `Year__c IN :years` predicate to existing dynamic WHERE builder | `force-app/main/default/classes/ProductController.cls`                                                  |
| Existing `Product__c` records   | Data backfill (no schema change)                                                   | via `sf data export tree` / `sf data import tree`                                                       |
