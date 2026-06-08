# Feature Specification: Add Year Field to Product Catalog

**Feature Branch**: `001-add-year-field`

**Created**: 2026-06-08

**Status**: Draft

**Input**: User description: "Add Year field to product catalog. As a sales representative, I want to see the manufacturing year on each product, so that I can filter and present offerings by model year. Acceptance criteria: Product**c has a new Year**c custom field (Number or Picklist, year values); Year**c is available as a filter in the product catalog LWC; Year**c is displayed on the product card LWC; Year**c is added to the Product**c page layout; The standard permission set grants read/edit access to Year\_\_c."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Browse and identify products by model year (Priority: P1)

As a sales representative browsing the Product Explorer, I want to see the model year displayed directly on each product card so that I can quickly identify and present offerings of a specific vintage to a customer without opening each product's detail page.

**Why this priority**: This is the foundational visibility requirement — without the year being displayed, filtering by year would show results the rep can't visually confirm. It delivers immediate value (at-a-glance year recognition) even before filtering is built.

**Independent Test**: Can be fully tested by opening the Product Explorer, observing that each product tile/card shows its model year, and confirming the displayed year matches the underlying record's value — delivers value by letting reps visually scan for specific-year products.

**Acceptance Scenarios**:

1. **Given** a product record has a model year value set, **When** a sales representative views that product's card in the Product Explorer, **Then** the model year is clearly visible on the card.
2. **Given** a product record has no model year value set, **When** a sales representative views that product's card, **Then** the card displays gracefully without showing a broken or confusing empty value (e.g., omits the year line or shows a neutral placeholder).

---

### User Story 2 - Filter the product catalog by model year (Priority: P2)

As a sales representative searching for offerings to present to a customer, I want to filter the product catalog by model year so that I can quickly narrow the list down to only the vintages relevant to my conversation.

**Why this priority**: Builds directly on Story 1 (year must be visible/known before filtering on it makes sense to the user) and delivers the core "filter and present" value named in the user story — but the catalog remains usable without it (P1 alone is a viable slice).

**Independent Test**: Can be fully tested by opening the product filter panel, selecting one or more model years, and confirming the catalog list updates to show only matching products — delivers value by reducing the rep's search effort.

**Acceptance Scenarios**:

1. **Given** the product catalog contains products from multiple model years, **When** a sales representative selects a specific year in the filter panel, **Then** only products matching that year are shown in the results.
2. **Given** a sales representative has applied a year filter together with other filters (e.g., category, price), **When** the filters are applied, **Then** results satisfy all selected filter criteria simultaneously (combined, not exclusive).
3. **Given** a sales representative clears the year filter, **When** the filter is cleared, **Then** the catalog returns to showing products across all model years (subject to any other active filters).

---

### User Story 3 - Maintain accurate model-year data on product records (Priority: P3)

As a person responsible for product data (e.g., a sales/product operations admin), I want the model year to be a managed field on the product record — visible on the record's page layout and governed by the standard permission set — so that the field can be populated, corrected, and reviewed through normal record-maintenance workflows.

**Why this priority**: This is an enabling/operational requirement. The catalog can launch with year display and filtering (P1/P2) using pre-populated data, but ongoing data maintenance requires the field to be properly exposed on the record layout and access-controlled — this rounds out the feature for long-term sustainability.

**Independent Test**: Can be fully tested by opening a product record's detail page, confirming the model year field appears on the layout and can be viewed/edited per the user's permission level — delivers value by enabling self-service data upkeep without developer involvement.

**Acceptance Scenarios**:

1. **Given** a user with the standard product-management permissions opens a product record, **When** they view the record page, **Then** the model year field is visible on the page layout in a logical position alongside other product specification fields.
2. **Given** a user with the standard product-management permissions opens a product record for editing, **When** they update the model year field and save, **Then** the new value persists and is reflected wherever the year is displayed (card, filter options).
3. **Given** a user without the standard product-management permission set, **When** they attempt to view or edit the model year field, **Then** their access matches the org's existing field-level security model (no unintended exposure beyond what's granted).

