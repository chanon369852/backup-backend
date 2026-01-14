# PROJECT_MAP (ไฟล์เดียวอ่านรู้เรื่อง)

เอกสารนี้สรุปว่าโปรเจคนี้:
- **เก็บข้อมูลอะไร** (DB/ไฟล์ config/LocalStorage)
- **ดึงข้อมูลจากไหน** (API / Integration providers)
- **อะไรทำงานจากไฟล์ไหน** (entrypoints, routes, jobs)

---

## 1) โครงสร้างโปรเจค
- **`backend/`**
  - API Server + Sync jobs + Prisma
- **`frontend/`**
  - React Web App
- **`database/`**
  - SQL scripts สำหรับสร้าง/ตรวจสอบฐานข้อมูล

---

## 2) Backend: ทำงานจากไฟล์ไหน

### 2.1 Entry Point (ตัวเริ่มทำงาน)
- **`backend/src/server.ts`**
  - โหลด `.env`
  - สร้าง Express app + middleware
  - register routes ใต้ `API_PREFIX` (default `/api/v1`)
  - เปิด Swagger (เฉพาะ non-production)
  - เชื่อม DB ผ่าน `prisma`
  - **สั่งเริ่ม cron job อัตโนมัติ**: `startSyncJob()`

### 2.2 Routes (API ถูกผูกจากไฟล์ไหน)
ใน `backend/src/server.ts` มีการ `app.use()` ผูก route เหล่านี้:
- **`/api/v1/bootstrap`** -> `backend/src/routes/bootstrap.routes.ts`
- **`/api/v1/auth`** -> `backend/src/routes/auth.routes.ts`
- **`/api/v1/auth`** -> `backend/src/routes/google-auth.routes.ts`
- **`/api/v1/auth`** -> `backend/src/routes/tiktok-auth.routes.ts`
- **`/api/v1/tenants`** -> `backend/src/routes/tenant.routes.ts`
- **`/api/v1/campaigns`** -> `backend/src/routes/campaign.routes.ts`
- **`/api/v1/metrics`** -> `backend/src/routes/metric.routes.ts`
- **`/api/v1/alerts`** -> `backend/src/routes/alert.routes.ts`
- **`/api/v1/reports`** -> `backend/src/routes/report.routes.ts`
- **`/api/v1/ai`** -> `backend/src/routes/ai.routes.ts`
- **`/api/v1/integrations`** -> `backend/src/routes/integration.routes.ts`
- **`/api/v1/users`** -> `backend/src/routes/user.routes.ts`
- **`/api/v1/alert-history`** -> `backend/src/routes/alertHistory.routes.ts`
- **`/api/v1/history`** -> `backend/src/routes/history.routes.ts`
- **`/api/v1/data`** -> `backend/src/routes/data.routes.ts`
- **`/api/v1/pipeline`** -> `backend/src/routes/dataPipeline.routes.ts`
- **`/api/v1/webhooks`** -> `backend/src/routes/webhook.routes.ts` (public endpoints)
- **`/api/v1/mock`** -> `backend/src/routes/mock.routes.ts`
- **`/api/v1/seo`** -> `backend/src/routes/seo.routes.ts`

> ส่วนใหญ่ route จะผ่าน `tenantMiddleware` เพื่อให้เป็น multi-tenant

### 2.3 Route -> Controller -> DB (รายการสำคัญ)

#### Metrics
- **`GET /api/v1/metrics/overview`**
  - Route: `backend/src/routes/metric.routes.ts`
  - Controller: `backend/src/controllers/metric.controller.ts` -> `getOverview`
  - DB:
    - `metric.aggregate(...)` บนตาราง `metrics`
    - filter ด้วย `tenantId` จาก `tenantMiddleware`

- **`GET /api/v1/metrics/dashboard?period=7d|30d|...`**
  - Route: `backend/src/routes/metric.routes.ts`
  - Controller: `backend/src/controllers/metric.controller.ts` -> `getDashboardData`
  - DB:
    - `metric.findMany(...)` บนตาราง `metrics`
    - group ใน memory ตาม `date`

- **`POST /api/v1/metrics/bulk`**
  - Route: `backend/src/routes/metric.routes.ts`
  - Controller: `backend/src/controllers/metric.controller.ts` -> `bulkCreateMetrics`
  - DB:
    - `metric.createMany({ skipDuplicates: true })` บนตาราง `metrics`

