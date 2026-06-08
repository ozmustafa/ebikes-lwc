---
description: LWC structure, patterns, and conventions used in this project
globs: ["**/lwc/**"]
alwaysApply: false
---

# Lightning Web Component Patterns

## Overview
17 LWC components implement a clean **container/presentational split** with **decoupled cross-component messaging** via Lightning Message Service (LMS). Data flows in through `@wire` (Apex and LDS), out through LMS publish/subscribe and standard custom events — there is **no direct parent-to-grandchild prop drilling** for shared state like the selected product or active filters.

---

## Component Inventory

| Component | Role | Key Imports / Patterns |
|-----------|------|------------------------|
| `productTileList` | **Container** — loads & paginates products | `@wire(getProducts)`, LMS subscribe (`ProductsFiltered`) + publish (`ProductSelected`) |
| `productFilter` | **Container** — filter controls | `getPicklistValues`, LMS publish (`ProductsFiltered`), debounced input handling |
| `productTile` / `productCard` / `productListItem` | **Presentational** — render one product | `@api` properties only, dispatch custom events upward |
| `productExplorer` (composed via `hero` + `productFilter` + `productTileList`) | Page-level composition | Lightning page / Experience Cloud route composition |
| `heroDetails` | **Container** — record detail via LDS | `lightning/uiRecordApi`, `getRecord`/`updateRecord` |
| `similarProducts` | **Container** — related records | `@wire(getRecord)` then `@wire(getSimilarProducts, {...})` (chained wires) |
| `orderBuilder` | **Container** — order CRUD | `lightning/uiRecordApi` (`createRecord`/`updateRecord`/`deleteRecord`), `@salesforce/schema` field refs, `refreshApex` |
| `orderItemTile` | **Presentational** — one order line item | `@api` props, dispatches change/delete events |
| `orderStatusPath` | **Container** — live status path | `getObjectInfo`/`getPicklistValues`, `lightning/empApi` (CometD streaming) |
| `createCase` | **Form container** | `lightning-record-edit-form` + `@salesforce/schema` field bindings |
| `accountMap` | **Container** — map visualization | `lightning/uiRecordApi` |
| `paginator` | **Presentational** — pagination controls | `@api` props (`pageNumber`, `pageSize`, `totalItemCount`), dispatches `previous`/`next` events |
| `placeholder`, `errorPanel` | **Presentational** — loading/error states | Reused across containers for consistent UX |
| `hero` | **Presentational** — banner/header | Static display, configurable via design attributes |
| `ldsUtils` | **Utility module** (no UI) | Exports `reduceErrors()` helper, imported by every component that handles LDS/Apex errors |

---

## Architecture Patterns

### 1. Container vs. Presentational Split
- **Containers** (`productTileList`, `productFilter`, `orderBuilder`, `orderStatusPath`, `similarProducts`, `heroDetails`) own `@wire` data fetching, LMS subscriptions, and business logic
- **Presentational** components (`productTile`, `productCard`, `orderItemTile`, `paginator`, `placeholder`, `errorPanel`) receive data via `@api` properties and communicate purely through dispatched `CustomEvent`s — they have no knowledge of Apex, LDS, or messaging
- **New components should follow this split**: if a component needs `@wire`/Apex/LDS, it's a container; if it just renders props and emits events, keep it presentational and reusable

### 2. Lightning Message Service for Cross-Tree Communication
Shared state (selected product, active filters) is **never passed via props through intermediate components**. Instead, sibling/cousin components communicate via LMS channels:

```javascript
import { publish, subscribe, MessageContext } from 'lightning/messageService';
import PRODUCTS_FILTERED_MESSAGE from '@salesforce/messageChannel/ProductsFiltered__c';
import PRODUCT_SELECTED_MESSAGE from '@salesforce/messageChannel/ProductSelected__c';

@wire(MessageContext) messageContext;

connectedCallback() {
    this.productFilterSubscription = subscribe(
        this.messageContext,
        PRODUCTS_FILTERED_MESSAGE,
        (message) => this.handleFilterChange(message)
    );
}

handleProductSelected(event) {
    publish(this.messageContext, PRODUCT_SELECTED_MESSAGE, { productId: event.detail });
}
```
**When two components on the same page need to share state but aren't in a direct parent-child relationship, use LMS — define a new `LightningMessageChannel` rather than threading props or firing bubbling custom events through intermediaries.**

### 3. Reactive `@wire` with Tracked Parameters
`@wire` parameters use the `'$propertyName'` reactive-reference syntax so the wire automatically re-fires when the referenced property changes:
```javascript
@wire(getProducts, { filters: '$filters', pageNumber: '$pageNumber' })
products;
```
This is the standard data-loading pattern — avoid imperative Apex calls (`getProducts(...).then(...)`) for data that should refresh reactively; reserve imperative calls for actions (DML-like operations, on-demand fetches triggered by user clicks).

### 4. Lightning Data Service for Writes (No Apex DML)
Record creation/update/deletion goes through `lightning/uiRecordApi`, **not** Apex:
```javascript
import { createRecord, updateRecord, deleteRecord } from 'lightning/uiRecordApi';
import ORDER_ITEM_OBJECT from '@salesforce/schema/Order_Item__c';
import PRICE_FIELD from '@salesforce/schema/Order_Item__c.Price__c';
```
Field references are imported from `@salesforce/schema/<Object>.<Field>` — **never hardcode field API name strings**; always import the schema constant. This gives compile-time validation and refactor-safety.

