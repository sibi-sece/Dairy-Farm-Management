# Dairy Farm Management System

## Overview

A mobile-friendly dairy farm management application for cow and goat records,
breeding and mother-calf relationships, milk collection and bill OCR, expenses,
goat income, and a combined farm-finance dashboard. Cow and goat transactions
are stored separately; finance totals and charts are calculated from MongoDB
records.

The About page identifies the developer as **Sibiananth S/O Mahalingam**.

## Technology stack

- Frontend: React 19, React Router, Vite, Tailwind CSS, responsive SVG charts.
- Backend: Node.js ES modules, Express 5, Mongoose 9.
- Database: MongoDB Atlas (MongoDB-compatible deployments may also work).
- Uploads: Multer validation, Cloudinary for cow photos, temporary local storage
  for milk-bill OCR images.
- OCR: Tesseract.js with English recognition data.

## Structure

- `frontend/src/pages/` contains dashboard, cow/goat, finance, and About pages.
- `frontend/src/components/` contains shared forms, navigation, and charts.
- `frontend/src/i18n/` and `frontend/src/context/` provide English/Tamil UI text
  and language state.
- `backend/src/config/` contains database and Cloudinary configuration.
- `backend/src/controllers/`, `routes/`, `models/`, and `utils/` contain the API
  implementation, MongoDB schemas, and validation/calculation helpers.
- `backend/uploads/milk-bills-temp/` is used for temporary OCR uploads and is
  excluded from Git.

## Prerequisites

- Node.js 20.19+ (or 22.12+) and npm.
- MongoDB Atlas cluster and a database connection string.
- Cloudinary account credentials to upload cow photos.
- Network access to the configured MongoDB Atlas cluster. Atlas Network Access
  must allow the development machine's current public IP.

## Installation and local setup

Install dependencies separately in both applications:

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

Edit `backend/.env` locally and provide `MONGODB_URI`. The example file uses
placeholders only. Set `PORT` and `CORS_ORIGIN` as required. `CORS_ORIGIN` can
contain a comma-separated list of exact frontend origins; do not use a wildcard
for a public deployment.

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
`CLOUDINARY_API_SECRET` for cow-photo uploads. These values must remain in the
backend environment and must never be added to frontend `VITE_*` variables.
If offline OCR is required, set `TESSERACT_LANG_PATH` to a directory containing
`eng.traineddata`. Otherwise, the first OCR request downloads English
recognition data and therefore needs network access.

In another terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

The frontend is served at `http://127.0.0.1:5173` and proxies `/api` requests to
`http://localhost:3000`. To start the backend, use a separate terminal:

```powershell
cd backend
npm run dev
```

For deployment, set the frontend build-time variable
`VITE_API_BASE_URL` to the backend API URL, including `/api` (for example,
`https://<render-service>.onrender.com/api`). The frontend also appends `/api`
when given only a bare backend origin. Set the backend `CORS_ORIGIN` to the exact
frontend origin (for example, `https://<project>.vercel.app`). Changes to
`VITE_API_BASE_URL` require a new frontend deployment.

For Vercel, set the project Root Directory to `frontend`. The Vercel rewrite in
`frontend/vercel.json` serves the Vite SPA entry point for client-side routes
such as `/login`, so direct navigation and page reloads resolve correctly.

The backend connects to MongoDB before it starts listening. If startup reports
`MongooseServerSelectionError` / `ReplicaSetNoPrimary`, check Atlas IP
allowlisting, cluster availability, DNS/network access to port 27017, and the
connection string. The application does not use mock financial data or a local
fallback database.

## Admin authentication (Stage 12)

The app allows one Admin account. When no Admin exists, open
`http://127.0.0.1:5173/setup` and create the account with a name, email,
username, and password. Passwords must be 12–72 UTF-8 bytes and are stored as
bcrypt hashes. There is no default account or password. Once setup
completes, public registration is closed; subsequent visits to `/setup` go to
the Login page.

The browser receives a random, opaque session cookie marked `HttpOnly` and
`SameSite=Strict`; the session token hash and one-hour expiry are stored in
MongoDB. In production (`NODE_ENV=production`) the cookie is also `Secure`,
so serve the app over HTTPS. Mutating API requests require a CSRF token held
only in frontend memory. Login and initial setup requests are rate limited.
Login is limited to 10 failed attempts per IP per 15 minutes; setup is limited
to 5 requests per IP per 15 minutes. The limiter uses per-process memory, so a
multi-instance deployment would need a shared rate-limit store.
No authentication or session secret is exposed through Vite variables; the
session token is generated with Node's cryptographic random generator.

