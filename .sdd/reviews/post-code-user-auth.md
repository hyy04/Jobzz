# Post-Code Review Report: Hệ thống Xác thực và Phân quyền Người dùng (`user-auth`)

# Feature: user-auth
# Version: 1.0.0
# Execution Reference: .sdd/features/user-auth/TASKS.md (Execution Record E-user-auth-all-A1)
# Architecture Profile: .sdd/architecture-profile.md v1.1.0 (APPROVED)
# Spec Reference: .sdd/features/user-auth/SPEC.md v1.0.0 (APPROVED & LOCKED)
# Risk Posture: high (Depth: FORMAL — Security/Authorization & DB Schema)

---

## 1. Changed Boundary (Phạm vi tệp đã tạo/cập nhật)

- **Domain & Shared (`T001-AUTH`):**
  - `src/domain/value-objects/{user-role,account-status,login-identifier}.vo.ts`
  - `src/domain/entities/user-account.entity.ts`
  - `src/shared/errors/auth-errors.ts`, `src/shared/utils/pii-masker.ts`
- **Use Cases & Ports (`T002-AUTH`):**
  - `src/usecase/ports/{user-repository,password-hasher,token-service,token-revocation,login-throttle}.port.ts`
  - `src/usecase/{register-worker,login-worker,login-admin,get-current-user,logout-user,bootstrap-admin}.usecase.ts`
- **Infra, Config & Schema (`T003-AUTH`):**
  - `src/infra/config/auth-config.ts`, `src/infra/security/{scrypt-password-hasher,hmac-jwt-token,in-memory-login-throttle,in-memory-token-revocation}.adapter.ts`
  - `src/infra/repositories/{in-memory-user,prisma-user,prisma-token-revocation}.repository.ts`
  - `prisma/schema.prisma` (thêm model độc lập `User` → `users` và `RevokedToken` → `revoked_tokens`), `.env.example`
- **HTTP Interface & Guards (`T004-AUTH`):**
  - `src/interface/http/utils/cookie.util.ts`, `src/interface/http/dto/auth.dto.ts`
  - `src/interface/http/guards/{auth,admin-auth,worker-auth}.guard.ts` (xóa hoàn toàn đọc `x-user-*` headers)
  - `src/interface/http/controllers/auth.controller.ts`, `src/interface/http/routes/{auth,public-task,web}.routes.ts`
  - `src/app.ts`, `src/server.ts`
- **Web UI (`T006-AUTH`, `T007-AUTH`):**
  - `public/index.html` (Trang chủ `/` mặc định Tìm Việc Làm, xóa hoàn toàn `Dev Role Switcher` và DOM Admin)
  - `public/admin.html` (Cổng đăng nhập & Dashboard Quản trị riêng `/admin`)
  - `public/js/{auth-state,api,app,admin-app}.js`, `public/js/components/{navbar,auth-modal,admin-login-view,task-claim-modal,worker-wallet-tab}.js`
- **Tests (`T001`–`T007`):**
  - Mới: `tests/helpers/auth-test.helper.ts`, `tests/unit/domain/entities/user-account.spec.ts`, `tests/unit/usecase/auth-usecases.spec.ts`, `tests/integration/infra/auth-adapters.spec.ts`, `tests/integration/api/auth-api.spec.ts`, `tests/e2e/auth-ui.spec.ts`
  - Đồng bộ sang xác thực thật: `tests/integration/api/{task,browse-and-claim,submit-proof,admin-submissions,withdrawal,web-routes}.spec.ts` & `tests/e2e/{post-job-e2e,post-job-ui,browse-and-claim-ui,submit-proof-ui,admin-submissions-ui,withdrawal-ui}.spec.ts`
- **Dependencies (`package.json`):** 0 third-party dependency mới được thêm (đúng quyết định Q2 đã duyệt).

---

## 2. `REQ-XXX` Coverage Matrix

| Nhóm Requirement | Triển khai & Kiểm chứng | Trạng thái |
| :--- | :--- | :--- |
| `REQ-AUTH-001..004`, `INV-AUTH-01..02` | `UserAccount`, `LoginIdentifier`, `RegisterWorkerUseCase`, `auth.dto.ts`, `auth-api.spec.ts` (mass assignment `role: "ADMIN"` bị bỏ qua) | COVERED |
| `REQ-AUTH-005..008`, `NFR-PERF-01` | `LoginWorkerUseCase`, `ScryptPasswordHasherAdapter`, `InMemoryLoginThrottleAdapter` (khóa sau 5 lần sai/15p → `429`) | COVERED |
| `REQ-AUTH-009..011`, `NFR-SEC-01` | `loadAuthConfig` (fail-fast production), `BootstrapAdminUseCase`, `LoginAdminUseCase`, `auth-adapters.spec.ts` & `auth-api.spec.ts` | COVERED |
| `REQ-AUTH-012..014`, `INV-AUTH-03`, `INV-AUTH-05` | `GetCurrentUserUseCase`, `LogoutUserUseCase`, `HmacJwtTokenAdapter`, `TokenRevocationPort`, `cookie.util.ts` | COVERED |
| `REQ-AUTH-015..018`, `INV-AUTH-04` | `auth.guard.ts`, `admin-auth.guard.ts`, `worker-auth.guard.ts`, `public-task.routes.ts`, negative header-spoofing tests | COVERED |
| `REQ-AUTH-019..024`, `NFR-SEC-02..03` | `public/index.html`, `public/admin.html`, `auth-state.js`, `api.js`, `navbar.js`, `auth-modal.js`, `admin-login-view.js`, `auth-ui.spec.ts` | COVERED |

