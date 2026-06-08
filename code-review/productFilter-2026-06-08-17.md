# LWC Code Review: productFilter

**Date:** 2026-06-08
**Reviewer:** Claude (lwc-reviewer skill)
**Total Score:** 17/25

---

## Score Summary

| Category                 | Score     | Rating     |
| ------------------------ | --------- | ---------- |
| Bundle Structure         | 4/5       | Good       |
| JS Code Quality          | 4/5       | Good       |
| Template & Accessibility | 3/5       | Acceptable |
| Performance              | 3/5       | Acceptable |
| Error Handling & UX      | 3/5       | Acceptable |
| **Total**                | **17/25** | **Good**   |

Rating scale: 1 = Critical issues, 2 = Needs work, 3 = Acceptable, 4 = Good, 5 = Excellent

---

## Bundle Structure (4/5)

**Files reviewed:**

- `productFilter.js` (131 lines)
- `productFilter.html` (112 lines)
- `productFilter.css` (8 lines)
- `productFilter.js-meta.xml`
- `__tests__/productFilter.test.js`
- `__tests__/productFilter.accessibility.test.js`
- `__tests__/data/getPicklistValues.json`
- `__utam__/productFilter.utam.json`

**Findings:**

| #   | Issue                                                                                                                                              | Severity       | Details                                                                                                                                                                                                                                                                                                                                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Component stays well within size limits after the Year addition                                                                                    | Low (positive) | JS grew from ~110 to 131 lines, HTML from ~95 to 112 — both comfortably under the 200/150-line red-flag thresholds; no extraction needed yet                                                                                                                                                                                                                                      |
| 2   | Test coverage extended appropriately                                                                                                               | Low (positive) | New assertions for `years` were added directly to the existing `productFilter.test.js` (lines 115, 139-168) rather than creating a parallel test file — keeps related coverage co-located                                                                                                                                                                                         |
| 3   | The `years` data source diverges architecturally from `categories`/`levels`/`materials` (wire-backed) but is presented identically in the template | Medium         | `years` is a plain getter that synthesizes a client-side range (lines 39-45), while its three siblings are `@wire(getPicklistValues, …)` results; this is a deliberate, well-documented choice (comment at lines 16-19), but a future maintainer skimming the template could reasonably expect `years` to also be wire-backed and go looking for a 4th `@wire` that doesn't exist |

**Recommendations:**

- Consider a short comment in the template (around line 72-73) cross-referencing the JS comment that explains why `years` has no `@wire`/error-panel — this would close the gap for someone reading HTML-first.

---

## JS Code Quality (4/5)

**Naming conventions check:** Pass (checked against references/lwc-naming-conventions.md)

**Findings:**

| #   | Issue                                                                                  | Severity       | Details                                                                                                                                                                                                                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | New constants follow UPPER_SNAKE_CASE and are grouped with an explanatory comment      | Low (positive) | `YEAR_RANGE_START` / `YEAR_RANGE_END` (lines 20-21) sit at module level beside the existing `DELAY` constant, with a comment block explaining the rationale and linking back to `research.md` — this is exemplary documentation discipline                                                                                                                |
| 2   | `handleCheckboxChange` has grown into a multi-responsibility method                    | Medium         | The method (lines 79-116) now: (a) lazy-initializes four separate filter arrays, (b) resolves the filter name, (c) coerces `years` values to `Number` while leaving others as strings, (d) mutates the array, and (e) publishes the message — at ~38 lines it has crossed the "single responsibility / 30-line" guideline from the naming conventions doc |
| 3   | Type-coercion branch reads naturally but adds a conditional in an already-dense method | Low            | Lines 98-101 (`const isYearFilter = …`, `const value = isYearFilter ? Number(…) : …`) are correct and well-commented (referencing the `Decimal[]` contract), but they're one more branch inside a method that's already doing array lazy-init and publishing                                                                                              |
| 4   | `years` getter recomputes a static range on every access                               | Medium         | See Performance finding #1 — same root cause surfaces here as a code-quality concern: a pure/static computation is implemented as an instance getter rather than a precomputed constant                                                                                                                                                                   |

