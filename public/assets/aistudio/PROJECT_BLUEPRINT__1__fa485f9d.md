# PROJECT_BLUEPRINT.md

# Gymnastics Class & Credit Management Web App

**Document status:** Designed --- pending implementation and
verification\
**Version:** 1.0\
**Primary language:** Thai UI; English identifiers and AI Studio
prompts\
**Last updated:** 2026-12-15

------------------------------------------------------------------------

## 1. Project Goal

Build a responsive web application for managing gymnastics classes,
guardian accounts, children under each guardian, course-credit baskets,
class bookings, attendance, and transaction history.

The system must support one guardian managing 1 to 30+ children,
individual or multi-child bookings, age-based class eligibility, and
consistent credit balances for Admin and Parent users.

The system is intended for real operational use, but each module must be
tested before it is considered verified.

## 2. Frozen Technology Decisions

  Area                 Decision
  -------------------- --------------------------------------------
  Frontend             React
  Build tool           Vite
  Styling              Tailwind CSS
  Authentication       Firebase Authentication --- Google Sign-In
  Database             Cloud Firestore
  Firebase plan        Spark (free)
  Firestore location   `asia-southeast1` (Singapore)
  Source control       GitHub
  Deployment           Netlify
  Security model       Level 2 --- Team / Internal
  UI approach          Clean, modern, energetic, mobile-first

### Cost and service constraints

-   Use Firebase Spark-plan services only: Firebase Authentication,
    Cloud Firestore, and other Spark-eligible Firebase features.
-   Do not enable billing or require a payment card.
-   Do not use Cloud Functions, Cloud Run, Cloud Storage, or other
    billable services unless the owner explicitly approves a change.
-   Do not put secrets, service-account credentials, private API keys,
    or privileged credentials in frontend code or Firestore.
-   Firebase web configuration is public client configuration, not a
    secret.
-   Netlify and GitHub usage must remain within the user's chosen free
    options and their current plan limits. Do not assume a feature is
    free without checking its current terms.
-   Create the Firestore database in Singapore only after confirming the
    location in the Firebase Console. Firestore location cannot be
    changed later.

## 3. Users, Roles, and Access

### 3.1 Admin

Admin capabilities: - View and manage guardian accounts. - Add guardian
email addresses to the approved-user list. - Manage child records when
operationally necessary. - Create course types and credit packages. -
Record payments and add purchased credits. - Create and manage classes,
age ranges, schedules, and capacity. - View class rosters. - Record
attendance, absence, and eligible cancellations. - View credit
transactions and audit history.

### 3.2 Parent / Guardian

Parent capabilities: - Sign in using the approved Google account. - View
and update permitted guardian profile fields. - Add and manage children
under their own guardian account. - Search and filter a large child
list. - View age-eligible classes for each child. - Book a class for one
or multiple eligible children. - View course-credit balances and booking
history. - Cancel bookings only within the configured cancellation
window.

Parents must never be able to grant themselves Admin access, change
credit balances directly, alter payment records, or read another
guardian's private data.

### 3.3 Account provisioning assumption

Firebase client SDKs cannot safely create arbitrary other users in
Firebase Authentication with Admin privileges. Under the
no-server/no-billing constraint:

1.  Admin records the guardian's Google email in an
    approved-user/guardian invitation record.
2.  Guardian signs in with Google using that email.
3.  The application associates the authenticated UID with the
    pre-approved guardian record through a secure, rules-permitted
    onboarding flow.
4.  Admin role assignment must be provisioned through a trusted setup
    process. Never let a user self-assign Admin in the browser.

The initial Admin bootstrap method must be confirmed before production
launch. Do not create a hidden frontend password or hard-code an Admin
UID as a substitute for secure provisioning.

## 4. Security Level

**Chosen level: Level 2 --- Team / Internal**

Required security properties: - Only approved Google accounts can access
the application. - Admin and Parent access is enforced by Firestore
Security Rules, not merely by hiding UI controls. - Parent data access
is scoped to the authenticated guardian's own records and children. -
Admin-only operations are protected by role checks. - Credit changes,
payment records, class capacity, and attendance changes cannot be
written by unauthorized Parent clients. - Validate all important fields
and state transitions in Security Rules where supported.

### Firestore Rules dependency

The user has not yet supplied `firestore.rules` and has explicitly said
that a future supplied rules file must not be modified.

