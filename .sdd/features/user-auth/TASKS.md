# Danh sách tác vụ: Hệ thống Xác thực và Phân quyền Người dùng (user-auth)

# Version: 1.0.0
# Status: PENDING HUMAN REVIEW
# Feature Slug: user-auth
# Depth: FORMAL
# Methodology Profile: Depth=FORMAL; Risk Posture=high; High-risk review route=Human Final Review tại từng cổng + Security Audit (SEC-01/SEC-02, OWASP Auth) + Negative Security Tests; Unresolved-decision owner=Tech Lead / Authorized Human Reviewer (@architecture-team)
# Architecture Profile: v1.1.0 (APPROVED — Fastify ^4.28.1 + PostgreSQL v15+ + Prisma ^5.22.0 + Zod ^3.23.8 + Vitest ^2.1.4 + TypeScript tsc + Node.js v20+ built-in crypto; Verified commands: `npx tsc --noEmit`, `npx vitest run`)
# Plan Reference: .sdd/features/user-auth/PLAN.md v1.0.0 (APPROVED — 2026-11-27T22:56:14+07:00)
# Spec Reference: .sdd/features/user-auth/SPEC.md v1.0.0 (APPROVED & LOCKED — 2026-11-27T22:51:42+07:00)
# Governance Reference: .sdd/shared_context.md (Project Ownership: team; Agent Execution: direct)

---

## 1. Tổng quan phân rã tác vụ (Task Breakdown Overview)

| Task ID | Tiêu đề tác vụ | Layer | Owner (Accountable / Role) | Phụ thuộc (`blockedBy`) | Ước lượng | Sizing Signal | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **T001-AUTH** | Xây dựng Domain Layer & Shared Auth Utilities (`UserAccount`, VOs, `auth-errors.ts`, `pii-masker.ts`) | Domain / Shared | Admin / `@backend-agent` | none | 2.5 giờ | `within-guideline` | `[x]` COMPLETED |
| **T002-AUTH** | Xây dựng Ports & 6 Auth Use Cases (Register, Login Worker/Admin, Me, Logout, Bootstrap Admin) | Use Case | Admin / `@backend-agent` | `T001-AUTH` | 3.5 giờ | `within-guideline` | `[x]` COMPLETED |
| **T003-AUTH** | Xây dựng Infra Crypto/Auth Adapters, Env Config & Prisma Schema (`users`, `revoked_tokens`, `.env.example`) | Infra / Schema | Admin / `@infra-agent` | `T002-AUTH` | 3.5 giờ | `within-guideline` | `[x]` COMPLETED |
| **T004-AUTH** | Xây dựng HTTP Auth Endpoints, Cookie Util, Thay thế Toàn bộ Guards & App Wiring + Negative Security Tests | Interface | Admin / `@interface-agent` | `T003-AUTH` | 3.5 giờ | `within-guideline` | `[x]` COMPLETED |
| **T005-AUTH** | Đồng bộ 35 Bộ Kiểm thử Hiện hữu sang Cơ chế Xác thực Thật (`auth-test.helper.ts`) | Tests | Admin / `@tester-agent` | `T004-AUTH` | 3.0 giờ | `within-guideline` | `[x]` COMPLETED |
| **T006-AUTH** | Xây dựng Web UI Worker/Guest cho Trang chủ `/` (Xóa Dev Role Switcher, Auth Modal, Tìm Việc & Ví) | Web UI | Admin / `@interface-agent` | `T004-AUTH` | 3.5 giờ | `within-guideline` | `[x]` COMPLETED |
| **T007-AUTH** | Xây dựng Cổng Đăng nhập & Dashboard Quản trị Riêng `/admin` (`admin.html`, `admin-app.js`) + E2E UI Tests | Web UI / E2E | Admin / `@interface-agent` | `T006-AUTH` | 3.0 giờ | `within-guideline` | `[x]` COMPLETED |
| **T008-AUTH** | Kiểm định Toàn diện, Security Audit (`SEC-01/02`), Shared-Contract Sync & Post-Code Review Report | Verification | Admin / `@tester-agent` | `T005-AUTH`, `T007-AUTH` | 2.0 giờ | `within-guideline` | `[x]` COMPLETED |

---

## 2. Chi tiết từng tác vụ (Detailed Task Records)