Set `MONGODB_URI` as before and configure `CORS_ORIGIN` as an exact,
comma-separated list of frontend origins (for local development, the example
includes `http://127.0.0.1:5173` and `http://localhost:5173`). Do not use
wildcard origins with credentials. Existing cow, goat, milk, OCR, expense,
income, finance, and dashboard data is not changed by enabling authentication.

## Milk management (Stage 6)

Milk records are stored in MongoDB with one record per calendar date and session.
Dates use `YYYY-MM-DD` in API requests and are stored as UTC midnight so the
calendar day remains stable across time zones. The interface displays dates as
`DD-MM-YYYY` and computes current-day totals in `Asia/Kolkata`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/milk` | Create one milk record |
| `GET` | `/api/milk?date=YYYY-MM-DD` | List a date's records |
| `GET` | `/api/milk?from=YYYY-MM-DD&to=YYYY-MM-DD` | List an inclusive date range |
| `GET` | `/api/milk/:id` | Get a record |
| `PUT` | `/api/milk/:id` | Update a record |
| `DELETE` | `/api/milk/:id` | Delete a record |
| `POST` | `/api/milk/bulk` | Save up to 14 records without replacing existing records |
| `GET` | `/api/milk/summary?date=YYYY-MM-DD` | Get daily, weekly, and monthly totals |

Individual record body:

```json
{
  "date": "2026-12-13",
  "session": "Morning",
  "litres": 8.5,
  "fat": 4.2,
  "snf": 8.6,
  "ratePerLitre": 41.18,
  "notes": "Optional"
}
```

The API calculates and stores `totalAmount` from litres × rate per litre,
rounded to the nearest paise. A client-supplied `totalAmount` is ignored.
Older records without a rate retain their original total when edited without
entering a rate; the rate can be added later to enable calculated totals.

Bulk requests use `{ "records": [ ...individual record bodies... ] }`.
Successful bulk requests return `201`; partially successful requests return
`207` with inserted records and per-row failures; requests where every row
fails return `400` with the same failure details. Duplicate date/session
records are rejected with `409`.

## Milk bill OCR (Stage 7)

Milk bill uploads use the existing `MilkRecord` model and validation. The bill
image is stored only under `backend/uploads/milk-bills-temp/`; it is not sent to
Cloudinary or returned as a local path. Uploads expire after 24 hours, with
cleanup performed at backend startup and hourly. A successful confirmation
removes the image after all submitted records have been saved. Cancel the review
to remove it immediately. Partial or failed saves retain the image for retry.

The backend uses Tesseract.js with its English OCR model. By default Tesseract
downloads its language data from the jsDelivr CDN when first needed, so the
backend needs network access for the first OCR request. For offline use, set
`TESSERACT_LANG_PATH` in `backend/.env` to a local directory containing
`eng.traineddata`. OCR values are suggestions, can be missing or uncertain, and
must be checked by the user. The UI is available in English and Tamil. This
application currently has no authentication middleware, so these routes follow
the same access policy as the existing milk APIs.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/milk/bill-uploads` | Upload one `bill` image and get OCR suggestions |
| `POST` | `/api/milk/bill-uploads/:uploadId/confirm` | Save reviewed records using existing milk validation |
| `DELETE` | `/api/milk/bill-uploads/:uploadId` | Cancel review and remove the temporary image |

Upload a bill in Postman as `form-data` with key `bill` and type `File`.
Supported images are JPEG/JPG, PNG and WebP, up to 5 MB. The response includes
an opaque `uploadId` and extracted `records`; it does not expose a filesystem
path. Missing values are `null` or an empty session and uncertain fields are
listed in `uncertainFields`.

Confirm records with a JSON body such as:

```json
{
  "records": [
    {
      "date": "2026-12-13",
      "session": "Morning",
      "litres": 8.5,
      "fat": 4.2,
      "snf": 8.6,
      "ratePerLitre": 41.18,
      "totalAmount": 999
    }
  ]
}
```

Use the `uploadId` from the upload response in the confirmation URL. The
backend ignores the submitted total and independently calculates litres × rate
per litre to paise precision. A `201` means every row was saved; `207` reports
partial success and per-row failures; `400` means none were saved or the
request was invalid. Existing date/session records are never overwritten.
The API uses a MongoDB transaction when supported; standalone MongoDB falls
back to the existing per-record partial-save behavior. Delete the upload with
the `DELETE` endpoint to cancel without saving.

