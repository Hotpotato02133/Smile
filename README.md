<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/brand/smile-logo-full-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="apps/web/public/brand/smile-logo-full.png" />
    <img src="apps/web/public/brand/smile-logo-full.png" alt="Smile Dental Scheduling System" width="180" />
  </picture>
</p>

# Smile Dental Scheduling System

[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=flat&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![NestJS 11](https://img.shields.io/badge/NestJS-11-E0234E?style=flat&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma 6](https://img.shields.io/badge/Prisma-6-2D3748?style=flat&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Redis 7](https://img.shields.io/badge/Redis-7-DC382D?style=flat&logo=redis&logoColor=white)](https://redis.io/)
[![Clerk](https://img.shields.io/badge/Clerk-Auth-6C47FF?style=flat&logo=clerk&logoColor=white)](https://clerk.com/)
[![Cloudflare R2](https://img.shields.io/badge/Cloudflare_R2-Storage-F38020?style=flat&logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/r2/)
[![Turborepo](https://img.shields.io/badge/Turborepo-Monorepo-EF4444?style=flat&logo=turborepo&logoColor=white)](https://turbo.build/)
[![Zero-Cost Target](https://img.shields.io/badge/Target_Infra_Cost-%240.00%2Fmo-10B981?style=flat)](#zero-cost-architecture--free-tier-guardrails)

**Smile** is a multi-tenant dental practice management and real-time appointment scheduling SaaS built as a full-stack TypeScript monorepo (`Next.js 16` + `NestJS 11` + `PostgreSQL 16` + `Redis 7` + `Socket.IO` + `Cloudflare R2`).

It solves the real-world operational constraints of dental clinics—dual-resource scheduling (dentists + operatory chairs), mandatory sterilization turnaround buffers, race-condition-proof slot locking, and interactive 32-tooth clinical charting—while staying strictly within a **$0.00/month** cloud free-tier infrastructure budget.

---

## Table of Contents

- [Why Smile?](#why-smile)
- [Core Capabilities](#core-capabilities)
- [System Architecture](#system-architecture)
- [Monorepo Structure](#monorepo-structure)
- [Tech Stack](#tech-stack)
- [User Roles & Application Routes](#user-roles--application-routes)
- [Multi-Tenant Security & Concurrency Guarantees](#multi-tenant-security--concurrency-guarantees)
- [Quick Start (Local Development)](#quick-start-local-development)
- [Environment Variables Reference](#environment-variables-reference)
- [API, Health Probes & Real-Time Events](#api-health-probes--real-time-events)
- [Testing, Quality Checks & Automation](#testing-quality-checks--automation)
- [Production Deployment](#production-deployment)
- [Zero-Cost Architecture & Free-Tier Guardrails](#zero-cost-architecture--free-tier-guardrails)
- [Documentation](#documentation)

---

## Why Smile?

Generic booking tools assume a single calendar resource per appointment. Dental practices operate under stricter clinical and scheduling rules:

1. **Dual-Resource Allocation**: Every treatment requires both an available **Dentist** (with shift schedules and time-off) and an equipped **Operatory Chair**. A slot is only bookable when both resources are simultaneously free.
2. **Sterilization & Turnaround Buffers**: Procedures require mandatory operatory reset intervals (e.g., 10–15 minutes) appended to treatment duration (`[start_time_utc, buffer_end_time_utc)`).
3. **Concurrent Booking Race Conditions**: Multiple patients attempting to reserve the same slot simultaneously must never double-book a dentist or chair. Smile combines **5-minute atomic Redis Lua soft locks** with **PostgreSQL `SELECT ... FOR UPDATE` transactions and `EXCLUDE USING GIST` database constraints**.
4. **Clinical Continuity**: Dentists need surface-level tooth charting (**32-tooth adult & 20-tooth pediatric SVG Odontogram**), structured medical histories, and secure dental X-ray storage without leaking PHI to public routes.

---

## Core Capabilities

- **Dual-Resource ACID Scheduling Engine** — Evaluates clinic hours, dentist shifts, time-off windows, chair availability, and procedure turnaround buffers using shared pure interval math (`@smile/shared`) backed by PostgreSQL GiST exclusion constraints.
- **Real-Time 5-Minute Slot Locking** — Atomic Redis Lua interval locks (`slot_locks:{clinicId}:{dateKey}`) broadcast live via Socket.IO so browsing patients immediately see held or booked slots update without refreshing.
- **5 Role-Tailored Web Portals** — Dedicated workspaces for **Super Admin**, **Clinic Admin**, **Front Desk**, **Dentist / Clinical Staff**, and **Patients / Families**, automatically routed via `/post-login`.
- **Interactive SVG Odontogram** — Adult (32 permanent teeth) and Pediatric (20 primary teeth) dental charting across 5 clickable surfaces (*Occlusal/Incisal, Mesial, Distal, Buccal/Facial, Lingual*) with condition mapping and treatment notes.
- **Client-Compressed X-Ray & File Vault** — Compresses intraoral photos and dental X-rays to WebP (`<= 500 KB`) in the browser, uploads directly to **Cloudflare R2** via presigned `PUT` URLs, verifies object size server-side via `HeadObject`, and serves private PHI strictly via short-lived presigned `GET` URLs.
- **Multi-Tenant SaaS Billing & Quota Enforcement** — Subscription plans (`trial`, `starter`, `pro`), manual payment ledger (GCash, Bank Transfer, Cash), 3-day `past_due` grace windows, automatic Read-Only Mode on `suspended`/`archived` clinics, and enforced resource/storage/email quotas.
- **Automated Crons & Dual Email Transport** — Scheduled daily workflows for subscription expiry sweeps, 24-hour reminders, 6-month hygiene recalls, and daily analytics rollups via **Resend** or **Gmail SMTP** (`nodemailer`).

---

## System Architecture

```mermaid
flowchart TD
    subgraph Web["apps/web — Next.js 16 App Router (Vercel Hobby)"]
        Proxy["src/proxy.ts<br/>Clerk Edge RBAC"]
        PublicUI["Public Directory & Booking<br/>/ • /clinics • /c/[clinicSlug]"]
        Portals["Role Portals<br/>/patient • /front-desk • /staff<br/>/admin • /super-admin"]
        ApiClient["@/lib/api<br/>REST Client • TanStack Query • Socket.IO"]
    end

    subgraph Shared["packages/shared (@smile/shared)"]
        SharedLib["Zod v4 Schemas • Role Enums<br/>Error Codes • Scheduling Interval Math"]
    end

    subgraph Auth["Clerk Auth"]
        ClerkJWT["Session JWT + publicMetadata"]
        ClerkHook["Svix Webhooks<br/>user.created / updated / deleted"]
    end

    subgraph API["apps/api — NestJS 11 API (Render Free / Docker)"]
        Guards["Guards & Pipes<br/>ClerkJwt • Roles • TenantAccess<br/>ClinicQuota • CronSecret • Zod"]
        Modules["Domain Modules<br/>Scheduling • Appointments • Bookings<br/>Clinical • Clinics • Billing • Storage<br/>SuperAdmin • Notifications • Jobs"]
        Realtime["Socket.IO Gateway<br/>clinic:&lt;id&gt; • public:clinic:&lt;slug&gt;"]
        Swagger["Swagger OpenAPI (/api/docs)<br/>Terminus Health (/health)"]
    end

    subgraph Infra["$0/Month Backing Infrastructure"]
        Postgres[("PostgreSQL 16 (Neon / Docker)<br/>18 Prisma Models + GiST Exclusion")]
        Redis[("Redis 7 (Upstash / Docker)<br/>Lua Slot Locks + Rate Limits")]
        R2[("Cloudflare R2<br/>Public Logos + Private PHI Presigned")]
        Email["Resend API / Gmail SMTP"]
        GHCron["GitHub Actions Daily Crons"]
    end

    Web --> Shared
    API --> Shared
    Proxy --> ClerkJWT
    ApiClient -->|HTTPS REST + Bearer JWT| Guards
    ApiClient <-->|WebSocket| Realtime
    ClerkHook -->|POST /api/v1/webhooks/clerk| Modules
    GHCron -->|POST /api/v1/internal/cron/*<br/>X-Cron-Secret| Guards
    Guards --> Modules
    Modules --> Postgres
    Modules --> Redis
    Modules --> R2
    Modules --> Email
    Modules --> Realtime
```

---

## Monorepo Structure

```text
Smile/
├── apps/
│   ├── web/                          # @smile/web — Next.js 16 + React 19 + Tailwind v4 + shadcn/ui
│   │   ├── src/app/
│   │   │   ├── (public)/             # /clinics and /c/[clinicSlug] branded booking wizard
│   │   │   ├── (dashboard)/          # /super-admin, /admin, /front-desk, /staff, /patient
│   │   │   ├── invite/[token]/       # Staff invitation acceptance flow
│   │   │   ├── post-login/           # Role-based post-authentication router
│   │   │   └── sign-in | sign-up/    # Clerk auth views
│   │   ├── src/lib/api/              # Typed REST client, TanStack Query hooks, SocketProvider
│   │   └── src/proxy.ts              # Next.js 16 edge RBAC middleware
│   └── api/                          # @smile/api — NestJS 11 backend server
│       ├── prisma/
│       │   ├── schema.prisma         # 18-model multi-tenant PostgreSQL schema
│       │   ├── migrations/           # SQL migrations incl. GiST exclusion constraints
│       │   └── seed.ts               # Idempotent Trial / Starter / Pro plan seeder
│       ├── src/
│       │   ├── common/               # Decorators, domain exceptions, filters, Zod pipe
│       │   ├── config/               # Zod-validated environment configuration
│       │   ├── infra/                # PrismaService, RedisService, PostgresHealthService
│       │   └── modules/              # 18 modular NestJS domains (auth, scheduling, clinical, etc.)
│       ├── test/                     # Jest + Supertest E2E & concurrency test suites
│       └── Dockerfile                # Multi-stage Node 24 Alpine image (384 MB heap cap)
├── packages/
│   └── shared/                       # @smile/shared — shared Zod schemas, enums, scheduling math
├── .github/workflows/
│   ├── ci.yml                        # Build, lint, typecheck, and E2E concurrency CI
│   └── daily-crons.yml               # Scheduled platform cron runner for free-tier hosting
├── docker-compose.yml                # Local PostgreSQL 16, Redis 7, and optional API container
├── render.yaml                       # Render Free Web Service deployment blueprint
├── vercel.json                       # Vercel Hobby monorepo build configuration
└── turbo.json                        # Turborepo task pipeline
```

---

## Tech Stack

| Layer | Technology | Notes |
| :--- | :--- | :--- |
| **Monorepo & Tooling** | npm Workspaces, Turborepo, TypeScript (`strict: true`) | Shared types & validation via `@smile/shared` |
| **Frontend (`apps/web`)** | Next.js 16 (App Router), React 19, Tailwind CSS v4, shadcn/ui, TanStack Query v5, React Big Calendar, Recharts, Socket.IO Client | Strict typed consumption of `apps/api` via `@/lib/api` |
| **Backend (`apps/api`)** | NestJS 11, Zod v4, Swagger OpenAPI, Pino (`nestjs-pino`), Helmet, Terminus | Global `/api/v1` prefix, structured JSON logging |
| **Database & ORM** | PostgreSQL 16 (Docker / Neon Free), Prisma 6 (`@prisma/adapter-pg`) | `TIMESTAMPTZ`, `BIGINT` byte counters, compound `clinic_id` indexes, GiST overlap constraints |
| **Cache, Locks & Queues** | Redis 7 (Docker / Upstash Free), `ioredis`, BullMQ | Atomic Lua interval locks; BullMQ optional (`ENABLE_BULLMQ_WORKER=false` on Upstash Free) |
| **Real-Time** | Socket.IO (`@nestjs/platform-socket.io`) | Tenant-scoped rooms (`clinic:<id>`) & sanitized public rooms (`public:clinic:<slug>`) |
| **Object Storage** | Cloudflare R2 (`@aws-sdk/client-s3` + presigner) | Public clinic logos vs. private presigned clinical X-rays & receipts |
| **Auth & RBAC** | Clerk (`@clerk/nextjs` + `@clerk/backend`) + Svix | JWT verification in NestJS + PostgreSQL `users` source of truth |
| **Transactional Email** | Resend API & Gmail SMTP (`nodemailer`) | Dual transport with per-clinic and global monthly quota enforcement |

---

## User Roles & Application Routes

| Role | Route(s) | Capabilities |
| :--- | :--- | :--- |
| **Public / Unauthenticated** | `/`, `/clinics`, `/c/[clinicSlug]`, `/support`, `/invite/[token]` | Marketing site, clinic directory, 4-step branded booking wizard, live slot availability, invitation acceptance. |
| **Patient** | `/patient` | Manage appointments, reschedule/cancel, add family dependents, and complete medical health intake. |
| **Receptionist / Front Desk** | `/front-desk` | Live multi-view calendar, check-in Kanban workflow (`Scheduled → Confirmed → Arrived → In-Chair → Completed`), walk-in booking, waitlist management. |
| **Dentist / Clinical Staff** | `/staff` | Daily clinical chair queue, patient medical histories, interactive 32-tooth/20-tooth SVG Odontogram, compressed dental X-ray uploads. |
| **Clinic Admin** | `/admin/*` (`/dentists`, `/chairs`, `/services`, `/staff`, `/reports`, `/billing`, `/settings`) | Clinic branding & hours, dentist profiles/shifts/time-off, operatory chairs, service catalog with turnaround buffers, staff invites, clinic analytics, subscription overview. |
| **Super Admin** | `/super-admin/*` (`/clinics`, `/plans`, `/billing`, `/users`, `/announcements`, `/audit-logs`) | Provision/suspend clinics, manage subscription plans, record manual SaaS payments, monitor platform MRR/storage, view immutable audit logs, read-only clinic inspection. |

---

## Multi-Tenant Security & Concurrency Guarantees

Smile enforces defense-in-depth multi-tenant rules across every layer:

1. **Mandatory `clinic_id` Tenant Isolation** — Every operational table (`dentists`, `dentist_time_off`, `chairs`, `services`, `appointments`, `patients`, `tooth_records`, `clinical_files`, `waitlist`, `clinic_metrics_daily`) is indexed and scoped by `clinicId` resolved strictly from the verified PostgreSQL `users` row via `TenantAccessGuard`. Client-supplied `userId`, `role`, or `clinicId` values are never trusted.
2. **Root Super Admin Safeguard** — Granting or revoking `super_admin` authority requires `@RequireRootSuperAdmin()`, verifying both `users.role === "super_admin"` and an email match against `SUPER_ADMIN_EMAIL`.
3. **Two-Layer Double-Booking Prevention**:
   - **Layer 1 (Soft Lock)**: Redis Lua script atomically reserves `[startUtc, bufferEndUtc)` for 5 minutes and broadcasts updates via Socket.IO.
   - **Layer 2 (ACID Hard Lock)**: Appointment creation/rescheduling executes inside `prisma.$transaction` with deterministic `SELECT ... FOR UPDATE` ordering (`dentists` first, then `chairs`), backed by PostgreSQL partial `EXCLUDE USING gist` constraints (`appointments_no_dentist_overlap_excl`, `appointments_no_chair_overlap_excl`). Any conflict (`23P01`) returns HTTP `409 SLOT_UNAVAILABLE`.
4. **Subscription & Quota Gates (`ClinicQuotaGuard`)** — Enforces plan limits (`QUOTA_EXCEEDED`), 3-day `past_due` grace windows, and strict Read-Only Mode for `suspended` or `archived` clinics.
5. **Zero PHI on Public Surfaces** — Public endpoints (`/api/v1/public/*`) and public WebSocket rooms (`public:clinic:<slug>`) never return patient intake details, allergies, odontogram notes, or private X-ray URLs.
6. **Transactional Audit Trail** — Sensitive platform and clinic mutations write immutable records to `platform_audit_logs` within the same database transaction.

---

## Quick Start (Local Development)

### Prerequisites

- **Node.js**: `v20+` (`v24` recommended — matches CI and Docker)
- **npm**: `v10+` (`npm@11.17.0` configured in `packageManager`)
- **Docker Desktop** (for local PostgreSQL 16 & Redis 7) — *or* direct connection strings to [Neon](https://neon.tech/) and [Upstash](https://upstash.com/)
- Free [Clerk](https://clerk.com/) application (for authentication)
- *(Optional for local dev)* [Cloudflare R2](https://developers.cloudflare.com/r2/) bucket and [Resend](https://resend.com/) or Gmail App Password for file uploads and emails

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Hotpotato02133/Smile.git
cd Smile
npm install
```

### 2. Configure Environment Files

Create `apps/web/.env.local` and `apps/api/.env` using [`.env.example`](./.env.example) as your template:

```bash
# macOS / Linux / Git Bash
cp .env.example apps/web/.env.local
cp .env.example apps/api/.env

# PowerShell
Copy-Item .env.example apps/web/.env.local
Copy-Item .env.example apps/api/.env
```

At minimum for local startup, populate your Clerk keys (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`), `SUPER_ADMIN_EMAIL`, and `CRON_SECRET`. The default `DATABASE_URL` and `REDIS_URL` in `.env.example` already match `docker-compose.yml`.

### 3. Start PostgreSQL 16 & Redis 7

```bash
npm run infra:up
```

> **Optional Full Container Mode**: To also build and run the NestJS API inside Docker, use `docker compose --profile full up -d`.

### 4. Generate Prisma Client, Run Migrations & Seed Plans

```bash
npm run prisma:generate --workspace=@smile/api
npm run prisma:migrate --workspace=@smile/api
npm run prisma:seed --workspace=@smile/api
```

`prisma:seed` is idempotent and populates the default `trial`, `starter`, and `pro` subscription plans.

### 5. Configure Clerk Authentication

1. Copy your Clerk **Publishable Key** and **Secret Key** into `apps/web/.env.local` and `CLERK_SECRET_KEY` into `apps/api/.env`.
2. *(Recommended for production / tunneled dev)* In **Clerk Dashboard → Webhooks**, create an endpoint pointing to:
   - `https://<your-api-domain>/api/v1/webhooks/clerk`
   - Events: `user.created`, `user.updated`, `user.deleted`
   - Copy the Svix signing secret (`whsec_...`) into `CLERK_WEBHOOK_SECRET` in `apps/api/.env`.
   - *(Note: For local development without tunneling, the API also supports `POST /api/v1/users/ensure` to sync signed-in users and mirror `{ role, clinicId }` back to Clerk `publicMetadata`.)*

### 6. Run the Monorepo

```bash
# Run both apps/web (Next.js) and apps/api (NestJS) via Turborepo
npm run dev

# Or run each workspace in separate terminals
npm run dev:api   # http://localhost:4000
npm run dev:web   # http://localhost:3000
```

### 7. Verify Local Endpoints

- **Web App**: [http://localhost:3000](http://localhost:3000)
- **Swagger OpenAPI Docs**: [http://localhost:4000/api/docs](http://localhost:4000/api/docs)
- **Health Readiness Probe**: [http://localhost:4000/health](http://localhost:4000/health)
- **Super Admin Portal**: Sign up with `SUPER_ADMIN_EMAIL` and navigate to [http://localhost:3000/super-admin](http://localhost:3000/super-admin).

---

## Environment Variables Reference

### Frontend (`apps/web/.env.local` & Vercel)

| Variable | Required | Description |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_API_URL` | Yes | Base URL of the NestJS API (e.g., `http://localhost:4000`) |
| `NEXT_PUBLIC_APP_URL` | Yes | Public URL of the Next.js app (e.g., `http://localhost:3000`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk publishable key (`pk_test_...` / `pk_live_...`) |
| `CLERK_SECRET_KEY` | Yes | Clerk server secret used by `apps/web/src/proxy.ts` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | No | Defaults to `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | No | Defaults to `/sign-up` |

### Backend (`apps/api/.env` & Render)

| Variable | Required | Description |
| :--- | :---: | :--- |
| `NODE_ENV` | No | `development` \| `test` \| `production` (default: `development`) |
| `PORT` | No | API listen port (default: `4000`) |
| `CORS_ORIGIN` | Yes | Comma-separated allowed frontend origins |
| `APP_BASE_URL` | Yes | Frontend URL used in transactional email & invitation links |
| `DATABASE_URL` | Yes | Pooled PostgreSQL connection string |
| `DIRECT_URL` | Yes | Direct PostgreSQL connection string for Prisma migrations & seeding |
| `REDIS_URL` | Yes | Redis connection string (`redis://...` or `rediss://...` for Upstash) |
| `ENABLE_BULLMQ_WORKER` | No | Set `false` on Upstash Free to avoid idle Redis polling; `true` on local Docker / always-on VM |
| `CLERK_SECRET_KEY` | Yes | Used to verify Clerk JWTs and mirror `{ role, clinicId }` to `publicMetadata` |
| `CLERK_WEBHOOK_SECRET` | Prod | Svix signing secret for `POST /api/v1/webhooks/clerk` |
| `SUPER_ADMIN_EMAIL` | Yes | Root Super Admin email with elevated privilege management |
| `CRON_SECRET` | Prod | Constant-time shared secret validated via `X-Cron-Secret` header |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Optional | Cloudflare R2 credentials for logos, X-rays, and payment receipts |
| `R2_PRIVATE_BUCKET`, `R2_PUBLIC_BUCKET`, `R2_PUBLIC_BASE_URL` | Optional | R2 bucket names (`smile-private`, `smile-public`) and public CDN base URL |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Optional | Resend API transport configuration |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `GMAIL_FROM_NAME` | Optional | Fallback Gmail SMTP transport (works without a custom domain) |

---

## API, Health Probes & Real-Time Events

- **REST Base Path**: `/api/v1` (validated globally with Zod v4 via `ZodValidationPipe` and standardized via `ApiExceptionFilter`)
- **OpenAPI / Swagger**: `/api/docs` and `/api/docs-json` (automatically enabled when `NODE_ENV !== "production"` or `ENABLE_SWAGGER=true`)
- **Health Probes** *(excluded from `/api/v1` prefix)*:
  - `GET /health/live` — Process liveness check (used by Render & Docker healthchecks)
  - `GET /health` — Readiness probe verifying PostgreSQL and Redis connectivity (`200 OK` or `503 Service Unavailable`)
- **Core API Domains**:
  - `/api/v1/public/clinics/*` — Directory, clinic profile, live dual-resource slot availability, 5-minute slot locks, public booking
  - `/api/v1/users/*` & `/api/v1/invitations/*` — Profile sync (`ensure`), staff invitation lifecycle
  - `/api/v1/clinic/*` — Clinic settings, dentists, time-off, chairs, services, staff management, reports
  - `/api/v1/appointments/*` — Calendar queries, walk-ins, check-in status transitions, rescheduling, waitlist
  - `/api/v1/clinical/*` — Patient charts, 32-tooth odontogram state, medical histories
  - `/api/v1/patient/*` — Patient portal appointments, family dependents, health intake
  - `/api/v1/storage/*` — Presigned R2 `PUT`/`GET` flows with server-side `HeadObject` verification
  - `/api/v1/super-admin/*` — Clinic provisioning, subscription plans, manual billing ledger, platform analytics, announcements, audit logs
  - `/api/v1/webhooks/clerk` — Svix-verified Clerk user lifecycle sync
  - `/api/v1/internal/cron/*` — `X-Cron-Secret` protected scheduled platform jobs
- **Socket.IO Rooms**:
  - `clinic:<clinicId>` — JWT-authenticated staff room for real-time calendar, check-in Kanban, and chart updates
  - `public:clinic:<slug>` — Sanitized public room for live booking slot lock/release notifications (zero PHI)

---

## Testing, Quality Checks & Automation

### Workspace Commands

```bash
# Build all workspaces (Turborepo: @smile/shared -> @smile/api & @smile/web)
npm run build

# Strict TypeScript type-checking across all workspaces
npm run typecheck

# Lint workspaces
npm run lint

# Run unit tests across workspaces
npm run test

# Run NestJS Supertest E2E & concurrency test suites
npm run test:e2e --workspace=@smile/api

# Inspect PostgreSQL data visually with Prisma Studio
npm run prisma:studio --workspace=@smile/api

# Stop local Docker infrastructure
npm run infra:down
```

### API E2E & Concurrency Test Suites (`apps/api/test/`)

- `health.e2e-spec.ts` — Liveness and readiness probes
- `auth-users.e2e-spec.ts` — Clerk JWT verification, role resolution, and tenant access guards
- `super-admin-clinics.e2e-spec.ts` — Multi-clinic provisioning, plan quotas, suspension gates, and root super-admin enforcement
- `scheduling-concurrency.e2e-spec.ts` — Dual-resource slot math, Redis locks, and concurrent booking race-condition protection
- `clinical-storage-jobs.e2e-spec.ts` — Odontogram updates, R2 presigned storage verification, and cron secret enforcement
- `module-smoke.e2e-spec.ts` — End-to-end NestJS module wiring verification

### Continuous Integration & Scheduled Crons

- **CI Pipeline** ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)): Runs on pushes and PRs to `master` and `staging` — installs dependencies, generates Prisma Client, builds all workspaces, lints `@smile/web`, typechecks the monorepo, and executes the API Supertest E2E suite.
- **Daily Platform Crons** ([`.github/workflows/daily-crons.yml`](./.github/workflows/daily-crons.yml)): Triggers secured `POST /api/v1/internal/cron/:job` endpoints (with retries to wake free-tier hosts) and supports manual `workflow_dispatch`:

| Job Endpoint | Schedule (UTC) | Schedule (`Asia/Manila`) | Purpose |
| :--- | :--- | :--- | :--- |
| `sweep-subscriptions` | `00:05` daily | `08:05` daily | Transitions expired trials/subscriptions & rolls over monthly counters |
| `reminders-24h` | `01:00` daily | `09:00` daily | Dispatches 24-hour upcoming appointment reminder emails |
| `hygiene-recalls` | `01:30` daily | `09:30` daily | Sends 6-month routine hygiene checkup recalls |
| `rollup-daily-analytics` | `16:15` daily | `00:15` daily | Aggregates `clinic_metrics_daily` and `platform_metrics_daily` snapshots |

---

## Production Deployment

The repository ships with production-ready deployment manifests for zero-cost hosting:

1. **Frontend (`apps/web`) → Vercel Hobby** ([`apps/web/vercel.json`](./apps/web/vercel.json) / [`vercel.json`](./vercel.json))
   - Import the repository in Vercel and set **Root Directory** to `apps/web` (recommended for Next.js monorepos; `apps/web/package.json` builds `@smile/shared` before `next build`).
   - Set `NEXT_PUBLIC_API_URL` (bare Render origin, e.g. `https://smile-dental-api.onrender.com`, without `/api/v1`), `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in`, and `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up`.
2. **Backend (`apps/api`) → Render Free Web Service** ([`render.yaml`](./render.yaml) + [`apps/api/Dockerfile`](./apps/api/Dockerfile))
   - Deploys the multi-stage Node 24 Alpine container with `NODE_OPTIONS="--max-old-space-size=384"`, `ENABLE_BULLMQ_WORKER="false"`, health checks on `/health/live`, and a private **Render Key Value Free** (`smile-dental-redis`, 25 MB Valkey) instance automatically wired to `REDIS_URL`.
   - Set all remaining `sync: false` environment variables (Neon `DATABASE_URL`/`DIRECT_URL`, Cloudflare R2 keys + bucket CORS for your Vercel origin, Clerk keys + webhook secret, `CORS_ORIGIN`, `APP_BASE_URL`, `CRON_SECRET`, and Gmail SMTP / Resend credentials).
   - Run `npm run prisma:migrate:deploy --workspace=@smile/api` and `npm run prisma:seed --workspace=@smile/api` against your production Neon PostgreSQL database.
3. **GitHub Actions Cron Secrets**
   - Add `API_BASE_URL` (bare Render origin, without `/api/v1`) and `CRON_SECRET` (matching Render) to **GitHub Repository Settings → Secrets and variables → Actions** to enable `.github/workflows/daily-crons.yml`.

---

## Zero-Cost Architecture & Free-Tier Guardrails

| Infrastructure Component | Provider Free Tier | Smile Engineering Guardrail |
| :--- | :--- | :--- |
| **Frontend Hosting** | **Vercel Hobby** ($0) | Pure Next.js 16 App Router SSR/UI; heavy transactional compute lives in `apps/api`. |
| **Backend API** | **Render Free** (750 hrs/mo, 512 MB RAM) or **Oracle Always Free** | Docker image enforces `NODE_OPTIONS="--max-old-space-size=384"` and `@prisma/adapter-pg` for low RAM overhead. |
| **PostgreSQL 16** | **Neon Free** (0.5–1 GB storage, 100 CU-hrs/mo) | Compound `clinic_id` indexes and pre-aggregated daily analytics tables prevent expensive full-table scans. |
| **Redis 7** | **Upstash Free** (250 MB, 500K commands/mo) | `ENABLE_BULLMQ_WORKER=false` disables idle queue polling; compact Lua scripts minimize round-trips. |
| **Object Storage** | **Cloudflare R2** (10 GB/mo, $0 egress) | Browser WebP compression + server-side R2 `HeadObject` check enforces `<= 500 KB` uploads and tracks `storage_used_bytes`. |
| **Authentication** | **Clerk Free** (10,000 MAU) | Roles and `clinicId` live in PostgreSQL `users` and mirror to Clerk `publicMetadata`—no paid B2B Org add-on required. |
| **Transactional Email** | **Resend** (3,000/mo) or **Gmail SMTP** | `NotificationsService` enforces per-clinic and global 3,000/mo email quotas before dispatch. |
| **Scheduled Jobs** | **GitHub Actions** (Free tier) | Authenticated daily cron HTTP triggers replace paid always-on background workers. |

---

## Documentation

- [`AGENTS.md`](./agents.md) — Master engineering rules, monorepo technology stack, $0/month ceilings, and non-negotiable multi-tenant security laws.
- [`backend_migration_plan.md`](./backend_migration_plan.md) — Dedicated NestJS + PostgreSQL + Redis + Cloudflare R2 architecture and migration design.
- [`clinic_scheduling_spec.md`](./clinic_scheduling_spec.md) — Dual-resource slot engine, 5-minute slot locking, front-desk Kanban, and 32-tooth SVG Odontogram domain spec.
- [`super_admin_spec.md`](./super_admin_spec.md) — Super Admin command center, multi-clinic provisioning, manual SaaS billing ledger, and analytics spec.
- [`architecture.md`](./architecture.md), [`database_schema.md`](./database_schema.md), & [`implementation_roadmap.md`](./implementation_roadmap.md) — Original product & domain design reference specifications.