**Recommendations:**

- Extract the lazy-initialization block (lines 80-96) into a small private helper, e.g. `_initializeFilters()`, so `handleCheckboxChange` reads as "ensure filters are initialized → resolve filter/value → toggle → publish."
- Extract the type-coercion (`isYearFilter`/`value`) into a small private helper such as `_coerceFilterValue(filterName, rawValue)` to keep the toggle logic the visual focus of the handler.

---

## Template & Accessibility (3/5)

**SLDS compliance:** Partial
**Semantic HTML:** Partial

**Findings:**

| #   | Issue                                                                                     | Severity       | Details                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ----------------------------------------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | New Year section mirrors the existing Category/Material/Level sections exactly            | Low (positive) | Lines 71-86 follow the identical `<section><h1>…</h1><template lwc:if=…><template for:each=…>` structure, `lightning-input type="checkbox"` with `label`/`data-filter`/`data-value`, and `key={year.value}` — full consistency with sibling sections is the right call for a filter panel                                                                                           |
| 2   | Multiple `<h1>` elements per page (pre-existing pattern, now repeated a 4th time)         | Medium         | Each filter section uses `<h1>` (lines 20, 46, 72, 88) — five `<h1>`s now exist in one card, which is not ideal document outline semantically; this is inherited from the existing Category/Material/Level sections, but the new Year section is an opportunity that was missed to introduce `<h2>`/`role="heading" aria-level` instead of perpetuating the pattern                 |
| 3   | 21 checkboxes rendered for the Year filter (2015-2035) with no grouping/scroll affordance | Medium         | The `for:each` over `years.data.values` (lines 74-84) renders 21 individual `lightning-input` checkboxes in a flat list — verified in the browser walkthrough this produces a noticeably long, scroll-heavy filter panel compared to Category (2 options) or Level (3 options); no `fieldset`/`legend` grouping or collapsible affordance was added for this much larger option set |
| 4   | No `lightning-button-group`/range-style control considered for a contiguous numeric range | Low            | Years are a contiguous numeric range — a dual-range slider or min/max year picker (paralleling the existing `lightning-slider` for Max Price) would reduce DOM size and could be more discoverable than 21 checkboxes, though the checkbox approach does correctly match the multi-select AND/IN semantics required by FR-005                                                       |

**Recommendations:**

- Wrap each filter section's checkbox group in a `<fieldset>`/`<legend>` (or apply `role="group" aria-label="Year"`) so assistive technology announces the relationship between the heading and its option set — most valuable for the new 21-item Year list.
- Consider a more compact UI for the Year filter (e.g., a multi-select combobox or a collapsible/"show more" pattern) given it is an order of magnitude larger than its sibling filters.

---

## Performance (3/5)

**Data fetching pattern:** Wire (existing filters) / Client-generated (years)
**Listener cleanup:** N/A — no manual `addEventListener`/`removeEventListener` in this component

**Findings:**

| #   | Issue                                                                      | Severity       | Details                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | -------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `years` getter recomputes a 21-item array on every access rather than once | Medium         | `get years()` (lines 39-45) builds a new `{ data: { values: [...] } }` object every time it's read — and it's read both in the template's `for:each` (re-evaluated on each rerender) and inside `handleCheckboxChange`'s lazy-init (line 93). Since `YEAR_RANGE_START`/`YEAR_RANGE_END` are fixed constants, this array is identical on every call; it should be computed once (e.g., as a module-level constant alongside `DELAY`/`YEAR_RANGE_START`) and simply returned by the getter, or memoized in `connectedCallback` |
| 2   | Correct choice to avoid `@wire`/Apex for a static range                    | Low (positive) | Rather than inventing a server round-trip or a picklist for a value that's algorithmically derivable from the validation rule's bounds, the implementation generates the range client-side — this is the right call and avoids unnecessary network/cacheable-Apex overhead                                                                                                                                                                                                                                                   |
| 3   | `lwc:if`/`for:each` directives used (no legacy `if:true`)                  | Low (positive) | New Year section (lines 73-85) uses modern `lwc:if` consistent with the rest of the template                                                                                                                                                                                                                                                                                                                                                                                                                                 |

