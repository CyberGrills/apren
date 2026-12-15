# 7EVEN frontend ↔ apren-backend contract alignment

Status: assessment only; no runtime adapter is approved by this document.
Date: 2026-12-07
Frontend reference: `docs/7even/API_CONTRACT.md`
Backend reference: `AJBrownson/apren-backend/API.md` (v1)

## Verified contract differences

| Capability | Frontend platform contract | Backend v1 contract | Integration consequence |
|---|---|---|---|
| API base | `/api` | `/v1` (health routes are root `/health`, `/ready`) | Separate base URL and route adapter required |
| Auth | Server session cookie; browser credentials and CSRF header | Supabase access token as Bearer; `app_metadata.role` authority | No implicit cookie-to-bearer conversion; identity/token exchange must be designed and verified |
| Success envelope | `{ data: T }`; list data is array | `{ data: T }`; paginated list data plus `nextCursor` | Normalize pagination deliberately |
| Errors | Frontend `ApiErrorBody` | `{ error: { code, message, details, requestId } }` | Error mapper must use stable `code`, not message |
| Public listings | `GET /api/offerings`, offering DTOs | `GET /v1/listings`, listing DTOs, cursor pagination | DTO translation and field mapping required |
| Listing detail | `GET /api/offerings/:id` | `GET /v1/listings/:slug` | Identifier semantics differ (ID vs slug) |
| Availability | stay quote/rate plan and inventory-window concepts | `GET /v1/listings/:id/availability`, RoomInventory by date | Room-type and date mapping needed; no dual writes |
| AI search | `POST /api/ai/interpret-search`, `{ message }` | `POST /v1/search/ai`, `{ query, lang? }` | Request and response DTOs differ |
| Quote | `POST /api/quotes` | `POST /v1/bookings/quote` | Inputs and price/points result DTOs require explicit mapping |
| Reservation creation | `POST /api/reservations` | `POST /v1/bookings`, Idempotency-Key and verified email | Lifecycle and idempotency semantics differ |
| Guest bookings | `GET /api/reservations/:id` | `GET /v1/bookings`, `GET /v1/bookings/:id` | List/detail endpoints need adapter |
| Cancellation | `POST /api/reservations/:id/actions` | `POST /v1/bookings/:id/cancel` + cancellation preview | Policy and state mapping required |
| Payment | Frontend API supports configured provider options, checkout, verification, refund routes | Backend booking pay initializes Paystack via `POST /v1/bookings/:id/pay` | Do not connect or switch payment behavior without explicit product authorization |
| Points | Frontend rewards/benefits/trades model | `GET /v1/points`, `/ledger`; backend points rules/ledger | Semantics and ledger ownership require mapping; avoid duplicate accrual |

## Safe integration decision

1. Keep the frontend platform contract and backend v1 API independently versioned until a reviewed adapter exists.
2. Select exactly one authoritative system for booking/inventory writes. Do not synchronize writes bidirectionally.
3. For a read-only first integration, map public listing search/detail and availability only; retain frontend-originated booking mutations unchanged.
4. Use a backend-authenticated access token issued by the configured Supabase project. Never accept roles/business tenant from browser payloads. Document token issuer, audience, expiry, refresh and logout behavior before implementing an auth bridge.
5. Translate backend stable error codes to frontend error codes. Keep request IDs for diagnostics without exposing internal exception details.
6. Preserve kobo integer monetary values; convert only at the display boundary. Treat stay dates as Africa/Lagos calendar dates.
7. Payment, refund, live rates, inventory, migration, and production deployment changes remain gated by explicit authorization.

## Contract tests required before adapter release

- Public listing query: filters, cursor, envelope and locale.
- Listing detail: slug and not-found behavior.
- Stay availability: date interval, room type, capacity, closed dates and price kobo values.
- Authentication: unauthenticated rejection, expired/invalid token, guest role and partner tenant isolation.
- Quote: total, points discount and cash amount parity (no mutation).
- Booking: idempotency replay and inventory concurrency in a disposable database.
- Cancellation preview and policy mapping (no refund execution).
- Error mapping for validation, forbidden, conflict, unavailable and internal error.
- Frontend API client tests with backend contract fixtures or schema-derived tests.

## Reproducible CI gate

Backend CI currently consumes repository secret `TEST_DATABASE_URL`; the latest inspected workflow has no PostgreSQL service container. The logged CI failure reported an unresolved PostgreSQL host. Prefer a disposable PostgreSQL service for PR CI, pinned to a supported major version and health-checked, with a CI-only database URL. Preserve the integration suite and coverage thresholds. Do not point CI at production or a shared staging database.

Implementation is blocked until repository write access is available for `AJBrownson/apren-backend`; the connected GitHub integration returned 403 when attempting to create the backend feature branch. This document is a frontend-repository proposal, not evidence that backend CI has been fixed.


## Approved integration direction (2026-12-16)

The product owner approved using the Brownson backend's Supabase authentication for the administrator workspace while preserving the existing 7EVEN customer authentication and booking experience.

- Backend origin: `https://apren-backend.onrender.com`; API routes use `/v1`.
- Browser admin authentication must use the same Supabase project that issues the backend JWTs. Required public frontend build variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The API origin may be overridden with `VITE_APREN_API_URL`.
- The frontend must obtain the actor from `GET /v1/me` after authentication and permit the admin workspace only when the backend returns role `admin`. The backend remains authoritative for admin subroles and all permissions.
- Do not migrate customer login, reservation creation, checkout, payment verification, refunds, or points writes as part of this admin integration.
- Do not reuse the existing cookie-session `api()` client for the Brownson API; use a separate Bearer-token client and refresh Supabase sessions before expiry.
- The API contract currently documents partner-side listing creation and image upload, but does **not** document an admin listing-create/upload endpoint. Admin routes cover listing review and lifecycle actions. Do not impersonate a partner or invent an admin route. Add an explicitly authorized admin listing-ingestion endpoint to the backend contract before promising admin-originated listing creation and uploads.
- CORS must allow the deployed 7EVEN frontend origin. Verify this against the backend deployment before release; a successful local typecheck does not prove browser connectivity.

The first frontend implementation commit adds an isolated Bearer-token API client and its public environment-variable typings. This is groundwork only; the admin login/dashboard route wiring and live contract tests remain release gates.
