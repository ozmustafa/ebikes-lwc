---
description: Apex coding patterns and conventions used in this project
globs: ["**/*.cls", "**/*.trigger"]
alwaysApply: false
---

# Apex Development Patterns

## Overview
This is a deliberately **small, focused Apex layer** (9 classes, ~290 lines total). Apex exists almost exclusively to expose **read-side, cacheable query endpoints** to LWC via `@AuraEnabled`. Write operations (create/update/delete) are handled client-side through **Lightning Data Service** — there is no Apex DML for `Order_Item__c`, `Case`, etc. This keeps Apex thin, cacheable, and easy to secure.

---

## Class Inventory & Roles

| Class | Type | Lines | Role |
|-------|------|-------|------|
| `ProductController` | Controller | 84 | Paginated/filterable product search + similar-products lookup |
| `OrderController` | Controller | 19 | Order line item retrieval |
| `ProductRecordInfoController` | Controller | 31 | Resolves a Product or Product Family by name to `{Id, sObjectType}` |
| `CommunitiesLandingController` | Controller (VF) | 12 | Routes users to the correct Experience Cloud landing page |
| `HeroDetailsPositionCustomPicklist` | Dynamic Picklist | 20 | Lightning App Builder custom property picklist (`VisualEditor.DynamicPickList`) |
| `PagedResult` | DTO | 13 | Generic pagination wrapper (`pageSize`, `pageNumber`, `totalItemCount`, `records`) |
| `TestProductController` | Test | 65 | Tests for `ProductController` |
| `TestOrderController` | Test | 29 | Tests for `OrderController` |
| `CommunitiesLandingControllerTest` | Test | 19 | Tests for `CommunitiesLandingController` |

**Convention**: Test class naming is **inconsistent** between `Test<ClassName>` (e.g., `TestProductController`, `TestOrderController`) and `<ClassName>Test` (e.g., `CommunitiesLandingControllerTest`) — both patterns appear; new tests should follow whichever sibling convention matches the class being tested, or default to `<ClassName>Test` (the more common modern Salesforce convention) if there's no existing sibling.

---

## Naming Conventions

| Element | Convention | Example |
|---------|-----------|---------|
| Controller classes | `<Domain>Controller` | `ProductController`, `OrderController` |
| DTO/wrapper classes | Descriptive noun, no suffix | `PagedResult` |
| Inner DTO classes | Nested `public class` inside the controller that uses them | `ProductController.Filters` |
| Test classes | `Test<ClassName>` (older) or `<ClassName>Test` (newer) — mixed | `TestProductController`, `CommunitiesLandingControllerTest` |
| Test data constants | `UPPER_SNAKE_CASE` `private static final String` | `PRODUCT_NAME1`, `PRODUCT_NAME2` |
| Methods exposed to LWC | `camelCase`, verb-first, descriptive | `getProducts`, `getSimilarProducts`, `getOrderItems`, `getRecordInfo` |

---

## Class-Level Patterns

### Sharing Declaration
**Always** declare sharing explicitly. Every class in this project uses:
```apex
public with sharing class ProductController { ... }
```
No class omits the sharing keyword or uses `without sharing`. This is a strict, consistent pattern — **always add `with sharing`** to new Apex classes unless there is a specific, documented reason not to (there are none in this codebase).

### Visibility
Controllers and DTOs are `public`. The single exception is `HeroDetailsPositionCustomPicklist`, which must be `global` because it extends `VisualEditor.DynamicPickList` (a platform requirement for Lightning App Builder dynamic picklists).

---

## `@AuraEnabled` Method Patterns

### Cacheable Reads (the dominant pattern)
Read-only methods exposed to LWC `@wire` are declared `static` and `@AuraEnabled(Cacheable=true scope='global')`:

```apex
@AuraEnabled(Cacheable=true scope='global')
public static PagedResult getProducts(Filters filters, Integer pageNumber) { ... }

@AuraEnabled(Cacheable=true scope='global')
public static Product__c[] getSimilarProducts(Id productId, Id familyId) { ... }

@AuraEnabled(Cacheable=true scope='global')
public static List<String> getRecordInfo(String productOrFamilyName) { ... }
```

- `Cacheable=true` — required for `@wire` usage and for guest-user/Experience-Cloud caching
- `scope='global'` — used consistently on Cacheable methods that must be cacheable across users/sessions (e.g., guest community visitors browsing the same product catalog)
- `OrderController.getOrderItems` uses `@AuraEnabled(Cacheable=true)` **without** `scope='global'` — likely because order data is user-specific and shouldn't be cached globally; **follow this distinction**: use `scope='global'` only for data that's identical for all users (catalog/product data), omit it for user/record-specific data (orders)

### Return Types
- Prefer **typed sObject arrays** (`Product__c[]`, `Order_Item__c[]`) or **custom DTOs** (`PagedResult`) over generic `Object`/`Map` types
- `PagedResult.records` is typed `Object[]` to stay generic across different sObject types — this is the one place generic typing is used, and only inside a reusable wrapper

---

## Filter / Parameter Object Pattern

Complex filter inputs use a **nested inner class** with `@AuraEnabled` properties using property syntax (`{ get; set; }`):

```apex
public class Filters {
    @AuraEnabled
    public String searchKey { get; set; }
    @AuraEnabled
    public Decimal maxPrice { get; set; }
    @AuraEnabled
    public String[] categories { get; set; }
    @AuraEnabled
    public String[] materials { get; set; }
    @AuraEnabled
    public String[] levels { get; set; }
}
```

This allows LWC to pass a structured filter object as a single parameter (matching `@salesforce/apex` wire adapter conventions for complex types) rather than many primitive parameters.

---

## SOQL Patterns

