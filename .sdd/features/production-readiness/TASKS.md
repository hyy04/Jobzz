# Danh sách tác vụ: Sẵn sàng Hạ tầng Production & Vận hành 24/7 (production-readiness)

# Version: 1.0.0
# Status: PENDING HUMAN REVIEW
# Feature Slug: production-readiness
# Depth: DETAILED
# Methodology Profile: Depth=DETAILED; Risk Posture=high; High-risk review route=Human Final Review tại từng cổng + Security Audit (SEC-01 zero secret leak, trustProxy non-prod isolation, Dockerfile non-root, render.yaml sync:false) + Post-code Review; Unresolved-decision owner=Tech Lead / Authorized Human Reviewer (@architecture-team)
# Architecture Profile: v1.1.0 (APPROVED — Fastify ^4.28.1 + PostgreSQL v15+ + Prisma ^5.22.0 + Zod ^3.23.8 + Vitest ^2.1.4 + TypeScript tsc + Node.js v20+ built-in fetch + Docker/Node.js; Verified commands: `npx tsc --noEmit`, `npx vitest run`)
# Plan Reference: .sdd/features/production-readiness/PLAN.md v1.0.0 (APPROVED — 2026-12-04T21:47:26+07:00)
# Spec Reference: .sdd/features/production-readiness/SPEC.md v1.0.0 (APPROVED & LOCKED — 2026-12-04T21:41:49+07:00)
# Governance Reference: .sdd/shared_context.md (Project Ownership: team; Agent Execution: direct)

---

## 1. Tổng quan phân rã tác vụ (Task Breakdown Overview)

| Task ID | Tiêu đề tác vụ | Layer | Owner (Accountable / Role) | Phụ thuộc (`blockedBy`) | Ước lượng | Sizing Signal | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **T001-PROD** | Xây dựng Typed Storage/Runtime Errors, Runtime Config & `SupabaseStorageAdapter` (Built-in `fetch`) + Factory | Shared / Infra | Admin / `@infra-agent` | none | 2.5 giờ | `within-guideline` | `[x]` COMPLETED |
| **T002-PROD** | Xây dựng `db-health.adapter`, Route `/health` Chuyên sâu, Bật `trustProxy` & Tinh gọn Wiring `app.ts` / `server.ts` | Infra / Interface | Admin / `@interface-agent` | `T001-PROD` | 2.5 giờ | `within-guideline` | `[x]` COMPLETED |
| **T003-PROD** | Hoàn thiện `package.json` Scripts, `tsconfig.build.json`, Multi-stage `Dockerfile`, `.dockerignore` & `render.yaml` | Ops / Packaging | Admin / `@infra-agent` | `T002-PROD` | 2.0 giờ | `within-guideline` | `[x]` COMPLETED |
| **T004-PROD** | Cập nhật `.env.example` & Biên soạn Hướng dẫn Triển khai Production Từng Bước (`docs/deployment-guide.md`) | Ops / Docs | Admin / `@lead-architect` | `T003-PROD` | 1.5 giờ | `within-guideline` | `[x]` COMPLETED |
| **T005-PROD** | Kiểm định Hồi quy Toàn bộ, Security Audit (`SEC-01`), Traceability & Lập Post-Code Review Report | Verification | Admin / `@tester-agent` | `T004-PROD` | 1.5 giờ | `within-guideline` | `[x]` COMPLETED |

---

## 2. Chi tiết từng tác vụ (Detailed Task Records)

