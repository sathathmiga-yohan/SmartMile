# Database

```mermaid
erDiagram
    USERS ||--o{ REFRESH_SESSIONS : holds
    USERS ||--o{ BOOKINGS : requests
    USERS ||--o{ AUDIT_LOGS : acts
    VEHICLES ||--o{ BOOKINGS : serves
    VEHICLES ||--o{ VEHICLE_IMAGES : displays
    CONTACT_INQUIRIES {
        int id PK
        string email
        datetime created_at
    }
    BOOKINGS {
        int id PK
        int customer_id FK
        int vehicle_id FK
        date start_date
        date end_date
        decimal price_per_day
        decimal total_amount
    }
```

Table creation uses Alembic revision `0001`, InnoDB and utf8mb4. Revision `0002` widens booking totals to support the full date and daily-rate ranges. The unique keys cover normalized user email, vehicle registration, booking reference and refresh-token hash. A composite index on vehicle, booking status and rental dates supports overlap checks.

Bookings restrict deletion of associated customers and vehicles. The vehicle delete route retains a vehicle with booking history and deactivates it when permitted. MySQL stores event timestamps as UTC by application convention and the API emits UTC offsets. Rental start and end fields are calendar dates in the configured operating timezone.

Availability writes take a lock on the vehicle first and reevaluate current committed booking data under READ COMMITTED. Confirmation and activation hold the lock through commit. Changes to fleet status use the same lock so maintenance or deactivation cannot race confirmed or active rentals. Customer deactivation and refresh rotation serialize on the user row.

The initial migration intentionally prevents a downgrade that would delete rental data. The API removes generated upload files after their database references are removed. A storage failure can leave an unreferenced file and is logged. Back up the runtime media directory alongside MySQL.