Suggested Postman checks:

1. Upload a clear bill and a multi-date bill; verify each returned OCR suggestion
   before submitting.
2. Try a non-image file, a file with a mismatched image signature and an image
   larger than 5 MB; each must be rejected.
3. Confirm an edited valid row, then verify it through `GET /api/milk?date=...`
   and confirm the stored total is calculated by the API.
4. Confirm duplicate date/session rows and verify they are reported without
   overwriting existing records.
5. Cancel an upload and retry its `uploadId`; it should no longer be available.
6. Submit a batch with a valid and invalid row; verify per-row failure details
   and that the source image remains available for retry.
7. Recheck manual entry (`POST /api/milk`) and weekly entry
   (`POST /api/milk/bulk`) to confirm the Stage 6 paths remain available.

## Cow expenses (Stage 8)

Cow expenses are stored separately from milk income in MongoDB. Expense dates
use `YYYY-MM-DD` in API requests and are stored as UTC midnight; the dashboard
uses the `Asia/Kolkata` calendar day for today, and displays dates as
`DD-MM-YYYY`. Weekly totals use Monday through Sunday. Expense changes never
modify `MilkRecord` documents.

Purchased cows also create one linked `Cow Purchase` expense. The cow form
requires purchase price and date; editing either updates that linked expense.
Own-born cows do not create one. Deleting a cow detaches (but retains) its
purchase expense and cow identifier. Automatically managed purchase expenses
cannot be edited or deleted from the general expense list.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/cow-expenses` | Create an expense |
| `GET` | `/api/cow-expenses` | List expenses; optional `from`, `to`, and `search` query parameters |
| `GET` | `/api/cow-expenses/:id` | Get one expense |
| `PUT` | `/api/cow-expenses/:id` | Update an expense |
| `DELETE` | `/api/cow-expenses/:id` | Delete an expense |
| `GET` | `/api/cow-expenses/summary?date=YYYY-MM-DD&from=YYYY-MM-DD&to=YYYY-MM-DD` | Aggregate daily, weekly, monthly, and selected-range expense totals |

Create and update requests use the following JSON shape. `unit` must be `kg`,
`litre`, `number`, or `other`; quantity must be greater than zero and amount
must be non-negative.

```json
{
  "date": "2026-12-14",
  "name": "Green Fodder",
  "quantity": 50,
  "unit": "kg",
  "amount": 500,
  "notes": "Optional"
}
```

In Postman, create a record with `POST http://localhost:3000/api/cow-expenses`,
then verify it using `GET /api/cow-expenses?from=2026-12-14&to=2026-12-14`
and `GET /api/cow-expenses/summary?date=2026-12-14&from=2026-12-14&to=2026-12-14`.
Use the returned `id` for `GET`, `PUT`, and `DELETE`. Try an invalid calendar
date, zero quantity, and negative amount and verify each returns `400`. These
endpoints only read or modify cow expense records; milk income continues to be
calculated independently from milk records.

## Goat finances and farm dashboard (Stage 9; inventory integration in Stage 11)