### T001-PROD — Xây dựng Typed Storage/Runtime Errors, Runtime Config & `SupabaseStorageAdapter` (Built-in `fetch`) + Factory
- **Intent reference:** Intent Packet (WHAT #1, DoD #1/#2/#6) và `.sdd/features/production-readiness/SPEC.md#REQ-PROD-001..006`, `#REQ-PROD-009`, `#NFR-SEC-01`, `#NFR-MNT-01`.
- **Input and expected outcome:**
  - *Input:* Hiện chỉ có `LocalStorageAdapter` triển khai `StoragePort`; chưa có typed storage/runtime errors, bộ nạp cấu hình `SUPABASE_*`/`TRUST_PROXY` và `SupabaseStorageAdapter`.
  - *Outcome:*
    - Tạo `storage-errors.ts` gồm `StorageUploadError` (`502`, `STORAGE_UPLOAD_FAILED`), `StorageConfigError` (`500`, `STORAGE_CONFIG_ERROR`), `RuntimeConfigError` (`500`, `RUNTIME_CONFIG_ERROR`) kế thừa `DomainError`.
    - Tạo `runtime-config.ts` với `loadStorageConfig(env)` (validate đủ 3 biến hoặc trống cả 3; fail-fast nếu cấu hình nửa vời, `SUPABASE_URL` không hợp lệ, tên bucket ngoài `[a-zA-Z0-9._-]{1,63}`, hoặc `REQUIRE_CLOUD_STORAGE=true` mà thiếu biến Supabase) và `loadProxyConfig(env)` (mặc định `true` khi `NODE_ENV=production` trừ `TRUST_PROXY=false`, `false` ở non-prod, chấp nhận `'true'|'false'|1..10`, sai định dạng ném `RuntimeConfigError`).
    - Tạo `SupabaseStorageAdapter` triển khai `StoragePort` bằng Node.js built-in `fetch` (hỗ trợ inject `fetchFn` qua constructor, timeout cứng `15_000 ms`, validate MIME `png/jpeg/webp` & `<= 5MB` trước khi gọi mạng, `POST <url>/storage/v1/object/<bucket>/proofs/proof-<uuid><ext>` với `x-upsert: false`, trả Public URL, 0 rò rỉ `SUPABASE_SERVICE_ROLE_KEY` khi lỗi) và `storage-factory.ts` (`createStoragePort()` tự chọn `supabase` hoặc fallback `local` kèm cảnh báo console khi `NODE_ENV=production`).
    - Gắn đầy đủ `@ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-XXX`; viết `production-storage.spec.ts` kiểm thử offline (mock `fetch`, timeout, HTTP 500/403 không lộ key, MIME/size, cấu hình nửa vời fail-fast, fallback local, `TRUST_PROXY` validation) PASS 100%. Mọi file `<= 200 dòng`, method `<= 50 dòng`.
- **Layer and file boundary:**
  - `src/shared/errors/storage-errors.ts`
  - `src/infra/config/runtime-config.ts`
  - `src/infra/storage/supabase-storage.adapter.ts`
  - `src/infra/storage/storage-factory.ts`
  - `tests/integration/infra/production-storage.spec.ts`
- **Owner and dependencies:** Admin (Accountable) / `@infra-agent`; `blockedBy: none`.
- **Estimated effort:** 2.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** TypeScript + Node.js v20+ built-in `fetch`/`crypto` (0 dependency mới), Vitest; exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `permission, security, runtime configuration`.
- **Human checkpoint:** `required`; Human Final Review `APPROVED` trên `PLAN.md` & `TASKS.md` trước execution.
- **Shared contract and sync-back:** Bảo toàn nguyên vẹn `StoragePort`; kiểm tra `/sdd-trace` tại `T005-PROD`.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01 zero secret leak, trustProxy non-prod isolation, Dockerfile non-root, render.yaml sync:false) + Post-code Review`.
- **Post-code review:** `required` (`.sdd/reviews/post-code-production-readiness.md`).
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T002-PROD — Xây dựng `db-health.adapter`, Route `/health` Chuyên sâu, Bật `trustProxy` & Tinh gọn Wiring `app.ts` / `server.ts`
- **Intent reference:** Intent Packet (WHAT #2, DoD #3/#4/#6) và `.sdd/features/production-readiness/SPEC.md#REQ-PROD-007..012`, `#NFR-PERF-01`, `#NFR-REL-01`, `#NFR-MNT-01`.
- **Input and expected outcome:**
  - *Input:* `T001-PROD` đã hoàn tất; `src/app.ts` hiện dài 233 dòng, chưa bật `trustProxy`, gắn cứng `LocalStorageAdapter` và trả `/health` tĩnh không kiểm tra DB.
  - *Outcome:*
    - Tạo `db-health.adapter.ts` (`checkDatabaseHealth(usePrisma, pingFn?, timeoutMs = 3000)`) trả `{ mode: 'in-memory', status: 'in-memory', latency_ms: 0 }` ở chế độ In-Memory và thực thi `prisma.$queryRaw\`SELECT 1\`` (hoặc `pingFn` inject trong test) kèm timeout `3_000 ms` + `clearTimeout` trong `finally`, trả `{ mode: 'postgresql', status: 'connected' | 'disconnected', latency_ms }` không lộ `DATABASE_URL` hay stack trace.
    - Tạo `health.routes.ts` (`registerHealthRoute`) phục vụ `GET /health` công khai (HTTP `200 UP` / `503 DEGRADED`, giữ nguyên `status`, `service`, `timestamp` và bổ sung `environment`, `database`, `storage`).
    - Cập nhật `src/app.ts`: áp dụng `trustProxy` từ `loadProxyConfig()` (cho phép override qua `BuildAppOptions` để test), dùng `createStoragePort(loadStorageConfig())` khi không truyền `options.storagePort`, đăng ký `registerHealthRoute`, và tinh gọn wiring để `src/app.ts` `<= 200 dòng`.
    - Cập nhật `src/server.ts`: log rõ `Storage Mode` (`Supabase Storage (Cloud)` / `Local Disk`) và `Trust Proxy` (`enabled` / `disabled`) khi khởi động, tuyệt đối không log khóa bí mật.
    - Viết `production-health-proxy.spec.ts` kiểm thử `/health` (In-Memory 200, PostgreSQL healthy 200, PostgreSQL down 503, PostgreSQL timeout 503 không lộ `DATABASE_URL`, `storage.mode` supabase vs local) và `trustProxy` (5 lần login sai với `X-Forwarded-For` IP A bị `429`, IP B cùng socket không bị chặn; non-prod mặc định bỏ qua `X-Forwarded-For`) PASS 100% cùng toàn bộ 40 bộ test hiện có.
