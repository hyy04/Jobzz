# Kế hoạch Kiến trúc Kỹ thuật: Sẵn sàng Hạ tầng Production & Vận hành 24/7 (production-readiness)

# Version: 1.0.0
# Status: PENDING HUMAN REVIEW
# Feature Slug: production-readiness
# Depth: DETAILED
# Methodology Profile: Depth=DETAILED; Risk Posture=high; High-risk review route=Human Final Review tại từng cổng + Security Audit (SEC-01 zero secret leak, trustProxy non-prod isolation, Dockerfile non-root, render.yaml sync:false) + Post-code Review; Unresolved-decision owner=Tech Lead / Authorized Human Reviewer (@architecture-team)
# Architecture Profile: v1.1.0 (APPROVED — Fastify ^4.28.1 + PostgreSQL v15+ + Prisma ^5.22.0 + Zod ^3.23.8 + Vitest ^2.1.4 + TypeScript tsc + Node.js v20+ built-in fetch + Docker/Node.js; Verified commands: `npx tsc --noEmit`, `npx vitest run`)
# Spec Reference: .sdd/features/production-readiness/SPEC.md v1.0.0 (APPROVED & LOCKED — 2026-12-04T21:41:49+07:00)

---

## 1. Kiến trúc Tổng thể & Danh mục Thành phần (Architectural Approach)

Tuân thủ **Clean Architecture / Hexagonal Architecture** (`CONSTITUTION.md` ARCH-01), giữ **0 third-party dependency mới** (dùng hoàn toàn Node.js v20+ built-in `fetch`, `AbortSignal`, `crypto`, `path`), giữ nguyên hợp đồng `StoragePort` không gắn vendor, và tuân thủ giới hạn file `<= 200` dòng / method `<= 50` dòng (`.sdd/constraints/global.md` §3 — tách route `/health` và wiring cấu hình khỏi `src/app.ts`):

| Layer | Thành phần & File Path | Trách nhiệm chính |
| :--- | :--- | :--- |
| **Shared** (`src/shared/`) | `errors/storage-errors.ts` | Định nghĩa typed `DomainError` chuẩn `ENG-02`: `StorageUploadError` (`502`, `STORAGE_UPLOAD_FAILED`), `StorageConfigError` (`500`, `STORAGE_CONFIG_ERROR`), `RuntimeConfigError` (`500`, `RUNTIME_CONFIG_ERROR`). Tự động tương thích với `globalErrorHandler`. |
| **Infra — Config** (`src/infra/config/`) | `runtime-config.ts` | Cung cấp `loadStorageConfig(env)` (validate đủ 3 biến Supabase hoặc không đặt biến nào; chặn cấu hình nửa vời, kiểm định URL `https://` và tên bucket `[a-zA-Z0-9._-]{1,63}`, kiểm tra cờ `REQUIRE_CLOUD_STORAGE`) và `loadProxyConfig(env)` (resolve `trustProxy: boolean \| number` mặc định `true` trên production, `false` trên non-production, validate `TRUST_PROXY`). |
| **Infra — Storage** (`src/infra/storage/`) | `supabase-storage.adapter.ts`, `storage-factory.ts` | `SupabaseStorageAdapter` triển khai `StoragePort`: kiểm tra MIME (`png/jpeg/webp`) & size `<= 5MB` trước khi gọi mạng; dùng built-in `fetch` (cho phép inject `fetchFn` để test offline) `POST /storage/v1/object/<bucket>/proofs/proof-<uuid><ext>` với timeout `15_000 ms`, trả Public URL và không lộ `SUPABASE_SERVICE_ROLE_KEY`. `createStoragePort()` tự chọn `SupabaseStorageAdapter` hoặc fallback `LocalStorageAdapter` kèm cảnh báo console trên production. |
| **Infra — Database** (`src/infra/database/`) | `db-health.adapter.ts` | `checkDatabaseHealth(usePrisma, pingFn?, timeoutMs = 3000)`: trả `in-memory` khi không có `DATABASE_URL`; khi có PostgreSQL chạy `getPrismaClient().$queryRaw\`SELECT 1\`` (hoặc `pingFn` inject cho test) kèm timeout `3_000 ms` và dọn sạch timer, trả `{ mode, status, latency_ms }` không lộ `DATABASE_URL` hay stack trace. |
| **Interface — HTTP** (`src/interface/http/`) | `routes/health.routes.ts`, cập nhật `src/app.ts`, `src/server.ts` | Tách `registerHealthRoute(app, deps)` phục vụ `GET /health` công khai (HTTP `200 UP` / `503 DEGRADED`, tương thích ngược `status`/`service`/`timestamp`). Cập nhật `src/app.ts` nạp `trustProxy` vào `Fastify({ logger: false, trustProxy })`, chọn `storagePort` qua `createStoragePort()`, giảm độ dài `src/app.ts` xuống `<= 200` dòng. Cập nhật `src/server.ts` log rõ `Storage Mode` và `Trust Proxy` (không log secret). |
| **Packaging & Ops** (Root & `docs/`) | `package.json`, `tsconfig.build.json`, `Dockerfile`, `.dockerignore`, `render.yaml`, `.env.example`, `docs/deployment-guide.md` | Thêm `postinstall`, `db:generate`, `db:push`, `db:migrate:deploy` vào `package.json`; multi-stage `Dockerfile` (`node:20-slim`, `openssl`, `USER node`, `HEALTHCHECK`); `render.yaml` (`sync: false` mọi biến bí mật); `.env.example` đầy đủ; tài liệu triển khai & backup/rollback từng bước `docs/deployment-guide.md`. |