### T001-AUTH — Xây dựng Domain Layer & Shared Auth Utilities (`UserAccount`, VOs, `auth-errors.ts`, `pii-masker.ts`)
- **Intent reference:** Intent Packet (WHAT #1–#3, DoD #2/#3/#6) và `.sdd/features/user-auth/SPEC.md#REQ-AUTH-001..004`, `#INV-AUTH-01..03`, `#NFR-SEC-03`.
- **Input and expected outcome:**
  - *Input:* Chưa có entity/VO tài khoản người dùng, mã lỗi auth và tiện ích mask PII.
  - *Outcome:* Tạo `UserRole`, `AccountStatus`, `LoginIdentifier` (chuẩn hóa email lowercase/trim và SĐT VN/quốc tế), `UserAccount` (factory `createWorker()`, `createAdmin()`, invariant `email || phone`, `toPublicProfile()` không bao giờ chứa `passwordHash`), `auth-errors.ts` (401/403/409/429/500), `pii-masker.ts` và unit test `user-account.spec.ts` PASS 100%. Mọi file `<= 200 dòng`.
- **Layer and file boundary:**
  - `src/domain/value-objects/user-role.vo.ts`
  - `src/domain/value-objects/account-status.vo.ts`
  - `src/domain/value-objects/login-identifier.vo.ts`
  - `src/domain/entities/user-account.entity.ts`
  - `src/shared/errors/auth-errors.ts`
  - `src/shared/utils/pii-masker.ts`
  - `tests/unit/domain/entities/user-account.spec.ts`
- **Owner and dependencies:** Admin (Accountable) / `@backend-agent`; `blockedBy: none`.
- **Estimated effort:** 2.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** TypeScript thuần (ARCH-01), Vitest; exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `none`.
- **Human checkpoint:** `N/A`.
- **Shared contract and sync-back:** Không mutate shared contract ngoài boundary; tạo nền tảng domain auth.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01/SEC-02, OWASP Auth) + Negative Security Tests`.
- **Post-code review:** `required` (gộp trong `.sdd/reviews/post-code-user-auth.md` tại `T008-AUTH`).
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T002-AUTH — Xây dựng Ports & 6 Auth Use Cases (Register, Login Worker/Admin, Me, Logout, Bootstrap Admin)
- **Intent reference:** Intent Packet (WHAT #1–#3) và `.sdd/features/user-auth/SPEC.md#REQ-AUTH-001..014`, `#INV-AUTH-01..05`.
- **Input and expected outcome:**
  - *Input:* Đã hoàn thành `T001-AUTH`; chưa có các port và use case xác thực.
  - *Outcome:* Tạo 5 ports (`UserRepositoryPort`, `PasswordHasherPort`, `TokenServicePort`, `TokenRevocationPort`, `LoginThrottlePort`) và 6 use cases (`RegisterWorkerUseCase`, `LoginWorkerUseCase`, `LoginAdminUseCase`, `GetCurrentUserUseCase`, `LogoutUserUseCase`, `BootstrapAdminUseCase`) gắn đầy đủ JSDoc `@ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-XXX`, chạy dummy password verify chống timing attack, cố định `role=WORKER` khi đăng ký, thu hồi `jti` khi logout/đổi phiên; viết unit test `auth-usecases.spec.ts` PASS 100%.
- **Layer and file boundary:**
  - `src/usecase/ports/user-repository.port.ts`
  - `src/usecase/ports/password-hasher.port.ts`
  - `src/usecase/ports/token-service.port.ts`
  - `src/usecase/ports/token-revocation.port.ts`
  - `src/usecase/ports/login-throttle.port.ts`
  - `src/usecase/register-worker.usecase.ts`
  - `src/usecase/login-worker.usecase.ts`
  - `src/usecase/login-admin.usecase.ts`
  - `src/usecase/get-current-user.usecase.ts`
  - `src/usecase/logout-user.usecase.ts`
  - `src/usecase/bootstrap-admin.usecase.ts`
  - `tests/unit/usecase/auth-usecases.spec.ts`
