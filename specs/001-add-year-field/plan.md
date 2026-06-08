# Implementation Plan: Add Year Field to Product Catalog

**Branch**: `001-add-year-field` | **Date**: 2026-06-08 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-add-year-field/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Add a new `Year__c` field to `Product__c` representing the bike's model/manufacturing year, then surface it across the existing Product Explorer experience: display it on `productCard`, add it as a filter criterion alongside the existing category/price/level/material filters (`productFilter` → `ProductsFiltered` LMS → `ProductController.getProducts`), expose it on the `Product__c` page layout, and grant read/edit access via the existing `ebikes` permission set. Technical approach (from Phase 0 research): represent the year as a **Number field (precision 4, scale 0)** rather than a Picklist, so it sorts/filters numerically and requires no picklist-value maintenance as new model years are released; bound entry to a realistic range (2015–2035) via a lightweight validation rule, satisfying FR-001's "sensible range" requirement without contradicting the codebase's "no automation" baseline (a declarative validation rule is data-integrity guardrail, not business-process automation — `data-model.md` notes the absence of Triggers/Flows/Process Builder, not validation rules). All read access continues to flow through `WITH USER_MODE` SOQL in `ProductController`; all writes continue to flow through Lightning Data Service (record edit form / page layout) — no new Apex DML.

## Technical Context

**Language/Version**: Apex (API v65.0/66.0), JavaScript (ES2022 / LWC), Salesforce Metadata API XML

**Primary Dependencies**: Lightning Web Components, `lightning/uiRecordApi` (LDS), Lightning Message Service (`ProductsFiltered`/`ProductSelected` channels), `@salesforce/apex` wire adapter (`ProductController.getProducts`), `@salesforce/schema` field references, Jest + `@salesforce/sfdx-lwc-jest`, Apex `Assert` testing framework

**Storage**: Salesforce org (Salesforce DX scratch org `ebikes`) — new field on standard custom object `Product__c`; no external storage

**Testing**: Jest unit tests for `productCard`/`productFilter` (`__tests__/*.test.js` with mocked wire adapters and JSON fixtures), Apex unit tests for `ProductController` (`TestProductController` — extend with a year-filter coverage method using `Assert.areEqual`), manual browser verification via the `browser-verify-agent`

**Target Platform**: Salesforce Lightning Experience (internal "EBikes" app) and Experience Cloud "E-Bikes" guest site (the Product Explorer is shared between both)

**Project Type**: Salesforce DX project (single `force-app/main/default` package directory) — brownfield feature addition, not a new project structure

**Performance Goals**: No measurable change to existing pagination/query performance — the year filter adds one bind-variable predicate to the existing dynamic SOQL `WHERE` clause in `ProductController.getProducts`, consistent with the existing category/level/material filter criteria; product list remains capped at `PAGE_SIZE = 9` per page

**Constraints**: Must preserve `WITH USER_MODE` on every SOQL query and `with sharing` on `ProductController` (per `.claude/rules/security.md` / `apex.md`); must use LDS (not Apex DML) for any record edit path (page-layout inline edit / record-edit-form), per `.claude/rules/lwc.md` anti-patterns; must not break guest-user access — `Year__c` is a field on an already guest-readable object, but guest profile field-level security is intentionally NOT extended in this feature (the spec scopes permission grants to "the standard permission set" = `ebikes`, an internal permset; extending guest FLS is out of scope and would require its own `sharingGuestRules`/profile review)

**Scale/Scope**: Single new custom field + edits to 2 LWC bundles (`productCard`, `productFilter`) + 1 Apex class (`ProductController`) + 1 page layout + 1 permission set + a one-time data backfill of existing `Product__c` records (sample data set is small per `data/sample-data-plan.json`)

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