### Always Enforce User Mode
**Every single SOQL query in this codebase includes `WITH USER_MODE`** — no exceptions, including in the dynamic-query (`Database.query`) path:

```apex
result.records = Database.query(
    'SELECT Id, Name, MSRP__c, ... FROM Product__c ' +
        whereClause +
        ' WITH USER_MODE' +
        ' ORDER BY Name LIMIT :pageSize OFFSET :offset'
);
```
```apex
return [
    SELECT Id, Qty_S__c, Qty_M__c, ..., Product__r.Name
    FROM Order_Item__c
    WHERE Order__c = :orderId
    WITH USER_MODE
];
```

**This is a non-negotiable convention for this project — always append `WITH USER_MODE` to new SOQL queries**, whether inline or dynamic, to enforce field-level security and sharing rules for the running user (critical for Experience Cloud guest-user safety).

### Dynamic SOQL Construction
`ProductController.getProducts` builds a dynamic WHERE clause by collecting conditions into a `List<String>` and joining them:

```apex
String[] criteria = new List<String>{};
if (!String.isEmpty(filters.searchKey)) {
    key = '%' + filters.searchKey + '%';
    criteria.add('Name LIKE :key');
}
// ... more conditions appended ...
if (criteria.size() > 0) {
    whereClause = 'WHERE ' + String.join(criteria, ' AND ');
}
```
- Bind variables (`:key`, `:maxPrice`, `:categories`) are used inside the dynamic string — **never string-concatenate user input directly** into the query; always use bind variable syntax even in dynamic SOQL
- `Database.countQuery()` is used alongside `Database.query()` to compute `totalItemCount` for pagination — both share the same `whereClause`

### Relationship Traversal
Parent-field traversal uses standard `__r` relationship syntax in static SOQL:
```apex
SELECT Id, Qty_S__c, Price__c, Product__r.Name, Product__r.MSRP__c, Product__r.Picture_URL__c
FROM Order_Item__c
```

---

## Pagination Pattern

`ProductController` implements offset-based pagination with a fixed page size:
```apex
static Integer PAGE_SIZE = 9;
...
Integer pageSize = ProductController.PAGE_SIZE;
Integer offset = (pageNumber - 1) * pageSize;
PagedResult result = new PagedResult();
result.pageSize = pageSize;
result.pageNumber = pageNumber;
result.totalItemCount = Database.countQuery('SELECT count() FROM Product__c ' + whereClause);
result.records = Database.query(... + ' LIMIT :pageSize OFFSET :offset');
```
Reuse `PagedResult` for any new paginated list endpoint rather than inventing a new wrapper shape.

---

## Test Class Patterns

### `@testSetup` for Shared Data
Test data creation is centralized in a `@testSetup static void` method, building parent records before children:
```apex
@testSetup
static void createProducts() {
    Product_Family__c family = new Product_Family__c(Name = 'TestFamily', Category__c = 'Mountain');
    insert family;

    insert new List<Product__c>{
        new Product__c(Name = PRODUCT_NAME1, MSRP__c = 1000, ..., Product_Family__c = family.Id),
        new Product__c(Name = PRODUCT_NAME2, MSRP__c = 1200, ..., Product_Family__c = family.Id)
    };
}
```
- Bulk-insert related records via `List<>` literal in a single `insert` DML — avoid one-record-at-a-time inserts even in test setup
- Name constants (`PRODUCT_NAME1`, `PRODUCT_NAME2`) are declared once at class level and reused in both setup and assertions

### Assertions
Uses the modern `Assert` class (not legacy `System.assertEquals`):
```apex
Assert.areEqual(1, result.records.size());
Assert.areEqual(PRODUCT_NAME1, ((Product__c) result.records[0]).Name);
```
**Use `Assert.areEqual` / `Assert.isTrue` / etc. — not `System.assertEquals`** — for all new test assertions.

### Test Method Naming
`<methodUnderTest>_<expectedOutcome>` snake-style suffix:
```apex
static void getProducts_works() { ... }
static void getSimilarProducts_works() { ... }
```

### Test Structure (Arrange-Act-Assert, implicit)
Tests build inputs (filter objects, query base records), invoke the controller method directly (no `Test.startTest()`/`stopTest()` wrapping observed in these simple read-only tests), and assert on returned shape and content.

---

## Inline Documentation

Class-level Apex doc comments are sparse but present where the class purpose isn't obvious from its name:
```apex
/**
 * An apex page controller that takes the user to the right start page based on credentials or lack thereof
 */
public with sharing class CommunitiesLandingController { ... }
```
Method-level doc comments are largely absent from controllers (names are descriptive enough); reserve doc comments for non-obvious classes/integration points.

---

## Anti-Patterns to Avoid (per this project's standards)

- ❌ Omitting `with sharing` (every class in this project declares it explicitly)
- ❌ Omitting `WITH USER_MODE` from any SOQL query, static or dynamic
- ❌ String-concatenating user input into dynamic SOQL instead of using bind variables
- ❌ Writing Apex DML for operations LDS can handle client-side (this project deliberately keeps DML out of Apex for `Order_Item__c`/`Case` — only reads are server-side)
- ❌ Using `System.assertEquals` instead of `Assert.areEqual` in new tests
- ❌ Returning untyped `Object`/`Map<String, Object>` when a typed sObject array or DTO will do

---

*Sources: Local codebase analysis — all 9 classes in `force-app/main/default/classes/` (`ProductController.cls`, `OrderController.cls`, `ProductRecordInfoController.cls`, `CommunitiesLandingController.cls`, `HeroDetailsPositionCustomPicklist.cls`, `PagedResult.cls`, and their corresponding test classes)*
*Generated: 2026-06-08*