---

## 2. Ánh xạ Yêu cầu sang Thành phần (REQ-to-Component Mapping)

| Mã Yêu cầu | Thành phần chính | Lớp | Đường dẫn tệp |
| :--- | :--- | :--- | :--- |
| `REQ-PROD-001`, `005`, `006` | `loadStorageConfig`, `createStoragePort`, `StorageConfigError` | Infra / Shared | `src/infra/config/runtime-config.ts`, `src/infra/storage/storage-factory.ts`, `src/shared/errors/storage-errors.ts` |
| `REQ-PROD-002`, `003`, `004`, `NFR-SEC-01` | `SupabaseStorageAdapter`, `StorageUploadError` | Infra / Shared | `src/infra/storage/supabase-storage.adapter.ts`, `src/shared/errors/storage-errors.ts` |
| `REQ-PROD-007`, `008`, `009` | `loadProxyConfig`, `RuntimeConfigError`, `buildApp` (`Fastify({ trustProxy })`) | Infra / Interface | `src/infra/config/runtime-config.ts`, `src/app.ts`, `src/server.ts` |
| `REQ-PROD-010`, `011`, `012`, `NFR-PERF-01` | `checkDatabaseHealth`, `registerHealthRoute` | Infra / Interface | `src/infra/database/db-health.adapter.ts`, `src/interface/http/routes/health.routes.ts`, `src/app.ts` |
| `REQ-PROD-013`, `NFR-MNT-01` | NPM lifecycle & DB scripts | Ops / Manifest | `package.json` |
| `REQ-PROD-014` | Multi-stage container & build config | Ops / Container | `Dockerfile`, `.dockerignore`, `tsconfig.build.json` |
| `REQ-PROD-015` | Render Blueprint IaC | Ops / PaaS | `render.yaml` |
| `REQ-PROD-016` | Env template & Deployment Runbook | Ops / Docs | `.env.example`, `docs/deployment-guide.md` |

---

## 3. Luồng Dữ liệu (Data Flow — Approved Adapters)

1. **Upload Ảnh Bằng Chứng trên Cloud (`REQ-PROD-001..006`):**
   `Worker Client → Fastify POST /api/v1/uploads/proof-image (requireWorkerAuth) → ProofUploadController → UploadProofImageUseCase → StoragePort → SupabaseStorageAdapter (validate MIME & <=5MB → UUID filename proofs/proof-<uuid><ext> → built-in fetch POST Supabase Storage REST API + AbortSignal.timeout(15s)) → 201 { file_url: "https://<project>/storage/v1/object/public/<bucket>/proofs/..." }` (hoặc lỗi mạng/timeout → `502 STORAGE_UPLOAD_FAILED` an toàn qua `globalErrorHandler`; nếu không cấu hình Supabase ở local → `LocalStorageAdapter`).