- **Owner and dependencies:** Admin (Accountable) / `@backend-agent`; `blockedBy: T001-AUTH`.
- **Estimated effort:** 3.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** TypeScript + Clean Architecture Ports/UseCase, Vitest; exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `permission, security`.
- **Human checkpoint:** `required`; Human Final Review `APPROVED` trên `PLAN.md` và `TASKS.md` trước execution.
- **Shared contract and sync-back:** Định nghĩa auth application boundary; kiểm tra `/sdd-trace` ở `T008-AUTH`.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01/SEC-02, OWASP Auth) + Negative Security Tests`.
- **Post-code review:** `required` (`.sdd/reviews/post-code-user-auth.md`).
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T003-AUTH — Xây dựng Infra Crypto/Auth Adapters, Env Config & Prisma Schema (`users`, `revoked_tokens`, `.env.example`)
- **Intent reference:** Intent Packet (WHAT #1–#3, DoD #3/#6) và `.sdd/features/user-auth/SPEC.md#REQ-AUTH-001`, `#REQ-AUTH-008..009`, `#REQ-AUTH-014`, `#NFR-PERF-01`, `#NFR-SEC-01`, `#NFR-REL-01`.
- **Input and expected outcome:**
  - *Input:* Đã hoàn thành `T002-AUTH`; chưa có triển khai crypto, config env, repository và model DB `User`/`RevokedToken`.
  - *Outcome:* Triển khai 0 third-party dependency mới bằng Node.js built-in `crypto`/`fs`: `auth-config.ts` (env loader đọc `.env` cục bộ, fail-fast production khi thiếu `AUTH_SECRET >= 32` hoặc `ADMIN_EMAIL`/`ADMIN_PASSWORD`), `ScryptPasswordHasherAdapter` (`N=16384, r=8, p=1, keylen=64` + 16-byte salt + `timingSafeEqual`), `HmacJwtTokenAdapter` (HS256 + `randomUUID` `jti`), `InMemoryLoginThrottleAdapter` (5 lần/15 phút), `InMemoryTokenRevocationAdapter`, `PrismaTokenRevocationRepository`, `InMemoryUserRepository` (chống race condition trùng email/SĐT), `PrismaUserRepository`, cập nhật `prisma/schema.prisma` (thêm model `User` & `RevokedToken`), tạo `.env.example` (không chứa giá trị secret thật), viết `auth-adapters.spec.ts` PASS 100%.
- **Layer and file boundary:**
  - `src/infra/config/auth-config.ts`
  - `src/infra/security/scrypt-password-hasher.adapter.ts`
  - `src/infra/security/hmac-jwt-token.adapter.ts`
  - `src/infra/security/in-memory-login-throttle.adapter.ts`
  - `src/infra/security/in-memory-token-revocation.adapter.ts`
  - `src/infra/repositories/in-memory-user.repository.ts`
  - `src/infra/repositories/prisma-user.repository.ts`
  - `src/infra/repositories/prisma-token-revocation.repository.ts`
  - `prisma/schema.prisma`
  - `.env.example`
  - `tests/integration/infra/auth-adapters.spec.ts`
- **Owner and dependencies:** Admin (Accountable) / `@infra-agent`; `blockedBy: T002-AUTH`.
- **Estimated effort:** 3.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** Node.js v20+ built-in `crypto`/`fs`, Prisma ORM v5, Vitest; exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `persistence schema; permission, security, runtime configuration`.
- **Human checkpoint:** `required`; Human Final Review `APPROVED` trên `PLAN.md` (đã chốt Q2) & `TASKS.md` trước khi sửa `prisma/schema.prisma` (`safety.md` AGT-S-05).
- **Shared contract and sync-back:** Thêm 2 bảng mới độc lập (`users`, `revoked_tokens`), không đổi cột cũ; ghi nhận rollback plan trong post-code review.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01/SEC-02, OWASP Auth) + Negative Security Tests`.
- **Post-code review:** `required` (`.sdd/reviews/post-code-user-auth.md`).
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T004-AUTH — Xây dựng HTTP Auth Endpoints, Cookie Util, Thay thế Toàn bộ Guards & App Wiring + Negative Security Tests
- **Intent reference:** Intent Packet (WHAT #1–#3, DoD #2–#5) và `.sdd/features/user-auth/SPEC.md#REQ-AUTH-001..018`, `#NFR-SEC-02`, `#INV-AUTH-04..05`.
- **Input and expected outcome:**
  - *Input:* Đã hoàn thành `T003-AUTH`; `admin-auth.guard.ts` và `worker-auth.guard.ts` vẫn đang đọc header giả lập `x-user-role`/`x-worker-id`.
  - *Outcome:* Tạo `cookie.util.ts` (`jobzz_session`; `HttpOnly; SameSite=Lax; Path=/` + `Secure` khi production), `auth.dto.ts` (Zod schemas), `auth.guard.ts` (`createAuthGuards` trả `optionalAuth`, `requireAuth`, `requireWorkerAuth`, `requireAdminAuth` — **xóa hoàn toàn** đọc `x-user-*` headers), cập nhật `admin-auth.guard.ts`, `worker-auth.guard.ts`, tạo `auth.controller.ts` & `auth.routes.ts` (`/register`, `/login`, `/admin/login`, `/logout`, `/me`), cập nhật toàn bộ route registration (`public-task`, `task`, `claim`, `upload`, `submission`, `admin-submission`, `worker-wallet`, `admin-withdrawal`, `web.routes.ts` tách `/` và `/admin`), wire DI + bootstrap Admin trong `src/app.ts` & `src/server.ts`; viết `tests/integration/api/auth-api.spec.ts` kiểm thử đủ happy path + negative security (header spoofing, mass assignment `role: "ADMIN"`, brute-force 429, logout revocation, concurrent duplicate register).