`.specify/memory/constitution.md` is still the unpopulated template (no project-specific principles have been ratified for this repo). In its absence, this plan treats the codebase conventions captured in `.claude/rules/` (`apex.md`, `lwc.md`, `security.md`, `data-model.md` — derived directly from this repo's consistently-applied existing patterns) as the binding governance baseline for a brownfield change:

| Gate                             | Requirement (from `.claude/rules/`)                                                                                                | This plan's compliance                                                                                                                                                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sharing enforcement              | Every Apex class declares `with sharing`; every SOQL query (static & dynamic) includes `WITH USER_MODE`                            | No new Apex class is created; the modified `ProductController.getProducts` dynamic query keeps its existing `WITH USER_MODE` clause — the new year predicate is appended via the same bind-variable `criteria` list pattern |
| Prefer LDS over Apex DML         | Record mutation goes through `lightning/uiRecordApi`, not Apex DML                                                                 | `Year__c` edits happen via the standard page-layout inline-edit / record form (LDS-backed); no Apex DML is introduced                                                                                                       |
| LMS for cross-component state    | Shared filter state flows through `ProductsFiltered`/`ProductSelected` LMS channels, not prop drilling                             | The year filter value is added to the existing filters payload published on `ProductsFiltered` — no new message channel needed                                                                                              |
| Schema-constant field references | Never hardcode field API name strings; always import from `@salesforce/schema`                                                     | `productCard`/`productFilter` import a `YEAR_FIELD` constant from `@salesforce/schema/Product__c.Year__c`                                                                                                                   |
| Centralized error handling       | Errors normalized via `c/ldsUtils.reduceErrors`, surfaced via `errorPanel`/`ShowToastEvent`                                        | No new error paths are introduced beyond the existing `@wire(getProducts)` handling already covered by this pattern in `productTileList`/`productFilter`                                                                    |
| Container/presentational split   | `productFilter`/`productTileList` are containers; `productCard` is presentational (`@api` props + dispatched events only)          | `productCard` gains a value derived from its existing `@api product` prop — it stays presentational, with no new `@wire`/Apex/LDS calls                                                                                     |
| Least-privilege permission sets  | New fields get explicit field-by-field grants in the domain-owning permission set, matching the full-CRUD-on-owned-objects pattern | `Year__c` is added to `ebikes.permissionset-meta.xml` with `editable=true, readable=true`, matching every other `Product__c` spec field                                                                                     |

**Result**: PASS — no violations identified; no entries required in Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/001-add-year-field/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command) — feature-level: the Year__c field addition
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command) — Apex Filters DTO contract
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

This is a **brownfield Salesforce DX project** using the existing single-package-directory layout (`sfdx-project.json` → `force-app/main/default`). No new top-level structure is introduced; the feature only adds/modifies files within the existing tree:

```text
force-app/main/default/
├── objects/
│   └── Product__c/
│       ├── fields/
│       │   └── Year__c.field-meta.xml                       # NEW — Number(4,0) custom field
│       ├── validationRules/
│       │   └── Year_In_Valid_Range.validationRule-meta.xml  # NEW — bounds FR-001's "sensible range"
│       └── layouts/
│           └── Product__c-Product Layout.layout-meta.xml    # MODIFIED — add Year__c near Material/Category/Level
├── permissionsets/
│   └── ebikes.permissionset-meta.xml                        # MODIFIED — add fieldPermissions entry for Year__c
├── classes/
│   ├── ProductController.cls                                # MODIFIED — Filters property + WHERE-clause predicate
│   └── TestProductController.cls                            # MODIFIED — add getProducts_filtersByYear_works
└── lwc/
    ├── productCard/
    │   ├── productCard.js                                   # MODIFIED — expose year via @salesforce/schema import
    │   ├── productCard.html                                 # MODIFIED — render year alongside existing spec details
    │   └── __tests__/productCard.test.js                    # MODIFIED — assert year renders / handles missing value
    └── productFilter/
        ├── productFilter.js                                 # MODIFIED — year filter control + included in published filters
        ├── productFilter.html                               # MODIFIED — add year selection UI control
        └── __tests__/productFilter.test.js                  # MODIFIED — assert year filter publishes in ProductsFiltered payload

data/
└── sample-data-plan.json   # Backfill source — re-exported/re-imported with Year__c populated on existing records
```

**Structure Decision**: Single Salesforce DX project (Option 1 equivalent — there is no frontend/backend split; LWC + Apex + metadata all live under `force-app/main/default`, matching every existing component documented in `.claude/rules/project.md` and `lwc.md`). All new/changed files slot into directories that already exist; the only wholly-new artifacts are the field and validation-rule metadata files inherent to adding a custom field — no new bundles, objects, or top-level folders are created.

## Complexity Tracking

> Fill ONLY if Constitution Check has violations that must be justified

_No violations — table intentionally omitted._
