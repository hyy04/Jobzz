# Kế hoạch Kiến trúc Kỹ thuật: Hệ thống Xác thực và Phân quyền Người dùng (user-auth)

# Version: 1.0.0
# Status: PENDING HUMAN REVIEW
# Feature Slug: user-auth
# Depth: FORMAL
# Methodology Profile: Depth=FORMAL; Risk Posture=high; High-risk review route=Human Final Review tại từng cổng + Security Audit (SEC-01/SEC-02, OWASP Auth) + Negative Security Tests; Unresolved-decision owner=Tech Lead / Authorized Human Reviewer (@architecture-team)
# Architecture Profile: v1.1.0 (APPROVED — Fastify ^4.28.1 + PostgreSQL v15+ + Prisma ^5.22.0 + Zod ^3.23.8 + Vitest ^2.1.4 + TypeScript tsc + Node.js v20+ built-in crypto; Verified commands: `npx tsc --noEmit`, `npx vitest run`)
# Spec Reference: .sdd/features/user-auth/SPEC.md v1.0.0 (APPROVED & LOCKED — 2026-11-27T22:51:42+07:00)

---

## 1. Kiến trúc Tổng thể & Danh mục Thành phần (Architectural Approach)

Tuân thủ **Clean Architecture / Hexagonal Architecture** (`CONSTITUTION.md` ARCH-01), zero third-party dependency mới (chỉ dùng Node.js v20+ built-in `crypto`), mọi source file `<= 200 dòng` và method `<= 50 dòng` (`.sdd/constraints/global.md` §3):

| Layer | Thành phần & File Path | Trách nhiệm chính |
| :--- | :--- | :--- |
| **Domain** (`src/domain/`) | `value-objects/user-role.vo.ts`, `account-status.vo.ts`, `login-identifier.vo.ts`; `entities/user-account.entity.ts` | Thuần TS; đóng gói `UserRole` (`WORKER\|ADMIN`), `AccountStatus` (`ACTIVE\|SUSPENDED`), chuẩn hóa/validate email & SĐT, entity `UserAccount` với invariant `email \|\| phone` và factory tách biệt `createWorker()` / `createAdmin()`. |
| **Shared** (`src/shared/`) | `errors/auth-errors.ts`; `utils/pii-masker.ts` | Typed `DomainError` chuẩn `ENG-02` (`401/403/409/429/500`); helper mask email (`usr_***@domain.com`), SĐT (`***-***-1234`), redact password/token. |
| **Ports** (`src/usecase/ports/`) | `user-repository.port.ts`, `password-hasher.port.ts`, `token-service.port.ts`, `token-revocation.port.ts`, `login-throttle.port.ts` | Hợp đồng trừu tượng giúp tầng Use Case hoàn toàn độc lập với `crypto`, Prisma hay Fastify. |
| **Use Cases** (`src/usecase/`) | `register-worker.usecase.ts`, `login-worker.usecase.ts`, `login-admin.usecase.ts`, `get-current-user.usecase.ts`, `logout-user.usecase.ts`, `bootstrap-admin.usecase.ts` | Điều phối nghiệp vụ đăng ký (`role=WORKER`), đăng nhập + brute-force throttle, bootstrap Admin, lấy `/me` (kiểm tra `ACTIVE`), thu hồi `jti` khi logout; gắn JSDoc `@ears`. |
| **Infra** (`src/infra/`) | `config/auth-config.ts`; `security/scrypt-password-hasher.adapter.ts`, `hmac-jwt-token.adapter.ts`, `in-memory-login-throttle.adapter.ts`, `in-memory-token-revocation.adapter.ts`; `repositories/in-memory-user.repository.ts`, `prisma-user.repository.ts`, `prisma-token-revocation.repository.ts`; `prisma/schema.prisma`; `.env.example` | Nạp cấu hình env an toàn (fail-fast production nếu thiếu `AUTH_SECRET >= 32` hoặc Admin env); `crypto.scrypt` (`N=16384, r=8, p=1, keylen=64`) + `timingSafeEqual`; JWT `HS256` + `randomUUID` `jti`; Prisma & In-Memory adapters; model `User` & `RevokedToken`. |
| **Interface** (`src/interface/http/`) | `utils/cookie.util.ts`; `dto/auth.dto.ts`; `guards/auth.guard.ts` (cập nhật `admin-auth.guard.ts`, `worker-auth.guard.ts`); `controllers/auth.controller.ts`; `routes/auth.routes.ts`; cập nhật `routes/public-task.routes.ts`, `routes/task.routes.ts`, `routes/web.routes.ts`, `src/app.ts`, `src/server.ts` | Parse/serialize `HttpOnly; SameSite=Lax; Path=/` cookie `jobzz_session` (+ `Secure` production); Zod DTO; factory guards xác thực Cookie/Bearer thật, **xóa tuyệt đối** đọc `x-user-*` headers; gắn `optionalAuth` cho public tasks; phục vụ tách biệt `/` (`index.html`) và `/admin` (`admin.html`). |
| **Web UI** (`public/`) | `public/index.html` (Worker/Guest), `public/admin.html` (Admin Portal); `public/js/auth-state.js`, `public/js/api.js`, `public/js/app.js`, `public/js/admin-app.js`; `public/js/components/navbar.js`, `auth-modal.js`, `admin-login-view.js`, cập nhật `worker-marketplace.js`, `worker-wallet-tab.js` | Xóa `Dev Role Switcher` & `localStorage('jobzz_dev_role')`; `ApiClient` gửi `credentials: 'same-origin'` không gửi header giả; `/` mở thẳng **Tìm Việc Làm** và mở `auth-modal` khi Guest bấm Nhận việc/Nộp bài/Ví; `/admin` mở form đăng nhập quản trị riêng và chỉ hiển thị Dashboard khi `/me` xác nhận `ADMIN`. |

