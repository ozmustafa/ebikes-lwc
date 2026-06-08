# Project Overview

## Project Name
E-Bikes LWC Sample App — A Trailhead reference application demonstrating Lightning Web Components, Experience Cloud (Communities), and Salesforce platform integration patterns for a fictitious electric-bicycle manufacturer.

## Problem Statement
E-Bikes (a fictitious e-bike manufacturer) needs to let internal staff and external resellers browse its electric bicycle catalog, inspect product specs, and manage reseller orders through a modern, responsive UI. The app exists primarily as a **learning reference**: it shows how to build production-style Lightning Web Components, wire them to Apex, share state across components, and expose the same experience both internally (Lightning App) and externally (Experience Cloud site for guest/reseller users).

## Goals & Objectives
1. Demonstrate idiomatic LWC architecture: Lightning Message Service for cross-component communication, `@wire` to Apex, Lightning Data Service (LDS), pagination, and reusable presentational components.
2. Showcase a working Experience Cloud (Communities) site ("E-Bikes") that exposes the Product Explorer and related record pages to guest/external users with correct guest-profile security.
3. Provide a realistic data model (Product, Product Family, Order, Order Item, Manufacturing Event) that supports filtering, similar-product recommendations, and order/quantity breakdowns.
4. Serve as a teachable, test-covered codebase (Apex unit tests + Jest LWC tests + UTAM UI tests) for onboarding developers to Salesforce front-end development.

## Key Stakeholders
| Role | Responsibility |
|------|----------------|
| Product Owner | Salesforce Trailhead / Developer Relations team — maintains the sample as an educational asset |
| Technical Lead | Salesforce DX / LWC engineering team (trailheadapps org on GitHub) — keeps patterns current with platform releases |
| End Users | Internal sales/ops staff (Lightning app) and external resellers/guests (Experience Cloud "E-Bikes" site) |

## Target Users
- **Primary**: Internal Salesforce users (sales/ops) — browse products, manage Accounts, Orders and Cases via the "E-Bikes" Lightning app
- **Secondary**: External resellers / guest community members — browse the public Product Explorer, view product details and similar products, and submit Cases via the "E-Bikes" Experience Cloud site

## Constraints & Assumptions

### Technical Constraints
- Built on Salesforce DX with `force-app` as the single default package directory (API version 65.0/66.0)
- Requires Communities/Experience Cloud features enabled in the org (`enableNetworksEnabled`, `enableExperienceBundleMetadata`)
- Guest user profile metadata must be deployed separately (`guest-profile-metadata/`) to allow public access to Product Explorer pages and related objects
- Uses Platform Events (`Manufacturing_Event__e`, high-volume) for near-real-time manufacturing status updates — requires Pub/Sub API or CometD/EMP API subscription on the client

### Business Constraints
- Sample/demo app — not intended for production use; data and business rules are illustrative (e.g., fixed page size of 9 products, simple filter criteria)
- Designed to be installed fresh into a Scratch Org or Developer/Trailhead Playground org; assumes a "brand-new" environment to avoid metadata conflicts

### Assumptions
- Developers installing the app have Dev Hub access and the Salesforce CLI (`sf`) configured
- The "Lightning Lite" theme must be manually activated post-install (Setup → Themes and Branding) — not automatable via metadata deploy
- Sample data (`data/sample-data-plan.json`) seeds Accounts, Product Families, and Products needed for the UI to be meaningful

## Success Criteria
- [x] App deploys cleanly to a fresh Scratch Org via `sf project deploy start`
- [x] Permission sets (`ebikes`, `Walkthroughs`) grant the right object/field access to run the app end-to-end
- [x] Sample data imports and renders correctly in Product Explorer, Product Detail, and Order pages
- [x] Experience Cloud "E-Bikes" site publishes and is reachable by guest users
- [ ] All Apex and Jest unit tests pass with adequate coverage (validate via `sf apex run test` and `npm run test:unit`)

## Key Integrations
- **Lightning Message Service (LMS)** — `ProductSelected` and `ProductsFiltered` message channels coordinate state between Product Explorer, filter, tile-list, and detail components without parent/child coupling
- **Platform Events / Pub-Sub API** — `Manufacturing_Event__e` (high-volume platform event, `PublishAfterCommit`) feeds the optional "Pub Sub API demo" showing real-time manufacturing status on Orders
- **Experience Cloud (Communities)** — the "E-Bikes" Network/Site exposes Product Explorer, Product Detail, Record Detail/List, Search, and Case-creation routes to guest users via the `E_Bikes1` experience bundle
- **Lightning Data Service (LDS)** — used for record CRUD (e.g., `heroDetails`, `accountMap`) without custom Apex

## Timeline (if known)
N/A — this is an evergreen open-source sample app maintained by Salesforce (trailheadapps/ebikes-lwc), continuously updated to reflect current platform best practices rather than following a project release timeline.

---

## Architecture Snapshot (from codebase analysis)

### Custom Objects
| Object | Purpose |
|--------|---------|
| `Product__c` | E-bike catalog item (MSRP, category, level, material, picture URL, component specs, parent Product Family) |
| `Product_Family__c` | Grouping/category of related products (e.g., "Dynamo", "Fuse", "Electra", "Volt") |
| `Order__c` | Reseller order header, linked to Account, with Status |
| `Order_Item__c` | Line item on an order — quantities by size (S/M/L), price, linked Product |
| `Manufacturing_Event__e` | High-volume Platform Event broadcasting manufacturing status changes for an Order |
| `Case` (extended) | Standard object extended with `Case_Category__c` and `Product__c` custom fields for product-related support cases |

### Apex Controllers
- `ProductController` — paginated/filterable product search (`getProducts`) and similar-product lookup (`getSimilarProducts`), both `@AuraEnabled(Cacheable=true)` with `WITH USER_MODE` enforcement
- `OrderController` — retrieves order line items with related product info (`getOrderItems`)
- `CommunitiesLandingController`, `ProductRecordInfoController`, `HeroDetailsPositionCustomPicklist`, `PagedResult` — supporting controllers/DTOs

### LWC Components (17 total)
`accountMap`, `createCase`, `errorPanel`, `hero`, `heroDetails`, `ldsUtils`, `orderBuilder`, `orderItemTile`, `orderStatusPath`, `paginator`, `placeholder`, `productCard`, `productFilter`, `productListItem`, `productTile`, `productTileList`, `similarProducts`

### Apps & Sites
- **EBikes** Lightning App — internal app exposing Product Explorer, Accounts, Contacts, Products, Orders, Product Families
- **E-Bikes** Experience Cloud Site (network `E_Bikes1`) — public-facing community for resellers/guests with Product Explorer, Product Detail, Search, Record List/Detail, Case creation

---

*Sources: Local codebase analysis at `/Users/mustafa_oz/Documents/Claude Outputs/ebikes-lwc` (sfdx-project.json, package.json, force-app/main/default/** metadata, Apex classes, LWC components, permission sets, message channels, platform events, network/experience config)*
*Generated: 2026-06-08*
