---
description: Business processes, domain flows, and terminology glossary
globs: ["**/*.cls", "**/*.trigger", "**/lwc/**", "**/*.flow-meta.xml"]
alwaysApply: false
---

# Business Processes & Domain

## Overview
E-Bikes is a fictitious electric-bicycle manufacturer that sells through resellers (Accounts) and supports a community of riders. The application's core domain revolves around three flows: **browsing/discovering products**, **building and tracking reseller orders**, and **submitting product support cases** — all surfaced through both an internal Lightning app and a public Experience Cloud site.

---

## Core Flows

### 1. Product Discovery (Product Explorer)

**Trigger**: User opens the "Product Explorer" tab (internal) or navigates to the Product Explorer page on the E-Bikes community site (guest)
**Actors**: Internal sales/ops user, external guest/reseller

```mermaid
flowchart TD
    A[User opens Product Explorer] --> B[productFilter sets search/price/category/level/material]
    B -->|ProductsFiltered LMS message| C[productTileList wired to ProductController.getProducts]
    C --> D[Apex queries Product__c WITH USER_MODE, paginated]
    D --> E[productTile / productCard render results]
    E -->|user clicks a tile| F[ProductSelected LMS message with productId]
    F --> G[Navigate to Product Detail / heroDetails + similarProducts]
    G --> H[similarProducts queries Product__c by Product_Family__c]
```

**Steps**:
1. **Set filters** - User adjusts search key, max price, category, level, or material
   - Actor: User (internal or guest)
   - Input: Filter criteria from `productFilter`
   - Output: `ProductsFiltered` Lightning Message Service event broadcast
2. **Fetch paginated results** - `productTileList` is wired to `ProductController.getProducts(filters, pageNumber)`
   - Actor: System (Apex)
   - Input: `Filters` DTO + page number (page size fixed at 9)
   - Output: `PagedResult` with `records`, `totalItemCount`, `pageNumber`, `pageSize`
3. **Select a product** - User clicks a `productTile`/`productCard`
   - Actor: User
   - Output: `ProductSelected` LMS message carrying `productId`, consumed by detail/related components
4. **View similar products** - `similarProducts` queries products in the same `Product_Family__c` (excluding the current product)

**Outcome**: User finds and inspects a specific e-bike model, including specs (battery, motor, frame, brakes, colors) and recommendations from the same product family.

**Business Rules**:
- Product search results are paginated at a fixed page size of 9 (`ProductController.PAGE_SIZE`)
- All product queries use `WITH USER_MODE` to enforce field-level security and sharing for the running user (including guest users)
- Filtering supports combination of: free-text search (`Name LIKE`), max price (`MSRP__c <=`), category, level, and material — criteria are AND-ed together
- Cross-component communication uses **Lightning Message Service** (`ProductSelected`, `ProductsFiltered` channels), not parent/child prop drilling — this allows the Product Explorer to be composed flexibly on Lightning pages and Experience Cloud pages alike

---

### 2. Reseller Order Building & Status Tracking

**Trigger**: A reseller (Account) places or updates an order for e-bikes
**Actors**: Internal sales/ops user (builds the order), Manufacturing system (updates status via Platform Event)

```mermaid
flowchart TD
    A[Order__c record created, Status = Draft] --> B[orderBuilder loads Order_Item__c via OrderController.getOrderItems]
    B --> C[User adds/edits/removes Order_Item__c rows: product, qty S/M/L, price]
    C --> D[orderBuilder calculates order summary: total quantity & discounted price]
    D --> E{Order submitted?}
    E -->|Yes| F[Order__c.Status__c = Submitted to Manufacturing]
    F --> G[Manufacturing_Event__e platform event published]
    G --> H[orderStatusPath subscribes via empApi, updates path UI in real time]
    H --> I[Status progresses: Approved by Manufacturing -> In Production]
```

**Steps**:
1. **Build the order** - `orderBuilder` LWC loads existing `Order_Item__c` records for the `Order__c` (via `OrderController.getOrderItems`) and lets the user create/update/delete line items using `lightning/uiRecordApi` (`createRecord`/`updateRecord`/`deleteRecord` — Lightning Data Service, no custom Apex DML)
   - Actor: Internal sales/ops user
   - Input: Product selection, quantities by size (S/M/L)
   - Output: Persisted `Order_Item__c` records; live-calculated order quantity & price summary