- **Layer and file boundary:**
  - `src/interface/http/utils/cookie.util.ts`
  - `src/interface/http/dto/auth.dto.ts`
  - `src/interface/http/guards/auth.guard.ts`
  - `src/interface/http/guards/admin-auth.guard.ts`
  - `src/interface/http/guards/worker-auth.guard.ts`
  - `src/interface/http/controllers/auth.controller.ts`
  - `src/interface/http/routes/auth.routes.ts`
  - `src/interface/http/routes/public-task.routes.ts`
  - `src/interface/http/routes/task.routes.ts`
  - `src/interface/http/routes/claim.routes.ts`
  - `src/interface/http/routes/upload.routes.ts`
  - `src/interface/http/routes/submission.routes.ts`
  - `src/interface/http/routes/admin-submission.routes.ts`
  - `src/interface/http/routes/worker-wallet.routes.ts`
  - `src/interface/http/routes/admin-withdrawal.routes.ts`
  - `src/interface/http/routes/web.routes.ts`
  - `src/app.ts`
  - `src/server.ts`
  - `tests/integration/api/auth-api.spec.ts`
- **Owner and dependencies:** Admin (Accountable) / `@interface-agent`; `blockedBy: T003-AUTH`.
- **Estimated effort:** 3.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** Fastify v4, Zod v3, Vitest; exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `shared/public contract; permission, security, runtime configuration`.
- **Human checkpoint:** `required`; thay đổi breaking toàn bộ cơ chế auth guard (đã chốt tại `SPEC.md` & `PLAN.md`, duyệt cùng `TASKS.md`).
- **Shared contract and sync-back:** Sản xuất contract `auth-principal-http-contract` v1.0.0; yêu cầu đồng bộ `.sdd/shared_context.md` và cập nhật tests ở `T005-AUTH`.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01/SEC-02, OWASP Auth) + Negative Security Tests`.
- **Post-code review:** `required` (`.sdd/reviews/post-code-user-auth.md`).
- **Execution readiness:** `sequential-handoff; direct; exclusive boundary`.

---

### T005-AUTH — Đồng bộ 35 Bộ Kiểm thử Hiện hữu sang Cơ chế Xác thực Thật (`auth-test.helper.ts`)
- **Intent reference:** Intent Packet (DoD #4, #7) và `.sdd/features/user-auth/SPEC.md#REQ-AUTH-015..018` + `CONTEXT.md` Q7.
- **Input and expected outcome:**
  - *Input:* Sau `T004-AUTH`, các test API/E2E hiện hữu gửi `x-user-role`/`x-worker-id` sẽ bị từ chối `401 AUTH_UNAUTHORIZED`.
  - *Outcome:* Tạo `tests/helpers/auth-test.helper.ts` hỗ trợ đăng ký/đăng nhập Worker & Admin thật (lấy Cookie/Bearer token hợp lệ) trong test; cập nhật đồng bộ các integration/E2E tests hiện hữu (`tests/integration/api/*.spec.ts`, `tests/e2e/*.spec.ts`) sang sử dụng phiên thật (giữ nguyên hoặc bổ sung assertion chặn unauthenticated `401`), đảm bảo **100% toàn bộ test suites** chạy qua `npx vitest run` đều PASS.
- **Layer and file boundary:**
  - `tests/helpers/auth-test.helper.ts`
  - `tests/integration/api/task-api.spec.ts`
  - `tests/integration/api/browse-and-claim-api.spec.ts`
  - `tests/integration/api/submit-proof-api.spec.ts`
  - `tests/integration/api/admin-submissions-api.spec.ts`
  - `tests/integration/api/withdrawal-api.spec.ts`
  - `tests/integration/api/web-routes.spec.ts`
  - `tests/e2e/post-job-e2e.spec.ts`
  - `tests/e2e/post-job-ui.spec.ts`
  - `tests/e2e/browse-and-claim-ui.spec.ts`
  - `tests/e2e/submit-proof-ui.spec.ts`
  - `tests/e2e/admin-submissions-ui.spec.ts`
  - `tests/e2e/withdrawal-ui.spec.ts`
