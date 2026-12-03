# Assumptions and what I would improve

## Assumptions

**Registration and QC**

- The assignment's form has no password field, but agents must log in later. The registration form therefore asks for a password, so no temporary password ever needs to be emailed.
- One login per agency. The contact person is the agency's user; an agency is one row in `agencies` linked 1:1 to `users`.
- Both documents (trade licence and ID proof) are required. Website, GST/tax ID and IATA/TAAI number are optional.
- "Duplicate company" ignores case, spaces and punctuation, so "Coral Compass Travels" and "CORAL compass travels." count as the same company.
- An applicant who is not approved cannot log in to the portal, but still needs the status page. Entering their email and password on `/application` gives a limited 30-minute session that can only read (and, when changes are requested, edit) their own application. It cannot reach rates or bookings.
- QC transitions: Pending can be approved, rejected or sent back for more info. Changes Requested returns to Pending when the agent resubmits; QC can also approve or reject it directly. Rejected is final (the agent would apply again with corrected details). Approved accounts can be suspended and reactivated, which the login module's "Suspended" state implies.
- Rejection reasons and info requests are shown to the agent. QC staff names are not; agents see "Saffron Route QC team".
- When an agent replaces a document, the old file is kept and marked as replaced, so the audit history stays complete.
- Notifications are on-screen messages plus a mock email printed in the API console.

**Login**

- Sessions last 60 minutes with no silent refresh. The lock after 5 failed attempts lasts 15 minutes. Both are configurable in `.env`.
- QC admins are seeded, not self-registered.
- The password-reset link is shown on screen in development only, to make the mock flow demonstrable.

**Hotel booking**

- A booking is a request that is confirmed instantly. There is no payment, no inventory or allotment check, and no hotel-side confirmation.
- Rates are net, per room per night, in USD, and flat across dates (no seasons or weekend supplements). Tax is a percentage stored per hotel.
- The "net rate for the stay" on a hotel card is the cheapest room type that fits the party: `rate x nights x rooms`, before tax.
- A party fits a room type when `adults <= max_adults x rooms` and `children <= max_children x rooms`. Each room needs at least one adult.
- The agent's markup is a flat amount added on top of the net total. It changes the price the agent quotes their client, not what they owe the DMC.
- Prices are snapshotted on the booking, so later rate changes do not alter past bookings.
- Stays are limited to 30 nights and 9 rooms. A booking can be cancelled until the check-in date; cancellation is free.
- Hotel pictures are generated illustrations, to avoid real photos and brands.

## What I would improve with more time

1. **Rates and availability**: date-based rate plans, allotments and stop-sales, child age bands, and cancellation policies with deadlines and charges.
2. **Real email**: send through an SMTP provider with templates and a retry queue, plus email verification at registration.
3. **Stronger sessions**: refresh-token rotation with server-side revocation, optional two-factor login for QC staff, and CAPTCHA on registration.
4. **File handling**: virus scanning, object storage with short-lived signed URLs, and image re-encoding to strip metadata.
5. **Team accounts**: several users per agency with roles (owner, reservations, accounts), and finer QC roles (reviewer vs supervisor).
6. **QC workflow**: assignment, internal notes that are separate from agent-facing messages, SLA timers, and re-application after rejection.
7. **Scale**: server-side pagination on the QC list and bookings, search filtering fully in SQL, and database migrations with a migration tool instead of a single schema file.
8. **Quality**: frontend component tests and browser end-to-end tests, CI running lint and tests, structured logging and request IDs.
9. **Product**: PDF voucher download, booking amendments, multi-currency, credit limits and statements per agency.
10. **Deployment**: Docker Compose for one-command setup, HTTPS, and a production build served behind a reverse proxy.