---

## 3. Exact Approved Verification Commands & Security Audit

- **`npx tsc --noEmit`:** `PASS` (exit code `0`, 0 lỗi kiểu dữ liệu).
- **`npx vitest run`:** `PASS` (`40/40` test files, `283/283` test cases passed, 0 failed).
- **Client JS syntax check (`node --check`):** `PASS` cho toàn bộ 9 tệp JS mới/cập nhật trong `public/js/`.
- **Security Audit (`SEC-01`, `SEC-02`, OWASP Auth, `ARCH-01`):**
  - Static grep trên toàn bộ `src/` và `public/`: **0 kết quả** cho `x-user-role`, `x-worker-id`, `x-admin-id`, `dev-role-select`, `jobzz_dev_role`, `sk-ant-`, `sk-proj-`, `BEGIN PRIVATE KEY`.
  - Mật khẩu băm `crypto.scrypt` (`N=16384, r=8, p=1, keylen=64`) + salt ngẫu nhiên 16 byte + `crypto.timingSafeEqual` + dummy hash verify chống timing attack.
  - Cookie `jobzz_session` gắn `HttpOnly; SameSite=Lax; Path=/` (+ `Secure` khi `NODE_ENV=production`).
  - PII masking (`maskEmail`, `maskPhone`, `sanitizeAuthPayloadForLog`) dùng khi in email Admin bootstrap trên console.
  - Clean Architecture (`ARCH-01`): Domain thuần TS, Use Case chỉ phụ thuộc Port và có JSDoc `@ears`.
- **Lint / Audit / Trace / Sync State:**
  - Shared contract `auth-principal-http-contract` v1.0.0 đã đồng bộ vào `.sdd/shared_context.md`.
  - `.sdd/README.md` đã cập nhật `IMPLEMENTED_PENDING_REVIEW`.
  - DB Migration Rollback Plan (`DB-S-05`): 2 bảng mới `users` và `revoked_tokens` hoàn toàn độc lập, không sửa/xóa cột bảng cũ; rollback bằng `DROP TABLE revoked_tokens; DROP TABLE users;` sau khi sao lưu DB trước khi migrate production.

---

## 4. Residual Risks & Operational Notes

1. **In-Memory Login Throttle:** Khi triển khai đa instance sau này, cần nâng cấp `LoginThrottlePort` sang Redis (hiện Cache trong Architecture Profile là `OPTIONAL`, đã ghi rõ là approved assumption F6 trong `SPEC.md`).
2. **Cấu hình `.env` cục bộ khi chạy Admin:** Do tuân thủ nghiêm `SEC-01` (không hardcode mật khẩu trong source), để đăng nhập vào `/admin` ở máy local, người vận hành cần sao chép `.env.example` thành `.env` và điền `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `AUTH_SECRET` rồi khởi động lại server.
3. **Production PostgreSQL Migration:** Trước khi chạy trên PostgreSQL thật cần sao lưu DB và chạy Prisma migrate cho 2 model mới `User` & `RevokedToken`.

---

## AI Agent Recommendation
- Status: PENDING HUMAN REVIEW
- Scope: Post-code delivery review cho feature `user-auth` v1.0.0 (`T001-AUTH`..`T008-AUTH`, DB schema `users`/`revoked_tokens`, auth guards, Web UI `/` & `/admin`, 40 test files / 283 tests)
- Recommendation: Phê duyệt báo cáo Post-code Review để hoàn tất delivery của feature `user-auth` v1.0.0 và mở khóa bước `/git-validate` / `/git-commit` khi Human yêu cầu.
- Evidence: `npx tsc --noEmit` PASS (0 errors); `npx vitest run` PASS (40 files / 283 tests); Security grep 0 spoof headers / 0 hardcoded secrets; `package.json` 0 new third-party dependencies; frozen contract synced vào `.sdd/shared_context.md`.
- Risks and assumptions: 3 residual operational notes đã ghi ở Mục 4 (in-memory throttle khi multi-node, cần tạo `.env` cục bộ từ `.env.example` cho Admin login, cần Prisma migrate khi nối PostgreSQL production).
- Alternatives considered: Chưa commit/push tự động và chưa tự đánh dấu `T008-AUTH` hoàn tất tuyệt đối trước khi Human reviewer duyệt post-code review report này theo `ai-review-protocol.md`.
- Required human decision: Authorized Human reviewer xem xét Post-code Review Report và ghi nhận `APPROVED`, `REVISE` hoặc `REJECTED` qua `/sdd-review --target=.sdd/reviews/post-code-user-auth.md ...`.

## Human Final Review
- Status: APPROVED
- Decision: Duyệt Post-Code Review cho tính năng user-auth v1.0.0 (283/283 tests PASS, 0 dependency mới, 0 spoof headers)
- Reviewer: Admin
- Reviewed at: 2026-12-04T12:40:17+07:00
- Follow-up: /git-validate