2. **Xác thực IP thật sau Reverse Proxy (`REQ-PROD-007..009`):**
   `Internet Client → Reverse Proxy (Render/Cloudflare gắn X-Forwarded-For) → Fastify (trustProxy = true trên production) → request.ip trích đúng Client IP → AuthController (loginWorker / loginAdmin) → LoginWorkerUseCase / LoginAdminUseCase → InMemoryLoginThrottleAdapter (khóa theo identifier + real clientIp) → 429 AUTH_TOO_MANY_ATTEMPTS cô lập đúng người tấn công`.
3. **Kiểm tra Sức khỏe Hệ thống (`REQ-PROD-010..012`):**
   `Render Probe / Operator → Fastify GET /health (public) → registerHealthRoute → checkDatabaseHealth (In-Memory ngay lập tức hoặc Prisma SELECT 1 với timeout 3s) + storageMode → 200 UP hoặc 503 DEGRADED (không lộ secret/stack trace)`.

---

## 4. Phân loại State-Change & Tác động Shared Contract

### 4.1 State-Change Classification & Checkpoint Requirements
| Nhóm thay đổi | Category | Human Checkpoint |
| :--- | :--- | :--- |
| Thêm `SupabaseStorageAdapter`, nạp `SUPABASE_SERVICE_ROLE_KEY`, bật `trustProxy` | `permission, security, runtime configuration` | Bắt buộc persisted Human checkpoint trước execution + Security Check (`SEC-01`) |
| Mở rộng payload `GET /health` và trả HTTP `503` khi DB lỗi | `shared/public contract` | Tương thích ngược các trường `status`, `service`, `timestamp`; kiểm chứng regression qua toàn bộ test hiện hữu |
| Cập nhật `package.json`, tạo `Dockerfile`, `render.yaml`, `.env.example`, `docs/deployment-guide.md` | `runtime configuration` | Bắt buộc rà soát zero-secret (`sync: false`, không chứa khóa thật) và cấm cờ phá hủy DB (`DB-S-01..06`) |

### 4.2 Shared-Contract Impact
- **Contract `auth-principal-http-contract` (v1.0.0):** `compatible` — không thay đổi định dạng Cookie/JWT hay chữ ký guard; cải thiện độ chính xác `clientIp` truyền vào `LoginThrottlePort` khi chạy sau proxy.
- **Contract `StoragePort`:** `compatible` — giữ nguyên 100% interface hiện hữu (`saveFile`).
- **Contract `GET /health`:** Mở rộng bổ sung (additive backward-compatible: thêm `environment`, `database`, `storage`; giữ nguyên `status`, `service`, `timestamp`). Owner: `@lead-architect`; đồng bộ qua `/sdd-trace` và `/sdd-sync` sau hoàn tất.

---

## 5. Consistency Map

