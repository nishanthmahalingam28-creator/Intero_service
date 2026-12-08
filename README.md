Intero Service Management System
A centralized, multi-warehouse platform for after-sales service operations, customer support, and service ticket management.
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Backend-3FCF8E?logo=supabase&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Enabled-5A0FC8)
Overview
Intero Service Management System is a full-stack web application designed to streamline product registration, warranty management, service requests, engineer assignments, and customer support across multiple warehouses. Dedicated workspaces connect administrators, service engineers, and customers through a shared service management platform.
Table of Contents
Core Features
User Roles
Technology Stack
System Architecture
Project Structure
Getting Started
Product Catalog Setup
Edge Functions
Available Scripts
Deployment
Security and Production Readiness
License
Core Features
Module	Capabilities
Service tickets	Complaint registration, priority management, engineer assignment, status tracking, ticket timelines and image storage
Warehouse management	Multi-warehouse administration and transfer workflows
Customer portal	Self-registration, registered products, service requests, feedback and profile management
Product management	Category, brand, model and serial number records; installation tracking
Warranty management	Warranty periods, dates and extensions
Service operations	Waiting reasons, payment status records, AMC status and OTP verification
Analytics and reporting	Role-specific dashboards, charts, filtered reports, Excel and PDF exports
Authentication	Supabase authentication, role-specific routing and session management
User experience	Theme management, realtime provider and installable Progressive Web App configuration
User Roles
Role	Responsibilities	Workspace
Super Admin	Manage warehouses, administrators, customers, engineers, tickets, transfers and reports across the organization	`/super`
Service Administrator	Manage branch service operations, customers, engineers, tickets, transfers and reports	`/admin`
Service Engineer	View assigned service requests, update ticket details and access reports	`/engineer`
Customer	Register products, raise and track service requests, submit feedback and manage profile	`/portal`
Ticket statuses
The application defines seven ticket statuses: `pending`, `active`, `intermediate`, `waiting`, `completed`, `closed`, and `cancelled`. Actual transitions depend on the service workflow and permissions. Priority levels are `low`, `medium`, and `high`.
Technology Stack
Layer	Technology
Frontend	React 18, TypeScript 5, Vite 5
Styling	Tailwind CSS 3, PostCSS, Lucide React
Routing	React Router 6
Backend	Supabase, PostgreSQL, Edge Functions (Deno)
Authentication and authorization	Supabase Auth, PostgreSQL Row Level Security
Storage and updates	Supabase Storage and Realtime
Visualization	Recharts
Reports	SheetJS (XLSX), jsPDF, jsPDF-AutoTable, FileSaver
PWA	Vite Plugin PWA, Workbox
Deployment configuration	Vercel
Code quality	ESLint, TypeScript
System Architecture
```mermaid
flowchart TD
    U[Super Admin / Admin / Engineer / Customer] --> UI[React and TypeScript SPA]
    UI --> S[Service layer / Supabase client]
    S --> A[Supabase Auth]
    S --> D[PostgreSQL and RLS]
    S --> ST[Supabase Storage]
    S --> R[Supabase Realtime]
    S --> E[Supabase Edge Functions]
    E --> D
    E --> G[Gmail API - ticket OTP]
```
Project Structure
```text
service/
├── public/                  # Static assets and PWA icons
├── src/
│   ├── assets/              # Branding assets
│   ├── components/          # Shared UI, layout and ticket components
│   ├── contexts/            # Auth, theme and realtime providers
│   ├── hooks/               # Reusable React hooks
│   ├── lib/                 # Supabase client
│   ├── screens/             # Role-based screens, reports and search
│   ├── services/            # Data access and business operations
│   ├── theme/               # Design tokens
│   ├── types/               # TypeScript domain models
│   ├── utils/               # Formatting, exports and warranty helpers
│   ├── App.tsx              # Application routing
│   └── main.tsx             # Application entry point
├── supabase/
│   ├── functions/           # Server-side Edge Functions
│   └── migrations/          # Database schema and policies
├── package.json
├── vite.config.ts
├── tailwind.config.js
├── vercel.json
└── README.md
```
Getting Started
Prerequisites
Node.js 22 LTS (recommended) and npm
Git
A Supabase project and authorized access to its dashboard
Supabase CLI (available through the project's npm dependencies)
1. Clone and install
Replace the repository URL and directory name with your actual GitHub repository details.
```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
cd YOUR_REPOSITORY
npm ci
```
2. Configure environment variables
Create `.env` in the project root:
```env
VITE_SUPABASE_URL=YOUR_SUPABASE_PROJECT_URL
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```
Obtain these values from your Supabase project settings. Never place the service-role key or other private credentials in a `VITE_` variable.
3. Initialize the database
Use a new development Supabase project for initial setup. Review migrations before applying them to an existing database.
```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_ID
npx supabase db push
```
4. Deploy required Edge Functions
```bash
npx supabase functions deploy check-product-serial
npx supabase functions deploy create-user
npx supabase functions deploy reset-password
npx supabase functions deploy send-ticket-otp
npx supabase functions deploy verify-ticket-otp
```
Configure the Gmail integration secrets in the Supabase dashboard for `send-ticket-otp`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, and `GMAIL_USER`. Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to hosted functions. Keep these server-side.
Provision the initial Super Admin account through an authorized administrator-controlled process, including the corresponding role/profile record. Do not use the demo seeding endpoint in production.
5. Start the application
Complete the product catalog setup below before using product registration.
```bash
npm run dev
```
Open the URL printed by Vite (normally `http://localhost:5173`).
Product Catalog Setup
Run the following SQL in the Supabase SQL Editor after migrations complete. The initial catalog contains five categories, twelve category-brand entries and seventeen models. These are starter catalog values from the original project documentation; confirm their suitability before using them in production.
Insert product categories
```sql
INSERT INTO public.product_categories (name)
VALUES
('Sealer'),
('Vacuum Machine'),
('Pouch Packing Machine'),
('Shrink Wrapping Machine'),
('Labeling Machine')
ON CONFLICT (name) DO NOTHING;
```
Insert product brands
```sql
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
JOIN public.product_categories c
ON c.name = b.category_name
ON CONFLICT (category_id, name) DO NOTHING;
```
Insert product models
```sql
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
JOIN public.product_categories c
ON c.name = m.category_name
JOIN public.product_brands b
ON b.category_id = c.id
AND b.name = m.brand_name
ON CONFLICT (brand_id, name) DO NOTHING;
```
Verify the seeded data
```sql
SELECT
  c.name AS product_name,
  b.name AS brand,
  m.name AS model
FROM public.product_categories c
JOIN public.product_brands b
  ON b.category_id = c.id
JOIN public.product_models m
  ON m.brand_id = b.id
ORDER BY c.name, b.name, m.name;
```
The inserts use conflict handling so existing matching entries are preserved. The catalog is shared across warehouses.
Edge Functions
Function	Purpose
`check-product-serial`	Product serial number lookup and validation
`create-user`	Server-side user provisioning
`reset-password`	Password reset operations
`send-ticket-otp`	Ticket OTP email delivery
`verify-ticket-otp`	Ticket OTP verification
`seed-demo`	Development/demo data initialization; do not expose in production
Available Scripts
Command	Description
`npm run dev`	Start the development server
`npm run build`	Generate the production build in `dist/`
`npm run preview`	Preview the production build locally
`npm run lint`	Run ESLint
`npm run typecheck`	Run TypeScript type checking
Deployment
Vercel
Import the GitHub repository into Vercel.
Select the Vite framework preset and the directory containing `package.json`.
Set the build command to `npm run build` and output directory to `dist`.
Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the environment settings.
Deploy and configure the appropriate Supabase Auth URLs for the deployed domain.
Verify authentication, role permissions, ticket operations, OTP delivery and report exports.
The included `vercel.json` configures SPA route rewrites and selected security headers.
Security and Production Readiness
Keep `.env`, private keys, OAuth credentials and service-role credentials out of Git history.
Verify database RLS policies and Edge Function authorization for every role and warehouse boundary; frontend route guards alone are not sufficient.
Do not deploy or expose demo seeding functionality in production; it includes predefined demo credentials.
Review the Workbox runtime cache for Supabase requests. Authenticated customer and service data should not be retained in a shared browser cache or exposed across sessions.
Restrict access to ticket attachments and exported customer records.
Run lint, type checking, production build and integration tests before release.
Use a separate development environment and maintain database backups.
This documentation describes the source configuration and available modules. It does not certify production security or successful deployment.
License
No license file was included in the supplied project. Confirm ownership and distribution permissions before making the repository public or adding a license.