2. **Track manufacturing status** - `orderStatusPath` renders `Order__c.Status__c` as a path component and subscribes to the `/event/Manufacturing_Event__e` channel via the `empApi` (CometD streaming) for live status pushes
   - Actor: System (Manufacturing platform publishes `Manufacturing_Event__e`)
   - Output: Path UI updates in real time as status changes without a page refresh

**Outcome**: A reseller order moves from `Draft` through `Submitted to Manufacturing` → `Approved by Manufacturing` → `In Production`, with the order line items, totals, and live status visible to internal staff.

**Business Rules**:
- Resellers receive a **60% discount** off MSRP (`DISCOUNT = 0.6` constant in `orderBuilder.js`) — flagged in code as `TODO: move to custom field on Account`
- Order total quantity = sum of `Qty_S__c + Qty_M__c + Qty_L__c` per line item; order total price = `Price__c × quantity`, summed across all line items
- `Order__c.Status__c` is a restricted picklist with exactly four values, in strict progression order: `Draft` (default) → `Submitted to Manufacturing` → `Approved by Manufacturing` → `In Production`
- `Manufacturing_Event__e` is a **high-volume** platform event with `PublishAfterCommit` behavior — ensures the event only fires after the triggering transaction successfully commits

---

### 3. Product Support Case Creation

**Trigger**: A user (internal or community member) needs help with a specific product
**Actors**: Internal user or community member; Support/Service team (case owner)

```mermaid
flowchart TD
    A[User opens Create Case form] --> B[createCase LWC: lightning-record-edit-form bound to Case fields]
    B --> C[User fills Subject, Description, Product, Priority, Reason, Case Category]
    C --> D[Case record created via LDS]
    D --> E[Toast: 'Case Created!']
    E --> F[refresh event dispatched to parent to reload related list]
```

**Steps**:
1. **Fill out the case form** - `createCase` exposes a record-edit form bound to `Subject`, `Description`, `Product__c`, `Priority`, `Reason`, and `Case_Category__c` schema fields
   - Actor: User
   - Input: Case details, including which `Product__c` the issue relates to and a categorization
   - Output: New `Case` record
2. **Confirm & refresh** - On success, a `ShowToastEvent` ("Case Created!") fires and a custom `refresh` event bubbles up so the containing page can reload the related case list

**Outcome**: A categorized support case linked to a specific product is created and routed to the support team for handling.

**Business Rules**:
- `Case_Category__c` is a restricted picklist: `Mechanical`, `Electrical`, `Electronic`, `Structural`, `Other`
- Cases can be linked to a specific `Product__c` via the custom `Product__c` lookup field on Case — enabling product-specific support tracking
- The `My_Cases` list view filters cases relevant to the current user

---

## Edge Cases & Exceptions

### Empty / No Search Results
- **Trigger**: Filter criteria match zero products
- **Handling**: `PagedResult.totalItemCount` returns 0; UI components (e.g., `placeholder`, `errorPanel`) render empty/loading states gracefully

### Apex / LDS Errors
- **Trigger**: `@wire` Apex call or LDS operation (`createRecord`/`updateRecord`/`deleteRecord`) returns an error
- **Handling**: Errors are normalized via the shared `c/ldsUtils` `reduceErrors` helper and surfaced through `errorPanel` or `ShowToastEvent` with `variant: 'error'`

### Streaming/Platform Event Unavailable
- **Trigger**: `empApi.isEmpEnabled()` returns false or subscription fails (e.g., guest context, org config)
- **Handling**: `orderStatusPath` checks `isEmpEnabled` before subscribing and registers an `onError` handler; falls back to static path display from `getObjectInfo`/`getPicklistValues` without live updates

### Guest User Access
- **Trigger**: An anonymous community visitor browses the Product Explorer or related pages
- **Handling**: All Apex queries enforce `WITH USER_MODE`; guest profile metadata (`guest-profile-metadata/`) must be deployed separately to grant the Guest User Profile read access to `Product__c`, `Product_Family__c`, and related objects/fields

---

## Business Rules Summary

