---
description: Security patterns — FLS/CRUD enforcement, sharing, permission sets, guest user config
globs: ["**/*.cls", "**/permissionsets/**", "**/objects/**", "**/profiles/**", "**/sharingRules/**"]
alwaysApply: false
---

# Security Patterns

## Overview
E-Bikes layers three independent security mechanisms that **must work together** because the app is exposed to both internal users (via the `ebikes` Permission Set) and anonymous guest users (via the Experience Cloud guest profile + sharing rules): (1) **`WITH USER_MODE` enforcement in every SOQL query**, (2) **`with sharing` on every Apex class**, and (3) a **dedicated guest-user security package** (`guest-profile-metadata/`) deployed separately from the main source. New features that touch data access must consider all three layers.

---

## Layer 1: Apex-Level Enforcement

### `with sharing` — Mandatory on Every Class
All 9 Apex classes declare `public with sharing`. There are zero exceptions, and zero uses of `without sharing` or `inherited sharing`.

```apex
public with sharing class ProductController { ... }
public with sharing class OrderController { ... }
public with sharing class ProductRecordInfoController { ... }
```

**Rule: every new Apex class must declare `with sharing`** unless there's a specific, documented, reviewed reason to do otherwise (none exist in this codebase — treat any exception as exceptional).

### `WITH USER_MODE` — Mandatory on Every SOQL Query
Every single SOQL statement — static and dynamic — appends `WITH USER_MODE`, which enforces both **field-level security (FLS)** and **object-level CRUD** for the running user (critical because the running user may be an anonymous guest):

```apex
// Dynamic SOQL
result.records = Database.query(
    'SELECT Id, Name, MSRP__c, ... FROM Product__c ' + whereClause +
        ' WITH USER_MODE ORDER BY Name LIMIT :pageSize OFFSET :offset'
);
result.totalItemCount = Database.countQuery('SELECT count() FROM Product__c ' + whereClause);

// Static SOQL
return [SELECT Id, Qty_S__c, ..., Product__r.Name FROM Order_Item__c WHERE Order__c = :orderId WITH USER_MODE];
```

**Rule: append `WITH USER_MODE` to every SOQL query you write, including `Database.countQuery`/`Database.query` dynamic strings — no exceptions.** This is the project's primary mechanism for ensuring guest and internal users alike can only see/query what their profile and sharing rules allow — it replaces the older `Security.stripInaccessible()` / manual FLS-check patterns entirely.

### No DML in Apex (by Design)
There is no `insert`/`update`/`delete` DML in any non-test Apex class. All record mutation (creating Order Items, updating Order status, creating Cases) happens client-side via **Lightning Data Service** (`lightning/uiRecordApi`), which **automatically enforces FLS and CRUD** for the current user without requiring server-side checks. This significantly shrinks the Apex security surface area — **prefer LDS for CRUD operations over writing Apex DML wrappers**, both for security and for consistency with this project's pattern.

### `@AuraEnabled` Scope Discipline
- `Cacheable=true scope='global'` is used **only** for data that's identical across all users (product catalog — `ProductController.getProducts`, `getSimilarProducts`, `ProductRecordInfoController.getRecordInfo`)
- Plain `Cacheable=true` (no `scope='global'`) is used for user/record-specific data (`OrderController.getOrderItems`)

**Rule: never mark user-specific or record-specific data `scope='global'`** — that would risk cache leakage of one user's/account's data to another (especially dangerous with guest users sharing a cache).

---

## Layer 2: Permission Sets (Internal Users)

### `ebikes` Permission Set
Granted to internal users (assigned post-install via `sf org assign permset -n ebikes`). Key grants:

| Object | Create | Read | Edit | Delete | View All | Modify All |
|--------|--------|------|------|--------|----------|------------|
| `Account` | ❌ | ✅ | ❌ | ❌ | ✅ | ❌ |
| `Case` | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| `Order` (standard) | ❌ | ✅ | ❌ | ❌ | ✅ | ❌ |
| `Order_Item__c` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `Order__c` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `Product_Family__c` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `Product__c` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

**Pattern observed**: Permission grants follow a **least-privilege-by-domain** model — objects the user *manages* (Order, Order Item, Product, Product Family) get full CRUD + Modify All; objects the user only *references* (Account, standard Order) get read-only + View All. New permission sets should follow this same domain-ownership reasoning rather than blanket-granting full access.

**Field-level permissions**: Granted individually, field-by-field, for every custom field surfaced in the UI (e.g., all `Product__c` spec fields, `Order_Item__c.Price__c`/`Qty_*__c`, `Case.AccountId`/`Description`). All listed fields are `editable=true, readable=true` — **no read-only field grants** in this permission set (read-only object-level access on Account/Order is enforced at the object level, not field level).

**Tab visibility**: `Order__c`, `Product_Explorer`, `Product_Family__c`, `Product__c` tabs are explicitly set to `Visible`.