---

### Edge Cases

- What happens when a product has no model year value set? (Card display and filter behavior must both handle this gracefully — see User Story 1, Scenario 2.)
- How does the system handle model years outside a "reasonable" range (e.g., far future or far past values entered by mistake)? The feature should constrain entry to a sensible range of realistic model years rather than accepting arbitrary numbers.
- How does filtering behave when no products match the selected year(s)? The catalog should show a clear "no results" state consistent with how other filter combinations with zero matches are handled today.
- How does the existing product data (records created before this feature) behave once the field is introduced? These records will initially have no model year populated — see Assumptions for the data backfill approach.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The system MUST store a model year value on each product record, restricted to a sensible range of realistic model years (not arbitrary free-form numbers).
- **FR-002**: The system MUST display each product's model year on the product card shown in the catalog/explorer view.
- **FR-003**: The system MUST display product cards gracefully when a product's model year is not populated (no broken/confusing display).
- **FR-004**: The system MUST allow sales representatives to filter the product catalog by model year.
- **FR-005**: The system MUST combine the model-year filter with other active catalog filters (e.g., category, price, level, material) using "AND" logic — results must satisfy all active filter criteria.
- **FR-006**: The system MUST allow the model-year filter to be cleared, returning results to the state determined by any remaining active filters.
- **FR-007**: The system MUST expose the model year field on the product record's detail page layout, positioned alongside other product specification fields.
- **FR-008**: The system MUST grant users of the standard product-management permission set both read and edit access to the model year field.
- **FR-009**: The system MUST present a clear "no matching products" state when a model-year filter (alone or combined with others) matches zero products.

### Key Entities

- **Product**: The catalog item (existing entity) gains a new attribute representing its model/manufacturing year — a numeric, range-bound value used both for display (on the catalog card) and as a filterable/searchable attribute (in the catalog filter panel and underlying search).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Sales representatives can visually identify a product's model year directly from the catalog view without opening the product's detail page, for 100% of products that have a year populated.
- **SC-002**: Sales representatives can narrow the catalog to a specific model year (or set of years) in three or fewer interactions (e.g., open filter panel → select year(s) → see updated results).
- **SC-003**: Filtering by model year, alone or combined with other filters, returns results that are 100% accurate (no false positives/negatives) relative to the underlying product data.
- **SC-004**: Product-data maintainers can view and update a product's model year through the standard record-edit experience without requiring developer assistance, with changes reflected in the catalog within the normal data-refresh expectations of the application.
- **SC-005**: Existing product records (created before this feature) display and filter correctly even while their model year remains unpopulated, with no errors or broken UI surfaces.

## Assumptions

- **Field type & range**: "Year" is represented as a numeric value (a 4-digit calendar year, e.g., 2024) rather than a free-text or date field, since the user story explicitly suggests "Number or Picklist, year values." A bounded, realistic range (e.g., recent past through a few years into the future) is assumed appropriate for a bicycle product catalog; exact bounds are an implementation decision left to refine during planning.
- **"Standard permission set"**: Refers to the existing project permission set that governs day-to-day product-management access in this org (the one already granting CRUD on the `Product` object family) — not a brand-new permission set.
- **Filter combination logic**: Consistent with the catalog's existing filter behavior, the new year filter is combined with other filters using "AND" (narrowing) logic, matching the established pattern for category/price/level/material filters.
- **Existing records**: Products created prior to this feature will have no model year value. A one-time data backfill (export, populate, re-import) is assumed to be performed as part of rollout so that the catalog is meaningfully filterable/displayable on day one; the feature itself must not fail or behave incorrectly for records where the value is absent.
- **Display placement**: The model year is assumed to belong alongside the catalog's existing visible specification details (price, category, level) on the product card — not as a primary headline element — consistent with how other secondary specification attributes are currently surfaced.
- **Page layout placement**: The field is assumed to belong in the same logical grouping as other product specification attributes on the record detail layout (e.g., near material, category, level) rather than in a separate or new section.