| Rule ID | Rule | Applies To | Validation |
|---------|------|------------|------------|
| BR-001 | Product list page size is fixed at 9 records | `ProductController.getProducts` | Hardcoded `PAGE_SIZE` constant; enforced via SOQL `LIMIT`/`OFFSET` |
| BR-002 | Reseller discount is 60% off MSRP | `orderBuilder` order summary calculation | `DISCOUNT = 0.6` constant (marked TODO to externalize to Account field) |
| BR-003 | Order status must follow strict progression: Draft → Submitted to Manufacturing → Approved by Manufacturing → In Production | `Order__c.Status__c` | Restricted picklist (`restricted: true`) with `Draft` as default |
| BR-004 | All product/order queries enforce field-level security and sharing for the running user | `ProductController`, `OrderController` | `WITH USER_MODE` clause on every SOQL query |
| BR-005 | Manufacturing status events fire only after the triggering transaction commits | `Manufacturing_Event__e` | `publishBehavior: PublishAfterCommit`, `eventType: HighVolume` |
| BR-006 | Cases must be categorized using one of five fixed categories | `Case.Case_Category__c` | Restricted picklist: Mechanical, Electrical, Electronic, Structural, Other |

---

## Domain Glossary

### Core Objects

| Term | Definition | Example |
|------|------------|---------|
| **Product (`Product__c`)** | An individual e-bike model/SKU with specs (battery, motor, frame, brakes, colors) and MSRP | "Jepson Photon — $2,999 MSRP, Mountain category, Advanced level" |
| **Product Family (`Product_Family__c`)** | A grouping/category of related product models, used to drive "similar products" recommendations | "Dynamo", "Fuse", "Electra", "Volt" |
| **Order (`Order__c`)** | A reseller's purchase order header, linked to an Account, tracked through a manufacturing status path | An Account places an order for 50 bikes across multiple models |
| **Order Item (`Order_Item__c`)** | A line item on an Order specifying a product and quantities by size (Small/Medium/Large) and unit price | "Order #1234, Line 1: Photon, Qty S=5/M=10/L=3, Price=$1,200" |
| **Manufacturing Event (`Manufacturing_Event__e`)** | A high-volume Platform Event broadcasting real-time manufacturing status updates for an order | Event payload: `Order_Id__c`, `Status__c` |
| **Account** | The reseller/customer entity that places orders and is associated with cases | A bike shop chain that resells E-Bikes products |
| **Case** | A support/service ticket, optionally linked to a specific Product and categorized by issue type | "Brake assembly squeaking on Photon model — Mechanical" |

### Statuses & States

| Object | Status | Meaning |
|--------|--------|---------|
| `Order__c` | Draft | Order created but not yet sent to manufacturing (default state) |
| `Order__c` | Submitted to Manufacturing | Reseller has finalized and submitted the order |
| `Order__c` | Approved by Manufacturing | Manufacturing has reviewed and accepted the order |
| `Order__c` | In Production | Order is actively being built |
| `Case` | (standard lifecycle) | Standard Case status field; categorized further by `Case_Category__c` |

### Actions & Operations

| Action | Description | Trigger |
|--------|-------------|---------|
| Filter products | Narrows the product catalog by search text, price, category, level, material | User interacts with `productFilter`; broadcasts `ProductsFiltered` LMS event |
| Select product | Marks a product as the "current" one for detail/related views | User clicks a product tile/card; broadcasts `ProductSelected` LMS event |
| Build order | Add/edit/remove order line items and see live total calculations | User interacts with `orderBuilder` on an `Order__c` record page |
| Track order status | View and receive live updates on an order's manufacturing progress | `orderStatusPath` subscribes to `Manufacturing_Event__e` via `empApi` |
| Create case | Log a support issue tied to a product | User submits the `createCase` form |

### Abbreviations

| Abbreviation | Full Term | Context |
|--------------|-----------|---------|
| LMS | Lightning Message Service | Cross-component pub/sub messaging (`ProductSelected`, `ProductsFiltered` channels) |
| LDS | Lightning Data Service | Declarative record CRUD via `lightning/uiRecordApi` without Apex (used in `orderBuilder`, `createCase`, `heroDetails`) |
| MSRP | Manufacturer's Suggested Retail Price | `Product__c.MSRP__c` field; base price before reseller discount |
| EMP API | Streaming/Enterprise Messaging Platform API | `lightning/empApi` module used to subscribe to platform events (CometD-based) |
| Qty S/M/L | Quantity Small/Medium/Large | Size-based quantity breakdown on `Order_Item__c` (`Qty_S__c`, `Qty_M__c`, `Qty_L__c`) |

---

*Sources: Local codebase analysis — Apex classes (`ProductController`, `OrderController`), LWC components (`orderBuilder`, `orderStatusPath`, `createCase`, `productFilter`, `similarProducts`), object/field metadata (`Order__c.Status__c`, `Manufacturing_Event__e`, `Case.Case_Category__c`), and message channel definitions (`ProductSelected`, `ProductsFiltered`)*
*Generated: 2026-06-08*
