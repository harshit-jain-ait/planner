# Lead Desk – Insurance Lead Manager

A secure, multi-user insurance CRM built with **Vite**, modular **vanilla HTML/CSS/JavaScript**, **Supabase Auth**, and **Supabase PostgreSQL** with strict **Row Level Security (RLS)**.

---

## Features

- **Authentication & Security**
  - Split-screen Login (`/login`), Registration (`/register`), Forgot Password (`/forgot-password`), and Password Recovery (`/reset-password`) screens.
  - Real email/password authentication via Supabase Auth (never stores plain-text passwords, never exposes `service_role` keys).
  - **Remember me** persistence toggle (`localStorage` vs `sessionStorage`).
  - Live password strength meter with criteria validation and duplicate-email protection.
  - Enumeration-safe forgot-password confirmation flow.
  - Protected `/dashboard` route enforced by both client auth guard and database-level PostgreSQL RLS policies (`auth.uid() = user_id`).
  - Runtime security guard refuses to boot if a `service_role` / `sb_secret_` key is accidentally placed in `VITE_SUPABASE_ANON_KEY`.
- **Lead Desk CRM (all existing features preserved)**
  - Add, edit, and delete leads with validation across all 10 fields (Full name, Phone, Email, City, Product interest, Lead source, Stage, Annual budget ₹/yr, Next follow-up, Notes).
  - Inline quick stage updates, search, product filter, stage filter chips, and pipeline progress bar.
  - Live summary statistics: Total leads, Follow-ups due, Won premium / yr.
  - One-click **Call** (`tel:`) and **WhatsApp** (`wa.me/`) links with digit sanitization.
  - **Excel (.xlsx)** and **PDF (.pdf)** exports with standard browser download support and spreadsheet formula-injection protection.
- **Safe `localStorage` (`leaddesk:v1`) Migration**
  - Detects legacy browser leads on sign-in, lets users preview & select records, skips duplicates via `(user_id, legacy_id)` uniqueness + content fingerprint, verifies persistence server-side, and never deletes local data without explicit confirmation.
  - Tracks device-local claim ownership so one user's local leads are never offered to a different user on the same browser.
- **Account Settings**
  - Update profile name, phone, and agency name; switch Light/Dark/System theme; change password; export full Excel backup; sign out.

---

## Project Structure

```text
planner/
├── index.html                  # App shell & Figtree font
├── package.json                # Dependencies (vite, @supabase/supabase-js, xlsx, jspdf, jspdf-autotable)
├── vite.config.js              # SPA build & dev server config
├── .env.example                # Environment variable template
├── .gitignore                  # Ignores node_modules, dist, .env*
├── supabase/
│   └── schema.sql              # Complete PostgreSQL schema, triggers, constraints & RLS policies
└── src/
    ├── main.js                 # App bootstrap, auth state observer & protected route guard
    ├── styles/
    │   ├── tokens.css          # Navy (#071B3A), Royal Blue (#155EEF), dark mode & shared primitives
    │   ├── auth.css            # Split-screen authentication layout
    │   └── dashboard.css       # Lead Desk dashboard, top bar, modals & responsive styles
    ├── lib/
    │   ├── constants.js        # Domain enums, route paths & storage keys
    │   ├── config.js           # Safe env validation + service_role exposure guard
    │   ├── supabase.js         # Supabase client with Remember-Me storage adapter
    │   ├── auth.js             # Auth, profile & friendly error helpers
    │   ├── leads.js            # User-scoped Supabase CRUD & verified legacy import
    │   ├── migration.js        # Safe leaddesk:v1 detection, dedupe & optional clear
    │   ├── exports.js          # Excel & PDF exports with Blob fallback
    │   ├── router.js           # History API router (/login, /register, /forgot-password, /reset-password, /dashboard)
    │   └── utils.js            # Escaping, validation, formatting, password strength, theme
    └── views/
        ├── icons.js            # Shield logo, UI icons & pipeline SVG illustration
        ├── authLayout.js       # Shared split-screen shell & footer
        ├── passwordStrength.js # Live strength meter component
        ├── legalModal.js       # Terms of Service & Privacy Policy dialog
        ├── loginView.js        # /login screen
        ├── registerView.js     # /register screen
        ├── forgotView.js       # /forgot-password screen
        ├── resetView.js        # /reset-password screen
        ├── migrationModal.js   # First-login localStorage import modal
        ├── settingsModal.js    # Account settings modal
        └── dashboardView.js    # Protected Lead Desk dashboard
```

---

## Supabase Setup

1. **Create a Supabase project** at https://supabase.com/dashboard.
2. **Run the database schema & RLS policies:**
   - Open **SQL Editor** → **New Query**.
   - Paste the entire contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
   - Verify in **Authentication → Policies** (or **Table Editor**) that both `public.profiles` and `public.leads` have **RLS enabled** with 4 policies each (`select`, `insert`, `update`, `delete` scoped to `authenticated`).
3. **Configure Auth Redirect URLs:**
   - Go to **Authentication → URL Configuration**.
   - Set **Site URL** to your app URL (e.g., `http://localhost:5173` for local development, or your production domain).
   - Under **Redirect URLs**, add:
     - `http://localhost:5173/login`
     - `http://localhost:5173/reset-password`
     - (Plus the corresponding `/login` and `/reset-password` URLs for your deployed production domain.)
4. **Email verification (recommended):**
   - Under **Authentication → Providers → Email**, keep **Confirm email** enabled in production.
   - Configure custom SMTP under **Project Settings → Authentication → SMTP** for reliable delivery of confirmation and password-reset emails (Supabase's built-in mailer is rate-limited for development).

---

## Environment Variables

Copy `.env.example` to `.env` (already gitignored):

```bash
cp .env.example .env
```

Fill in your **public** Supabase client credentials from **Project Settings → API**:

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Your Supabase project URL (`https://<project-ref>.supabase.co`). |
| `VITE_SUPABASE_ANON_KEY` | Yes | Your **public** `anon` / publishable key. **Never** put `service_role` or secret keys here. |
| `VITE_APP_URL` | Optional | Public origin used for email confirmation & password reset redirects (defaults to `window.location.origin`). |

---

## Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Start development server (default: http://localhost:5173)
npm run dev

# 3. Build for production
npm run build

# 4. Preview production build (default: http://localhost:4173)
npm run preview
```

---

## Deployment Note (SPA Routing)

Because Lead Desk uses clean History API routes (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/dashboard`), configure your host to serve `index.html` for unknown paths (SPA fallback):

- **Vercel / Netlify / Cloudflare Pages:** enable SPA fallback (`/* /index.html 200`).
- **GitHub Pages:** static hosting does not rewrite arbitrary paths to `index.html` by default; deploy to Vercel/Netlify/Cloudflare Pages for clean URLs, or add a `404.html` redirect wrapper.

---

## Security Notes

- **Database isolation:** `anon` has zero privileges on `public.profiles` and `public.leads`. Every query by an `authenticated` user is enforced by PostgreSQL RLS (`auth.uid() = user_id` on `leads`, `auth.uid() = id` on `profiles`).
- **Ownership immutability:** triggers prevent authenticated clients from reassigning `leads.user_id` or tampering with `profiles.id` / `profiles.email`.
- **No frontend secrets:** only `VITE_SUPABASE_URL` and the public `anon` key are read in browser code; `.env` is ignored by Git.
- **No plain-text passwords:** all credentials are managed by Supabase Auth.
- **No XSS / formula injection:** dynamic text is HTML-escaped before DOM injection, `tel:` / `wa.me` links are stripped to digits, and exported spreadsheet cells neutralize leading formula characters.