- **Owner and dependencies:** Admin (Accountable) / `@tester-agent`; `blockedBy: T004-AUTH`.
- **Estimated effort:** 3.0 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** Vitest; exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `none` (chỉ cập nhật test suites).
- **Human checkpoint:** `N/A`.
- **Shared contract and sync-back:** Xác minh toàn bộ consumers cũ hoạt động chuẩn trên contract `auth-principal-http-contract` v1.0.0.
- **High-risk review route:** `N/A`.
- **Post-code review:** `required` (báo cáo kết quả full suite trong `.sdd/reviews/post-code-user-auth.md`).
- **Execution readiness:** `sequential-handoff; direct; exclusive boundary`.

---

### T006-AUTH — Xây dựng Web UI Worker/Guest cho Trang chủ `/` (Xóa Dev Role Switcher, Auth Modal, Tìm Việc & Ví)
- **Intent reference:** Intent Packet (WHAT #4, DoD #1/#2) và `.sdd/features/user-auth/SPEC.md#REQ-AUTH-019..022`, `#REQ-AUTH-024`.
- **Input and expected outcome:**
  - *Input:* `public/index.html` đang chứa Dev Role Switcher + toàn bộ markup Admin và mặc định mở tab Admin; `api.js` đang gắn header giả `x-user-role`/`x-user-id`.
  - *Outcome:* Viết lại `public/index.html` chỉ phục vụ không gian Guest/Worker (mặc định hiển thị **Tìm Việc Làm**, chỉ có tab Tìm Việc Làm & Ví & Rút Tiền, **xóa hoàn toàn** `#dev-role-select` và toàn bộ DOM Admin); tạo `public/js/auth-state.js` (truy vấn `/api/v1/auth/me`, lưu trạng thái phiên trong RAM, bắn event onAuthChange/onUnauthorized) và `public/js/components/auth-modal.js` (Modal Đăng nhập / Đăng ký Worker có hỗ trợ pending action callback); cập nhật `public/js/api.js` (xóa hoàn toàn `x-user-role`/`x-user-id`, dùng `credentials: 'same-origin'`, thêm `register`, `login`, `adminLogin`, `logout`, `getMe`, bắt `401`), `public/js/components/navbar.js` (hiển thị nút Đăng nhập/Đăng ký hoặc Họ tên + nút Đăng xuất), `public/js/app.js`, `public/js/components/worker-marketplace.js`, `public/js/components/worker-wallet-tab.js` (nhắc và mở modal Đăng nhập khi Guest bấm Nhận việc/Nộp bài/Ví). Toàn bộ client JS là ES6 thuần.
- **Layer and file boundary:**
  - `public/index.html`
  - `public/js/auth-state.js`
  - `public/js/api.js`
  - `public/js/app.js`
  - `public/js/components/navbar.js`
  - `public/js/components/auth-modal.js`
  - `public/js/components/worker-marketplace.js`
  - `public/js/components/worker-wallet-tab.js`
- **Owner and dependencies:** Admin (Accountable) / `@interface-agent`; `blockedBy: T004-AUTH`.
- **Estimated effort:** 3.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** Pure ES6 Web UI + Vitest; exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `shared/public contract` (Web UI contract).
- **Human checkpoint:** `required`; đã duyệt tách `index.html` và `admin.html` ở `PLAN.md` Q1, xác nhận cùng `TASKS.md`.
- **Shared contract and sync-back:** Đồng bộ Web client với `/api/v1/auth/*` và `HttpOnly` Cookie.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01/SEC-02, OWASP Auth) + Negative Security Tests`.
- **Post-code review:** `required` (`.sdd/reviews/post-code-user-auth.md`).
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T007-AUTH — Xây dựng Cổng Đăng nhập & Dashboard Quản trị Riêng `/admin` (`admin.html`, `admin-app.js`) + E2E UI Tests
- **Intent reference:** Intent Packet (WHAT #4, DoD #5) và `.sdd/features/user-auth/SPEC.md#REQ-AUTH-023..024`.
- **Input and expected outcome:**
  - *Input:* Chưa có file `public/admin.html`, màn hình đăng nhập Admin riêng và bootstrap JS độc lập cho `/admin`.
  - *Outcome:* Tạo `public/admin.html` (vỏ cổng quản trị riêng không chứa Dev Role Switcher), `public/js/components/admin-login-view.js` (form đăng nhập gọi `POST /api/v1/auth/admin/login`, hiện cảnh báo rõ nếu đang ở phiên `WORKER` và cho phép đăng nhập đè bằng tài khoản Admin), `public/js/admin-app.js` (kiểm tra `/api/v1/auth/me` trước khi mở 3 tab Quản Trị Task / Duyệt Bài Nộp / Quản Lý Chi Trả, nút Đăng xuất an toàn, bắt `401` quay lại màn hình đăng nhập Admin); viết `tests/e2e/auth-ui.spec.ts` kiểm chứng cấu trúc `/` (không có Dev Role Switcher, không có markup Admin) và `/admin` (có cổng đăng nhập riêng).
