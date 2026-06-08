# LWC Code Review: productCard

**Date:** 2026-06-08
**Reviewer:** Claude (lwc-reviewer skill)
**Total Score:** 19/25

---

## Score Summary

| Category                 | Score     | Rating     |
| ------------------------ | --------- | ---------- |
| Bundle Structure         | 3/5       | Acceptable |
| JS Code Quality          | 4/5       | Good       |
| Template & Accessibility | 4/5       | Good       |
| Performance              | 4/5       | Good       |
| Error Handling & UX      | 4/5       | Good       |
| **Total**                | **19/25** | **Good**   |

Rating scale: 1 = Critical issues, 2 = Needs work, 3 = Acceptable, 4 = Good, 5 = Excellent

---

## Bundle Structure (3/5)

**Files reviewed:**

- `productCard.js` (91 lines)
- `productCard.html` (86 lines)
- `productCard.css` (10 lines)
- `productCard.js-meta.xml`
- `__utam__/productCard.utam.json`

**Findings:**

| #   | Issue                                                                                                       | Severity       | Details                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --- | ----------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | No `__tests__/` directory exists for this component                                                         | High           | `lwc.md`'s "Testing Conventions" section states Jest tests live in `__tests__/<componentName>.test.js` for components in this project, and `productCard` is explicitly listed among the components exercised by UI tests (`__utam__/`) — yet it has zero Jest unit-test coverage, including for the newly-added `yearField`. This predates the Year feature, but the feature touched the component's `@api`-adjacent surface (added a new schema field + template binding) without adding any test to lock in that behavior |
| 2   | Component remains compact and focused after the change                                                      | Low (positive) | JS grew by exactly 2 lines (one import, one property assignment), HTML by 3 lines (one `lightning-output-field` block) — both stay comfortably small (91/86 lines), well clear of the 200/150-line red-flag thresholds                                                                                                                                                                                                                                                                                                      |
| 3   | Field-constant imports are alphabetically/logically grouped and the new one fits the existing block cleanly | Low (positive) | `YEAR_FIELD` (line 17) was inserted directly after `LEVEL_FIELD` and before `MSRP_FIELD`, preserving the layout-order grouping already established for the other ~12 schema imports                                                                                                                                                                                                                                                                                                                                         |

**Recommendations:**

- Add a `__tests__/productCard.test.js` covering at minimum: rendering with a populated `Year__c`, rendering with a null `Year__c` (the FR-003 graceful-null scenario), and the existing `ProductSelected` subscription/record-loading flow — this closes a pre-existing gap that the Year feature was a natural opportunity to fill (mirroring how `productFilter.test.js` was extended in-place rather than skipped).

---

## JS Code Quality (4/5)

**Naming conventions check:** Pass (checked against references/lwc-naming-conventions.md)

**Findings:**

| #   | Issue                                                                                  | Severity       | Details                                                                                                                                                                                                                                                                                                            |
| --- | -------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | New schema import and property follow the established convention exactly               | Low (positive) | `import YEAR_FIELD from '@salesforce/schema/Product__c.Year__c';` (line 17) and `yearField = YEAR_FIELD;` (line 34) match the UPPER_SNAKE_CASE-import / camelCase-property pattern used by all 11 sibling field bindings — zero deviation, indistinguishable from code a human maintainer of this file would write |
| 2   | The change required no new methods, handlers, or logic                                 | Low (positive) | Because `lightning-output-field` handles rendering/formatting/null-display automatically via the `lightning-record-view-form` wrapper, the entire feature addition is two declarative lines — there is no new logic surface to critique for naming, magic numbers, or method-length concerns                       |
| 3   | Pre-existing typo sits one line above the new addition (not introduced by this change) | Low            | `FOPK_FIELD` / `forkField = FOPK_FIELD;` (lines 23, 40) is a pre-existing misspelling of "Fork" — not part of the Year feature's diff, but it sits immediately adjacent to the new `YEAR_FIELD` lines and is worth flagging now since it's in the same visual neighborhood that was just touched                   |

**Recommendations:**

- (Out of scope for this feature, but noted while in the area) Consider a follow-up rename of `FOPK_FIELD`/`fopkField`-style references to `FORK_FIELD`/`forkField` for consistency — purely cosmetic, no functional impact, but it actively violates the "no abbreviations/avoid typos" spirit of the naming conventions and sits right next to code reviewed here.

---

## Template & Accessibility (4/5)

**SLDS compliance:** Yes
**Semantic HTML:** Partial (pre-existing — see findings)

**Findings:**

| #   | Issue                                                                                               | Severity       | Details                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | --------------------------------------------------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | New `lightning-output-field` placed in logical reading order, matching the layout's field grouping  | Low (positive) | `<lightning-output-field field-name={yearField}>` (lines 30-32) sits between `levelField` and `msrpField` — the same Category → Level → Year → MSRP order verified on the deployed page layout, giving the card and the record detail page a consistent information architecture                                                                                                                                                                                                                                                                                                                                  |
| 2   | Zero custom markup/CSS needed — fully declarative and SLDS-native                                   | Low (positive) | `lightning-output-field` automatically renders the field label, value, and (per the live browser walkthrough) gracefully omits the value with no "null"/"undefined"/broken layout when `Year__c` is blank — this is the most idiomatic possible implementation and required no new CSS rules or custom null-check templating                                                                                                                                                                                                                                                                                      |
| 3   | Output renders the Number(4,0) value with a thousands separator (e.g., "2,025")                     | Medium         | Verified live in the org: a product with `Year__c = 2025` displays as "**2,025**" on the card. `lightning-output-field` applies default `Number` formatting (grouping separators) since no `format-style`/custom formatting is specified. For a 4-digit model year, the comma is visually unconventional (years are not usually grouped) and could read as mildly confusing to end users scanning a catalog. This is a UX nuance the spec/acceptance-criteria didn't call out, but it's the one visible artifact of treating "Year" as a generic `Number` field rather than formatting it as a plain integer/year |
| 4   | Bare `<section>` elements used as pseudo-headings (pre-existing pattern, unaffected by this change) | Low            | Lines 37, 47, 55 use unstyled `<section>` tags with plain text as de facto subheadings ("Electric Components", "Frame", "Brakes") rather than `<h2>`/`<h3>` — pre-existing, not part of this diff, and the new `lightning-output-field` doesn't add to this pattern, but it remains a latent semantic-HTML gap in the file that was touched                                                                                                                                                                                                                                                                       |

