---
description: Data model — objects, fields, relationships, automation
globs: ["**/objects/**", "**/*.cls", "**/lwc/**"]
alwaysApply: false
---

# Data Model

## Overview
The E-Bikes data model is small and purpose-built around three concerns: a **product catalog** (`Product__c` grouped into `Product_Family__c`), **reseller orders** (`Order__c` / `Order_Item__c`), and **support** (standard `Case` extended with product-specific fields). A high-volume **Platform Event** (`Manufacturing_Event__e`) provides real-time order-status streaming. There is **no declarative automation** (no Triggers, Flows, Process Builder, or Validation Rules) — all business logic lives in Apex controllers and LWC, keeping the sample focused on UI/integration patterns rather than backend automation.

---

## Entity Relationship Diagram

```mermaid
erDiagram
    ACCOUNT ||--o{ ORDER__C : "Orders (lookup)"
    PRODUCT_FAMILY__C ||--o{ PRODUCT__C : "Products (lookup)"
    PRODUCT__C ||--o{ ORDER_ITEM__C : "Order_Items (lookup)"
    PRODUCT__C ||--o{ CASE : "Cases (lookup)"
    ORDER__C ||--o{ ORDER_ITEM__C : "Order_Items (master-detail)"

    ACCOUNT {
        string Name
    }
    ORDER__C {
        string Name "Order Number (auto)"
        lookup Account__c "-> Account"
        picklist Status__c "Draft/Submitted/Approved/InProduction"
    }
    ORDER_ITEM__C {
        string Name "Order Item Number (auto)"
        masterdetail Order__c "-> Order__c (ControlledByParent sharing)"
        lookup Product__c "-> Product__c"
        currency Price__c "precision 6, scale 0"
        number Qty_S__c "precision 3"
        number Qty_M__c "precision 3"
        number Qty_L__c "precision 3"
    }
    PRODUCT__C {
        string Name "Product Name"
        lookup Product_Family__c "-> Product_Family__c"
        currency MSRP__c
        picklist Category__c
        picklist Level__c
        picklist Material__c
        picklist Frame_Color__c
        picklist Handlebar_Color__c
        picklist Seat_Color__c
        picklist Waterbottle_Color__c
        longtextarea Description__c
        url Picture_URL__c
        text Battery__c
        text Motor__c
        text Charger__c
        text Fork__c
        text Front_Brakes__c
        text Rear_Brakes__c
    }
    PRODUCT_FAMILY__C {
        string Name "Product Family Name"
        picklist Category__c
        longtextarea Description__c
    }
    CASE {
        lookup Product__c "-> Product__c (custom field)"
        picklist Case_Category__c "Mechanical/Electrical/Electronic/Structural/Other"
    }
```

---

## Custom Objects

### `Product__c` — "Product"
| Property | Value |
|----------|-------|
| Plural Label | Products |
| Sharing Model | `ReadWrite` |
| Deployment Status | Deployed |
| Purpose | Catalog item representing one e-bike model/SKU |

**Notable Fields**
| Field | Type | Notes |
|-------|------|-------|
| `Product_Family__c` | Lookup → `Product_Family__c` | Relationship name `Products`; groups products for "similar products" feature |
| `MSRP__c` | Currency | Base manufacturer price; reseller price = MSRP × 0.4 (60% discount, see `business.md` BR-002) |
| `Category__c`, `Level__c`, `Material__c` | Picklist | Drive `productFilter` search criteria |
| `Frame_Color__c`, `Handlebar_Color__c`, `Seat_Color__c`, `Waterbottle_Color__c` | Picklist | Cosmetic configuration options |
| `Battery__c`, `Motor__c`, `Charger__c`, `Fork__c`, `Front_Brakes__c`, `Rear_Brakes__c` | Text | Free-text technical spec fields |
| `Description__c` | Long Text Area | Marketing/spec description shown on detail pages |
| `Picture_URL__c` | URL | Image source for product tiles/cards (often points to `bike_assets` static resource or S3) |

---

### `Product_Family__c` — "Product Family"
| Property | Value |
|----------|-------|
| Plural Label | Product Families |
| Sharing Model | `ReadWrite` |
| Purpose | Groups related product models (e.g., "Dynamo", "Fuse", "Electra", "Volt") to power similar-product recommendations |

**Notable Fields**
| Field | Type | Notes |
|-------|------|-------|
| `Category__c` | Picklist | Family-level category classification |
| `Description__c` | Long Text Area | Family description |

**Relationships**: Parent of `Product__c` (one-to-many via `Product__c.Product_Family__c`, relationship name `Products`)

---

### `Order__c` — "Reseller Order"
| Property | Value |
|----------|-------|
| Plural Label | Reseller Orders |
| Sharing Model | `ReadWrite` |
| Purpose | Header record for a reseller's purchase order, tracked through manufacturing |

**Notable Fields**
| Field | Type | Notes |
|-------|------|-------|
| `Account__c` | Lookup → `Account` | Relationship name `Orders`; identifies the reseller placing the order |
| `Status__c` | Picklist (restricted) | `Draft` (default) → `Submitted to Manufacturing` → `Approved by Manufacturing` → `In Production`; rendered via `orderStatusPath` LWC as a live path |

