# Security and operations

- Argon2id hashes passwords. JWTs expire quickly and are checked for signature, issuer, audience and session validity. User role and account status come from MySQL.
- Refresh secrets use high-entropy randomness and SHA-256 storage. Rotation revokes the previous session, logout revokes the presented session, and account deactivation revokes all account sessions.
- Refresh operations require the trusted Origin and custom CSRF header. CORS allows the configured frontend only. Use HTTPS and secure cookies in production. Serve the frontend and API on the same site.
- Booking endpoints constrain customers by ownership. Customer administration scopes lookups to the customer role. Field-level input validation and explicit output schemas restrict changes and sensitive data exposure.
- SQLAlchemy binds query values. Locking serializes fleet and booking updates. The request boundary limits body sizes. Image uploads validate MIME and decoded format, pixel count and dimensions. The server re-encodes photos to WebP using generated filenames.
- Configure a trusted TLS proxy, body and header limits, a frontend content security policy, access logging without body/token capture and a shared rate limit at the proxy for multi-worker use. The built-in authentication and inquiry limiter is per process and IP.
- Back up the database and upload directory together. Restrict migration credentials and administrative network access. Put generated secrets and backups in protected storage. Do not expose the test database or development servers publicly.

