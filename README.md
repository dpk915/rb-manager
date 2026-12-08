# RB Manager — Restaurant & Banquet Management System

One system for restaurant daily sales, banquet bookings, billing, payments, expenses, GST and staff roles.
Owner, Cashier and Booking Operator each use their own phone; everyone sees the same live data.

```
rb-manager/
├── backend/        Spring Boot 3 + PostgreSQL REST API (also serves the web app)
│   └── src/main/resources/static/   the app screens (HTML/CSS/JS)
├── android/        Android app (opens your server; build → APK)
├── render.yaml     One-click Render deployment (web service + Postgres)
└── .github/workflows/
    ├── build-apk.yml       builds the APK on every change to android/
    └── check-backend.yml   compiles the backend on every change to backend/
```

---

## Step 1 — Put the code on GitHub

```bash
cd rb-manager
git init
git add .
git commit -m "RB Manager v1"
git branch -M main
git remote add origin https://github.com/<your-username>/rb-manager.git
git push -u origin main
```

(Or create the repo on github.com and upload the folder. Make sure the hidden `.github` folder is included.)

## Step 2 — Deploy the backend on Render

1. Sign in at render.com with your GitHub account.
2. **New → Blueprint** → pick the `rb-manager` repository → **Apply**.
   Render creates the `rb-manager-db` Postgres database and the `rb-manager` web service from `render.yaml`.
3. Wait for the first deploy (about 5–10 minutes; it builds the Docker image).
4. Open the service and copy its address, e.g. `https://rb-manager-abcd.onrender.com`.
5. Open that address in a browser → the **first-time setup** screen appears → create the owner account.

## Step 3 — Build the APK with your server address

1. On GitHub, open `android/app/src/main/res/values/strings.xml` → edit (pencil icon).
2. Replace `https://YOUR-SERVER.onrender.com` with your Render address. Commit.
3. Open the **Actions** tab → **Build APK** runs (3–5 min) → open the run → download **RBManager-apk** → unzip → `app-debug.apk`.

## Step 4 — Share with staff

1. Send `app-debug.apk` on WhatsApp (as a document) or share it from Google Drive.
2. Staff open it and allow **Install unknown apps** when Android asks.
3. Owner: **More → Staff & permissions → Add staff** — give each person a role and their own PIN.
4. Staff open **RB Manager**, pick their name, enter their PIN.

Staff can also skip the APK: open the Render address in Chrome → ⋮ → **Add to Home screen**.

The APK only holds the server address, so screen updates you deploy to Render reach everyone without a new APK.

---

## Free tier — what to know

| Limit | What happens | What to do |
|---|---|---|
| Web service sleeps after 15 min idle | First open after a quiet period takes about a minute | Fine for small use, or move the web service to a paid plan |
| Free Postgres expires **30 days** after creation (14-day grace, then deleted) | Data becomes inaccessible | Before day 30: **More → Backup & restore → Create & share backup**. Then either upgrade the database to a paid plan in Render, or create a new free database and use **Restore** to load the backup |

Take a backup every week anyway.

## Moving data from the earlier on-phone version

If you tried the first version (data stored on one phone): on that phone, More → Backup & restore → Create backup, copy the text.
On the new server, sign in as owner → More → Backup & restore → paste into **Restore**. Staff and PINs come across too.

## Roles

| Feature | Owner | Booking Operator | Cashier |
|---|---|---|---|
| Dashboard (revenue, collections, expenses, profit) | ✓ | — | — |
| Daily collection report | ✓ | — | ✓ |
| Bookings: create / edit / status / additional services | ✓ | ✓ | view |
| Hall availability | ✓ | ✓ | ✓ |
| Record banquet payments | ✓ | — (sees payment status) | ✓ |
| Restaurant daily sales | ✓ | — | ✓ |
| Expenses | ✓ | — | ✓ |
| GST report, staff, settings, audit history, backup | ✓ | — | — |
| Delete sales / bookings / payments | ✓ | — | — |

Every rule is enforced on the server, not only hidden in the app.

## Business rules

- One restaurant sales summary per date (duplicates rejected).
- No two **Confirmed** bookings may overlap in the same hall.
- Final bill = (Initial amount − Discount) + Additional services + GST % set on the booking.
- Every create / edit / delete / status change / payment is written to the audit history with user and time.

## Security

- PINs are stored hashed (PBKDF2). 5 wrong PINs lock that staff member for 15 minutes.
- Use 6-digit PINs. Deactivating staff, changing their role or resetting their PIN signs them out everywhere.
- Sign-in tokens are signed with `APP_SECRET` (Render generates it).

## Run locally (developers)

```bash
cd backend
mvn spring-boot:run          # http://localhost:8080 — uses a local H2 file database in ./data
```

API overview (all JSON, `Authorization: Bearer <token>` except `/api/public/**`):

| Method & path | Purpose |
|---|---|
| `GET /api/public/status`, `POST /api/public/setup`, `GET /api/public/users`, `POST /api/public/login` | setup & sign-in |
| `GET /api/bootstrap` | all data the signed-in role may see |
| `POST/PUT/DELETE /api/sales[/{id}]` | restaurant daily sales |
| `POST/PUT/DELETE /api/bookings[/{id}]`, `PUT /api/bookings/{id}/status` | bookings |
| `POST/DELETE /api/bookings/{id}/services[/{sid}]`, `/payments[/{pid}]` | extra services, payments |
| `POST/PUT/DELETE /api/expenses[/{id}]` | expenses |
| `POST/PUT /api/users[/{id}]`, `POST /api/me/pin` | staff, own PIN |
| `PUT /api/settings`, `GET /api/audit`, `GET /api/export`, `POST /api/import` | owner tools |
