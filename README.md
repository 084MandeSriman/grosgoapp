# GrosGo — full project (React + Express + Aiven MySQL)

```
GrosGo/
├── frontend/   React (Vite) website  +  /admin panel
├── backend/    Express REST API, image uploads, DB scripts
└── database/   schema.sql  (tables)   seed.sql  (all your products, categories, combos, deals, reviews, admin user)
```

What changed vs. your localhost version
- All data (categories, 40 products, deals, combos, reviews, users, carts, addresses, orders) now lives in **MySQL**. Nothing is in localStorage any more except the login token.
- The storefront looks and flows exactly as before. On **mobile it is unchanged**. On **desktop it now shows the same phone layout** (bottom nav, sheets, opening animation) in a centred app frame. Use the button on the left of that page — or add `?view=wide` to the URL — for the old wide layout, and `?view=app` to switch back.
- New **Admin panel** at `/admin`: dashboard, products, categories (both with **image upload**), orders (status updates the customer sees), customers.
- Prices, totals, stock and delivery fee are calculated **on the server** at checkout (the browser can't change a price).
- Card numbers typed on the demo payment screen are **not** sent to or stored by the server. No real payment gateway is connected (same as before).

---------------------------------------------------------------------
## 1. Requirements
- Node.js 18 or newer (https://nodejs.org)
- Your Aiven for MySQL service (status **Running**)

## 2. Aiven connection details
Aiven console → your MySQL service → **Overview → Connection information**. Note: Host, Port, User (`avnadmin`), Password, Database (`defaultdb`).
Download the **CA certificate** and save it as `backend/certs/ca.pem`.
Under **Allowed IP addresses**, allow your current IP (or 0.0.0.0/0 while testing).

## 3. Backend
```bash
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
```
Open `backend/.env` and fill in `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and set `JWT_SECRET` to a long random string:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Create the tables and load all data (one time):
```bash
npm run db:setup
```
Start the API:
```bash
npm run dev          # http://localhost:5000/api/health  should say {"ok":true,"db":"up"}
```

## 4. Frontend (second terminal)
```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```
The dev server forwards `/api` and `/uploads` to the backend automatically.

## 5. Log in
| Where | URL | Login |
|---|---|---|
| Website | http://localhost:5173 | create an account on the sign-up page |
| Admin panel | http://localhost:5173/admin | `admin@grosgo.com` / `Admin@123` |

**Change the admin password straight away:**
```bash
cd backend
npm run admin:create -- admin@grosgo.com "YourNewStrongPass#1" "Your Name"
```
(The same command creates additional admins.)

## 6. Using the admin panel
- **Categories → Add category:** name, emoji icon, tagline, description, image upload, tile colours. It appears on the storefront as soon as the page is refreshed.
- **Products → Add product:** name, category, price, unit, badge, stock, image upload (drag & drop or click). The visibility switch hides a product without deleting it.
- **Orders:** change status (Placed → Preparing → Out for delivery → Delivered, or Cancelled — cancelling puts stock back). Customers see it on their tracking page.
- Seeded products that used emoji tiles switch to your photo as soon as you upload one.
- Uploaded images are limited to JPG / PNG / WEBP / GIF, 5 MB.

## 7. SQL scripts (if you prefer running them yourself)
For manual setup, apply `database/schema.sql`, `database/auth.sql`, `database/uploaded_images.sql`, `database/seed.sql`, and `database/catalog-photos.sql` in that order. These are the same files applied by `npm run db:setup`. The catalog photo script replaces original seed photos and preserves images already changed through Admin.

On an existing database, run `npm run auth:migrate` from `backend` before deploying the updated authentication routes. Existing customers can sign in with email and save a mobile number under My account to enable mobile sign-in.

Password recovery sends an email to the customer's account address. Set `RESEND_API_KEY` and `RESET_EMAIL_FROM` (a sender on a verified Resend domain) in `backend/.env`. Set `PASSWORD_RESET_URL` to the storefront origin if the first `CLIENT_URL` entry is not the public storefront. Reset links are single-use and expire after 30 minutes.
To wipe everything and start fresh: `cd backend && npm run db:reset` (**deletes all data**).

## 8. Going live (production)
```bash
cd frontend && npm run build          # creates frontend/dist
cd ../backend
# in .env: NODE_ENV=production, CLIENT_URL=https://your-domain
npm start
```
When `frontend/dist` exists the backend serves the website too, so one Node server hosts everything (Render, Railway, a VPS…).
- **The current catalog photos ship in `backend/catalog-images`.** After pulling this version, run `npm run db:setup` from `backend` and restart the API to see them on a fresh or previously seeded local database.
- **New product and category uploads are stored in MySQL.** Each laptop running the backend against the same database serves new images at `/uploads/…`. Collaborators can also point the frontend at one shared API with `VITE_API_URL` and the API's allowed client origins configured.
- **Upgrading from local uploads:** On the laptop or server that holds the original photos, run `npm run uploads:migrate` from `backend` before starting the updated API. This creates the image table and copies catalog photos from `backend/uploads` (or the configured `UPLOAD_DIR`), keeping the current image URLs. It is safe to rerun. Keep database credentials and uploads out of Git.
- If the API is on a different domain than the website, build the frontend with `VITE_API_URL=https://api.example.com/api` (see `frontend/.env.example`) and set `CLIENT_URL` on the API to the website's origin.
- Use HTTPS, keep `JWT_SECRET` private, and never commit `.env`.

## 9. Troubleshooting
| Symptom | Fix |
|---|---|
| `Could not connect to MySQL: ETIMEDOUT / ECONNREFUSED` | Wrong host/port, service not Running, or your IP isn't in Aiven's Allowed IP addresses |
| `self-signed certificate in certificate chain` | Save the CA file to `backend/certs/ca.pem` and set `DB_CA_PATH=./certs/ca.pem` (or, for a quick test only, empty `DB_CA_PATH` and add `DB_SSL_REJECT_UNAUTHORIZED=false`) |
| `Access denied for user` | Check `DB_USER` / `DB_PASSWORD` in `.env` |
| Website shows "We can't load the store right now" | Backend isn't running or can't reach MySQL — open http://localhost:5000/api/health |
| Port already in use | Change `PORT` in `backend/.env` and `VITE_PROXY_TARGET` (or the default in `frontend/vite.config.js`) |

## 10. API overview
Public: `GET /api/catalog` · Auth: `POST /api/auth/register|login`, `GET|PATCH /api/me` · Customer: `/api/cart`, `/api/addresses`, `/api/preferences`, `/api/orders` · Admin (admin token only): `/api/admin/{stats,categories,products,orders,customers,upload}`.
