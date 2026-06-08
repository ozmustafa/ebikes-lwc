# Contract: `ProductController.getProducts` — Extended `Filters` Shape

**Feature**: [spec.md](../spec.md) | **Plan**: [../plan.md](../plan.md) | **Data Model**: [../data-model.md](../data-model.md)

This is the "contract" between the `productFilter`/`productTileList` LWC layer and the `ProductController.getProducts` Apex `@AuraEnabled` endpoint, for the new year-filtering capability. It documents the **exact shape** the implementing agent must produce on both sides so they interoperate correctly — analogous to an API contract, scoped to this single Apex method's existing `Filters` parameter (there is no REST/GraphQL layer in this project; Apex `@AuraEnabled` + `@wire` _is_ the contract boundary, per `.claude/rules/apex.md`).

---

## Method Signature (unchanged)

```apex
@AuraEnabled(Cacheable=true scope='global')
public static PagedResult getProducts(Filters filters, Integer pageNumber)
```

No signature change — `Filters` itself gains a new property (additive, backward-compatible).

## Request Contract — `Filters` DTO (extended)

| Property     | Type            | Required | Behavior when present        | Behavior when absent/null/empty |
| ------------ | --------------- | -------- | ---------------------------- | ------------------------------- |
| `searchKey`  | `String`        | No       | `Name LIKE '%value%'`        | no constraint                   |
| `maxPrice`   | `Decimal`       | No       | `MSRP__c <= :maxPrice`       | no constraint                   |
| `categories` | `String[]`      | No       | `Category__c IN :categories` | no constraint                   |
| `materials`  | `String[]`      | No       | `Material__c IN :materials`  | no constraint                   |
| `levels`     | `String[]`      | No       | `Level__c IN :levels`        | no constraint                   |
| **`years`**  | **`Decimal[]`** | **No**   | **`Year__c IN :years`**      | **no constraint**               |

All criteria are combined with **AND** (joined via `String.join(criteria, ' AND ')`) — this is the existing, unchanged combination semantic that satisfies FR-005.

### Example request payloads

**No year filter active** (existing behavior, unaffected):

```json
{
    "searchKey": "",
    "maxPrice": null,
    "categories": ["Mountain"],
    "materials": [],
    "levels": [],
    "years": []
}
```

→ WHERE clause contains no `Year__c` predicate; functionally identical to pre-feature behavior.

**Year filter active, combined with category** (US2 Scenario 2):

```json
{
    "searchKey": "",
    "maxPrice": null,
    "categories": ["Mountain"],
    "materials": [],
    "levels": [],
    "years": [2024]
}
```

→ WHERE clause: `WHERE Category__c IN :categories AND Year__c IN :years WITH USER_MODE` (exact predicate ordering is an implementation detail; AND-combination is the contract requirement).

**Year filter cleared** (US2 Scenario 3): client republishes the same payload shape with `years: []` (or omits the key) — server treats it identically to "never filtered by year".

## Response Contract — `PagedResult` (unchanged)

```apex
public class PagedResult {
    @AuraEnabled
    public Integer pageSize;
    @AuraEnabled
    public Integer pageNumber;
    @AuraEnabled
    public Integer totalItemCount;
    @AuraEnabled
    public Object[] records;
}
```

No change. `records` continues to be an array of queried `Product__c` rows; each row now additionally includes `Year__c` in its SELECT list (the SOQL SELECT clause must be extended to project `Year__c` so `productCard`/`productTile` can render it — this is a required, additive change to the existing static SELECT field list).

### Null-year handling contract (FR-003, FR-009, Edge Cases)

- A `Product__c` record with `Year__c = null` **never matches** a non-empty `years IN` predicate (standard SOQL `NULL` semantics — `NULL IN (...)` evaluates to not-true). This is the **correct, required** behavior: such records should be excluded from a specific-year filter result set, not error or appear spuriously.
- A `Product__c` record with `Year__c = null` **always appears** in unfiltered (or year-filter-cleared) result sets, with `records[n].Year__c == null` in the response — the client (`productCard`) is contractually responsible for rendering this gracefully (FR-003).
- If a year filter combined with other filters yields zero rows, `totalItemCount = 0` and `records = []` — the existing "empty results" contract (`PagedResult.totalItemCount` returns 0) that `placeholder`/`errorPanel` already render against; FR-009 requires the UI layer to present this clearly, but the **controller's** contract is simply to return the standard zero-count empty `PagedResult`, unchanged in shape.

## SOQL Contract (security — non-negotiable per `.claude/rules/security.md`)

The modified dynamic query MUST continue to:

1. Be built via the existing `criteria` list + `String.join(criteria, ' AND ')` pattern (no parallel/alternate WHERE-builder)
2. Use a **bind variable** for the new predicate (`Year__c IN :years` — never string-concatenate values)
3. Retain `WITH USER_MODE` on both the `Database.query` and `Database.countQuery` calls
4. Leave `result.pageSize`/`pageNumber`/pagination math untouched

Any implementation that violates #2 or #3 fails this contract regardless of whether it produces correct query results — these are the project's non-negotiable security invariants (see `.claude/rules/security.md` "Layer 1: Apex-Level Enforcement").

## Test Contract (what `TestProductController` must additionally cover)

A new test method (e.g., `getProducts_filtersByYear_works`, following the `<methodUnderTest>_<expectedOutcome>` naming convention in `apex.md`) must assert, at minimum:

1. Given `@testSetup` records span ≥2 distinct `Year__c` values (the `@testSetup` data may need a `Year__c` value added to its `Product__c` inserts), filtering with `filters.years = [<one of those years>]` returns only matching records (`Assert.areEqual(<expected count>, result.records.size())`)
2. Filtering with `filters.years = null` or `filters.years = new Decimal[]{}` returns the same result set as no year filter (regression-proves additive/backward-compatible behavior)
3. Combining `years` with another existing filter (e.g., `categories`) returns the AND-intersected set, not the union (directly tests FR-005)

Use `Assert.areEqual`/`Assert.isTrue` (not `System.assertEquals`), per the established convention.