### 5. Streaming / Real-Time Updates via empApi
`orderStatusPath` subscribes to a platform event channel using `lightning/empApi`, with explicit feature-detection:
```javascript
import { subscribe, unsubscribe, onError, setDebugFlag, isEmpEnabled } from 'lightning/empApi';
const MANUFACTURING_EVENT_CHANNEL = '/event/Manufacturing_Event__e';
```
**Always check `isEmpEnabled()` before subscribing** and register an `onError` handler — guest/community contexts or org configuration may not support streaming.

### 6. Centralized Error Handling
Every component that calls Apex or LDS imports the shared `c/ldsUtils` `reduceErrors` helper to normalize error shapes into a `string[]`, then surfaces them via `errorPanel` or `ShowToastEvent`:
```javascript
import { reduceErrors } from 'c/ldsUtils';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
```
**Never display raw error objects** — always run them through `reduceErrors` first. This is the single shared utility module in the project; extend it (don't duplicate it) if new error shapes appear.

### 7. Debounced User Input
Filter text/number inputs debounce before firing change events, using a module-level constant:
```javascript
const DELAY = 350;
...
delayedFireFilterChangeEvent() {
    window.clearTimeout(this.delayTimeout);
    this.delayTimeout = setTimeout(() => { /* fire event */ }, DELAY);
}
```
Apply this pattern to any new free-text or rapid-fire input that triggers expensive operations (Apex calls, LMS publishes).

---

## File Structure & Conventions

### Bundle Layout
Every component bundle follows the standard SFDX LWC structure:
```
<componentName>/
├── <componentName>.js          # Component class (default export)
├── <componentName>.html        # Template
├── <componentName>.css         # Styles (optional — presentational/visual components only)
├── <componentName>.js-meta.xml # Bundle configuration
├── __tests__/                  # Jest unit tests (see testing.md)
│   └── data/                   # JSON fixtures for wire adapter mocks
└── __utam__/                   # UTAM page-object definitions for UI tests (select components only)
```
- **CSS is omitted** from purely logic/utility components (`ldsUtils`, `accountMap`, `orderStatusPath`, `similarProducts` has CSS but logic-only ones like `ldsUtils` have none — add CSS only when the component renders custom visual styling)
- `__utam__/` directories appear only on components exercised by UI tests (`paginator`, `productCard`, `productFilter`, `productTile`, `productTileList`)

### `js-meta.xml` Conventions
Minimal, consistent structure:
```xml
<?xml version="1.0" encoding="UTF-8" ?>
<LightningComponentBundle xmlns="http://soap.sforce.com/2006/04/metadata">
    <apiVersion>65.0</apiVersion>
    <isExposed>true</isExposed>
    <masterLabel>Product Tile</masterLabel>
</LightningComponentBundle>
```
- `masterLabel` uses **Title Case with spaces** matching the component's purpose (not the camelCase file name)
- `isExposed` is `true` for components placed on Lightning/Experience pages; omit or set `false` for pure utility/child components not directly placeable

### Naming
- Component (folder/class) names: `camelCase` (e.g., `productTileList`, `orderStatusPath`)
- Imported Apex methods: match the Apex method name exactly (e.g., `import getProducts from '@salesforce/apex/ProductController.getProducts'`)
- Schema imports: `UPPER_SNAKE_CASE` constant aliased from the schema path (e.g., `const PRICE_FIELD = ... '@salesforce/schema/Order_Item__c.Price__c'`)
- Message channel imports: `UPPER_SNAKE_CASE` with `_MESSAGE` suffix (e.g., `PRODUCTS_FILTERED_MESSAGE`, `PRODUCT_SELECTED_MESSAGE`)

### JSDoc-Style Comments
Public properties and class purposes are documented with JSDoc-style block comments:
```javascript
/**
 * Container component that loads and displays a list of Product__c records.
 */
export default class ProductTileList extends LightningElement {
    /**
     * Whether to display the search bar.
     */
    @api searchBarIsVisible = false;
```
**Document every `@api` property and the class itself** — this is consistent across all components and helps Lightning App Builder design-time configuration.

---

## Testing Conventions (Jest)

See `testing.md` for full detail; key LWC-specific points observed:
- Tests live in `__tests__/<componentName>.test.js`
- Wire adapters are mocked with `createApexTestWireAdapter` / `createLdsTestWireAdapter` from `@salesforce/sfdx-lwc-jest`, registered via `jest.mock(..., { virtual: true })`
- Realistic JSON fixtures live in `__tests__/data/*.json` (e.g., `getRecord.json`, `similarProducts.json`, `similarProductsWithoutData.json` — including an explicit "empty data" fixture for edge-case coverage)
- DOM is reset between tests in `afterEach` by removing `document.body` children
- Project-level mocks for platform modules live in `test/jest-mocks/` (`lightning/empApi`, `lightning/messageService`, `lightning/navigation`, `apex.js`)

---

## Anti-Patterns to Avoid (per this project's standards)

- ❌ Prop-drilling shared state through intermediate components (use LMS instead)
- ❌ Hardcoding field/object API name strings (always import from `@salesforce/schema`)
- ❌ Displaying raw error objects (always run through `c/ldsUtils.reduceErrors`)
- ❌ Writing Apex DML wrappers for simple CRUD that LDS (`lightning/uiRecordApi`) already handles
- ❌ Subscribing to platform events without checking `isEmpEnabled()` first
- ❌ Mixing container concerns (data fetching/messaging) into presentational components — keep them pure and reusable
- ❌ Imperative Apex calls for data that should reactively refresh (`@wire` is the default; imperative is the exception for actions)

---

*Sources: Local codebase analysis — all 17 components in `force-app/main/default/lwc/` (notably `productTileList`, `productFilter`, `orderBuilder`, `orderStatusPath`, `similarProducts`, `ldsUtils`), their `js-meta.xml` bundles, `__tests__/` Jest suites, and shared mocks in `test/jest-mocks/`*
*Generated: 2026-06-08*