---

## 2. Ánh xạ Yêu cầu sang Thành phần (REQ-to-Component Mapping)

| Mã Yêu cầu | Thành phần chính | Lớp | Đường dẫn tệp |
| :--- | :--- | :--- | :--- |
| `REQ-AUTH-001..004`, `INV-AUTH-01..02` | `UserAccount`, `LoginIdentifier`, `RegisterWorkerUseCase`, `auth.dto.ts` | Domain / UseCase / Interface | `src/domain/entities/user-account.entity.ts`, `src/usecase/register-worker.usecase.ts`, `src/interface/http/dto/auth.dto.ts` |
| `REQ-AUTH-005..008`, `NFR-PERF-01` | `LoginWorkerUseCase`, `ScryptPasswordHasherAdapter`, `InMemoryLoginThrottleAdapter` | UseCase / Infra | `src/usecase/login-worker.usecase.ts`, `src/infra/security/scrypt-password-hasher.adapter.ts`, `src/infra/security/in-memory-login-throttle.adapter.ts` |
| `REQ-AUTH-009..011`, `NFR-SEC-01` | `loadAuthConfig`, `BootstrapAdminUseCase`, `LoginAdminUseCase` | Infra / UseCase | `src/infra/config/auth-config.ts`, `src/usecase/bootstrap-admin.usecase.ts`, `src/usecase/login-admin.usecase.ts` |
| `REQ-AUTH-012..014`, `INV-AUTH-03`, `INV-AUTH-05` | `GetCurrentUserUseCase`, `LogoutUserUseCase`, `HmacJwtTokenAdapter`, `TokenRevocationPort`, `cookie.util.ts` | UseCase / Infra / Interface | `src/usecase/get-current-user.usecase.ts`, `src/usecase/logout-user.usecase.ts`, `src/infra/security/hmac-jwt-token.adapter.ts`, `src/interface/http/utils/cookie.util.ts` |
| `REQ-AUTH-015..018`, `INV-AUTH-04` | `createAuthGuards`, `admin-auth.guard.ts`, `worker-auth.guard.ts`, `public-task.routes.ts`, `task.routes.ts` | Interface | `src/interface/http/guards/auth.guard.ts`, `src/interface/http/guards/{admin,worker}-auth.guard.ts`, `src/app.ts` |
| `REQ-AUTH-019..024` | `auth-state.js`, `api.js`, `navbar.js`, `auth-modal.js`, `admin-login-view.js`, `index.html`, `admin.html`, `app.js`, `admin-app.js` | Web UI | `public/index.html`, `public/admin.html`, `public/js/auth-state.js`, `public/js/api.js`, `public/js/components/{navbar,auth-modal,admin-login-view}.js` |
| `NFR-SEC-02..03`, `NFR-REL-01` | `cookie.util.ts`, `pii-masker.ts`, `PrismaUserRepository`, `InMemoryUserRepository` | Interface / Shared / Infra | `src/shared/utils/pii-masker.ts`, `src/infra/repositories/{prisma,in-memory}-user.repository.ts`, `prisma/schema.prisma` |