Therefore: - Do not create, overwrite, edit, or deploy a replacement
`firestore.rules` file without explicit approval. - Before implementing
real data writes, inspect the actual rules supplied by the user. - If
the existing rules do not permit a required workflow, stop and explain
the conflict. Do not weaken, bypass, or work around the rules. - A UI
prototype using mock data may be built before the rules file is
available, but it is not production-secure and must be clearly labeled
as a prototype.

## 5. Core Workflows

### 5.1 Guardian onboarding

1.  Admin records guardian name, email, phone, and approved status.
2.  Guardian signs in with Google using the approved email.
3.  The system links the authenticated UID to the guardian record
    through a rules-compliant process.
4.  Guardian adds children and their dates of birth.
5.  Parent can view only their own guardian account and children.

### 5.2 Course purchase and credit top-up

1.  Admin selects a guardian.
2.  Admin selects a course type/package.
3.  Admin records purchased credits, payment date/reference, and
    optional expiry date.
4.  The system records an immutable credit-top-up transaction.
5.  The guardian's available balance updates from the authoritative
    database data.

Multiple purchases and multiple course types must be supported. Each
course basket is shared by all children belonging to that guardian, but
balances are separated by course type.

### 5.3 Class creation and age eligibility

Admin creates a class with: - Class name and course type. - Minimum and
maximum eligible age. - Start date/time and duration. - Maximum
capacity. - Booking status (open/closed). - Cancellation
deadline/policy.

Age must be calculated from the child's date of birth against the class
date, using a clearly defined timezone and date-boundary policy. Do not
rely on a manually typed age as the authoritative value when date of
birth is available.

### 5.4 Single-child and multi-child booking

1.  Parent selects a class.
2.  System lists only children who meet the class age range and are
    eligible to book.
3.  Parent may search, filter, select one child, or select multiple
    eligible children.
4.  Before committing, system checks:
    -   Class is open and booking deadline has not passed.
    -   Each selected child is eligible.
    -   None of the selected children already has an active booking for
        the same class.
    -   The guardian has enough credits in the matching course basket.
    -   Enough class seats remain for the entire requested group.
5.  The booking is all-or-nothing: if any check fails, none of the
    requested bookings are created and no credits are deducted.
6.  On success, create the booking records and debit the shared course
    basket atomically.

Example: booking 15 children requires at least 15 available credits in
the relevant course basket and at least 15 available seats. Otherwise
reject the entire booking request.

### 5.5 Cancellation and credit policy

Confirmed policy: - Booking: deduct one credit immediately per child. -
Cancellation before the configured deadline: cancel booking and return
one credit. - Cancellation after the deadline: no credit refund. -
Attendance completed: mark `Completed`; the consumed credit remains
consumed. - Absence: mark `Absent`; no credit refund. - Class
cancellation by Admin: define the affected bookings as cancelled and
return credits according to the class-cancellation policy. Record each
refund.

The cancellation deadline is a configurable business setting. Its exact
default duration remains to be confirmed.

### 5.6 Attendance

Admin opens a class roster and marks each booking: - `Booked` ---
confirmed booking, not yet attended. - `Completed` --- attended. -
`Absent` --- did not attend; no refund. - `Cancelled` --- cancelled;
refund depends on cancellation policy.

Attendance actions must be idempotent: repeated clicks or retries must
not consume or refund credits more than once.

## 6. Credit Accounting --- Source of Truth

### 6.1 Required invariant

For each guardian and course type:

`Available credits = total valid credits added - credits currently consumed or reserved`

The application must define booking-time deduction consistently. Under
this blueprint, booking immediately consumes one credit; a permitted
cancellation creates a compensating refund transaction.

Do not calculate balances from UI state or from a locally cached number
alone. Admin and Parent must read the same authoritative database
balance/ledger data.

### 6.2 Ledger principles

-   Every top-up creates a unique immutable credit transaction.
-   Every successful booking creates a unique debit transaction.
-   Every eligible cancellation creates a unique refund transaction.
-   Each transaction stores guardian ID, course type ID, amount, reason,
    related booking/class ID when applicable, actor UID, and server
    timestamp.
-   Corrections must be compensating transactions; do not silently
    rewrite historical transactions.
-   Use stable operation IDs/idempotency keys to prevent duplicate
    writes on retries.
-   Never allow a balance to become negative.

### 6.3 Atomicity and concurrency

Use Firestore transactions or batched writes only where their semantics
and Security Rules support the full operation. The transaction must read
the authoritative credit basket and class-capacity state, validate the
whole group, then write all booking and ledger changes as one atomic
operation.