- **Layer and file boundary:**
  - `public/admin.html`
  - `public/js/admin-app.js`
  - `public/js/components/admin-login-view.js`
  - `tests/e2e/auth-ui.spec.ts`
- **Owner and dependencies:** Admin (Accountable) / `@interface-agent`; `blockedBy: T006-AUTH`.
- **Estimated effort:** 3.0 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** Pure ES6 Web UI + Vitest; exact commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `shared/public contract; permission, security`.
- **Human checkpoint:** `required`; đã duyệt Q1 trong `PLAN.md`, xác nhận cùng `TASKS.md`.
- **Shared contract and sync-back:** Hoàn tất tách biệt Web Admin Portal `/admin`.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01/SEC-02, OWASP Auth) + Negative Security Tests`.
- **Post-code review:** `required` (`.sdd/reviews/post-code-user-auth.md`).
- **Execution readiness:** `sequential-handoff; direct; exclusive boundary`.

---

### T008-AUTH — Kiểm định Toàn diện, Security Audit (`SEC-01/02`), Shared-Contract Sync & Post-Code Review Report
- **Intent reference:** Intent Packet (DoD #4, #6, #7), `CONSTITUTION.md` (`SEC-01`, `SEC-02`, `DATA-01`, `ARCH-01`, `ENG-01..03`) và Methodology Profile `Depth: FORMAL`.
- **Input and expected outcome:**
  - *Input:* Toàn bộ `T001-AUTH`..`T007-AUTH` đã triển khai xong.
  - *Outcome:* Chạy `npx tsc --noEmit` và `npx vitest run` xác nhận 100% PASS; thực hiện Security & Clean Architecture Audit (xác minh 0 hardcoded secret, 0 reference tới `x-user-role`/`x-worker-id`/`dev-role-select` còn sót trong `src/` và `public/`, 0 third-party dependency mới trong `package.json`, đủ `@ears` JSDoc); cập nhật frozen contract `auth-principal-http-contract` vào `.sdd/shared_context.md`, cập nhật `.sdd/README.md`, và lập báo cáo `.sdd/reviews/post-code-user-auth.md` với trạng thái `PENDING HUMAN REVIEW` để Human duyệt trước delivery.
- **Layer and file boundary:**
  - `.sdd/shared_context.md`
  - `.sdd/README.md`
  - `.sdd/reviews/post-code-user-auth.md`
  - `.sdd/features/user-auth/TASKS.md` (cập nhật Handoff State / Action Records)
- **Owner and dependencies:** Admin (Accountable) / `@tester-agent` & `@lead-architect`; `blockedBy: T005-AUTH, T007-AUTH`.
- **Estimated effort:** 2.0 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:** Exact approved commands: `npx tsc --noEmit` và `npx vitest run`.
- **Scope category:** `shared/public contract`.
- **Human checkpoint:** `required`; bắt buộc persisted Human Final Review trên `.sdd/reviews/post-code-user-auth.md` trước khi coi delivery hoàn tất.
- **Shared contract and sync-back:** Ghi frozen contract `auth-principal-http-contract` v1.0.0 trong `.sdd/shared_context.md`; hoàn tất trace/sync.
- **High-risk review route:** `Human Final Review tại từng cổng + Security Audit (SEC-01/SEC-02, OWASP Auth) + Negative Security Tests`.
- **Post-code review:** `required` (tạo `.sdd/reviews/post-code-user-auth.md`).
- **Execution readiness:** `sequential-handoff; direct; exclusive boundary`.

---

## 3. Rủi ro Thực thi & Kiểm soát (Delivery Risks)

1. **Migration đồng bộ 35 test suites (`T005-AUTH`):** Sau khi xóa header giả ở `T004-AUTH`, toàn bộ integration/E2E test cũ sẽ fail tạm thời cho đến khi `T005-AUTH` hoàn tất; cần dùng `auth-test.helper.ts` chuẩn hóa để không tạo lại bất kỳ backdoor test-only nào trong production code.
2. **Kích thước file `<= 200 dòng` (`global.md` §3):** Các file lớn sẵn như `src/app.ts` (226 dòng) và `public/js/api.js` (289 dòng) cần tách helper/module gọn gàng khi bổ sung auth để tránh phình to thêm.
3. **Thay đổi Prisma schema (`T003-AUTH`):** Khi người dùng chạy với PostgreSQL thật sẽ cần chạy Prisma generate/migration có backup; ở chế độ In-Memory local hoạt động ngay lập tức sau khi build.

---

## Current Handoff State

### Execution Record — E-user-auth-all-A1
- Coordinator: current Agent (`/add-execute`)
- Project ownership: team
- Agent execution: direct
- Governance resolution: canonical; invocation axis overrides: none
- Feature: user-auth
- Selection/tasks/state: all snapshot; ordered task IDs: T001-AUTH, T002-AUTH, T003-AUTH, T004-AUTH, T005-AUTH, T006-AUTH, T007-AUTH, T008-AUTH; VERIFYING (T001-AUTH..T007-AUTH COMPLETED, T008-AUTH AWAITING_POST_CODE_REVIEW)
- Task execution grants:
  - T001-AUTH; grant=G-T001-AUTH-A1; attempt=1; route=direct; state=RETIRED; consumption=CONSUMED; consumer=direct-session-e-user-auth-a1; evidence=completed-pass-tsc-vitest
  - T002-AUTH; grant=G-T002-AUTH-A1; attempt=1; route=direct; state=RETIRED; consumption=CONSUMED; consumer=direct-session-e-user-auth-a1; evidence=completed-pass-tsc-vitest
  - T003-AUTH; grant=G-T003-AUTH-A1; attempt=1; route=direct; state=RETIRED; consumption=CONSUMED; consumer=direct-session-e-user-auth-a1; evidence=completed-pass-tsc-vitest
  - T004-AUTH; grant=G-T004-AUTH-A1; attempt=1; route=direct; state=RETIRED; consumption=CONSUMED; consumer=direct-session-e-user-auth-a1; evidence=completed-pass-tsc-vitest
  - T005-AUTH; grant=G-T005-AUTH-A1; attempt=1; route=direct; state=RETIRED; consumption=CONSUMED; consumer=direct-session-e-user-auth-a1; evidence=completed-pass-40-files-283-tests
  - T006-AUTH; grant=G-T006-AUTH-A1; attempt=1; route=direct; state=RETIRED; consumption=CONSUMED; consumer=direct-session-e-user-auth-a1; evidence=completed-pass-node-check-vitest
  - T007-AUTH; grant=G-T007-AUTH-A1; attempt=1; route=direct; state=RETIRED; consumption=CONSUMED; consumer=direct-session-e-user-auth-a1; evidence=completed-pass-auth-ui-e2e
  - T008-AUTH; grant=G-T008-AUTH-A1; attempt=1; route=direct; state=RUNNING; consumption=CONSUMED; consumer=direct-session-e-user-auth-a1; evidence=awaiting-human-post-code-review
- Host execution-claim evidence: UNVERIFIED (no host-controlled atomic claim API observed; Markdown cooperative evidence only)
- Ownership and frozen contracts: boundary verified per TASKS.md; froze auth-principal-http-contract v1.0.0 in `.sdd/shared_context.md`
- Profile/checkpoint/commands: .sdd/architecture-profile.md v1.1.0 (APPROVED); TASKS.md APPROVED (2026-11-27T23:05:41+07:00); exact commands: `npx tsc --noEmit` (PASS), `npx vitest run` (PASS — 40 files / 283 tests)
- Runtime identity evidence: UNVERIFIED; direct Agent session without host identity attestation
- Runtime enforcement evidence: UNVERIFIED; `.sdd/mcp-config.yaml` is policy metadata only
- Worker/host task references: direct/no worker
- Attempt and retry count: attempt=1; consecutive failures=0; maximum=5
- Results/integration/blocker/sync-back: T001-AUTH..T007-AUTH completed with 100% PASS; Security Audit 0 findings; shared contract synced; post-code review persisted at `.sdd/reviews/post-code-user-auth.md` (PENDING HUMAN REVIEW).

### Action Record — T001-AUTH..T008-AUTH (Direct Execution Snapshot E-user-auth-all-A1)
- Actor: current Agent (`direct`) under accountable owner `Admin`
- Approved scope and file boundary: Toàn bộ file boundaries của `T001-AUTH`..`T008-AUTH` trong `TASKS.md` (Domain, Shared, UseCase/Ports, Infra, Prisma Schema, HTTP Guards/Routes, Web UI `/` & `/admin`, Test Suites, `.sdd/shared_context.md`, `.sdd/README.md`, `.sdd/reviews/post-code-user-auth.md`)
- Profile binding and exact commands: `.sdd/architecture-profile.md` v1.1.0 (0 new npm deps); `npx tsc --noEmit` → PASS (0 errors); `npx vitest run` → PASS (40 files / 283 tests)
- State-change category: `persistence schema; permission, security, runtime configuration; shared/public contract`
- Human checkpoint: `.sdd/features/user-auth/TASKS.md` (`APPROVED` by Admin, `2026-11-27T23:05:41+07:00`) + `PLAN.md` (`APPROVED`, `2026-11-27T22:56:14+07:00`)
- Task execution grant: `G-T001-AUTH-A1`..`G-T008-AUTH-A1`; route=`direct`; consumer=`direct-session-e-user-auth-a1`; consumed before action
- Host execution-claim evidence: `UNVERIFIED`
- Actions and result: Triển khai hoàn chỉnh hệ thống Xác thực & Phân quyền thật (JWT HS256 trong `HttpOnly; SameSite=Lax` Cookie + Bearer, `scrypt` + `timingSafeEqual`, throttle 5 lần/15p, thu hồi `jti`, bootstrap Admin từ env, tách `/` và `/admin`, xóa hoàn toàn `Dev Role Switcher` và header giả `x-user-*`, đồng bộ 40 test suites PASS 283/283).
- Validation route: TypeScript PASS, Vitest 283/283 PASS, `node --check` client JS PASS, Security Audit grep 0 spoof headers / 0 hardcoded secrets.
- Post-code review: `.sdd/reviews/post-code-user-auth.md` (`PENDING HUMAN REVIEW`)
- Residual blocker: Chờ Human Final Review cho `.sdd/reviews/post-code-user-auth.md` để đóng hoàn toàn `T008-AUTH` trước `/git-validate`.
- Sync-back decision: Đã đồng bộ `auth-principal-http-contract` v1.0.0 vào `.sdd/shared_context.md` và cập nhật `.sdd/README.md`.

---

## AI Agent Recommendation
- Status: PENDING HUMAN REVIEW
- Scope: `.sdd/features/user-auth/TASKS.md` v1.0.0 (`8` atomic tasks `T001-AUTH`..`T008-AUTH`, `Depth: FORMAL`, `Risk posture: high`)
- Recommendation: Phê duyệt `TASKS.md` v1.0.0 để mở khóa pha thực thi `/add-execute --feature=user-auth --all`. Toàn bộ 8 task đều `within-guideline` (`2.0–3.5 giờ`), có ranh giới file độc lập, gắn chặt `@ears`, chỉ dùng exact verified commands (`npx tsc --noEmit`, `npx vitest run`) từ Architecture Profile v1.1.0, 0 dependency mới, và có checkpoint + post-code review report bắt buộc.
- Evidence: Kế thừa `.sdd/features/user-auth/PLAN.md` v1.0.0 (`APPROVED`), `.sdd/features/user-auth/SPEC.md` v1.0.0 (`APPROVED & LOCKED`), `.sdd/architecture-profile.md` v1.1.0 (`APPROVED`) và `.sdd/shared_context.md` (`Project Ownership: team`, `Agent Execution: direct`).
- Risks and assumptions: Rủi ro chính nằm ở việc chuyển đổi breaking toàn bộ guard cũ và đồng bộ 35 bộ test hiện hữu (`T004-AUTH` + `T005-AUTH`), cũng như đảm bảo 0 hardcoded secret và cô lập hoàn toàn `/admin` (`T003-AUTH`, `T006-AUTH`, `T007-AUTH`). Mọi rủi ro đã được cô lập vào từng task và kiểm chứng bằng Security Audit + Post-code Review tại `T008-AUTH`.
- Alternatives considered: (1) Gộp `T006-AUTH` (Worker UI `/`) và `T007-AUTH` (Admin Portal `/admin`) vào 1 task lớn (> 6 giờ) — không chọn vì vượt ngưỡng task sizing 4 giờ và trộn 2 ranh giới giao diện độc lập. (2) Gộp migration 35 test cũ vào `T004-AUTH` — không chọn vì sẽ làm task vượt ngưỡng atomic/4 giờ.
- Required human decision: Human Reviewer phê duyệt `TASKS.md` v1.0.0 (đồng thời xác nhận Human checkpoint cho các task material state-change `T002-AUTH`, `T003-AUTH`, `T004-AUTH`, `T006-AUTH`, `T007-AUTH`, `T008-AUTH`) qua `/sdd-review` trước khi chạy `/add-execute --feature=user-auth --all`.

## Human Final Review
- Status: APPROVED
- Decision: Duyệt TASKS.md user-auth v1.0.0 gồm T001-AUTH..T008-AUTH và xác nhận checkpoint cho schema DB, auth guards và Web UI
- Reviewer: Admin
- Reviewed at: 2026-11-27T23:05:41+07:00
- Follow-up: /add-execute --feature=user-auth --all