Goat income and goat expenses use separate MongoDB collections and APIs. Goat
manual count changes do not create financial transactions. Goat Sale and Kid
Sale income records adjust their respective inventory counts as described below.
The combined dashboard reads milk income from `MilkRecord` (including legacy
`amount` records), cow expenses from `CowExpense`, and goat transactions from
their respective collections; it does not copy or duplicate cow records.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/goat-income` | Create goat income |
| `GET` | `/api/goat-income?from=YYYY-MM-DD&to=YYYY-MM-DD` | List goat income; date range is optional |
| `PUT` | `/api/goat-income/:id` | Update goat income |
| `DELETE` | `/api/goat-income/:id` | Delete goat income |
| `POST` | `/api/goat-expenses` | Create goat expense |
| `GET` | `/api/goat-expenses?from=YYYY-MM-DD&to=YYYY-MM-DD` | List goat expenses; date range is optional |
| `PUT` | `/api/goat-expenses/:id` | Update goat expense |
| `DELETE` | `/api/goat-expenses/:id` | Delete goat expense |
| `GET` | `/api/finance/summary?from=YYYY-MM-DD&to=YYYY-MM-DD` | Cow, goat, and overall totals for the inclusive range |
| `GET` | `/api/finance/trends?from=YYYY-MM-DD&to=YYYY-MM-DD` | Monthly actual-record totals for charts |

Goat income body:

```json
{
  "date": "2026-12-16",
  "category": "Goat Sale",
  "description": "Two adult goats",
  "quantitySold": 2,
  "requestId": "client-generated-unique-sale-request-id",
  "amount": 12500,
  "notes": "Optional"
}
```

Goat expense body:

```json
{
  "date": "2026-12-16",
  "name": "Goat Feed",
  "quantity": 20,
  "unit": "kg",
  "amount": 700,
  "notes": "Optional"
}
```

For both goat transaction types, date, category/name, and non-negative amount
are required. General quantity is optional but, when supplied, must be greater
than zero. Unit is optional and must be `kg`, `litre`, `number`, or `other`
when supplied. Income description and notes are optional.

### Goat inventory and sales (Stage 11)

Goat inventory stores `adultGoatCount` and `kidCount` independently; total
inventory is their sum. Each has separate edit/add/decrease routes and history.
The previous `currentCount` and its history remain unchanged. Because the old
field's adult/kid meaning is unknown, it is not copied into either new count;
enter verified counts through the new routes.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/goat-count` | Read adult, kid, total, and preserved legacy counts |
| `GET` | `/api/goat-count/history/adult` | Read adult inventory history |
| `GET` | `/api/goat-count/history/kid` | Read kid inventory history |
| `POST` / `PUT` | `/api/goat-count/adult/add`, `/adult/decrease`, `/adult` | Add/decrease/edit adult inventory |
| `POST` / `PUT` | `/api/goat-count/kid/add`, `/kid/decrease`, `/kid` | Add/decrease/edit kid inventory |

Goat Sale and Kid Sale require a positive whole-number `quantitySold` and a
client-generated `requestId`. Each sale and its matching inventory update run
in a MongoDB transaction; insufficient stock is rejected. Reusing the request
ID returns the already-created sale rather than deducting inventory again.
Editing a sale reverses its prior adjustment before applying the new category
and quantity. Deleting a sale restores inventory once and marks the income
record voided instead of removing its financial history; voided amounts are
excluded from dashboard totals. Transactional sale APIs return `503` without
writing a sale if the MongoDB deployment does not support transactions.

The finance summary response contains `cow`, `goat`, and `overall` objects, each
with `income`, `expenses`, and `profitLoss` values. It also includes `hasData`,
which remains true when actual transactions exist even if their amount is zero.
Trends return a `months` array with cow/goat income and expense totals, combined
income/expenses, and profit/loss. A missing range defaults to the current
Asia/Kolkata calendar month; supplying only one of `from` and `to` is invalid.
Dates use `YYYY-MM-DD` and inclusive calendar-day boundaries in Asia/Kolkata.
The interface displays dates as `DD-MM-YYYY` and currency in INR.

Suggested Postman checks:

1. Create Goat Sale and Kid Sale records through `POST /api/goat-income` with
   positive integer `quantitySold` and a unique `requestId`; create Goat Feed
   and Medicine through `POST /api/goat-expenses`.
2. Verify each with a date-filtered `GET`; update a goat income and expense
   using their returned `id`s, then confirm the changed values with `GET`.
3. Delete a non-sale transaction and verify it is absent from the list. Delete a
   sale and verify it is marked voided, retained for history, and its stock is
   restored only once.
4. Call `/api/finance/summary?from=2026-12-01&to=2026-12-31` and verify
   goat profit/loss is goat income minus goat expenses; cow totals remain based
   only on MilkRecord and CowExpense. Verify overall totals are the sum of the
   cow and goat totals.
5. Call `/api/finance/trends` with the same range and confirm monthly values
   reflect the same stored records. Change the range in the interface and
   verify all totals/charts update.
6. Submit an invalid calendar date, negative/NaN amount, zero quantity, invalid
   unit, malformed ObjectId, reversed range, and a range with only one bound;
   verify invalid inputs return `400`.
   Also try zero, negative, decimal, nonnumeric, and over-stock sale quantities.
7. Restart the backend and repeat GET checks to confirm MongoDB persistence.
   Change goat counts and verify this does not create financial transactions.

The UI provides Today, This Week (Monday through Sunday), This Month, and
Custom Date Range filters, plus separate Goat Income and Goat Expense pages.
Create/update/delete actions reload the list; returning to the dashboard
re-queries summary and trend data from MongoDB.

## API endpoint summary

All API routes are under `/api`. The frontend uses the Vite proxy for local
development; direct requests can use `http://localhost:3000`.