---

## 3. Luồng Dữ liệu (Data Flow — Approved Adapters)

1. **Đăng ký Worker (`REQ-AUTH-001..004`):** `Client → Fastify POST /api/v1/auth/register → Zod registerWorkerSchema → AuthController.register → RegisterWorkerUseCase → LoginIdentifier (chuẩn hóa) + UserRepositoryPort (check unique) + PasswordHasherPort (scrypt) + UserAccount.createWorker() → UserRepositoryPort.save() → TokenServicePort.sign(sub, WORKER, jti, 24h) → cookie.util (Set-Cookie HttpOnly) → 201 { user, access_token }`.
2. **Đăng nhập & Throttle (`REQ-AUTH-005..011`):** `Client → Fastify POST /api/v1/auth/login (hoặc /admin/login) → Zod loginSchema → AuthController → LoginWorkerUseCase / LoginAdminUseCase → LoginThrottlePort.isBlocked(identifier+ip) → UserRepositoryPort.findByIdentifier → PasswordHasherPort.verify (timingSafeEqual, chạy dummy hash nếu user không tồn tại để tránh timing leak) → check role & status=ACTIVE → reset throttle → TokenServicePort.sign (24h/8h) → Set-Cookie HttpOnly → 200`.
3. **Xác thực Guard trên mọi API (`REQ-AUTH-012..018`):** `Client → Fastify preHandler (requireWorkerAuth / requireAdminAuth / optionalAuth) → đọc Cookie jobzz_session hoặc Authorization Bearer (bỏ qua hoàn toàn x-user-* headers) → TokenServicePort.verify → TokenRevocationPort.isRevoked(jti) → UserRepositoryPort.findById(sub) kiểm tra ACTIVE → gắn request.user = { id, role } → kiểm tra role (401/403) → chuyển vào Controller & UseCase`.
4. **Phân luồng Web `/` vs `/admin` (`REQ-AUTH-019..024`):**
   - `GET /` → `public/index.html` + `app.js` → gọi `GET /api/v1/auth/me` → luôn mở thẳng **Tìm Việc Làm**; nếu `GUEST` bấm Nhận việc/Nộp bài/Ví → mở `auth-modal.js`, login xong chạy callback tiếp tục hành động.
   - `GET /admin` → `public/admin.html` + `admin-app.js` → gọi `GET /api/v1/auth/me` → nếu không phải `ADMIN` chỉ hiển thị `admin-login-view.js`; khi `ADMIN` xác thực xong mới tải Dashboard Task, Duyệt Bài Nộp và Quản Lý Chi Trả.

---

## 4. Phân loại State-Change & Tác động Shared Contract

### 4.1 State-Change Classification & Checkpoint Requirements
| Nhóm thay đổi | Category | Human Checkpoint |
| :--- | :--- | :--- |
| Thêm bảng `users` & `revoked_tokens` trong `prisma/schema.prisma` | `persistence schema` | Bắt buộc persisted Human checkpoint trước execution (`safety.md` AGT-S-05) |
| Thay thế hoàn toàn `admin-auth.guard.ts` & `worker-auth.guard.ts`, thêm JWT/Cookie/scrypt & `auth-config.ts` | `permission, security, runtime configuration` | Bắt buộc persisted Human checkpoint + Security Audit (`SEC-01`, `SEC-02`) |
| Thêm `/api/v1/auth/*` và bỏ chấp nhận `x-user-*` trên toàn bộ API hiện hữu | `shared/public contract` | Bắt buộc cập nhật `.sdd/shared_context.md` và đồng bộ 35 test suites |
| Chuyển đổi UI (`/`, `/admin`, xóa `Dev Role Switcher`) | `shared/public contract` (Web UX) | Bắt buộc kiểm chứng E2E UI + post-code review |