Important limitations: - Firestore transactions can retry when documents
change concurrently. - Every document read required for validation must
occur before writes in the transaction. - A single class-capacity
document can become a contention point; test realistic simultaneous
booking volume. - Firestore Security Rules have access-call and
document-size limits. Design the data model and rule checks
accordingly. - Client-side transactions are not a substitute for
Security Rules. Rules must independently prevent unauthorized or invalid
state changes. - If the supplied rules cannot enforce the required
integrity under the Spark-only architecture, report the limitation and
ask the owner before proposing a paid or server-side alternative.

Do not promise literal "100% zero error." The design goal is
transactionally consistent accounting with tested invariants,
idempotency, and auditable corrections.

## 7. Proposed Firestore Data Model

This is a proposed logical model, not permission to create collections
before reviewing the user's Security Rules.

  ------------------------------------------------------------------------
  Collection              Document purpose        Important fields
  ----------------------- ----------------------- ------------------------
  `users`                 User profile and role   `uid`, `email`, `role`,
                                                  `guardianId`, `status`,
                                                  `createdAt`

  `guardians`             Guardian account        `name`, `email`,
                                                  `phone`, `authUid`,
                                                  `status`, `createdAt`

  `children`              Child profile           `guardianId`,
                                                  `firstName`, `nickname`,
                                                  `dateOfBirth`, `active`,
                                                  `createdAt`

  `courseTypes`           Course definitions      `name`, `description`,
                                                  `active`

  `creditBaskets`         Balance per guardian    `guardianId`,
                          and course type         `courseTypeId`,
                                                  `totalAdded`,
                                                  `totalDebited`,
                                                  `totalRefunded`,
                                                  `balance`, `updatedAt`

  `creditTransactions`    Immutable credit ledger `guardianId`,
                                                  `courseTypeId`, `type`,
                                                  `amount`, `operationId`,
                                                  `bookingId`, `actorUid`,
                                                  `createdAt`

  `classes`               Scheduled class         `name`, `courseTypeId`,
                                                  `minAge`, `maxAge`,
                                                  `startAt`, `endAt`,
                                                  `capacity`, `status`,
                                                  `cancellationDeadline`

  `bookings`              One child in one class  `classId`, `childId`,
                                                  `guardianId`,
                                                  `courseTypeId`,
                                                  `status`,
                                                  `debitOperationId`,
                                                  `createdAt`

  `auditLogs`             Administrative activity `actorUid`, `action`,
                          history                 `targetType`,
                                                  `targetId`, `summary`,
                                                  `createdAt`

  `settings`              Business rules          `timezone`, cancellation
                                                  policy and other
                                                  approved settings
  ------------------------------------------------------------------------

### Data-model notes

-   Use document IDs and indexed fields to avoid loading every record.
-   Query children by `guardianId`; paginate long lists.
-   Query bookings by guardian, child, class, and date as required.
-   Store timestamps consistently; display dates in the business
    timezone.
-   Do not store a single unbounded child array or booking array inside
    a guardian document.
-   If a balance summary is stored in `creditBaskets`, it must be
    updated atomically with its ledger transactions and reconciled
    against the ledger.
-   Exact collection names and fields become frozen only after review of
    Security Rules and approval of the data model.

## 8. User Interface and Screens

### 8.1 Shared UI principles

-   Clean, modern, energetic, family-friendly.
-   White base with blue, orange, or mint accents.
-   Mobile-first layout with large tap targets.
-   Thai interface labels and readable Thai font.
-   Ask whether dates should display in Buddhist Era (B.E.) or Common
    Era (A.D.) before finalizing date formatting.
-   Avoid unnecessary cards, nested panels, and excessive menus.
-   Provide loading, empty, error, and success states.
-   Child lists must support search, filters, and select-all for
    eligible results, with clear selection counts.

### 8.2 Parent screens

1.  Parent Dashboard --- credit baskets, next bookings, quick actions.
2.  My Children --- add/edit child profiles, search and filter.
3.  Class Schedule --- age-eligible classes and available seats.
4.  Booking --- select one or multiple children and confirm.
5.  My Bookings --- booking status and cancellation eligibility.
6.  Credit History --- course balances and top-up/debit/refund history.
7.  Profile --- guardian contact details.

### 8.3 Admin screens

1.  Admin Dashboard --- summary of guardians, classes, and upcoming
    attendance.
2.  Guardian Management --- search, view, approve, and manage guardians.
3.  Child Directory --- find children across guardians.
4.  Course & Credit Management --- course types, packages, top-ups, and
    ledger.
5.  Class Management --- create and manage classes and capacity.
6.  Class Roster --- attendance actions optimized for tablet/mobile.
7.  Audit Log --- searchable administrative and credit activity.