### `Walkthroughs` Permission Set
Also assigned post-install (`sf org assign permset -n Walkthroughs`) — supports the in-app guided walkthrough/prompt feature (see `force-app/main/default/prompts/`).

---

## Layer 3: Guest User Security (Experience Cloud)

This is the **most security-sensitive layer** — it governs what an anonymous internet visitor can see and do on the public "E-Bikes" community site. It lives in a **separate metadata package** (`guest-profile-metadata/`, deployed via its own command: `sf project deploy start --metadata-dir=guest-profile-metadata -w 10`), deliberately isolated from the main `force-app` deploy to avoid accidental guest-access changes during normal development.

### Components
| File | Purpose |
|------|---------|
| `profiles/E-Bikes Profile.profile` | The guest user profile — object/field permissions, password policy reference |
| `sharingRules/Product__c.sharingRules` | Guest sharing rule granting Read access to `Product__c` records |
| `sharingRules/Product_Family__c.sharingRules` | Guest sharing rule granting Read access to `Product_Family__c` records |
| `profilePasswordPolicies/*` | Password policy settings for the guest profile |
| `profileSessionSettings/*` | Session security settings for the guest profile |

### Guest Profile Object Permissions
| Object | Create | Read | Edit | Delete |
|--------|--------|------|------|--------|
| `Case` | ✅ | ✅ | ❌ | ❌ |
| `Product_Family__c` | ❌ | ✅ | ❌ | ❌ |
| `Product__c` | ❌ | ✅ | ❌ | ❌ |

**Pattern**: Guest users can **create Cases** (so anonymous visitors can submit support requests via `createCase`) but have **strictly read-only** access to the catalog (`Product__c`, `Product_Family__c`) — they can browse but never modify products. Notably, **`Case.Case_Category__c` and `Case.Product__c` are NOT readable** by the guest profile even though guests can create Cases — meaning the `createCase` LWC's category/product fields work for guest-created records via field-level create permission nuances or default values, but guests cannot subsequently *read back* those fields. **Be aware of this asymmetry when building guest-facing features that both write and re-display custom fields.**

### Guest Sharing Rules (`sharingGuestRules`)
Both `Product__c` and `Product_Family__c` use **criteria-based guest sharing rules** (not ownership-based), granting `Read` access to the `E_Bikes` guest user where `Name notEqual ''` (i.e., effectively all records with a name):

```xml
<sharingGuestRules>
    <fullName>Product_guest_visibility</fullName>
    <accessLevel>Read</accessLevel>
    <sharedTo><guestUser>E_Bikes</guestUser></sharedTo>
    <criteriaItems>
        <field>Name</field>
        <operation>notEqual</operation>
        <value/>
    </criteriaItems>
</sharingGuestRules>
```

**Rule: when exposing a new custom object to guest users, you need BOTH**:
1. Object + field permissions on the guest profile (`E-Bikes Profile.profile`)
2. A **`sharingGuestRules`** entry granting record-level access (criteria-based or ownership-based) — profile permissions alone are not sufficient because the org's sharing model (`ReadWrite` / `Public Read Only` / `Private`) still gates guest visibility without an explicit guest sharing rule

### Why This Is a Separate Deploy
The README explicitly calls out deploying guest-profile-metadata as its own step **after** publishing the Experience Cloud site (`sf community publish -n E-Bikes`) — guest profile metadata can only be reliably retrieved/deployed once the site exists and the guest user/profile is provisioned. This separation also creates a clear audit boundary: changes to public-facing guest access are isolated from regular feature development.

---

## Security Checklist for New Features

When adding a feature that touches data:

- [ ] Apex class declared `with sharing`?
- [ ] Every SOQL query (static AND dynamic) includes `WITH USER_MODE`?
- [ ] Can this be done via LDS (`lightning/uiRecordApi`) instead of Apex DML? (Prefer LDS — it auto-enforces FLS/CRUD)
- [ ] If `@AuraEnabled(Cacheable=true)`: is `scope='global'` appropriate (data identical for all users) or should it be omitted (user/record-specific data)?
- [ ] If guest users need access: have you updated **both** the guest profile (`guest-profile-metadata/profiles/E-Bikes Profile.profile`) **and** added/updated a `sharingGuestRules` entry?
- [ ] Does the internal `ebikes` permission set need new object/field grants, following the least-privilege-by-domain pattern (full CRUD for owned objects, read-only for referenced objects)?
- [ ] Have you considered the read-after-write asymmetry that exists for guest-created Case fields?

---

*Sources: Local codebase analysis — Apex classes (sharing declarations, `WITH USER_MODE` usage, `@AuraEnabled` scope), `force-app/main/default/permissionsets/ebikes.permissionset-meta.xml`, `guest-profile-metadata/profiles/E-Bikes Profile.profile`, `guest-profile-metadata/sharingRules/*.sharingRules`, and the README's documented deploy sequence for guest-profile metadata*
*Generated: 2026-06-08*