**Recommendations:**

- Hoist the year-range array to a module-level constant (e.g., `const YEAR_OPTIONS = Array.from({length: YEAR_RANGE_END - YEAR_RANGE_START + 1}, (_, i) => ({label: String(YEAR_RANGE_END - i), value: YEAR_RANGE_END - i}))`) computed once at class-load time, and have `get years()` simply return `{ data: { values: YEAR_OPTIONS } }` — eliminates repeated array allocation on every render and every lazy-init check.

---

## Error Handling & UX (3/5)

**Async error handling:** Partial — N/A for the new Year filter (no async operation), Complete for pre-existing wired filters
**UI states covered:** Loading (implicit via `lwc:if={x.data}`), Error (Category/Material/Level via `c-error-panel`), Empty (N/A — static range can't be empty)

**Findings:**

| #   | Issue                                                                                                                             | Severity       | Details                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | --------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Year filter correctly has no error-panel block, matching its synchronous/static nature                                            | Low (positive) | Unlike `categories`/`materials`/`levels`, the Year section (lines 71-86) has no `<template lwc:if={years.error}>` block — appropriate, since `years` is a plain getter over constants and can never produce a wire error; adding one would be dead code                                                                                                                                                                                                                                                                                   |
| 2   | Lazy-initialization timing means the published `filters.years` only exists after the _first_ checkbox toggle of _any_ filter type | Medium         | Per the new test comment (lines 111-114 of the test file) and the implementation (lines 80-96), `filters.years` (and `categories`/`levels`/`materials`) are only populated on first interaction — until a user toggles any checkbox, `ProductsFiltered` messages won't include a `years` key at all. This mirrors pre-existing behavior for the other three filters (so it's consistent), but it does mean a consumer of the very first published message after page load must defensively check for `filters.years` before relying on it |
| 3   | No loading indicator distinguishes "picklist still loading" from "no categories configured"                                       | Low            | Pre-existing gap, not introduced by this change — `lwc:if={categories.data}` only renders once data arrives, with nothing shown in between; not a regression but worth noting since the Year section was an opportunity to add a `lightning-spinner` pattern that the others could then adopt                                                                                                                                                                                                                                             |

**Recommendations:**

- No action required specifically for the Year addition — its error/empty-state handling is correctly minimal for a static, synchronous data source. If addressing the lazy-init timing issue, do it project-wide (all four filter arrays) rather than special-casing `years`.

---

## Top Priority Actions

1. **(Performance / JS Quality)** Hoist the `years` getter's array construction to a module-level constant computed once — it currently reallocates a 21-item array on every render and on every `handleCheckboxChange` lazy-init check, despite being derived from fixed constants (`productFilter.js` lines 20-21, 39-45).
2. **(Template & Accessibility)** Add `<fieldset>`/`<legend>` (or `role="group" aria-label`) grouping around the Year checkbox list — at 21 options it is far larger than its sibling filters (2-3 options each) and most needs the extra assistive-technology structure that the existing sections lack (`productFilter.html` lines 71-86).
3. **(JS Quality)** Extract the lazy-initialization block and the year-specific type-coercion out of `handleCheckboxChange` into small private helpers (e.g., `_initializeFilters()`, `_coerceFilterValue()`) — the handler has grown to ~38 lines and now juggles five distinct concerns, exceeding the single-responsibility guideline (`productFilter.js` lines 79-116).