#### Integrations
- **`GET /api/v1/integrations`**
  - Route: `backend/src/routes/integration.routes.ts`
  - Controller: `backend/src/controllers/integration.controller.ts` -> `getIntegrations`
  - DB:
    - `integration.findMany({ where: { tenantId }})` บนตาราง `integrations`

- **`GET /api/v1/integrations/notifications`**
  - Route: `backend/src/routes/integration.routes.ts`
  - Controller: `backend/src/controllers/integration.controller.ts` -> `getIntegrationNotifications`
  - DB:
    - `integrationNotification.findMany(...)` บนตาราง `integration_notifications`

- **`POST /api/v1/integrations`** (create)
  - Route: `backend/src/routes/integration.routes.ts`
  - Controller: `backend/src/controllers/integration.controller.ts` -> `createIntegration`
  - Flow:
    - validate credentials ผ่าน service client (เช่น `facebookService.validateCredentials`)
    - create record ในตาราง `integrations`

- **`POST /api/v1/integrations/:id/sync`** (manual sync)
  - Route: `backend/src/routes/integration.routes.ts`
  - Controller: `backend/src/controllers/integration.controller.ts` -> `syncIntegration`
  - Flow:
    - อ่าน integration จากตาราง `integrations`
    - เลือก provider แล้วเรียก sync implementation (เช่น `services/googleAds.ts`)
    - sync implementation จะ upsert ลง `campaigns` และ `metrics` (ตาม provider)

#### Data Pipeline
- **`POST /api/v1/pipeline/run`**
  - Route: `backend/src/routes/dataPipeline.routes.ts`
  - Controller: `backend/src/controllers/dataPipeline.controller.ts` -> `runPipeline`
  - Service: `backend/src/services/dataPipeline.service.ts` -> `runPipeline(config)`
  - DB (โดยย่อ):
    - อ่าน `integrations` เพื่อหาอันที่ active
    - เรียก provider sync (เขียนลง `campaigns`/`metrics`)

- **`GET /api/v1/pipeline/status`**
  - Route: `backend/src/routes/dataPipeline.routes.ts`
  - Controller: `backend/src/controllers/dataPipeline.controller.ts` -> `getSyncStatus`
  - DB:
    - อ่าน `integrations` และสถานะ/เวลา sync

- **`GET /api/v1/pipeline/metrics?startDate=...&endDate=...`**
  - Route: `backend/src/routes/dataPipeline.routes.ts`
  - Controller: `backend/src/controllers/dataPipeline.controller.ts` -> `getAggregatedMetrics`
  - DB:
    - aggregate จาก `metrics` (tenant-scoped)

- **`POST /api/v1/pipeline/sync/:provider`**
  - Route: `backend/src/routes/dataPipeline.routes.ts`
  - Controller: `backend/src/controllers/dataPipeline.controller.ts` -> `syncSingleProvider`
  - Service: `backend/src/services/dataPipeline.service.ts`

### 2.4 Middleware สำคัญ (tenant/auth)

#### Auth middleware มี 2 แบบ (ต้องรู้เพื่อไล่ flow ให้ถูก)
- **แบบ A: `authenticate`**
  - ไฟล์: `backend/src/middleware/auth.middleware.ts`
  - ใช้ใน routes ส่วนใหญ่ เช่น `metrics`, `integrations` (ผ่าน `router.use(authenticate)`)
  - ผลลัพธ์ที่ set ลง req:
    - `req.userId`, `req.tenantId`, `req.userRole`
  - มีเงื่อนไขว่า user ต้อง `emailVerified` ด้วย

- **แบบ B: `authenticateToken`**
  - ไฟล์: `backend/src/middleware/auth.ts`
  - ใช้ใน `backend/src/routes/dataPipeline.routes.ts`
  - ผลลัพธ์ที่ set ลง req:
    - `req.user = { id, tenantId, role, ... }`

> หมายเหตุ: ตอนนี้ pipeline ใช้ auth แบบ B แต่ server.ts ใช้ `tenantMiddleware` ครอบ pipeline ก่อนอยู่แล้ว
> (ใน `server.ts`: `app.use(`${API_PREFIX}/pipeline`, tenantMiddleware, dataPipelineRoutes);`)

- **`backend/src/middleware/tenant.middleware.ts`**
  - อ่าน tenant จาก header (เช่น `X-Tenant-Id`) แล้วผูกเข้า `req.tenantId`
  - ถ้ามี Bearer token จะพยายามอ่าน tenant จาก JWT เพื่อกัน spoofing