- **Layer and file boundary:**
  - `src/infra/database/db-health.adapter.ts`
  - `src/interface/http/routes/health.routes.ts`
  - `src/app.ts`
  - `src/server.ts`
  - `tests/integration/api/production-health-proxy.spec.ts`
- **Owner and dependencies:** Admin (Accountable) / `@interface-agent`; `blockedBy: T001-PROD`.
- **Estimated effort:** 2.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** Fastify v4, Prisma ORM v5, Vitest; exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `shared/public contract; permission, security, runtime configuration`.
- **Human checkpoint:** `required`; Human Final Review `APPROVED` trên `PLAN.md` & `TASKS.md` trước execution.
- **Shared contract and sync-back:** Mở rộng tương thích ngược `GET /health`; không phá vỡ `auth-principal-http-contract` v1.0.0; cập nhật trace/sync ở `T005-PROD`.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01 zero secret leak, trustProxy non-prod isolation, Dockerfile non-root, render.yaml sync:false) + Post-code Review`.
- **Post-code review:** `required` (`.sdd/reviews/post-code-production-readiness.md`).
- **Execution readiness:** `sequential-handoff; direct; exclusive boundary`.

---

### T003-PROD — Hoàn thiện `package.json` Scripts, `tsconfig.build.json`, Multi-stage `Dockerfile`, `.dockerignore` & `render.yaml`
- **Intent reference:** Intent Packet (WHAT #3, DoD #5/#6) và `.sdd/features/production-readiness/SPEC.md#REQ-PROD-013..015`, `#NFR-SEC-01`, `#NFR-MNT-01`.
- **Input and expected outcome:**
  - *Input:* `T002-PROD` đã hoàn tất; dự án chưa có `postinstall`, DB production scripts, `tsconfig.build.json`, `Dockerfile`, `.dockerignore`, `render.yaml`.
  - *Outcome:*
    - Tạo `tsconfig.build.json` kế thừa `./tsconfig.json`, giữ nguyên `"rootDir": "./"` và `"outDir": "./dist"`, chỉ `"include": ["src/**/*"]` để `tsc -p tsconfig.build.json` xuất đúng `dist/src/server.js` (theo quyết định Q1 của Admin).
    - Cập nhật `package.json`: `"build": "tsc -p tsconfig.build.json"`, thêm `"postinstall": "prisma generate"`, `"db:generate": "prisma generate"`, `"db:push": "prisma db push --skip-generate"`, `"db:migrate:deploy": "prisma migrate deploy"`, giữ nguyên `"start": "node dist/src/server.js"`, `"typecheck": "tsc --noEmit"` (vẫn kiểm tra cả `src/` + `tests/`), `"test": "vitest run"`, **0 third-party dependency mới**.
    - Tạo multi-stage `Dockerfile` dựa trên `node:20-slim` (cài `openssl ca-certificates`), builder chạy `npm ci` + `npx prisma generate` + `npm run build`, runtime cài `npm ci --omit=dev` + `npx prisma generate`, copy `dist/src`, `public/`, `prisma/`, chạy `USER node`, `EXPOSE 3000`, `HEALTHCHECK` dùng Node.js built-in `fetch` tới `/health` (theo quyết định Q2 của Admin).
    - Tạo `.dockerignore` loại trừ `node_modules`, `dist`, `.env`, `.env.*` (trừ `.env.example`), `.git`, `.sdd`, `tests`, `public/uploads`, `docs`.
    - Tạo `render.yaml` khai báo web service `env: docker`, `healthCheckPath: /health`, `NODE_ENV=production`, `TRUST_PROXY=true`, `REQUIRE_CLOUD_STORAGE=true`, và `sync: false` cho toàn bộ biến bí mật (`DATABASE_URL`, `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`).
    - Viết `tests/unit/infra/production-packaging.spec.ts` kiểm chứng tự động nội dung `package.json`, `tsconfig.build.json`, `Dockerfile`, `.dockerignore`, `render.yaml` (đủ scripts, 0 thêm runtime dep, 0 cờ phá hủy DB, có `USER node` & `HEALTHCHECK`, `sync: false` mọi secret, 0 secret thật) PASS 100%.