**Relationships**: Parent of `Order_Item__c` via Master-Detail (`Order_Item__c.Order__c`, relationship name `Order_Items`)

**List Views**: `All_Orders`

---

### `Order_Item__c` — "Order Item"
| Property | Value |
|----------|-------|
| Plural Label | Order Items |
| Sharing Model | `ControlledByParent` (inherits from `Order__c` via Master-Detail) |
| Purpose | Line item on a Reseller Order — one product, broken into size-based quantities |

**Notable Fields**
| Field | Type | Precision/Scale | Notes |
|-------|------|-----------------|-------|
| `Order__c` | **Master-Detail** → `Order__c` | — | Relationship name `Order_Items`; cascades sharing/deletion from parent Order |
| `Product__c` | Lookup → `Product__c` | — | Relationship name `Order_Items`; the product being ordered |
| `Price__c` | Currency | precision 6, scale 0 | Unit price for this line item |
| `Qty_S__c` | Number | precision 3, scale 0 | Quantity — Small size |
| `Qty_M__c` | Number | precision 3, scale 0 | Quantity — Medium size |
| `Qty_L__c` | Number | precision 3, scale 0 | Quantity — Large size |

**Note**: Because the relationship to `Order__c` is **Master-Detail** (not Lookup), `Order_Item__c` inherits sharing from its parent (`ControlledByParent`) — deleting the parent `Order__c` cascades to delete its `Order_Item__c` children, and roll-up summary fields would be possible (though none are currently defined).

---

### `Manufacturing_Event__e` — "Manufacturing Event" (Platform Event)
| Property | Value |
|----------|-------|
| Plural Label | Manufacturing Events |
| Event Type | `HighVolume` |
| Publish Behavior | `PublishAfterCommit` |
| Purpose | Streams real-time manufacturing status changes to subscribed clients |

**Fields**
| Field | Type | Notes |
|-------|------|-------|
| `Order_Id__c` | Text | Identifies which `Order__c` the status update applies to |
| `Status__c` | Text | Free-text status payload (mirrors `Order__c.Status__c` progression conceptually, but stored as plain text on the event) |

**Consumption**: Subscribed to client-side via `lightning/empApi` (`/event/Manufacturing_Event__e` channel) in the `orderStatusPath` LWC — see `business.md` Flow #2.

---

### `Case` (Standard Object — Extended)
Two custom fields extend the standard Case object for product-support scenarios:

| Field | Type | Notes |
|-------|------|-------|
| `Product__c` | Lookup → `Product__c` | Relationship name `Cases`; links a support case to a specific product |
| `Case_Category__c` | Picklist (restricted) | `Mechanical`, `Electrical`, `Electronic`, `Structural`, `Other` |

**List Views**: `My_Cases`

---

## Relationships Summary

| Parent | Child | Type | Relationship Name | Cascade/Sharing Behavior |
|--------|-------|------|-------------------|--------------------------|
| `Account` | `Order__c` | Lookup | `Orders` | Independent — Order can exist without strict Account dependency enforcement at the FK level |
| `Product_Family__c` | `Product__c` | Lookup | `Products` | Independent |
| `Product__c` | `Order_Item__c` | Lookup | `Order_Items` | Independent |
| `Product__c` | `Case` | Lookup | `Cases` | Independent |
| `Order__c` | `Order_Item__c` | **Master-Detail** | `Order_Items` | `Order_Item__c` sharing is `ControlledByParent`; deleting `Order__c` cascades delete to its `Order_Item__c` children |

---

## Automation

**None found.** No Apex Triggers, Flows, Process Builder processes, or Validation Rules exist in `force-app/main/default/`. All business logic (filtering, pagination, order summary calculation, status transitions, event publishing/subscribing) is implemented in:
- **Apex controllers** (`ProductController`, `OrderController`) — read-side query logic with `WITH USER_MODE` enforcement
- **LWC client-side logic** (`orderBuilder`, `orderStatusPath`) — write-side DML via Lightning Data Service (`lightning/uiRecordApi`), calculations, and platform-event subscriptions

This is a deliberate choice for a UI/integration-pattern sample app — there is no server-side enforcement of the `Order__c.Status__c` progression sequence or the order-summary calculation; both are implemented purely in the client/controller layer.

---

## List Views
| Object | List View | Purpose |
|--------|-----------|---------|
| `Product__c` | `ProductList` | Default product browsing list |
| `Product_Family__c` | `All_Product_Families` | All family records |
| `Order__c` | `All_Orders` | All reseller orders |
| `Case` | `My_Cases` | Cases owned by/relevant to current user |

---

*Sources: Local codebase analysis — `force-app/main/default/objects/**` (object and field metadata XML for `Product__c`, `Product_Family__c`, `Order__c`, `Order_Item__c`, `Manufacturing_Event__e`, `Case`), Apex controllers (`ProductController`, `OrderController`), LWC (`orderBuilder`, `orderStatusPath`)*
*Generated: 2026-06-08*
