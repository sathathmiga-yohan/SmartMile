# VELORA

VELORA is a local-first rental management application. Customers can compare the fleet, request available dates and manage bookings. Administrators manage inventory, images, customers, rental operations and contact inquiries.

## Stack

React, Vite, React Router, Axios, React Hook Form, Framer Motion and Lucide on the frontend. FastAPI, Pydantic, SQLAlchemy, Alembic and MySQL 8 with InnoDB on the backend. Pytest exercises the API and MySQL transactions. Playwright covers browser workflows.

## Setup

Use Python 3.11 or newer, Node.js 22, and MySQL 8. Start MySQL using your existing installation and sign in as an authorized database administrator. Create a dedicated schema and account only if they are new. If either name already exists, inspect the existing ownership and schema before proceeding. Substitute a unique strong password in the SQL client.

```sql
CREATE DATABASE velora_db CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'velora_user'@'127.0.0.1' IDENTIFIED BY '<unique-local-password>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
    ON velora_db.* TO 'velora_user'@'127.0.0.1';
```

Use a separate migration principal in production and grant the application only the data privileges it needs. URL-encode special characters in database URL passwords. Keep the frontend and backend on the same site with the same hostname spelling, such as `localhost` for both services, so refresh cookies work. The MySQL hostname may be different.

### Windows PowerShell

From the project root:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements-dev.txt
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
npm.cmd --prefix frontend ci
```

### Linux or macOS

From the project root:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env
npm --prefix frontend ci
```

On either platform, create the env files only if absent. Edit `backend/.env` with the actual database URL and a random secret of at least 32 characters, for example using `python -c "import secrets; print(secrets.token_urlsafe(48))"` privately. Change `VITE_API_BASE_URL` in `frontend/.env` if needed. Set `VITE_APP_TIMEZONE` to match the backend if you change the operating timezone. In production set `APP_ENV=production`, `COOKIE_SECURE=true` and the exact HTTPS `FRONTEND_URL`. Use the dependency environment's Python with the commands below.

### Migrate and run

From `backend/` with the virtual environment active, or replace `python` with `../.venv/Scripts/python.exe` on Windows or `../.venv/bin/python` on Linux:

```text
python -m alembic upgrade head
python -m alembic current
python -m scripts.create_admin
python -m scripts.seed_vehicles
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Alembic is the schema authority. The seed command is optional and idempotent by registration number. It adds 12 demonstration vehicles and generated illustrative photos. Use the administrator editor to upload photos of real inventory. Registration creates customer accounts. The administrator script prompts privately for credentials and creates a separate administrator.

In another terminal, from `frontend/` run `npm run dev` (or `npm.cmd run dev` in PowerShell). Open [VELORA](http://localhost:5173), [Swagger UI](http://localhost:8000/docs) or [API health](http://localhost:8000/api/v1/health).

## Verification

Create a separate, dedicated `velora_test_db` and grant privileges on that schema only to a dedicated test principal, using the SQL above with the database and username replaced. Use `backend/.env.test.example` as a guide for setting process environment variables. Set `APP_ENV=test`, `DATABASE_URL`, `VELORA_TEST_DATABASE_URL` and a random `JWT_SECRET_KEY`. Both URLs must point to the dedicated test database.

From `backend/`, run `python -m alembic upgrade head`, `python -m alembic check` and `python -m pytest -q`. Without the test database URL, Pytest runs unit/security checks and skips MySQL tests. Test records use unique identifiers and remain in the disposable test database between runs.

From `frontend/`, run `npm run lint` and `npm run build`. To run `npm run test:e2e`, start both services with the backend connected to the disposable test database, seed the demo fleet, and create a test administrator. Set `VELORA_E2E_ADMIN_EMAIL` and `VELORA_E2E_ADMIN_PASSWORD` in the test runner environment. Playwright defaults to system Google Chrome. Set `VELORA_CHROMIUM_CHANNEL=msedge` to use Microsoft Edge.

## Rental rules

Rentals cover a half-open period from pickup through the day before return. The API sets the customer, looks up the daily rate, calculates the Decimal total and saves a price snapshot. Rentals require at least one day. Date cutoffs use Asia/Colombo by default.

Pending requests can overlap. Confirmation rechecks the dates and locks the vehicle row so mutually exclusive bookings cannot both be confirmed. An administrator can activate a confirmed rental during its reserved dates if the vehicle is available, then complete it after activation. Customers can cancel pending requests and confirmed reservations before pickup. Confirmed or active rentals must be resolved before taking a vehicle out of service. Completed rental booking value describes the recorded rental amounts.

## Project layout

```text
backend/
  app/            FastAPI routers, settings, models, schemas, repositories and services
  alembic/        InnoDB schema migration
  scripts/        Interactive administrator creation and optional demo fleet
  tests/          Security, API and concurrency tests
  uploads/        Local runtime photo storage
frontend/
  public/images/  Local WebP artwork and illustrative fleet photos
  src/            Public, customer and administrator React routes and components
  e2e/            Responsive and rental lifecycle browser tests
docs/             Architecture, database, API, security and Postman collection
```

- [Architecture](docs/architecture.md)
- [Database](docs/database.md)
- [API reference](docs/api.md)
- [Security and operations](docs/security.md)
- [Postman collection](docs/Velora.postman_collection.json)

Contact form submissions go to the administrator inquiry inbox. Payments are outside the current scope. The architecture notes identify the integration points for future KYC.






## Production deployment setup

Connect the GitHub repository to a Railway service named `backend` with root directory `/backend`. Set the Railway variables from `backend/.env.production.example` using a fresh private MySQL database named `velora_db`, a schema-scoped account, and a new JWT secret. Enter the production values in the service settings. Mount an uploads volume at `/app/uploads`.

Use the backend settings in `.railway/railway.ts` or enter them in the Railway dashboard. Set the pre-deploy command to `python -m alembic upgrade head`, the start command to `python -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"`, and the health check path to `/api/v1/health`. The IaC file manages the backend deployment settings only. Set the repository source, root directory, volume, and production variables in Railway.

Set the Vercel project root to `frontend`, select the Vite preset, and add the public variables from `frontend/.env.production.example` in the Production environment. Use sibling HTTPS domains for the API and frontend so session cookies remain same-site. Set `FRONTEND_URL` to the exact frontend origin and `VITE_API_BASE_URL` to the public API URL ending in `/api/v1`. Use the production database and credentials for deployment.
