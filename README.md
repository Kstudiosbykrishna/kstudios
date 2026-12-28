# K✦ STUDIOS — React + FastAPI + Supabase

Migration starter based on the uploaded `kstudios-qr-fix` ZIP. It carries forward the K_Studios romantic plum / ivory / antique-gold direction, Cormorant Garamond + DM Sans + Cinzel typography, password gate, couple-specific URLs, four event galleries, photographer dashboard, uploads and downloads. The ZIP contained `server.js`, `public/app.js`, `APPLY-QR-FIX.txt`, and `.env.example`; it did not include the old HTML/CSS or package manifest, so the presentation layer is reconstructed.

## Layout
- `frontend/` — React + Vite website and photographer dashboard.
- `backend/` — FastAPI API; data and images are stored in Supabase.
- `supabase/schema.sql` — database schema.

## 1. Supabase setup
1. Create a Supabase project and note the Project URL, anon key and service-role key.
2. Run `supabase/schema.sql` in SQL Editor.
3. Create a **private** Storage bucket named `gallery-photos`.
4. In Authentication → Users, create your photographer/admin account.
5. Copy its UUID and run the commented `insert into admin_profiles` statement at the bottom of the SQL file, replacing `YOUR_AUTH_USER_UUID`.
6. Never put the service-role key in frontend code or GitHub.

## 2. Run the API
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```
Copy `.env.example` to `.env` and fill in the Supabase values plus a long random `SESSION_SECRET`. For local development use `PUBLIC_SITE_URL=http://localhost:5173`; publishing and QR creation intentionally require a real HTTPS URL. Start the API:
```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## 3. Run the website
```bash
cd frontend
npm install
```
Create `frontend/.env` with:
```env
VITE_API_URL=http://localhost:8000
```
Then run `npm run dev` and open `http://localhost:5173`. Admin page: `/admin`.

## 4. Deployment
Deploy frontend and API separately. Set `VITE_API_URL` to the public API URL. Set backend variables from `backend/.env.example`; use the permanent frontend HTTPS domain for `PUBLIC_SITE_URL` and the exact frontend origin for `CORS_ORIGINS`. Configure secrets in the hosting dashboard, not in Git. Check each provider's current commercial-use terms, free-tier quotas, sleeping/pausing, storage, bandwidth and Python runtime support before selecting it. Supabase free storage is limited for full-resolution wedding photography; compress display copies and expect paid usage as galleries grow.

## QR requirements
QR creation is available only when the couple is published and `PUBLIC_SITE_URL` is configured as HTTPS. The QR encodes the exact permanent couple URL, never localhost or a detected Wi-Fi address. Before sharing, scan-test the downloaded PNG on both Android and iPhone using mobile data and verify the correct password gate opens. The app does not claim automatic scan verification.

## Important remaining production tasks
This is a functional starter, not a finished hardened commercial release. Before client launch, complete: cover-photo picker, photo reordering, studio contact editor, image compression/thumbnails and upload progress, pagination for large galleries, stronger rate limiting/audit logging, automated tests, and deployment smoke tests. Test all upload/download flows against your actual Supabase project. Keep the bucket private and never commit client photos.

Gallery unlock tokens last 14 days in session storage; signed image URLs last one hour. Reopen/unlock the gallery to refresh expired image links.
