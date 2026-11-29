# Velora — Fashion, Found Better.

Velora is an Indian fashion marketplace frontend and a FastAPI backend, built as a demo storefront for a *Zero-Return Checkout* concept: inventory-aware product discovery, a deterministic fit helper, and a margin-protected "Complete the Look" bundling feature that lifts aging stock.

It is **not** an e-commerce platform and it is **not** real commerce. Checkout is a demonstration: no money is taken, no real authentication exists, and the backend for some routes runs against a demo Postgres you host yourself (the README tells you what it needs).

**Website:** https://velora-web-g4ol.onrender.com/

The website and the backend are both deployed on [Render](https://render.com). After you click the link above, you will typically see the standard Render server startup page first while the free server wakes up. Once that startup page has appeared and the server has started, wait about **2 minutes**, then refresh the page **1–2 times** — the site should then load with live backend data.

---

## What you get

1. **Storefront** — a React + Vite UI for browsing and searching the catalogue, viewing products, fitting advice, the bag, checkout, orders, account, wishlist, seller and operations consoles, a help section, and a small UI support chat widget.
2. **Backend API** — a FastAPI service under `/api/v1` that can serve the catalogue, search, fit recommendations, bundle recommendations, seller metrics, orders, and the support translation/transcription widgets when their keys are configured.
3. **Demo mode** — when `VITE_API_BACKEND` is not `true`, the frontend uses its bundled seed catalogue and runs the logic locally, so the app works without the backend for browsing and most flows.

---

## Repositories and folders

```
.
├── frontend/          # React + Vite storefront
├── backend/           # FastAPI service under app/
└── README.md          # this file
```

The frontend lives in `frontend/`. The backend lives in `backend/`. They are separate runtimes; they share very little and are meant to be deployed independently.

---

## Frontend

The frontend is a single-page React app built with Vite. It stores most shopper state (cart, wishlist, orders, reviews, recent searches, role) in `localStorage`, which is why refreshing does not wipe the demo experience. Real persistence only exists on the backend for a few features (orders, reviews, bundle recommendations, translation cache) and only when the backend is enabled and reachable.

Key pieces:

- **Catalogue** — `frontend/src/data/catalog.js` is the seed catalogue (synthetic prices, stock, sellers, sizes, images, tags). It is the local fallback when the backend is off. `backendEnabled()` switches the store between seed data and live API data.
- **Search** — `frontend/src/lib/search.js` is a deterministic, on-device discovery engine. It parses language (English and Hinglish/Hindi aliases), extracts budget cues, colour, occasion, fabric and fit signals, applies hard filters, and ranks results. It is the primary discovery path; the backend search endpoint is the flag-gated alternative.
- **Fit** — `frontend/src/lib/fit.js` is a deterministic fit helper. Fast Path estimates body dimensions from height/weight/shape; Precision Scan uses typed measurements. It compares finished garment measurements, intended ease and stretch. It is advisory only and claims no validated accuracy.
- **Complete the Look** — `frontend/src/lib/ctl.js` is the frontend bundler logic. It mirrors the backend pricing engine's rules (age-tier discount, cost floor, deep-tier cart gate) and produces offer lines for the bag and checkout.
- **API client** — `frontend/src/lib/api/client.js` gates all backend calls behind `VITE_API_BACKEND=true`. `VITE_API_BASE_URL` is the origin the frontend calls; in a hosted setup it should be the frontend's own URL, not the backend URL, with the proxy handling `/api/*`.
- **Store** — `frontend/src/store/AppStore.jsx` holds the live state, wires seed and backend data together, and handles cart, checkout (demo and backend paths), reviews, seller operations, addresses, role switching, and audit/log.
- **Routes** — defined in `frontend/src/App.jsx`: home, shop, new-in, product, search, fit, wishlist, cart, checkout, order confirmation, account, fit, sell, login, about, help, policies, size-guide, plus role-gated partner and operations consoles.

---

## Backend

The backend is a FastAPI service.

- Entry point: `backend/app/main.py`. It mounts routers under `/api/v1` and exposes `/health`.
- Configuration: `backend/app/core/config.py`, loaded from environment variables with a `.env` fallback.
- Database: `backend/app/core/db.py`, a psycopg2 connection pool. Repositories in `backend/app/repositories/` use parameterized SQL.
- Services: `backend/app/services/` — pricing, stylist, fit, support, transcription, translation, and a machine-checked description of the storefront UI used by the support assistant.
- Schemas: `backend/app/schemas/` — the input/output models for the API.

API surface (all under `/api/v1` unless noted):

| Area | Routes |
|---|---|
| Health | `/health` |
| Products | `GET /api/v1/products`, `GET /api/v1/products/{sku}` |
| Search | `GET /api/v1/search/products`, `POST /api/v1/search/log`, `GET /api/v1/search/events`, `GET /api/v1/search/metrics` |
| Fit | `POST /api/v1/fit/recommend` |
| Bundles (Complete the Look) | `POST /api/v1/bundles/recommend`, `POST /api/v1/bundles/accept`, `POST /api/v1/bundles/reject`, `GET /api/v1/bundles/metrics` |
| Seller | `GET /api/v1/seller/{seller_id}/metrics`, `GET /api/v1/seller/{seller_id}/liquidation`, `GET /api/v1/seller/{seller_id}/liquidation/summary` |
| Inventory | `GET /api/v1/inventory/aging` |
| Orders | `POST /api/v1/orders`, `GET /api/v1/orders` |
| Reviews | `GET /api/v1/reviews/{sku}`, `POST /api/v1/reviews`, `GET /api/v1/reviews/{review_id}/image` |
| Support | `POST /api/v1/support/chat` |
| Translate | `POST /api/v1/i18n/translate` |
| Transcribe | `POST /api/v1/transcribe` |

The backend favours server-authoritative pricing and inventory: checkout recomputes subtotal, shipping and discount from the database, locks product and per-size stock with `SELECT ... FOR UPDATE`, validates Complete the Look offers, and decrements inventory atomically. Client-supplied pricing fields are diagnostic only.

The support assistant, translate and transcribe services use a Groq account when `GROQ_API_KEY` is set. They are deliberately isolated: they have no access to the catalogue, stock, prices or orders.

---

## Getting it running locally

You need two terminals: one for the backend, one for the frontend. The backend talks Postgres; the frontend talks the backend only when the flag is on, and otherwise uses seed data.

### Backend

1. From `backend/`, install dependencies:
   ```
   pip install -r requirements.txt
   ```
2. Create a `.env` (or set the environment variables directly). The file lives at `backend/.env` and is git-ignored. At minimum you need a working database URL and, if you want the support/translate/transcribe features, a Groq key.
3. Run the service:
   ```
   uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
   The app initializes the database pool at startup. If the database is unreachable, startup fails.
4. Confirm it is up:
   ```
   curl http://127.0.0.1:8000/health
   ```
   You should get `{"status":"ok"}`.

### Frontend

1. From `frontend/`, install dependencies:
   ```
   npm install
   ```
   There is no lockfile in the repo, so use `npm install` rather than `npm ci`.
2. Start the dev server:
   ```
   npm run dev
   ```
   It binds to `127.0.0.1` by default.
3. Open `http://127.0.0.1:5173`.

If you want the frontend to call the backend, set `VITE_API_BACKEND=true` and `VITE_API_BASE_URL` to the backend origin while developing (both as environment variables when you run `npm run dev`). Seed mode is the default and works with zero backend.

### Database

The backend default in `config.py` points at `postgres://velora:velora_dev@127.0.0.1:5433/velora`. That is a placeholder. Point `DATABASE_URL` at a real Postgres the backend can reach, and ensure the schema and seed data exist there. The backend does not bootstrap a database for you; the schema must already be present when it starts.

---

## Configuration

### Frontend env vars (build/dev time)

| Variable | Effect |
|---|---|
| `VITE_API_BACKEND` | Set to `true` to route backend features (catalogue, search, fit, bundles, reviews, orders, support, translate, transcribe) through the API. Otherwise the app uses local seed data and local logic. |
| `VITE_API_BASE_URL` | The origin the browser calls when the backend is enabled. No trailing slash. In a hosted rewrite setup this is the frontend's own URL, because the proxy rewrites `/api/*`. |

These are baked into the frontend at build time. Changing them requires a rebuild.

### Backend env vars

| Variable | Effect |
|---|---|
| `DATABASE_URL` | Postgres DSN the backend connects to at startup. |
| `GROQ_API_KEY` | Enables the support chat, translation and transcription endpoints. Without it, those endpoints return a "temporarily unavailable" style response. |
| `DEBUG` | General debug flag. |
| `LOG_LEVEL` | Logging level. |

---

## How the flag works

The frontend has two modes, chosen at build time by `VITE_API_BACKEND`:

- **Seed mode** (`false` or unset): the store uses `frontend/src/data/catalog.js`, local fit logic in `frontend/src/lib/fit.js`, local bundler logic in `frontend/src/lib/ctl.js`, and local search in `frontend/src/lib/search.js`. No network calls to the backend for product or search features. Orders and reviews still live in localStorage for the demo path.
- **Backend mode** (`true`): product catalogue, search, fit, bundle recommendations, seller endpoints, orders and reviews go through the API. `VITE_API_BASE_URL` must point at a reachable origin. The support, translate and transcribe widgets still go through the backend whenever it and their keys are available, regardless of this flag — they are isolated features.

The rewrite setup in a hosted deployment exists so the browser calls the frontend's own origin for `/api/*` and the proxy forwards it to the backend. That keeps the base URL equal to the frontend URL, keeps CORS on the backend scoped to the frontend origin, and avoids editing the backend for CORS.

---

## What is real and what is demo

Real in this codebase:

- The catalog, pricing rules, fit engine, search parser, bundler, order placement, review storage, seller operations and audit trail are implemented, not stubs.
- The backend pricing engine is independent of the API handlers and is reused by the frontend bundler's rules.
- The search engine is deterministic and multilingual; it does not call a model.
- The fit engine is advisory and deterministic; it does not claim validated accuracy.
- The backend checkout is transactional and server-authoritative.

Demo / not real:

- No real payments; checkout is a demonstration.
- No real authentication; the "sign in" screen switches local demo roles.
- Review photos, translation cache, bundle recommendation persistence, orders and some per-seller data live in the backend only when it is reachable and configured.
- The support assistant, translation and transcription need a configured Groq key.
- Prices, stock, ratings, seller assignments and imagery in the seed catalogue are synthetic demo data.

---

## Limitations to know

- The backend needs a reachable Postgres with the expected schema and seed data. It does not create one for you.
- The support/translate/transcribe features need a Groq key and are unavailable otherwise.
- The search backend endpoint exists but is not the primary discovery path; the frontend's local engine is.
- Free hosting of the backend may sleep after inactivity, so the first request after a quiet period can be slow or fail briefly.
- Reviews with photos are served from the backend over a direct URL, so review images only work when the backend is enabled and reachable.
- The role-gated partner and operations consoles are demo role switches, not real access control.

---

## Notes on naming

"Velora" is the storefront. "Complete the Look" is the bundling feature. "Zero-Return Checkout" is the concept the demo illustrates. The frontend bundler and the backend pricing engine share the same tier logic: 60–90 days, 90–120 days, 120+ days, with a cost floor of COGS plus marginal shipping, and a deep-tier cart gate. They are kept in sync by intent, not by sharing code.

---

## If you need to change something

- To add a product to seed data, edit `frontend/src/data/catalog.js` (and its image in `public/images/` if needed).
- To change pricing rules or tier labels, edit `backend/app/services/pricing.py` and `frontend/src/lib/ctl.js` together.
- To change fit behaviour, edit `frontend/src/lib/fit.js` and `backend/app/services/fit.py` together.
- To change search behaviour, edit `frontend/src/lib/search.js`.
- To change the backend API, edit the relevant router in `backend/app/api/`, repository in `backend/app/repositories/`, service in `backend/app/services/`, or schema in `backend/app/schemas/`.
- To change signing-in or role switching, edit `frontend/src/store/AppStore.jsx` and the relevant page.
