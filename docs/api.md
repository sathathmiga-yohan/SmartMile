# API

All paths are relative to `/api/v1`. Swagger lists all request and response schemas. Errors use a `detail` string and a `fields` array for validation. Paged responses contain `items`, `total`, `page` and `page_size`. Monetary values are returned as decimal strings. Cookie operations require the configured Origin and `X-Velora-CSRF: 1`.

| Access | Method | Path |
| --- | --- | --- |
| Public | GET | /health |
| Public | POST | /auth/register |
| Public with origin check | POST | /auth/login, /auth/refresh, /auth/logout |
| Signed in | GET | /auth/me, /users/me |
| Signed in | PATCH | /users/me |
| Public | GET | /vehicles, /vehicles/{id}, /vehicles/{id}/availability |
| Public | POST | /contact |
| Customer | GET | /bookings, /bookings/{id} |
| Customer | POST | /bookings, /bookings/{id}/cancel |
| Administrator | GET | /admin/dashboard |
| Administrator | GET | /admin/vehicles, /admin/vehicles/{id} |
| Administrator | POST | /admin/vehicles, /admin/vehicles/{id}/images |
| Administrator | PATCH | /admin/vehicles/{id} |
| Administrator | DELETE | /admin/vehicles/{id}, /admin/vehicles/{id}/images/{image_id} |
| Administrator | GET | /admin/bookings, /admin/bookings/{id} |
| Administrator | PATCH | /admin/bookings/{id}/status |
| Administrator | GET | /admin/customers, /admin/customers/{id}, /admin/inquiries |
| Administrator | PATCH | /admin/customers/{id}/status |

Customer booking lists accept status filters and a period filter for upcoming and previous bookings.

Use the [Postman collection](Velora.postman_collection.json) with a local environment. Set `email` and `password` as protected Postman environment values. Sign in before making authenticated calls. Configure dates and IDs for your test data.