**Recommendations:**

- If product/UX feedback finds the "2,025" grouping separator confusing, override it by setting `format-style="decimal"` is not sufficient (it still groups) — instead consider rendering the year as plain text bound via `getFieldValue`/`@track` (bypassing `lightning-output-field`'s default Number formatting), or confirm with stakeholders that the grouped display is acceptable for a "Year" value. Document the decision either way since it's a visible deviation from how humans normally write 4-digit years.

---

## Performance (4/5)

**Data fetching pattern:** Wire (via `lightning-record-view-form` + `lightning-output-field`, no new Apex/wire added)
**Listener cleanup:** Yes — pre-existing `productSelectionSubscription` lifecycle unaffected by this change

**Findings:**

| #   | Issue                                                                                              | Severity       | Details                                                                                                                                                                                                                                                                                                                                                                     |
| --- | -------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The feature added zero additional data-fetching overhead                                           | Low (positive) | `lightning-output-field` rides on the same `lightning-record-view-form` wire/load cycle that already fetches `categoryField`, `levelField`, `msrpField`, etc. — adding `yearField` costs one more field in the same record payload rather than a new round-trip, `@wire`, or imperative Apex call. This is the textbook-correct way to extend a record-view-form-based card |
| 2   | `connectedCallback`/`disconnectedCallback` subscription lifecycle is untouched and remains correct | Low (positive) | The existing `productSelectionSubscription` subscribe-on-connect pattern (lines 57-64) needed no changes and was not disturbed by this addition — confirms the change was additive and isolated                                                                                                                                                                             |
| 3   | No re-render amplification introduced                                                              | Low (positive) | `yearField` is a plain class-field assignment (`yearField = YEAR_FIELD;`), not a tracked/reactive property recomputed in a loop or on every render — no performance risk from the addition itself                                                                                                                                                                           |

**Recommendations:**

- None — this is close to the ideal pattern for extending a `lightning-record-view-form`-based presentational card with an additional field.

---

## Error Handling & UX (4/5)

**Async error handling:** N/A — no new async operations introduced; existing `handleRecordLoaded`/subscription error paths untouched
**UI states covered:** Loading (handled by `lightning-record-view-form`'s built-in skeleton), Empty/Null (verified working for `Year__c`), Error (pre-existing, unaffected)

**Findings:**

| #   | Issue                                                                                                                                     | Severity       | Details                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | FR-003 (graceful display of unpopulated Year values) is satisfied with zero custom error/null-handling code                               | Low (positive) | Live browser verification confirmed that `ELECTRA X1` (null `Year__c`) renders the "Year" label with a blank value — no "null", "0", "undefined", or layout breakage. `lightning-output-field` provides this for free; no `lwc:if`/ternary/placeholder logic had to be (and wasn't) added, which is exactly the simplification the implementer's research notes called out as a pleasant surprise versus the original `@api product`-driven design assumption |
| 2   | No new user-facing error states were needed or introduced                                                                                 | Low (positive) | Because the addition is purely declarative and rides on already-handled load/error plumbing (`handleRecordLoaded`, `MessageContext` subscription), there was no new surface area requiring try/catch, toasts, or spinners — consistent with minimal-surface-area best practice                                                                                                                                                                                |
| 3   | The "2,025" grouped-number display (see Template finding #3) is technically correct but could read as a minor UX rough edge for end users | Low            | Not an error per se — the value displays accurately and gracefully — but a sales rep glancing at "Year: 2,025" may do a double-take versus the expected "Year: 2025"; this is the only end-user-facing artifact across the whole review that wasn't anticipated by the spec                                                                                                                                                                                   |

**Recommendations:**

- No structural changes needed for error handling — the implementation correctly leans on Lightning Data Service's built-in states. If pursuing the formatting nuance from the Template section, validate the fix doesn't reintroduce any custom null-handling logic that `lightning-output-field` currently provides for free.

---

## Top Priority Actions

1. **(Bundle Structure)** Add a `__tests__/productCard.test.js` Jest suite — the component currently has none despite being listed in `lwc.md` as UI-test-covered, and the Year addition (a new schema-bound field with a null-handling requirement, FR-003) is exactly the kind of change that should be locked in with a unit test asserting both populated and null `Year__c` rendering.
2. **(Template & UX)** Decide and document whether the default `lightning-output-field` thousands-separator formatting ("2,025" instead of "2025") is acceptable for a model-year display — it's the one visible deviation from natural year formatting introduced by this feature, verified live in the org, and currently undocumented as either an accepted trade-off or a known issue.
3. **(Housekeeping, adjacent)** Note the pre-existing `FOPK_FIELD`/`fopkField` typo (should be `FORK_FIELD`/`forkField`) for a future cleanup pass — it sits directly beside the newly-added `YEAR_FIELD` lines and was surfaced by this review's proximity, though it is not part of this feature's diff.