| Area | Methods and endpoints |
| --- | --- |
| Health | `GET /api/health` |
| Authentication | `GET /api/auth/session`; `POST /api/auth/setup` (only before an Admin exists); `POST /api/auth/login`; `POST /api/auth/logout` |
| Cows and photos | `GET`, `POST /api/cows`; `GET`, `PUT`, `DELETE /api/cows/:id` |
| Breeding | `GET`, `POST /api/cows/:cowId/inseminations`; `PUT`, `DELETE /api/inseminations/:id`; `GET`, `POST /api/semen-colour-mappings`; `PUT`, `DELETE /api/semen-colour-mappings/:id` |
| Mother and calf | `GET /api/cows/:id/relationships`; `POST /api/cows/:motherId/calves`; `DELETE /api/cows/:motherId/calves/:calfId` |
| Goat count | `GET /api/goat-count`; `GET /api/goat-count/history` and `/history/:animalType`; adult/kid `POST .../:animalType/add`, `POST .../:animalType/decrease`, `PUT .../:animalType` |
| Milk and OCR | `GET`, `POST /api/milk`; `GET`, `PUT`, `DELETE /api/milk/:id`; `POST /api/milk/bulk`; `GET /api/milk/summary`; `POST /api/milk/bill-uploads`; `POST /api/milk/bill-uploads/:uploadId/confirm`; `DELETE /api/milk/bill-uploads/:uploadId` |
| Cow expenses | `GET`, `POST /api/cow-expenses`; `GET`, `PUT`, `DELETE /api/cow-expenses/:id`; `GET /api/cow-expenses/summary` |
| Goat income | `GET`, `POST /api/goat-income`; `PUT`, `DELETE /api/goat-income/:id` |
| Goat expenses | `GET`, `POST /api/goat-expenses`; `PUT`, `DELETE /api/goat-expenses/:id` |
| Farm finance | `GET /api/finance/summary`; `GET /api/finance/trends` |

Use the detailed sections above for request fields, date filters, OCR
confirmation behavior, and Postman examples. API date values use
`YYYY-MM-DD`; the user interface displays `DD-MM-YYYY` and formats currency
in INR.
Only health and the listed authentication endpoints are public. All business
API routes, including breeding, mother-calf relationships, semen mappings,
goat inventory, milk/OCR, expenses, income, and finance, require the Admin
session. Unsafe authenticated requests also require the CSRF header.

## Testing

Run the backend unit and integration tests, then frontend lint and production
build:

```powershell
cd backend
npm test

cd ..\frontend
npm run lint
npm run build
```

The backend tests use Node's built-in test runner. The auth integration test
uses a real MongoDB database and is skipped unless `AUTH_TEST_MONGODB_URI` is
set to a dedicated disposable database whose name contains `test` (for
example, `mongodb://127.0.0.1:27017/dairy_farm_auth_test`). It clears only the
Admin and auth-session collections in that test database. Never point it at
the application or personal farm database.

For API/Postman tests and browser workflows, start both services and use a
reachable MongoDB cluster.
Do not use production or personal farm records for destructive test cases.
For OCR tests, check the review values before confirmation: OCR output is only
a suggestion and saving occurs after user confirmation.

## Known limitations and deployment preparation

- Stage 12 authentication is implemented and locally testable, but this is not
  a deployment-readiness or security-readiness claim. Production HTTPS,
  production-origin CORS, operational monitoring, backup/restore, and
  environment-specific end-to-end behavior still require verification.
- Cow-photo uploads require valid Cloudinary credentials. OCR uses the English
  language model; online model download is needed on first use unless a local
  `eng.traineddata` path is configured.
- The backend requires MongoDB at startup. Database connection failures prevent
  the API from listening; no in-memory or mock-data fallback is provided.
- Live persistence, Atlas-backed CRUD, and OCR confirmation require configured
  external services and must be validated in the target environment.

Before any deployment:

1. Review the authentication implementation and verify the session, CSRF, and
   cookie behavior using the actual production origin and HTTPS.
2. Keep `.env` files and all real credentials out of source control; use a
   deployment secret manager and rotate any credentials that may have been
   exposed.
3. Configure exact production CORS origins, HTTPS, secure upload limits, and
   appropriate network restrictions for MongoDB Atlas and Cloudinary.
4. Configure MongoDB backups, retention, monitoring, and restore procedures.
5. Verify production build, backend tests, Atlas connectivity, photo uploads,
   OCR cleanup, finance totals, and mobile layouts against a non-production
   dataset.
6. Review logging, error reporting, rate limits, privacy requirements, and
   operational alerts before public access.