## 9. Reports and Reconciliation

Minimum Version 1 reporting: - Guardian list with credit balance by
course type. - Class roster and booking count/capacity. - Child booking
history. - Credit top-up, debit, and refund history. - Attendance totals
by class/date.

Admin and Parent credit views must use the same balance source. Provide
a reconciliation approach to compare basket summaries with ledger
totals.

## 10. Version 1 Scope

### MUST HAVE

-   Google sign-in and approved-user access.
-   Admin and Parent roles.
-   Guardian and child management.
-   Course types and credit top-ups.
-   Class creation with age range and capacity.
-   Single and multi-child booking.
-   Atomic credit and seat validation.
-   Booking cancellation and refund policy.
-   Attendance: Completed and Absent.
-   Credit ledger and basic audit history.
-   Responsive Parent and Admin screens.

### SHOULD HAVE

-   Search, filters, select eligible children, and select all eligible
    children.
-   Pagination or efficient list loading for large guardian/child
    datasets.
-   Admin summary dashboard.
-   Booking and credit history filters.

### COULD HAVE

-   In-app notifications.
-   Exportable reports.
-   Waitlist.

### LATER

-   Online payment gateway.
-   LINE integration.
-   Automated reminders.
-   Multiple branches and branch-level permissions.
-   Advanced analytics.

## 11. Modules and Milestones

  -----------------------------------------------------------------------
  Module                  Scope                   Status
  ----------------------- ----------------------- -----------------------
  1                       Foundation, navigation, Designed
                          responsive UI, mock     
                          data                    

  2                       Firebase setup, Google  Designed
                          authentication,         
                          role-aware access       

  3                       Firestore data model    Blocked pending rules
                          and Security Rules      review
                          compatibility           

  4                       Guardian and child      Planned
                          management              

  5                       Course types, credit    Planned
                          baskets, top-up and     
                          ledger                  

  6                       Class schedule and      Planned
                          atomic multi-child      
                          booking                 

  7                       Cancellation, refunds,  Planned
                          attendance, audit       
                          history                 

  8                       Dashboard, reports, QA, Planned
                          GitHub and Netlify      
                          deployment              
  -----------------------------------------------------------------------

No module is considered Tested or Verified until the user has run the
tests and reported the results.

## 12. Module Delivery Rules

-   Work on one module at a time.
-   Before each module, ask the user to save an AI Studio checkpoint or
    sync to GitHub.
-   Every prompt for an existing app must begin:
    `Modify the existing project. Do not create a new project.`
-   Modify only what is required. Preserve working features.
-   Do not rename approved collections, fields, routes, or components
    without approval.
-   No placeholder-only features.
-   After each prompt, provide 3--6 simple test steps in Thai.
-   Ask the user to report exact error text or a console screenshot when
    something fails.
-   For repairs, use: Problem → Evidence → Likely Cause → Impact →
    Minimum Fix → Regression Risk → Repair Prompt.
-   After each verified module, update `PROJECT_STATUS.md`.

## 13. Module 1 Definition of Done

-   React + Vite app structure is created.
-   Tailwind CSS is configured and working.
-   Responsive shared layout and role-specific navigation shells exist.
-   Parent and Admin screens are represented with clearly labeled mock
    data.
-   Mobile, tablet, and desktop layouts are usable.
-   Child list mock UI demonstrates search, filters, and multi-select
    for 30+ children.
-   No Firebase writes, real authentication, credit transactions, or
    real booking operations are implemented in Module 1.
-   No `firestore.rules` file is created or modified.
-   No secrets or service-account credentials are added.
-   The user can run and inspect the app before Module 2.

## 14. Open Decisions / Dependencies

These must be resolved before the relevant module: 1. Actual
`firestore.rules` file and compatibility review (not yet supplied). 2.
UI reference image (not yet supplied; visual styling can be refined
later). 3. Business timezone and date display: likely Thailand time;
confirm. 4. Date display preference: B.E. or A.D.; confirm. 5. Exact
cancellation deadline duration. 6. Class-cancellation refund policy
details. 7. Secure initial Admin bootstrap procedure. 8. Exact Firebase
project setup and Netlify deployment configuration.

## 15. Change Control

The technology decisions in Section 2 and the Level 2 security model are
frozen. Do not silently switch frameworks, hosting, authentication,
database location, or security level.

If a new requirement conflicts with the Spark-only constraint or the
supplied Security Rules, explain the trade-off and ask the owner before
changing architecture.

------------------------------------------------------------------------

**End of PROJECT_BLUEPRINT.md**