### 4.2 Shared-Contract Impact
- **Contract bị ảnh hưởng:** `auth-principal-http-contract` (v1.0.0 — BREAKING thay thế cơ chế `x-user-role`/`x-worker-id` header giả lập bằng `Cookie: jobzz_session` hoặc `Authorization: Bearer <jwt>`).
- **Producer:** Feature `user-auth` (`src/interface/http/guards/auth.guard.ts`, `routes/auth.routes.ts`).
- **Consumers:** Toàn bộ các feature hiện hữu (`post-job`, `post-job-ui`, `browse-and-claim-task`, `submit-task-proof`, `review-task-submission`, `wallet-and-withdrawal`) và toàn bộ integration/E2E tests.
- **Owner & Compatibility:** Owner `@lead-architect`; tương thích giữ nguyên `request.user = { id, role }` cho tất cả controllers/usecases hiện hữu (không phải sửa logic nghiệp vụ cũ), chỉ cập nhật lớp guard và test client helpers. Cần `/sdd-sync` và `/sdd-trace` sau khi hoàn tất code.

---

## 5. Consistency Map

| Nhóm REQ | Plan Component | Expected Task | Exact Verification Command | Trace / Test / Sync & Post-Code Review |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-AUTH-001..004`, `INV-AUTH-01..02` | Domain `UserAccount` + VOs + `auth-errors.ts` + `pii-masker.ts` | `T001` (Domain & Shared) | `npx tsc --noEmit` ; `npx vitest run` | Unit tests `user-account.spec.ts` |
| `REQ-AUTH-001..014` | Ports + 6 Auth Use Cases | `T002` (Use Cases & Ports) | `npx tsc --noEmit` ; `npx vitest run` | `@ears` JSDoc + `auth-usecases.spec.ts` |
| `REQ-AUTH-001..014`, `NFR-SEC-01..03`, `NFR-REL-01` | `auth-config`, `scrypt`, `hmac-jwt`, throttle, In-Memory & Prisma repos, `prisma/schema.prisma`, `.env.example` | `T003` (Infra & Schema) | `npx tsc --noEmit` ; `npx vitest run` | `auth-adapters.spec.ts`; checkpoint schema |
| `REQ-AUTH-001..018`, `INV-AUTH-04..05` | `cookie.util`, `auth.dto`, `auth.guard`, `auth.controller`, `auth.routes`, `app.ts`, `server.ts` | `T004` (HTTP Interface & Guards) | `npx tsc --noEmit` ; `npx vitest run` | `auth-api.spec.ts` (gồm negative security tests) |
| `REQ-AUTH-015..018` | `tests/helpers/auth-test.helper.ts` + đồng bộ integration/E2E tests hiện hữu | `T005` (Test Suite Migration) | `npx vitest run` | 100% 35+ test suites PASS với auth thật |
| `REQ-AUTH-019..022` | `public/index.html`, `auth-state.js`, `api.js`, `navbar.js`, `auth-modal.js`, `app.js`, `worker-marketplace.js`, `worker-wallet-tab.js` | `T006` (Web UI Worker/Guest) | `npx tsc --noEmit` ; `npx vitest run` | `auth-ui.spec.ts` + `node --check` client JS |
| `REQ-AUTH-023..024` | `public/admin.html`, `admin-app.js`, `admin-login-view.js`, `web.routes.ts` | `T007` (Web UI Admin Portal) | `npx tsc --noEmit` ; `npx vitest run` | `auth-ui.spec.ts` + E2E `/admin` isolation |
| Toàn bộ `REQ-AUTH-001..024` | Security audit + `/sdd-trace` + `/sdd-sync` + Post-code review report | `T008` (Verification & Review) | `npx tsc --noEmit` ; `npx vitest run` | Bắt buộc `.sdd/reviews/post-code-user-auth-*.md` |

---

## 6. Dependencies, Risks & Mitigations

- **Thứ tự triển khai:** `T001 (Domain/Shared)` → `T002 (Ports/UseCases)` → `T003 (Infra/Schema)` → `T004 (Guards/Routes/App)` → `T005 (Migrate Existing Tests)` → `T006 (Worker Web UI)` & `T007 (Admin Portal UI)` → `T008 (Security Audit & Post-code Review)`. Không cài thêm external npm dependency nào (`0` package mới).
- **Rủi ro & Biện pháp giảm thiểu:**
  1. **Rủi ro Timing Attack dò tài khoản tồn tại (`Login`):** *Mitigation:* Khi không tìm thấy user, vẫn chạy 1 phép `scrypt` dummy cùng tham số trước khi trả `401 AUTH_INVALID_CREDENTIALS` và luôn dùng `crypto.timingSafeEqual`.
  2. **Rủi ro gãy hàng loạt 35 bộ test cũ khi bỏ header `x-user-role`:** *Mitigation:* Tách thành task riêng `T005` với helper `auth-test.helper.ts` (tạo Worker/Admin qua auth thật + trả `Cookie`/`Bearer` header), chạy `npx vitest run` toàn bộ suite để bảo đảm 0 regression.
  3. **Rủi ro CSRF khi dùng Cookie xác thực:** *Mitigation:* Cố định `SameSite=Lax; HttpOnly; Path=/`, mọi API mutation chỉ nhận `POST/PATCH/DELETE` với `application/json` (trừ upload ảnh đã xác thực), kiểm soát rõ trong Security Audit.
  4. **Rủi ro Migration DB / Rollback:** *Mitigation:* Chỉ thêm 2 bảng mới độc lập (`users`, `revoked_tokens`), không xóa hay thay đổi cột hiện có của `tasks`, `task_claims`, `worker_wallets`, `withdrawal_requests` → rollback an toàn bằng cách drop 2 bảng mới mà không mất dữ liệu nghiệp vụ cũ.
  5. **Rủi ro lộ secret ở môi trường dev/production (`SEC-01`):** *Mitigation:* `auth-config.ts` fail-fast khi `NODE_ENV=production` thiếu `AUTH_SECRET >= 32` hoặc thiếu `ADMIN_EMAIL`/`ADMIN_PASSWORD`; không commit `.env`, chỉ commit `.env.example` mẫu không chứa giá trị thật.

---

## 7. Questions for Human reviewer

### Q1: Tách file HTML cho Trang chủ (`/`) và Cổng Quản trị (`/admin`)
- **Điều chưa rõ:** `SPEC.md` yêu cầu `/` mặc định là Tìm Việc Làm (ẩn hoàn toàn khu vực quản trị) và `/admin` có trang Đăng nhập Quản trị riêng, nhưng chưa chỉ rõ giữ 1 file `public/index.html` duy nhất hay tách thành 2 file `public/index.html` và `public/admin.html`.
- **Assumption hiện tại:** Tách thành **`public/index.html`** (phục vụ `/` cho Guest/Worker: Tìm Việc Làm, Ví & Rút tiền, Modal Đăng nhập/Đăng ký Worker) và **`public/admin.html`** (phục vụ `/admin`: Form Đăng nhập Admin riêng + Dashboard Quản trị Task / Duyệt Bài Nộp / Quản Lý Chi Trả).
- **Ảnh hưởng nếu assumption sai:** Nếu gộp chung 1 file HTML, trình duyệt khách vãng lai vẫn tải toàn bộ markup/JS quản trị và file `index.html` + `app.js` sẽ phình lớn vượt ngưỡng bảo trì.
- **Câu hỏi cụ thể:** Bạn có đồng ý tách riêng `public/index.html` (`/`) và `public/admin.html` (`/admin`) như đề xuất không?

### Q2: Cơ chế nạp cấu hình `.env` & chạy thử Local Demo không có DB
- **Điều chưa rõ:** `package.json` hiện không có thư viện `dotenv`, và `server.ts` đang có chế độ chạy local In-Memory khi chưa đặt `DATABASE_URL`. Cần chốt cách đọc `.env` và hành vi bootstrap Admin khi chạy local.
- **Assumption hiện tại:** Viết một env loader nhẹ (`<= 40 dòng` bằng Node.js `fs`) đọc file `.env` cục bộ nếu tồn tại (không ghi đè env hệ thống, 0 dependency mới). Trên `NODE_ENV=production`: thiếu `AUTH_SECRET (>=32)` hoặc `ADMIN_EMAIL`/`ADMIN_PASSWORD` sẽ fail-fast dừng server. Ở `development` local chưa tạo `.env`: sinh `AUTH_SECRET` ngẫu nhiên trong RAM theo phiên và chỉ bootstrap Admin khi có `ADMIN_EMAIL` + `ADMIN_PASSWORD` trong môi trường (kèm hướng dẫn rõ trên console), **không** hardcode mật khẩu trong source code (`SEC-01`).
- **Ảnh hưởng nếu assumption sai:** Nếu muốn luôn có tài khoản Admin mẫu khi chạy local mà không tạo `.env`, cần quyết định rõ cơ chế nạp biến môi trường khi khởi chạy.
- **Câu hỏi cụ thể:** Bạn có đồng ý dùng env loader built-in (0 dependency) + đọc `ADMIN_EMAIL`/`ADMIN_PASSWORD` từ `.env` cục bộ (không hardcode mật khẩu trong source) không?

---

## AI Agent Recommendation
- Status: PENDING HUMAN REVIEW
- Scope: `.sdd/features/user-auth/PLAN.md` v1.0.0 (`Depth: FORMAL`, `Risk posture: high`)
- Recommendation: Phê duyệt `PLAN.md` v1.0.0 và xác nhận 2 câu hỏi kỹ thuật `Q1` (tách `index.html` & `admin.html`) và `Q2` (env loader zero-dependency, không hardcode mật khẩu) để mở khóa Pha 3 `/sdd-tasks --feature=user-auth`.
- Evidence: Khớp `.sdd/features/user-auth/SPEC.md` v1.0.0 (`APPROVED & LOCKED`), `.sdd/architecture-profile.md` v1.1.0 (`APPROVED`), `CONSTITUTION.md` v1.1.0, `.sdd/constraints/{global,business,safety}.md`, `src/app.ts`, `src/server.ts`, `prisma/schema.prisma`, `public/index.html`, `public/js/{app,api}.js`.
- Risks and assumptions: 5 rủi ro kỹ thuật trọng yếu (Timing Attack, 35 test suites migration, CSRF trên Cookie, DB schema migration/rollback, rò rỉ secret) đều có biện pháp giảm thiểu cụ thể. Chạm 4 nhóm material state change (schema DB, security/guards, shared auth contract, Web UI) nên bắt buộc Human checkpoint trước execution và post-code review report sau execution.
- Alternatives considered: (1) Gộp `/` và `/admin` trong 1 file `public/index.html` — không chọn vì làm lộ markup Admin cho khách vãng lai và khó giữ file gọn nhẹ. (2) Cài `dotenv`, `bcryptjs`, `jsonwebtoken`, `@fastify/cookie` — không chọn theo quyết định Q2 đã duyệt giữ 0 third-party dependency mới.
- Required human decision: Human Reviewer xác nhận Q1, Q2 và phê duyệt `PLAN.md` v1.0.0 qua `/sdd-review` (lưu ý: phê duyệt Plan không tự cấp quyền execution mã nguồn).

## Human Final Review
- Status: APPROVED
- Decision: Phê duyệt PLAN.md user-auth v1.0.0. Đồng ý Q1: tách riêng public/index.html (/) và public/admin.html (/admin). Đồng ý Q2: dùng env loader built-in (0 dependency) đọc ADMIN_EMAIL và ADMIN_PASSWORD từ .env cục bộ, không hardcode mật khẩu.
- Reviewer: Admin
- Reviewed at: 2026-11-27T22:56:14+07:00
- Follow-up: /sdd-tasks --feature=user-auth
