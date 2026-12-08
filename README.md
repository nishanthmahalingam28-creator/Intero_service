<div align="center">

<img src="src/assets/intero-logo.png" alt="Intero logo" width="120" />

# Intero Service Management System

**A multi-warehouse, role-based service ticketing platform for managing customers, products, warranties, and field-service engineers — built as an installable PWA.**

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%7C%20Auth%20%7C%20Realtime-3ECF8E?logo=supabase&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa&logoColor=white)

[Features](#-features) · [Architecture](#-architecture) · [Getting Started](#-getting-started) · [Deployment](#-deployment) · [Security](#-security-notes) · [Roadmap](#-roadmap)

</div>

---

## 📖 Overview

Intero Service Management System streamlines the full after-sales service lifecycle for a product-based business with multiple branches (warehouses). Customers register their products and raise service requests; administrators triage and assign tickets to engineers; engineers resolve them on-site and confirm completion with a customer OTP; and leadership gets cross-branch visibility through reports and audit logs.

The app is a single-page React client backed entirely by **Supabase** (PostgreSQL with Row Level Security, Auth, Realtime, Storage, and Edge Functions) — no custom server to maintain.

## ✨ Features

### Role-based workspaces

| Role | Scope | Key capabilities |
|------|-------|------------------|
| **Super Admin** | All warehouses | Manage warehouses and admins, view all tickets / customers / engineers, approve engineer transfers, cross-branch reports, global search |
| **Service Admin** | Own warehouse | Manage customers and engineers, create and assign tickets, handle transfer requests, branch reports |
| **Service Engineer** | Assigned tickets | Work assigned tickets, update status with comments and photos, request ticket transfers, OTP-verified completion |
| **Customer** | Own account | Self-registration, register products, raise and track tickets, view timeline, submit feedback, manage profile |

### Platform capabilities

- **Ticket lifecycle management** — statuses `pending → active → intermediate → waiting → completed → closed` (plus `cancelled`), with priority levels, preferred visit dates, and a full status timeline with comments and image attachments.
- **OTP-verified completion** — engineers must verify a one-time passcode sent to the customer's email before a ticket can be completed. The OTP is delivered through the Gmail API from a Supabase Edge Function.
- **Multi-warehouse (multi-branch) isolation** — data is scoped per warehouse and enforced at the database layer with Postgres Row Level Security, not just in the UI.
- **Product & warranty tracking** — serial-number uniqueness, installation status, automatic warranty end-date calculation, and warranty extensions with recorded reason. Warranty states: *active*, *expiring soon* (≤ 30 days), *expired*, *none*.
- **Product master catalog** — category → brand → model hierarchy that populates dropdowns and grows automatically as new values are entered.
- **Engineer transfer workflow** — engineers request a ticket hand-off with a reason; admins approve or reject.
- **Customer feedback** — star rating and comments per completed ticket.
- **Reports & exports** — Customer, Ticket, Engineer Performance, and Installation reports with combinable filters (branch, zone, date range, customer, product, brand, model, engineer). Export to **Excel (`.xlsx`)** and **PDF**.
- **Global search** across tickets, customers, and engineers.
- **Audit logging** of key actions with actor, entity, warehouse, and metadata.
- **Realtime updates** — live sync of tickets, ticket history, products, and customers via Supabase Realtime.
- **Installable PWA** — offline-capable shell, service worker with runtime caching, manifest and icons for home-screen install.
- **Dark / light theme** support and a responsive, mobile-friendly UI.
- **Human-readable sequential codes** per warehouse for customers, products, and tickets.

## 🏗 Architecture

```mermaid
flowchart LR
    subgraph Client["React 18 PWA (Vite + TypeScript)"]
        UI["Role-based screens<br/>Super · Admin · Engineer · Customer"]
        SVC["Service layer<br/>src/services"]
        RT["Realtime provider"]
    end

    subgraph Supabase["Supabase"]
        AUTH["Auth"]
        DB[("PostgreSQL<br/>+ Row Level Security")]
        STORE["Storage<br/>ticket-images"]
        EF["Edge Functions (Deno)"]
        RTS["Realtime"]
    end

    GMAIL["Gmail API<br/>(OTP email)"]

    UI --> SVC
    SVC --> AUTH
    SVC --> DB
    SVC --> STORE
    SVC --> EF
    RTS --> RT
    DB --> RTS
    EF --> DB
    EF --> GMAIL
```

**Design notes**

- **Authorization is enforced in the database.** RLS policies use helper functions (`app_role()`, `app_warehouse_id()`, `app_customer_id()`) so access rules hold regardless of client behaviour.
- **Privileged operations run in Edge Functions** using the service-role key (user creation, password reset, serial checks, OTP), keeping that key out of the browser.
- **Username-based login.** Users sign in with a username; the app maps it to a synthetic internal email for Supabase Auth.
- **Soft deletes** (`is_deleted`, `deleted_at`) are used on core entities to preserve history.

## 🧰 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, TypeScript, React Router 6 |
| Build tooling | Vite 5, `vite-plugin-pwa` (Workbox) |
| Styling | Tailwind CSS 3, `lucide-react` icons |
| Charts | Recharts |
| Exports | SheetJS (`xlsx`), `jspdf` + `jspdf-autotable`, `file-saver` |
| Backend | Supabase — PostgreSQL, Auth, Realtime, Storage, Edge Functions (Deno) |
| Hosting | Vercel (SPA rewrites + security headers preconfigured) |
| Quality | ESLint 9 with `typescript-eslint`, strict TypeScript |

## 📁 Project Structure

```
.
├── public/                     # PWA icons, offline page, robots.txt
├── src/
│   ├── components/             # Reusable UI (ui/, layout/, tickets/)
│   ├── contexts/               # Auth, Theme, Realtime providers
│   ├── hooks/                  # usePwaInstall, useToast
│   ├── lib/supabase.ts         # Supabase client
│   ├── screens/
│   │   ├── auth/               # Login, customer registration
│   │   ├── super/              # Super Admin workspace
│   │   ├── admin/              # Service Admin workspace
│   │   ├── engineer/           # Engineer workspace
│   │   ├── customer/           # Customer portal
│   │   ├── reports/            # Reports & exports
│   │   └── search/             # Global search
│   ├── services/               # Data-access layer (tickets, customers, ...)
│   ├── theme/                  # Design tokens
│   ├── types/                  # Shared TypeScript domain types
│   └── utils/                  # Codes, warranty, formatting, exports
├── supabase/
│   ├── migrations/             # Versioned SQL schema, RLS, storage, RPCs
│   └── functions/              # Edge Functions (Deno)
├── vercel.json                 # SPA rewrites + security headers
└── vite.config.ts              # Vite + PWA configuration
```

## 🚀 Getting Started

### Prerequisites

- **Node.js** 18 or later and **npm**
- A **[Supabase](https://supabase.com)** project (free tier is sufficient)
- The **[Supabase CLI](https://supabase.com/docs/guides/cli)** (installed as a project dependency; or install globally)
- *(Optional, for OTP emails)* a Google Cloud project with the Gmail API enabled and OAuth credentials

### 1. Clone and install

```bash
git clone https://github.com/vivekrab/service_management.git
cd service_management
npm install
```

### 2. Configure environment variables

Create a `.env` file in the project root:

```env
VITE_SUPABASE_URL=YOUR_SUPABASE_PROJECT_URL
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

> `.env` is git-ignored. Never commit real keys. Only the **anon** key belongs in the frontend — never the service-role key.

### 3. Set up the database

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_ID
npx supabase db push
```

This applies every migration in `supabase/migrations/` — tables, RLS policies, helper functions, triggers, and the `ticket-images` storage bucket.

### 4. Configure and deploy Edge Functions

Set the secrets the functions need:

```bash
npx supabase secrets set \
  GMAIL_USER=you@example.com \
  GOOGLE_CLIENT_ID=... \
  GOOGLE_CLIENT_SECRET=... \
  GOOGLE_REFRESH_TOKEN=...
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically by Supabase.

Deploy:

```bash
npx supabase functions deploy
```

| Function | Purpose |
|----------|---------|
| `create-user` | Creates auth users and profiles for admins, engineers, and customers |
| `reset-password` | Admin-initiated password reset |
| `check-product-serial` | Validates product serial-number uniqueness |
| `send-ticket-otp` | Generates a ticket OTP and emails it to the customer via Gmail API |
| `verify-ticket-otp` | Verifies the OTP submitted by the engineer |
| `seed-demo` | Creates demo users and a demo warehouse — **development only** |

### 5. Seed the product catalog (required)

After migrations and functions are in place, run the following in the Supabase **SQL Editor**. All statements use `ON CONFLICT DO NOTHING`, so they are safe to re-run.

<details>
<summary><strong>Product categories, brands, and models (click to expand)</strong></summary>

```sql
-- Categories
INSERT INTO public.product_categories (name)
VALUES
  ('Sealer'),
  ('Vacuum Machine'),
  ('Pouch Packing Machine'),
  ('Shrink Wrapping Machine'),
  ('Labeling Machine')
ON CONFLICT (name) DO NOTHING;

-- Brands
INSERT INTO public.product_brands (category_id, name)
SELECT c.id, b.name
FROM (
  VALUES
    ('Sealer', 'Intero'),
    ('Sealer', 'Bosch'),
    ('Sealer', 'Panasonic'),
    ('Vacuum Machine', 'Intero'),
    ('Vacuum Machine', 'Multivac'),
    ('Vacuum Machine', 'Henkelman'),
    ('Pouch Packing Machine', 'Intero'),
    ('Pouch Packing Machine', 'Nichrome'),
    ('Shrink Wrapping Machine', 'Intero'),
    ('Shrink Wrapping Machine', 'Packwell'),
    ('Labeling Machine', 'Intero'),
    ('Labeling Machine', 'Brother')
) AS b(category_name, name)
JOIN public.product_categories c ON c.name = b.category_name
ON CONFLICT (category_id, name) DO NOTHING;

-- Models
INSERT INTO public.product_models (brand_id, name)
SELECT b.id, m.model_name
FROM (
  VALUES
    ('Sealer', 'Intero', 'SE101'),
    ('Sealer', 'Intero', 'SE102'),
    ('Sealer', 'Intero', 'SE201'),
    ('Sealer', 'Bosch', 'BS100'),
    ('Sealer', 'Panasonic', 'PN200'),
    ('Vacuum Machine', 'Intero', 'VM100'),
    ('Vacuum Machine', 'Intero', 'VM200'),
    ('Vacuum Machine', 'Multivac', 'MV300'),
    ('Vacuum Machine', 'Henkelman', 'HK450'),
    ('Pouch Packing Machine', 'Intero', 'PP100'),
    ('Pouch Packing Machine', 'Intero', 'PP200'),
    ('Pouch Packing Machine', 'Nichrome', 'NC150'),
    ('Shrink Wrapping Machine', 'Intero', 'SW100'),
    ('Shrink Wrapping Machine', 'Packwell', 'PW220'),
    ('Labeling Machine', 'Intero', 'LM100'),
    ('Labeling Machine', 'Brother', 'BR500')
) AS m(category_name, brand_name, model_name)
JOIN public.product_categories c ON c.name = m.category_name
JOIN public.product_brands b
  ON b.category_id = c.id AND b.name = m.brand_name
ON CONFLICT (brand_id, name) DO NOTHING;
```

Verify:

```sql
SELECT c.name AS product, b.name AS brand, m.name AS model
FROM public.product_categories c
JOIN public.product_brands b ON b.category_id = c.id
JOIN public.product_models m ON m.brand_id = b.id
ORDER BY c.name, b.name, m.name;
```

This yields **5 categories, 12 brands, and 17 models**. New values entered in the app are added to the catalog automatically. The catalog is shared across all warehouses.

</details>

### 6. Create your first Super Admin

For a **production** setup, create the first Super Admin user through the Supabase dashboard / `create-user` function and set strong credentials.

For **local development**, the `seed-demo` function can bootstrap demo accounts (see [Security Notes](#-security-notes) before using it anywhere public).

### 7. Run the app

```bash
npm run dev
```

Open <http://localhost:5173>.

## 📜 Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the Vite dev server with HMR |
| `npm run build` | Create an optimized production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Type-check the project with `tsc --noEmit` |

## ☁️ Deployment

The project is ready for **Vercel**:

1. Import the repository into Vercel (framework preset: **Vite**).
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables.
3. Deploy. `vercel.json` already provides:
   - SPA rewrites to `index.html` for client-side routing
   - Security headers: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`

Any static host with an SPA fallback (Netlify, Cloudflare Pages, etc.) also works.

## 🔐 Security Notes

Please review before going to production:

- **Remove or disable demo credentials.** The `seed-demo` function and the login page's quick-fill demo buttons use well-known passwords. Delete the function (`npx supabase functions delete seed-demo`) and remove the demo shortcuts from `LoginPage.tsx` in production deployments.
- **Secrets stay server-side.** Gmail/OAuth credentials and the service-role key live only in Supabase Edge Function secrets. Rotate them immediately if they are ever exposed.
- **Review storage and CORS policies.** The `ticket-images` bucket is public-read, and the Edge Functions allow any origin (`Access-Control-Allow-Origin: *`). Restrict both to your own domain and private/signed URLs if ticket photos may contain sensitive information.
- **RLS is the source of truth.** Always test new tables and policies for each role before release.

To report a vulnerability, please open a private security advisory on GitHub rather than a public issue.

## 🗺 Roadmap

- [ ] Automated test suite (unit and role-based E2E)
- [ ] CI pipeline (lint, typecheck, build) via GitHub Actions
- [ ] Email / SMS / push notifications for ticket status changes
- [ ] SLA timers and escalation rules
- [ ] Spare-parts and inventory tracking
- [ ] Multi-language (i18n) support

## 🤝 Contributing

Contributions are welcome.

1. Fork the repository and create a feature branch: `git checkout -b feature/your-feature`
2. Make your changes, then run `npm run lint && npm run typecheck && npm run build`
3. Commit with a clear message and open a Pull Request describing the change and its motivation

For schema changes, add a new timestamped file under `supabase/migrations/` rather than editing an existing migration.

## 📄 License

Add a license of your choice (for example MIT) as a `LICENSE` file and reference it here. Until a license is added, all rights are reserved by the author.

## 👤 Author

**Vivek** — [@vivekrab](https://github.com/vivekrab)

---

<div align="center">
<sub>Built with React, TypeScript, and Supabase.</sub>
</div>