- **Layer and file boundary:**
  - `package.json`
  - `tsconfig.build.json`
  - `Dockerfile`
  - `.dockerignore`
  - `render.yaml`
  - `tests/unit/infra/production-packaging.spec.ts`
- **Owner and dependencies:** Admin (Accountable) / `@infra-agent`; `blockedBy: T002-PROD`.
- **Estimated effort:** 2.0 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** TypeScript `tsc`, Docker/Node.js, Prisma CLI scripts, Vitest; exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `runtime configuration`.
- **Human checkpoint:** `required`; Human Final Review `APPROVED` trên `PLAN.md` (đã chốt Q1 & Q2) & `TASKS.md` trước execution.
- **Shared contract and sync-back:** Không thay đổi runtime API contract; kiểm chứng `npm run build` sinh đúng `dist/src/server.js` nếu cần trong phạm vi approved commands.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01 zero secret leak, trustProxy non-prod isolation, Dockerfile non-root, render.yaml sync:false) + Post-code Review`.
- **Post-code review:** `required` (`.sdd/reviews/post-code-production-readiness.md`).
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T004-PROD — Cập nhật `.env.example` & Biên soạn Hướng dẫn Triển khai Production Từng Bước (`docs/deployment-guide.md`)
- **Intent reference:** Intent Packet (WHAT #3, DoD #5) và `.sdd/features/production-readiness/SPEC.md#REQ-PROD-016`, `#NFR-SEC-01`.
- **Input and expected outcome:**
  - *Input:* `T003-PROD` đã hoàn tất; `.env.example` chưa có biến Supabase/Proxy và chưa có `docs/deployment-guide.md`.
  - *Outcome:*
    - Cập nhật `.env.example` có cấu trúc rõ theo 4 nhóm: App & Reverse Proxy (`NODE_ENV`, `PORT`, `HOST`, `TRUST_PROXY`), Database (`DATABASE_URL`), Auth & Admin Bootstrap (`AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME`), và Cloud Object Storage (`REQUIRE_CLOUD_STORAGE`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`) — hoàn toàn dùng giá trị mẫu giả định, 0 secret thật.
    - Tạo `docs/deployment-guide.md` hướng dẫn từng bước rõ ràng, có thể làm theo trực tiếp: (1) Tạo PostgreSQL + Supabase Storage Public Bucket (`proofs`) và lấy khóa an toàn; (2) Quy trình sao lưu DB bắt buộc trước khi đồng bộ schema (`DB-S-05`, `DB-S-06`), chạy `npm run db:push` / `npm run db:migrate:deploy` và kế hoạch rollback; (3) Triển khai tự động trên Render bằng `render.yaml` Blueprint và điền các biến `sync: false`; (4) Chạy thử/triển khai tự chủ bằng Docker (`docker build` / `docker run`); (5) Danh mục kiểm chứng sau triển khai (`GET /health` trả `200 UP` với `postgresql/connected` & `supabase`, thử đăng nhập Admin tại `/admin`, tải ảnh bằng chứng và xác nhận URL HTTPS bền vững).
- **Layer and file boundary:**
  - `.env.example`
  - `docs/deployment-guide.md`
- **Owner and dependencies:** Admin (Accountable) / `@lead-architect`; `blockedBy: T003-PROD`.
- **Estimated effort:** 1.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** Governance & zero-secret check; exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `runtime configuration`.
- **Human checkpoint:** `required`; Human Final Review `APPROVED` trên `TASKS.md` trước execution.
- **Shared contract and sync-back:** Đồng bộ hoàn toàn danh sách tên biến env với `runtime-config.ts`, `auth-config.ts`, `render.yaml`.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01 zero secret leak, trustProxy non-prod isolation, Dockerfile non-root, render.yaml sync:false) + Post-code Review`.
- **Post-code review:** `required` (`.sdd/reviews/post-code-production-readiness.md`).
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T005-PROD — Kiểm định Hồi quy Toàn bộ, Security Audit (`SEC-01`), Traceability & Lập Post-Code Review Report
- **Intent reference:** Toàn bộ `.sdd/features/production-readiness/SPEC.md#REQ-PROD-001..016`, `#NFR-SEC-01`, `#NFR-PERF-01`, `#NFR-REL-01`, `#NFR-MNT-01`.
- **Input and expected outcome:**
  - *Input:* Toàn bộ `T001-PROD`..`T004-PROD` đã triển khai xong.
  - *Outcome:*
    - Chạy exact verified commands `npx tsc --noEmit` (0 lỗi) và `npx vitest run` (100% toàn bộ bộ test cũ và mới PASS offline).
    - Kiểm tra `SEC-01` (0 secret thật trong code/config/docs/tests, 0 log `SUPABASE_SERVICE_ROLE_KEY`), `ARCH-01` (0 vi phạm layer), `global.md` §3 (các file mới & `src/app.ts` `<= 200 dòng`), `0` third-party dependency mới trong `package.json`.
    - Lập báo cáo Post-Code Review tại `.sdd/reviews/post-code-production-readiness.md` với canonical `AI Agent Recommendation` (`PENDING HUMAN REVIEW`) và `Human Final Review` (`PENDING`), cập nhật `## Current Handoff State` trong `TASKS.md` (không tự approve, không tự commit/push/deploy).
- **Layer and file boundary:**
  - `.sdd/reviews/post-code-production-readiness.md`
  - `.sdd/features/production-readiness/TASKS.md` (chỉ cập nhật task markers & `## Current Handoff State`)
- **Owner and dependencies:** Admin (Accountable) / `@tester-agent`; `blockedBy: T004-PROD`.
- **Estimated effort:** 1.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** Exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `none`.
- **Human checkpoint:** `required`; kết quả cuối phải được Human duyệt qua `/sdd-review --target=.sdd/reviews/post-code-production-readiness.md`.
- **Shared contract and sync-back:** Sau khi Human duyệt Post-Code Review, thực hiện `/sdd-lint`, `/sdd-audit`, `/sdd-trace`, `/sdd-sync` và `/git-validate`.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01 zero secret leak, trustProxy non-prod isolation, Dockerfile non-root, render.yaml sync:false) + Post-code Review`.
- **Post-code review:** `required` (chính task này tạo `.sdd/reviews/post-code-production-readiness.md`).
- **Execution readiness:** `sequential-handoff; direct; exclusive boundary`.

---

## 3. Rủi ro Thực thi & Biện pháp Kiểm soát

1. **Rò rỉ `SUPABASE_SERVICE_ROLE_KEY` hoặc `DATABASE_URL`:** Kiểm tra bằng negative test ở `T001-PROD`, `T002-PROD` và static scan ở `T005-PROD`.
2. **Đường dẫn khởi chạy `dist/src/server.js` bị lệch khi tách `tsconfig.build.json`:** Đảm bảo giữ nguyên `"rootDir": "./"` trong `tsconfig.build.json` và xác minh trong `T003-PROD`.
3. **Timer leak làm treo Vitest ở bài test timeout 3s của `/health`:** Bắt buộc `clearTimeout` trong `finally` và cho phép truyền `timeoutMs` ngắn trong test.
4. **Regression 40 bộ test hiện hữu:** Chạy toàn bộ `npx vitest run` sau từng task `T001`..`T005`, đảm bảo không cần biến Supabase thật hay kết nối mạng.

---

## Current Handoff State

### Execution Record — E-production-readiness-all-A1
- Coordinator: current Agent (`/add-execute`)
- Project ownership: team
- Agent execution: direct
- Governance resolution: canonical; invocation axis overrides: none
- Feature: `production-readiness`
- Selection/tasks/state: `all snapshot`; `[T001-PROD, T002-PROD, T003-PROD, T004-PROD, T005-PROD]`; `AWAITING_APPROVAL` (chờ Human duyệt Post-Code Review)
- Task execution grants:
  - `T001-PROD`; `G-PROD-001-A1`; attempt `1`; `route=direct`; `task grant state=RETIRED`; `consumption state=CONSUMED`; consumer `c-prod-001-a1`; `npx tsc --noEmit` & `production-storage.spec.ts` (11/11) PASS
  - `T002-PROD`; `G-PROD-002-A1`; attempt `1`; `route=direct`; `task grant state=RETIRED`; `consumption state=CONSUMED`; consumer `c-prod-002-a1`; `src/app.ts` = 189 dòng, `npx tsc --noEmit` & `production-health-proxy.spec.ts` (6/6) PASS
  - `T003-PROD`; `G-PROD-003-A1`; attempt `1`; `route=direct`; `task grant state=RETIRED`; `consumption state=CONSUMED`; consumer `c-prod-003-a1`; `npx tsc --noEmit` & `production-packaging.spec.ts` (4/4) PASS
  - `T004-PROD`; `G-PROD-004-A1`; attempt `1`; `route=direct`; `task grant state=RETIRED`; `consumption state=CONSUMED`; consumer `c-prod-004-a1`; `.env.example` & `docs/deployment-guide.md` hoàn tất (0 secret thật)
  - `T005-PROD`; `G-PROD-005-A1`; attempt `1`; `route=direct`; `task grant state=RETIRED`; `consumption state=CONSUMED`; consumer `c-prod-005-a1`; `npx tsc --noEmit` PASS & `npx vitest run` 43/43 files (305/305 tests) PASS; đã lập `.sdd/reviews/post-code-production-readiness.md` (`PENDING HUMAN REVIEW`)
- Host execution-claim evidence: `UNVERIFIED`
- Ownership and frozen contracts: exclusive boundaries verified; `auth-principal-http-contract` v1.0.0 (`compatible`), `StoragePort` (`compatible`)
- Profile/checkpoint/commands: Architecture Profile v1.1.0 (`APPROVED`), `TASKS.md` (`APPROVED`, Admin, `2026-12-04T21:50:58+07:00`); exact commands: `npx tsc --noEmit`, `npx vitest run`
- Runtime identity evidence: `UNVERIFIED`; direct local session
- Runtime enforcement evidence: `UNVERIFIED`; cooperative Markdown grant evidence only
- Worker/host task references: direct/no worker
- Attempt and retry count: attempt `1`; consecutive failures `0`; maximum `5`
- Results/integration/blocker/sync-back:
  - **Action Record (`T001-PROD`..`T005-PROD`):** Đã triển khai đầy đủ 16/16 `REQ-PROD-001..016` đúng boundary, `npx tsc --noEmit` PASS (0 lỗi), `npx vitest run` PASS (43/43 files, 305/305 tests), 0 third-party dependency mới, mọi file nguồn `<= 189 dòng`.
  - **Post-code review:** `.sdd/reviews/post-code-production-readiness.md` (`PENDING HUMAN REVIEW`).
  - **Residual blocker:** Chờ Human duyệt Post-Code Review qua `/sdd-review --target=.sdd/reviews/post-code-production-readiness.md` trước khi đánh dấu `T005-PROD` `[x]` và chạy `/sdd-lint`, `/sdd-audit`, `/sdd-trace`, `/sdd-sync`, `/git-validate`.

---

## AI Agent Recommendation
- Status: PENDING HUMAN REVIEW
- Scope: `.sdd/features/production-readiness/TASKS.md` v1.0.0 (`5` atomic tasks `T001-PROD`..`T005-PROD`)
- Recommendation: Phê duyệt `TASKS.md` v1.0.0 để mở khóa Pha 4–5 `/add-execute --feature=production-readiness --all` (route `direct` theo `.sdd/shared_context.md`). Toàn bộ 5 task đều `within-guideline` (`1.5–2.5 giờ/task`), không chồng lấn file boundary, bám sát 100% locked scope `REQ-PROD-001..016`, giữ đúng đường dẫn build `dist/src/server.js` (`tsconfig.build.json`), 0 third-party dependency mới và dùng exact verified commands `npx tsc --noEmit` & `npx vitest run`.
- Evidence: Kế thừa `.sdd/features/production-readiness/PLAN.md` v1.0.0 (`APPROVED`, Admin, `2026-12-04T21:47:26+07:00`), `.sdd/features/production-readiness/SPEC.md` v1.0.0 (`APPROVED & LOCKED`, Admin, `2026-12-04T21:41:49+07:00`), `.sdd/architecture-profile.md` v1.1.0 (`APPROVED`), `.sdd/shared_context.md` (`Project Ownership: team`, `Agent Execution: direct`).
- Risks and assumptions: Rủi ro mức `high` (`SEC-01`, `trustProxy`, Docker/Render production config); mọi task chạm security/runtime config đều gắn checkpoint Human review và bắt buộc Post-Code Review report ở `T005-PROD`. Không tự động chạy `git push` hay deploy production (`AGT-S-03`).
- Alternatives considered: (1) Gộp toàn bộ code + Docker + docs vào 1–2 task lớn — không chọn vì vi phạm tính atomic và khó kiểm định tách biệt từng lớp; (2) Thực thi song song `orchestrated` — không chọn vì persisted governance hiện là `Agent Execution: direct` và chuỗi task phụ thuộc tuần tự chặt chẽ.
- Required human decision: Human Reviewer phê duyệt `TASKS.md` v1.0.0 qua `/sdd-review` để mở khóa `/add-execute --feature=production-readiness --all` (lưu ý: `Execution readiness` chỉ xác nhận đủ điều kiện chọn task, chỉ `/add-execute` mới cấp task execution grant).

## Human Final Review
- Status: APPROVED
- Decision: Phê duyệt TASKS.md production-readiness v1.0.0 gồm 5 tác vụ T001-PROD..T005-PROD và xác nhận checkpoint cho cấu hình runtime, storage, Dockerfile và render.yaml.
- Reviewer: Admin
- Reviewed at: 2026-12-04T21:50:58+07:00
- Follow-up: /add-execute --feature=production-readiness --all