| Nhóm REQ | Plan Component | Expected Task | Exact Verification Command | Trace / Test / Sync & Post-Code Review |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-PROD-001..006`, `009`, `NFR-SEC-01` | `storage-errors.ts`, `runtime-config.ts`, `supabase-storage.adapter.ts`, `storage-factory.ts` | `T001-PROD` (Config & Cloud Storage Adapter) | `npx tsc --noEmit` ; `npx vitest run` | Unit/Infra tests `production-storage.spec.ts` (mock `fetch`, MIME/size, timeout, 0 key leak, partial config fail-fast) |
| `REQ-PROD-007..012`, `NFR-PERF-01` | `db-health.adapter.ts`, `health.routes.ts`, `app.ts`, `server.ts` | `T002-PROD` (TrustProxy, Deep Health & App Wiring) | `npx tsc --noEmit` ; `npx vitest run` | Integration tests `production-health-proxy.spec.ts` (`X-Forwarded-For` throttle isolation, `/health` 200/503/timeout/in-memory) |
| `REQ-PROD-013..015`, `NFR-MNT-01` | `package.json`, `tsconfig.build.json`, `Dockerfile`, `.dockerignore`, `render.yaml` | `T003-PROD` (Build, Container & Render Blueprint) | `npx tsc --noEmit` ; `npx vitest run` | Verification test `production-packaging.spec.ts` kiểm tra scripts, non-root `USER node`, `sync: false`, 0 secret |
| `REQ-PROD-016` | `.env.example`, `docs/deployment-guide.md` | `T004-PROD` (Env Example & Deployment Runbook) | `npx tsc --noEmit` ; `npx vitest run` | Kiểm chứng khớp toàn bộ tên biến env & quy trình backup/rollback `DB-S-05/06` |
| Toàn bộ `REQ-PROD-001..016` | Full regression + Security Check + `/sdd-trace` + `/sdd-sync` + Post-code review report | `T005-PROD` (Verification & Post-Code Review) | `npx tsc --noEmit` ; `npx vitest run` | Bắt buộc `.sdd/reviews/post-code-production-readiness.md` |

---

## 6. Dependencies, Risks & Mitigations

- **Thứ tự triển khai:** `T001-PROD (Config & Storage)` → `T002-PROD (TrustProxy, Health & App)` → `T003-PROD (Package, Dockerfile & Render)` → `T004-PROD (.env.example & Deployment Guide)` → `T005-PROD (Full Regression & Post-Code Review)`. **0 third-party dependency mới.**
- **Rủi ro & Biện pháp giảm thiểu:**
  1. **Rò rỉ `SUPABASE_SERVICE_ROLE_KEY` khi upload lỗi (`SEC-01`):** *Mitigation:* `SupabaseStorageAdapter` không bao giờ nhúng header request hoặc body lỗi thô của upstream vào `StorageUploadError.message` hay `console.error`; viết negative test xác nhận key không xuất hiện trong message lỗi và log.
  2. **Timer leak làm treo Vitest khi test timeout `/health` (`3s`):** *Mitigation:* Dùng `clearTimeout` trong khối `finally` của `checkDatabaseHealth` và cho phép truyền `timeoutMs` tùy chọn (mặc định `3000`) để test timeout chạy trong `< 100ms` không để lại open handle.
  3. **Lỗi biên dịch Docker do `tsconfig.json` include `tests/**/*`:** *Mitigation:* Giữ nguyên `tsconfig.json` cho `npx tsc --noEmit`, tạo `tsconfig.build.json` (`extends: "./tsconfig.json"`, `include: ["src/**/*"]`) để build runtime image chỉ biên dịch mã nguồn `src/` sạch mà không cần copy `tests/` vào container.
  4. **Prisma Query Engine lỗi thiếu OpenSSL trong Docker:** *Mitigation:* Dùng base image `node:20-slim` (Debian) và cài rõ `openssl ca-certificates` trong cả stage builder và runtime; chạy `npx prisma generate` đúng target Linux.
  5. **Phình độ dài `src/app.ts` vượt 200 dòng (`global.md` §3):** *Mitigation:* Tách `/health` sang `src/interface/http/routes/health.routes.ts` và tách chọn storage sang `src/infra/storage/storage-factory.ts`, đồng thời rút gọn wiring thừa để `src/app.ts` gọn dưới ngưỡng quy định.

---

## 7. Questions for Human reviewer

### Q1: Thêm `tsconfig.build.json` cho Docker / Production Build
- **Điều chưa rõ:** `tsconfig.json` hiện có `"include": ["src/**/*", "tests/**/*"]`, dẫn tới khi build trong `Dockerfile` phải copy cả thư mục `tests/` vào builder stage nếu chỉ chạy `tsc` mặc định.
- **Assumption hiện tại:** Giữ nguyên `tsconfig.json` (để `npx tsc --noEmit` tiếp tục kiểm tra kiểu dữ liệu cho cả `src/` lẫn `tests/`), đồng thời thêm `tsconfig.build.json` (`extends: "./tsconfig.json"`, `include: ["src/**/*"]`) để `npm run build` / `Dockerfile` chỉ biên dịch `src/` ra `dist/src/`.
- **Ảnh hưởng nếu assumption sai:** Nếu muốn `npm run build` vẫn biên dịch cả `tests/`, `Dockerfile` cần copy thêm `tests/` vào stage builder rồi loại bỏ ở stage runtime.
- **Câu hỏi cụ thể:** Bạn có đồng ý thêm `tsconfig.build.json` (`include: ["src/**/*"]`) và dùng nó cho `npm run build` / `Dockerfile` trong khi `npm run typecheck` (`npx tsc --noEmit`) vẫn check toàn bộ `src/` + `tests/` không?

### Q2: Dùng Node.js built-in `fetch` cho `HEALTHCHECK` trong `Dockerfile`
- **Điều chưa rõ:** `SPEC.md` yêu cầu khai báo `HEALTHCHECK` tới `/health` trong `Dockerfile`, nhưng chưa chỉ rõ dùng `curl` hay Node.js built-in `fetch`.
- **Assumption hiện tại:** Dùng lệnh `node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"` để không phải cài thêm gói `curl` vào runtime image `node:20-slim`, giữ image nhẹ và giảm bề mặt tấn công.
- **Ảnh hưởng nếu assumption sai:** Nếu muốn cài `curl` trong container để tiện debug thủ công bên trong container, kích thước image tăng nhẹ vài MB.
- **Câu hỏi cụ thể:** Bạn có đồng ý dùng Node.js built-in `fetch` cho `HEALTHCHECK` (không cài `curl`) không?

