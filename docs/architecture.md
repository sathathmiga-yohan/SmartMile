# Architecture

```mermaid
flowchart LR
    Browser["React public site and role-specific portals"] -->|Axios /api/v1| API["FastAPI routes and validation"]
    API --> Auth["Authentication and authorization"]
    API --> Booking["Booking and availability rules"]
    API --> Images["Validated image storage"]
    Auth --> Data["SQLAlchemy repositories"]
    Booking --> Data
    API --> Data
    Data --> DB[("MySQL 8 / InnoDB")]
    Alembic --> DB
    Images --> Disk["Local WebP upload directory"]
```

API routers validate input, declare authorization requirements and serialize explicit response models. The booking service controls time intervals, price snapshots and transitions. Repositories contain shared lookups, pagination and interval predicates. Alembic owns schema changes. Frontend session state holds bearer access tokens in memory, while the API rotates the HttpOnly refresh cookie.

## Future KYC

Start with a dedicated verification service keyed by `users.id`, with separate customer consent, verification state, review audit and retention policies. Add an explicit service-level eligibility check before confirmation or activation once rental policy is defined. Introduce private, access-controlled document storage separated from public vehicle photos. Add queued OCR and reviewer workflows at that point. The current system stores no identity documents or verification decisions.

