# Rakshak — Local Disaster & Road-Risk Intelligence

**Know the Risk. Choose the Safer Road.**

Rakshak is a full-stack web platform where citizens report road hazards (flooding, waterlogging, landslides, potholes, road damage, fallen trees, traffic obstructions), administrators verify them, and anyone signed in can plan a real road route that is checked against those reports and live rainfall before they travel.

## Demo mode

Rakshak ships with two shared demo accounts so anyone can explore it without signing up. They are created by `npm run db:setup` and listed on the landing and sign-in pages with one-click sign-in.

| Role | Email | Password | What's in it |
| --- | --- | --- | --- |
| Citizen | `citizen@demo.rakshak.app` | `Citizen@2026` | 6 reports in every status, 2 saved places, notifications |
| Administrator | `admin@demo.rakshak.app` | `Admin@2026` | Review queue, verification history, user management |

- A banner inside the app shows you're in demo mode and switches between the two accounts.
- Demo accounts can't change their password and can't be deactivated or re-roled, so they keep working for everyone.
- All sample incidents carry a **Demo** badge (`is_demo = 1`).
- Demo mode is on by default in development and off when `NODE_ENV=production`. Set `DEMO_MODE=true` or `false` in `server/.env` to choose. When it's off, the demo accounts can't sign in and the demo panels disappear.

## Features

| Area | What it does |
| --- | --- |
| **Authentication** | Register, sign in, sign out, bcrypt password hashing, JWT sessions that persist across reloads, protected routes, Citizen and Administrator roles, profile page, email password reset (when SMTP is configured) |
| **Live hazard map** | Leaflet + OpenStreetMap, place search with autocomplete, GPS "my location", category/severity/status/time filters, colour-coded markers (dashed = unverified, faded = resolved), popups with photo, location, time, severity and status |
| **Smart route planner** | Start (GPS or address) and destination, real road routing via OSRM, polyline, distance, time, turn-by-turn directions, alternatives when OSRM returns them (never invented), hazards within 300 m, affected road segments, explainable 0–100 risk score, side-by-side route comparison |
| **Report an incident** | Category, severity, title, description, date/time, up to 3 photos, auto GPS, draggable pin and map-click correction, reverse-geocoded address, full validation, confirmation screen |
| **My reports** | Every report with a status tracker (Pending → Verified → In progress → Resolved, or Rejected), withdraw while pending |
| **Weather intelligence** | Open-Meteo current conditions, 24 h past/next rainfall in IMD categories, hourly precipitation chart, 7-day forecast, threshold advisories (clearly labelled as not official) |
| **Risk analytics** | Area risk for 1/2/5 km, contributing factors, ~1 km hotspot cells, method explanation |
| **Admin** | Overview KPIs, verification queue, monthly/category charts, active-hazard map, incident management with filters and search, verify/reject/progress/resolve with notes, user role and account management |
| **Notifications** | In-app bell for report status changes, verified/critical hazards near saved places, route warnings and new reports (admins); optional desktop notifications, requested only when the user clicks |

### Risk engine (rule-based v1 — not machine learning)

`server/src/risk/engine.js` produces a 0–100 score with a plain-language explanation for every point:

| Factor | Max | Rule |
| --- | --- | --- |
| Active hazards | 55 | Low 3 · Moderate 6 · High 12 · Critical 20 per hazard. Unverified reports count 50 %. On routes, hazards 75–300 m away count 50 %. |
| Concentration | 10 | 3+ active reports → 5, 6+ → 10 |
| Rainfall | 20 | Larger of past/next 24 h rain: ≥2.5 mm 3, ≥15.6 mm 8, ≥35.5 mm 14, ≥64.5 mm 20 (+4 if flood/landslide hazards present). Marked *unavailable* (0 points) if weather can't be fetched. |
| History | 15 | 1.5 per non-rejected incident in the past 12 months |

Bands: **0–24 Low · 25–49 Moderate · 50–74 High · 75–100 Critical.** Scorers are registered by key, so a trained model can be added later and compared against v1. A route with no reports is never described as safe.

## Tech stack

- **Client:** React 19, Vite, TypeScript, Tailwind CSS v4, React Router, Leaflet / react-leaflet, Recharts, Lucide icons
- **Server:** Node.js, Express 5, REST, JWT, bcrypt (bcryptjs), Zod validation, Multer uploads, Helmet, rate limiting
- **Database:** MySQL 8+ (tested on 9.7)
- **Services (free, no API keys):** OpenStreetMap tiles, Photon (autocomplete) and Nominatim (reverse geocoding), OSRM routing, Open-Meteo weather

## Project structure

```
client/            React app (Vite)
  src/pages/       14 pages incl. admin/
  src/components/  UI kit, map, layout
server/            Express API
  src/routes/      auth, users, incidents, admin, geo, routes, weather, risk, notifications, stats
  src/risk/        rule-based risk engine
  src/db/          schema.sql, migrate.js, demoData.js
  test/            unit tests (node:test)
```

## Getting started

### 1. Prerequisites
Node.js 20+ and a MySQL 8+ server you can connect to.

### 2. Install
```bash
npm run install:all
```

### 3. Configure the server
```bash
cp server/.env.example server/.env
```
Edit `server/.env`:

| Variable | Purpose |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection. The user needs rights to create the `DB_NAME` database (or create it first). |
| `JWT_SECRET` | Long random string: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First administrator, created by the migration if no admin exists |
| `CLIENT_ORIGIN` | Allowed browser origin(s), default `http://localhost:5173` |
| `DEFAULT_LAT`, `DEFAULT_LNG` | Map centre before the user shares a location (default Bengaluru) |
| `OSM_USER_AGENT` | Identify your deployment to OpenStreetMap services |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional. Enables "Forgot password". Without them the page explains that reset is not configured. |
| `DEMO_MODE` | `true`/`false`. Enables the shared demo accounts above. Defaults to on outside production. |
| `NOMINATIM_URL`, `PHOTON_URL`, `OSRM_URL`, `OPEN_METEO_URL` | Optional overrides, e.g. self-hosted instances |

### 4. Create tables and demo data
```bash
npm run db:setup
```
This creates the database and all tables, the demo accounts (when demo mode is on) (`users`, `incidents`, `incident_images`, `incident_updates`, `saved_locations`, `notifications`, `weather_records`, `route_search_history`), the admin account, and 19 demonstration incidents around Bengaluru. Demo rows are stored with `is_demo = 1` and shown with a **Demo** badge everywhere. Use `npm --prefix server run db:migrate` instead to skip demo data.

### 5. Run
In two terminals:
```bash
npm run dev:server   # API on http://localhost:4000
npm run dev:client   # app on http://localhost:5173
```

### 6. Test
```bash
npm test             # risk engine and geometry unit tests
```

## Production
`npm run build` outputs `client/dist`. With `NODE_ENV=production`, the server serves that build and the API from one port.

## External service usage
The public Nominatim and OSRM servers allow at most about one request per second. The server enforces that spacing, caches responses, and proxies every call so the browser never hits them directly. For real traffic, self-host OSRM/Nominatim or use a commercial provider and point the `*_URL` variables at it. Weather data © Open-Meteo (CC BY 4.0); map data © OpenStreetMap contributors.

## Disclaimer
Risk scores are guidance based on citizen reports and weather data. They are not a guarantee of safety. In an emergency, call **112**.