- **`backend/src/middleware/auth.middleware.ts`**
  - ตรวจ JWT (`Authorization: Bearer <token>`)

---

## 3) Automation / Cron: อะไรทำงานอัตโนมัติ

### 3.1 Cron job entry
- **`backend/src/jobs/sync.job.ts`**
  - รันตาม schedule (cron)
  - เลือก integrations ที่ active แล้วเรียก sync ตาม provider

Cron behavior (ตามโค้ด):
- Schedule: `0 * * * *` (ทุกชั่วโมง)
- เลือก `integrations` ที่:
  - `isActive = true`
  - `lastSyncAt` เป็น `null` หรือเก่ากว่า 1 ชั่วโมง
- หลัง sync สำเร็จ:
  - update `integrations.lastSyncAt = now`
  - update `integrations.status = 'active'`
- ถ้า sync fail:
  - update `integrations.status = 'error'`

### 3.2 Sync provider implementations (ตัวที่ “เขียนลง DB”)
แนวคิด: provider sync จะดึงข้อมูลจาก API ภายนอก แล้ว **upsert ลง DB**
- **Google Ads (เขียน campaigns/metrics ลง DB)**
  - `backend/src/services/googleAds.ts`
- **Shopee (เขียน campaigns/metrics ลง DB)**
  - `backend/src/services/shopee.ts`
- **Lazada (เขียน campaigns/metrics ลง DB)**
  - `backend/src/services/lazada.ts`
- **Facebook (เขียน campaigns/metrics ลง DB)**
  - `backend/src/services/facebook.ts`
- **GA4**
  - `backend/src/services/ga4.ts`

ตาราง DB ที่ sync มักแตะ (ภาพรวม):
- `integrations` (อ่าน credentials/config, update lastSyncAt บางส่วน)
- `campaigns` (upsert by tenant/platform/externalId)
- `metrics` (upsert by tenant/campaign/date/hour/platform/source)

หมายเหตุเรื่อง “ไฟล์ชื่อคล้ายกัน”:
- **`facebook.ts`** ใช้แนว sync job (เขียนลง DB)
- **`facebook.service.ts`** มักใช้แนว API client (ดึงข้อมูลไปตอบ API)

### 3.3 Data Pipeline (รันแบบสั่งผ่าน API)
- Routes: `backend/src/routes/dataPipeline.routes.ts`
- Controller: `backend/src/controllers/dataPipeline.controller.ts`
- Service: `backend/src/services/dataPipeline.service.ts`
  - รวม providers และตัดสินใจว่าจะ sync เมื่อไหร่ (`shouldSync`)
  - ทำงานแบบ batch + จำกัด concurrency

---

## 4) Backend: เก็บข้อมูลอะไรไว้ที่ไหน

### 4.1 Database (PostgreSQL)
ข้อมูลหลักถูกเก็บใน PostgreSQL โดยเข้าถึงผ่าน Prisma

- Prisma schema:
  - **`backend/prisma/schema.prisma`**
- Prisma client:
  - **`backend/src/utils/prisma.ts`**

ตัวอย่างตารางสำคัญ (แนวคิด):
- **`tenants`**: tenant / ลูกค้า
- **`users`**: ผู้ใช้งานใน tenant
- **`integrations`**: การเชื่อมต่อ provider + credentials/config + lastSyncAt
- **`campaigns`**: แคมเปญที่ normalized
- **`metrics`**: metrics รายวัน/รายชั่วโมง (มี unique composite)

ตารางที่เกี่ยวกับการ sync/ติดตามสถานะ:
- **`sync_histories`**: เก็บประวัติการ sync (ถูกอ่านผ่าน `integration.controller.ts` -> `getSyncHistory`)
- **`integration_notifications`**: แจ้งเตือนปัญหาการเชื่อมต่อ/ซิงค์

### 4.2 Environment (.env)
- Template: **`backend/.env.example`**
- Runtime config: **`backend/.env`** (ไม่ควร commit)

---

## 5) Database folder: ใช้ทำอะไร

### 5.1 สร้าง schema
- **`database/sql/setup_rga_dashboard.sql`**
  - สคริปต์หลักสำหรับสร้างตารางและ extension
- **`database/sql/schema.sql`**
  - ไฟล์ schema อีกแบบ (อ้างอิง/ทางเลือก)

