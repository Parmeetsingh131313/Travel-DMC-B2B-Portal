# ER diagram

![ER diagram](er-diagram.png)

The same diagram as Mermaid source (GitHub renders it). The schema itself is in [`server/src/db/schema.sql`](../server/src/db/schema.sql).

```mermaid
erDiagram
    users ||--o| agencies : "agent owns"
    users ||--o{ audit_log : "actor"
    users ||--o{ notifications : "receives"
    users ||--o{ password_resets : "requests"
    users ||--o{ bookings : "booked_by"
    users |o--o{ agencies : "reviewed_by (QC)"
    agencies ||--|{ agency_documents : "uploads"
    agencies ||--o{ audit_log : "history"
    agencies ||--o{ bookings : "places"
    destinations ||--|{ hotels : "has"
    hotels ||--|{ room_types : "offers"
    hotels ||--o{ bookings : "booked at"
    room_types ||--o{ bookings : "booked as"

    users {
        serial id PK
        text role "agent | qc_admin"
        text name
        text email UK
        text password_hash "bcrypt"
        int failed_login_attempts
        timestamptz locked_until
        int token_version
        timestamptz last_login_at
        timestamptz created_at
    }
    agencies {
        serial id PK
        int user_id FK,UK
        text company_name
        text company_name_key UK
        text contact_person
        text phone
        text country
        text city
        text company_type
        int years_in_business
        text website "optional"
        text tax_id "optional"
        text iata_number "optional"
        text status "pending | approved | rejected | changes_requested | suspended"
        text status_reason
        int reviewed_by FK
        timestamptz reviewed_at
        timestamptz created_at
        timestamptz updated_at
    }
    agency_documents {
        serial id PK
        int agency_id FK
        text doc_type "trade_licence | id_proof"
        text original_name
        text stored_name UK
        text mime_type
        int size_bytes "max 5 MB"
        boolean is_current
        timestamptz uploaded_at
    }
    audit_log {
        serial id PK
        int agency_id FK
        int actor_id FK
        text action
        text from_status
        text to_status
        text comment
        timestamptz created_at
    }
    notifications {
        serial id PK
        int user_id FK
        text title
        text body
        boolean is_read
        timestamptz created_at
    }
    password_resets {
        serial id PK
        int user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz used_at
    }
    destinations {
        serial id PK
        text name UK
        text country
    }
    hotels {
        serial id PK
        int destination_id FK
        text name
        text slug UK
        smallint star_rating
        text location
        text description
        text image_url
        text_array amenities
        numeric tax_percent
        char currency
    }
    room_types {
        serial id PK
        int hotel_id FK
        text name
        text bed_type
        smallint max_adults
        smallint max_children
        numeric rate_per_night
        text_array inclusions
    }
    bookings {
        serial id PK
        text reference UK
        int agency_id FK
        int booked_by FK
        int hotel_id FK
        int room_type_id FK
        date check_in
        date check_out
        int nights
        smallint rooms
        smallint adults
        smallint children
        text lead_guest_name
        text_array other_guests
        text special_requests
        numeric rate_per_night "snapshot"
        numeric subtotal
        numeric tax_percent
        numeric tax_amount
        numeric net_total
        numeric markup_amount
        numeric selling_total
        text status "confirmed | cancelled"
        timestamptz cancelled_at
        timestamptz created_at
    }
```

## Design notes

- **users vs agencies**: `users` holds only what is needed to authenticate (both agents and QC staff). `agencies` holds the application and company profile, 1:1 with an agent user. The approval status lives on the agency.
- **audit_log** is append-only. Each QC action inserts a row in the same transaction that changes `agencies.status`, so the trail and the status cannot drift apart.
- **agency_documents** keeps replaced files (`is_current = false`) so reviewers can see what was originally submitted.
- **bookings** stores a price snapshot (`rate_per_night`, `subtotal`, `tax_amount`, `net_total`, `markup_amount`, `selling_total`). A CHECK constraint enforces `check_out > check_in` and `nights = check_out - check_in`.
- **Cancellation** is a status change plus `cancelled_at`; rows are never deleted.
- **Constraints**: status and role columns use CHECK constraints; emails and normalised company names have unique indexes; every relationship is a foreign key.