---

## AI Agent Recommendation
- Status: PENDING HUMAN REVIEW
- Scope: `.sdd/features/production-readiness/PLAN.md` v1.0.0 (`Depth: DETAILED`, `Risk posture: high`)
- Recommendation: Phê duyệt `PLAN.md` v1.0.0 kèm xác nhận 2 câu hỏi kỹ thuật `Q1` (`tsconfig.build.json` cho production/Docker build) và `Q2` (dùng Node.js built-in `fetch` cho `HEALTHCHECK`) để mở khóa Pha 3 `/sdd-tasks --feature=production-readiness`.
- Evidence: Khớp `.sdd/features/production-readiness/SPEC.md` v1.0.0 (`APPROVED & LOCKED`, `2026-12-04T21:41:49+07:00`), `.sdd/architecture-profile.md` v1.1.0 (`APPROVED`), `CONSTITUTION.md` v1.1.0, `.sdd/constraints/{global,business,safety}.md`, `src/app.ts`, `src/server.ts`, `src/interface/http/error-handler.ts`, `src/usecase/ports/storage.port.ts`, `src/infra/storage/local-storage.adapter.ts`, `package.json`, `tsconfig.json`.
- Risks and assumptions: 5 rủi ro kỹ thuật (rò rỉ `SUPABASE_SERVICE_ROLE_KEY`, timer leak khi test timeout, `tsconfig.json` build `tests/`, Prisma OpenSSL trên Docker, độ dài `src/app.ts`) đều đã có biện pháp giảm thiểu cụ thể. Không có binding thiếu, không thêm third-party dependency mới, không thay đổi schema DB.
- Alternatives considered: (1) Giữ nguyên logic `/health` và storage selection viết trực tiếp trong `src/app.ts` — không chọn vì làm `src/app.ts` vượt xa giới hạn 200 dòng và khó unit test tách biệt. (2) Dùng `node:20-alpine` — không chọn vì dễ gặp vấn đề tương thích OpenSSL/musl của Prisma Query Engine trên production.
- Required human decision: Human Reviewer xác nhận `Q1`, `Q2` và phê duyệt `PLAN.md` v1.0.0 qua `/sdd-review` (phê duyệt Plan chưa cấp quyền thực thi mã nguồn).

## Human Final Review
- Status: APPROVED
- Decision: Phê duyệt PLAN.md production-readiness v1.0.0. Đồng ý Q1: thêm tsconfig.build.json chỉ biên dịch src/ (đảm bảo giữ đúng đường dẫn start dist/src/server.js) và giữ npx tsc --noEmit kiểm tra cả tests/. Đồng ý Q2: dùng Node.js built-in fetch cho HEALTHCHECK trong Dockerfile thay vì cài thêm curl.
- Reviewer: Admin
- Reviewed at: 2026-12-04T21:47:26+07:00
- Follow-up: /sdd-tasks --feature=production-readiness