### 5.2 ตรวจสอบ DB
- **`database/verify/verify_database.sql`**
  - ตรวจจำนวนตาราง/extension/indexes/foreign keys/health
- **`database/verify/*.sql`**
  - ชุดไฟล์ verify แยกย่อย

### 5.3 สร้าง admin user
- **`database/sql/create_admin_user.sql`**
  - ใช้สร้าง admin user เริ่มต้น (ใช้อย่างระมัดระวัง)

---

## 6) Frontend: ทำงานจากไฟล์ไหน

### 6.1 Entry Point
- **`frontend/src/index.tsx`**
  - render `<App />`

### 6.2 Routes (หน้าเว็บ)
- **`frontend/src/App.tsx`**
  - routes หลัก:
    - `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`
    - `/dashboard`, `/integrations`, `/users`, `/webhooks`, `/history`, `/profile`
  - guard แบบง่าย: ต้องมี `token` และ `tenantId/tenantSlug` ใน `localStorage`

### 6.3 API Client (ดึงข้อมูลจาก backend)
- **`frontend/src/services/api.ts`**
  - baseURL:
    - `REACT_APP_API_BASE` หรือ default `http://localhost:3001/api/v1`
  - เก็บ/ใช้ข้อมูลใน `localStorage`:
    - `token`
    - `tenantId` หรือ `tenantSlug`
    - `userRole`
  - ส่ง header อัตโนมัติ:
    - `Authorization: Bearer <token>`
    - `X-Tenant-Id: <tenantId>` (ถ้ามี)

API flow ที่เกิดขึ้นจริง:
- Login/Register สำเร็จ -> เก็บ `token`, `tenantId`, `userRole` ใน `localStorage`
- ทุก request ถัดไป -> interceptor แนบ token + tenant header

### 6.4 RBAC (สิทธิ์)
- **`frontend/src/lib/rbac.ts`**
  - นิยาม roles/permissions
  - ใช้ในหน้า protected (ตัวอย่างใน `App.tsx`)

---

## 7) สรุปแบบสั้น (ตอบโจทย์ “เก็บ/ดึง/ทำงานจากไฟล์ไหน”)
- **เก็บข้อมูลหลัก**: PostgreSQL (`database/*` สร้าง/verify, `backend/prisma/schema.prisma` model)
- **เก็บ config runtime**: `backend/.env`
- **เก็บ session ฝั่งเว็บ**: `localStorage` (token/tenant/role) ผ่าน `frontend/src/services/api.ts`
- **ดึงข้อมูลจาก provider**:
  - ผ่าน provider sync functions ใน `backend/src/services/*` แล้ว upsert ลง DB
- **ทำงานอัตโนมัติ**:
  - `backend/src/server.ts` -> `startSyncJob()` -> `backend/src/jobs/sync.job.ts`
- **ทำงานแบบกดสั่ง (manual)**:
  - `/api/v1/pipeline/*` -> `dataPipeline.*`
  - `/api/v1/integrations/*` -> integration controller/service

---

## 8) ไฟล์สำคัญ (จัดกลุ่มตามหน้าที่)

### Config / Boot
- `backend/src/server.ts` (ประกอบระบบทั้ง server)
- `backend/.env` (runtime config)
- `backend/.env.example` (ตัวอย่าง)

### DB
- `backend/prisma/schema.prisma` (Prisma models)
- `backend/src/utils/prisma.ts` (Prisma client instance)

### Jobs / Automation
- `backend/src/jobs/sync.job.ts` (cron)

### Controllers (รับ request/ตอบ response)
- `backend/src/controllers/auth.controller.ts`
- `backend/src/controllers/metric.controller.ts`
- `backend/src/controllers/integration.controller.ts`
- `backend/src/controllers/dataPipeline.controller.ts`

### Services (business logic / provider)
- Provider sync (เขียนลง DB): `backend/src/services/googleAds.ts`, `facebook.ts`, `shopee.ts`, `lazada.ts`, `ga4.ts`
- Provider API client (ดึงไปตอบ API): `backend/src/services/facebook.service.ts`, `googleads.service.ts`, `tiktok.service.ts`, `shopee.service.ts`, `line.service.ts`

### Frontend
- `frontend/src/index.tsx` (entry)
- `frontend/src/App.tsx` (routes)
- `frontend/src/services/api.ts` (API client + localStorage + headers)
- `frontend/src/lib/rbac.ts` (roles/permissions)

