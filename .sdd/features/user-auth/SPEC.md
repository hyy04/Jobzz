# Đặc tả Yêu cầu Kỹ thuật: Hệ thống Xác thực và Phân quyền Người dùng (user-auth)

# Version: 1.0.0
# Status: APPROVED & LOCKED
# Feature Slug: user-auth
# Depth: FORMAL
# Methodology Profile: Depth=FORMAL; Risk Posture=high; High-risk review route=Human Final Review tại từng cổng + Security Audit (SEC-01/SEC-02, OWASP Auth) + Negative Security Tests; Unresolved-decision owner=Tech Lead / Authorized Human Reviewer (@architecture-team)
# Architecture Profile: v1.1.0 (APPROVED — Fastify + PostgreSQL + Prisma + Zod + Vitest + Node.js v20+ built-in crypto)
# Context Reference: .sdd/features/user-auth/CONTEXT.md (APPROVED — 2026-11-27T22:43:27+07:00)

---

## 1. Ngữ cảnh, Mục tiêu & Clarification-First Assumptions

### 1.1 Mục tiêu
Xây dựng hệ thống Xác thực (Authentication) và Phân quyền (Authorization) thật cho Jobzz nhằm loại bỏ hoàn toàn cơ chế giả lập vai trò qua HTTP header (`x-user-role`, `x-worker-id`, `x-user-id`, `x-admin-id`) và `Dev Role Switcher`, đảm bảo người dùng Worker đăng ký/đăng nhập/làm việc/rút Xu an toàn bằng danh tính riêng và Quản trị viên (Admin) đăng nhập qua cổng `/admin` tách biệt.

### 1.2 Quyết định đã chốt từ Context & Recorded Assumptions (Clarification-First)
- **Đã chốt (Human APPROVED trong `CONTEXT.md`):**
  - **Q1:** Phiên sử dụng JWT ký `HS256` đặt trong `HttpOnly; SameSite=Lax; Path=/` Cookie (`Secure` khi `NODE_ENV=production`) kèm hỗ trợ `Authorization: Bearer <token>`.
  - **Q2:** Dùng **Node.js built-in `crypto`** (`scrypt` + random salt 16 byte, `timingSafeEqual`, `HMAC-SHA256` JWT, cookie parser thuần) — **0 third-party dependency mới**.
  - **Q3–Q7:** Worker đăng ký bằng Email và/hoặc SĐT (tối thiểu 1); TTL 24h (Worker) / 8h (Admin) + thu hồi `jti` khi logout; rate limit 5 lần sai/15 phút; fail-fast env trên production; đồng bộ 35 test suites hiện hữu sang auth thật.
- **Recorded Assumptions bổ sung (xác nhận khi duyệt Spec):**
  1. *Auto-login sau đăng ký:* Đăng ký Worker thành công tự cấp phiên ngay (gắn Cookie + trả token) thay vì bắt đăng nhập lại (tác động: giảm 1 bước UX, client nhận phiên ngay).
  2. *Tách endpoint đăng nhập Admin:* Dùng `POST /api/v1/auth/login` cho Worker và `POST /api/v1/auth/admin/login` riêng cho Admin tại `/admin` để ngăn lẫn lộn luồng và tăng cường cô lập vai trò.
  3. *Định dạng Số điện thoại:* Chấp nhận định dạng phổ biến Việt Nam/quốc tế sau chuẩn hóa (`^(\+84|0)[35789]\d{8}$` hoặc `^\+[1-9]\d{8,14}$`, bỏ khoảng trắng/dấu gạch ngang).
  4. *Tên Cookie & tham số `scrypt`:* Cookie tên `jobzz_session`; `scrypt` (`N=16384, r=8, p=1, keylen=64`) bảo đảm cân bằng giữa chống GPU cracking và độ trễ p95 `< 300ms`.

---

## 2. Tác nhân & Ma trận Phân quyền (Actors & Access Control Matrix)

| Tác nhân | Vai trò | Truy cập công khai (`/`, `/api/v1/public/*`) | Nhận việc, Nộp bài, Ví & Rút tiền (`/api/v1/claims/*`, `/api/v1/worker/*`, `/api/v1/uploads/*`) | Quản trị (`/admin`, `/api/v1/tasks/*`, `/api/v1/admin/*`) |
| :--- | :--- | :--- | :--- | :--- |
| **Khách vãng lai** | `GUEST` | Cho phép (chỉ xem) | Từ chối `401` (UI mở đăng nhập) | Từ chối `401` (UI `/admin` hiện form đăng nhập Admin) |
| **Người làm** | `WORKER` | Cho phép (kèm trạng thái claim của mình) | Cho phép (chỉ trên tài nguyên sở hữu bởi `userId`) | Từ chối `403` (UI `/admin` hiện cảnh báo + form đăng nhập Admin) |
| **Quản trị viên** | `ADMIN` | Cho phép (chỉ xem) | Từ chối `403` (tách biệt vai trò tài chính) | Cho phép toàn quyền quản trị |

---

## 3. Yêu cầu Chức năng (Functional Requirements — EARS)

### 3.1 Đăng ký Tài khoản Worker (`POST /api/v1/auth/register`)
- **`REQ-AUTH-001` (Event-driven):** **WHEN** Khách vãng lai gửi `POST /api/v1/auth/register` với `full_name` (2–100 ký tự), ít nhất một định danh hợp lệ (`email` và/hoặc `phone`), và `password` (8–128 ký tự, chứa ít nhất 1 chữ cái và 1 chữ số), the system **SHALL** chuẩn hóa `email` (lowercase/trim) và `phone`, băm mật khẩu bằng `scrypt` kèm salt ngẫu nhiên 16 byte, lưu `UserAccount` với `role = 'WORKER'` và `status = 'ACTIVE'`, cấp JWT `HS256` (TTL 24h, kèm `jti`), gắn Cookie `jobzz_session` (`HttpOnly; SameSite=Lax; Path=/`), và trả về `201 Created` gồm hồ sơ công khai (không có `password_hash`) cùng `access_token`.
- **`REQ-AUTH-002` (Unwanted):** **IF** payload đăng ký thiếu cả `email` và `phone`, hoặc sai định dạng `email`/`phone`/`full_name`/`password` (< 8 hoặc > 128 ký tự, thiếu chữ hoặc số), **THEN** the system **SHALL** từ chối với HTTP `400` (`VALIDATION_ERROR`).
- **`REQ-AUTH-003` (Unwanted):** **IF** `email` hoặc `phone` đã tồn tại trong hệ thống (kể cả khi 2 request gửi đồng thời), **THEN** the system **SHALL** từ chối với HTTP `409` (`AUTH_IDENTIFIER_EXISTS`) mà không tiết lộ thông tin tài khoản hiện có.
- **`REQ-AUTH-004` (Ubiquitous):** The system **SHALL** luôn cố định `role = 'WORKER'` cho mọi tài khoản tạo qua `POST /api/v1/auth/register` và bỏ qua mọi trường `role` hoặc `status` từ client.

### 3.2 Đăng nhập Worker (`POST /api/v1/auth/login`) & Chống Brute-Force
- **`REQ-AUTH-005` (Event-driven):** **WHEN** người dùng gửi `POST /api/v1/auth/login` với `identifier` (email hoặc SĐT) và `password` khớp một `UserAccount` có `role = 'WORKER'` và `status = 'ACTIVE'`, the system **SHALL** xóa bộ đếm thất bại của cặp `(identifier, client_ip)`, phát hành JWT `HS256` (TTL 24h, kèm `jti`), gắn Cookie `jobzz_session`, và trả về `200 OK` gồm hồ sơ công khai và `access_token`.
- **`REQ-AUTH-006` (Unwanted):** **IF** `identifier` không tồn tại, mật khẩu sai, hoặc tài khoản không có vai trò `WORKER`, **THEN** the system **SHALL** tăng bộ đếm thất bại cho `(identifier, client_ip)` và trả về lỗi đồng nhất HTTP `401` (`AUTH_INVALID_CREDENTIALS`) bằng so sánh thời gian hằng để chống dò tài khoản.
- **`REQ-AUTH-007` (Unwanted):** **IF** tài khoản có trạng thái `SUSPENDED`, **THEN** the system **SHALL** từ chối đăng nhập với HTTP `403` (`AUTH_ACCOUNT_SUSPENDED`).
- **`REQ-AUTH-008` (Unwanted):** **IF** cặp `(identifier, client_ip)` đạt `>= 5` lần đăng nhập thất bại trong cửa sổ `15 phút`, **THEN** the system **SHALL** từ chối các lần thử tiếp theo trong phần còn lại của cửa sổ 15 phút với HTTP `429` (`AUTH_TOO_MANY_ATTEMPTS`).

### 3.3 Khởi tạo & Đăng nhập Quản trị viên (`POST /api/v1/auth/admin/login`)
- **`REQ-AUTH-009` (Ubiquitous):** The system **SHALL** khởi tạo/đồng bộ tài khoản `ADMIN` lúc bootstrap từ biến môi trường (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME`) với mật khẩu được băm `scrypt`; **IF** `NODE_ENV === 'production'` và thiếu `AUTH_SECRET` (< 32 ký tự) hoặc thiếu thông tin bootstrap Admin, **THEN** the system **SHALL** dừng khởi chạy ngay lập tức (fail-fast) và không dùng giá trị mặc định.
- **`REQ-AUTH-010` (Event-driven):** **WHEN** Quản trị viên gửi `POST /api/v1/auth/admin/login` với `identifier` và `password` khớp tài khoản `ADMIN` đang `ACTIVE`, the system **SHALL** xóa bộ đếm thất bại, thu hồi `jti` của phiên cũ (nếu có trong request), phát hành JWT `HS256` (TTL 8h, kèm `jti`), gắn Cookie `jobzz_session`, và trả về `200 OK` gồm hồ sơ Admin và `access_token`.
- **`REQ-AUTH-011` (Unwanted):** **IF** thông tin đăng nhập tới `POST /api/v1/auth/admin/login` sai, tài khoản không phải `ADMIN`, hoặc vượt ngưỡng 5 lần sai/15 phút, **THEN** the system **SHALL** trả về HTTP `401` (`AUTH_INVALID_CREDENTIALS`) hoặc `429` (`AUTH_TOO_MANY_ATTEMPTS`) tương ứng.

### 3.4 Truy vấn Phiên (`/me`) & Đăng xuất (`POST /api/v1/auth/logout`)
- **`REQ-AUTH-012` (Event-driven):** **WHEN** client gửi `GET /api/v1/auth/me` kèm Cookie `jobzz_session` hoặc `Authorization: Bearer <token>` hợp lệ (chữ ký đúng, chưa hết hạn, `jti` chưa bị thu hồi, tài khoản `ACTIVE`), the system **SHALL** trả về `200 OK` gồm `{ id, full_name, email, phone, role, status, created_at }`.
- **`REQ-AUTH-013` (Unwanted):** **IF** request tới `GET /api/v1/auth/me` thiếu credential, sai chữ ký, hết hạn, đã thu hồi, hoặc tài khoản bị `SUSPENDED`, **THEN** the system **SHALL** trả về HTTP `401` (`AUTH_UNAUTHORIZED`) hoặc `403` (`AUTH_ACCOUNT_SUSPENDED`).
- **`REQ-AUTH-014` (Event-driven):** **WHEN** client gửi `POST /api/v1/auth/logout`, the system **SHALL** ghi nhận `jti` của token hiện tại (nếu hợp lệ) vào kho thu hồi cho tới thời điểm `exp`, gửi `Set-Cookie` xóa `jobzz_session` (`Max-Age=0`), và trả về `200 OK` (idempotent kể cả khi chưa đăng nhập).

### 3.5 Thay thế Guard & Bảo vệ Toàn bộ Endpoint
- **`REQ-AUTH-015` (Ubiquitous):** The system **SHALL** chỉ trích xuất `AuthenticatedPrincipal` (`{ id, role }`) tại tầng guard từ Cookie `jobzz_session` hoặc header `Authorization: Bearer <token>` đã xác minh chữ ký, `exp` và danh sách thu hồi; bỏ qua hoàn toàn các header `x-user-role`, `x-worker-id`, `x-user-id`, `x-admin-id`.
- **`REQ-AUTH-016` (Unwanted):** **IF** request tới bất kỳ endpoint nào yêu cầu `requireWorkerAuth` hoặc `requireAdminAuth` không có phiên xác thực hợp lệ (kể cả khi gửi kèm `x-user-role: ADMIN`), **THEN** the system **SHALL** từ chối với HTTP `401` (`AUTH_UNAUTHORIZED`).
- **`REQ-AUTH-017` (Unwanted):** **IF** request có phiên xác thực hợp lệ nhưng không khớp vai trò yêu cầu (`WORKER` gọi endpoint Admin, hoặc `ADMIN` gọi endpoint Worker), **THEN** the system **SHALL** từ chối với HTTP `403` (`UNAUTHORIZED_CREATOR` hoặc `UNAUTHORIZED_WORKER`).
- **`REQ-AUTH-018` (Optional):** **WHERE** request tới `GET /api/v1/public/tasks` hoặc `GET /api/v1/public/tasks/:id` có đính kèm phiên `WORKER` hợp lệ, the system **SHALL** gắn `request.user` để tính trạng thái nhận việc cá nhân; khi là `GUEST` hoặc token không hợp lệ, vẫn phục vụ danh sách nhiệm vụ công khai bình thường.

### 3.6 Giao diện Web cho Người dùng Thật
- **`REQ-AUTH-019` (Ubiquitous):** The Web UI **SHALL** loại bỏ hoàn toàn `Dev Role Switcher` (`#dev-role-select`), khóa `localStorage('jobzz_dev_role')`, và xóa mọi logic gắn header `x-user-role`/`x-user-id` trong `ApiClient`; `ApiClient` luôn dùng `credentials: 'same-origin'`.
- **`REQ-AUTH-020` (State-driven):** **WHILE** người dùng ở trang chủ `/` với trạng thái `GUEST`, the Web UI **SHALL** hiển thị mặc định trang **Tìm Việc Làm**, ẩn toàn bộ tab quản trị (`Quản Trị Task`, `Duyệt Bài Nộp`, `Quản Lý Chi Trả`), và hiển thị nút **Đăng nhập** và **Đăng ký** trên Navbar.
- **`REQ-AUTH-021` (Event-driven):** **WHEN** `GUEST` nhấn **Nhận việc**, **Nộp bài**, hoặc chuyển sang tab **Ví & Rút Tiền**, the Web UI **SHALL** mở giao diện Đăng nhập / Đăng ký Worker; sau khi xác thực thành công, cập nhật Navbar (họ tên + nút Đăng xuất) và tiếp tục màn hình/tác vụ đang chờ.
- **`REQ-AUTH-022` (Unwanted):** **IF** người dùng nhập sai định dạng hoặc sai thông tin trên form Đăng nhập / Đăng ký, **THEN** the Web UI **SHALL** hiển thị thông báo lỗi rõ ràng từ server và giữ nguyên form.
- **`REQ-AUTH-023` (State-driven):** **WHILE** người dùng truy cập `/admin`, the Web UI **SHALL** gọi `GET /api/v1/auth/me`: nếu chưa có phiên `ADMIN`, ẩn hoàn toàn Dashboard quản trị và hiển thị trang **Đăng nhập Quản trị riêng** (gọi `POST /api/v1/auth/admin/login`, hiện cảnh báo rõ nếu đang ở phiên `WORKER`); khi phiên `ADMIN` hợp lệ mới mở toàn bộ 3 tab Quản trị + nút Đăng xuất.
- **`REQ-AUTH-024` (Event-driven):** **WHEN** bất kỳ lời gọi API bảo vệ nào trả về `401 AUTH_UNAUTHORIZED`, the Web UI **SHALL** thông báo hết phiên, đưa trạng thái về chưa đăng nhập và mở form đăng nhập tương ứng (`/` cho Worker, `/admin` cho Admin).

---

## 4. Yêu cầu Phi chức năng & Security Invariants (`FORMAL`)

- **`NFR-PERF-01`:** Thời gian phản hồi p95 của `POST /api/v1/auth/register` và `POST /api/v1/auth/login` `< 300ms` (với `scrypt N=16384, r=8, p=1`); `GET /api/v1/auth/me` `< 20ms`.
- **`NFR-SEC-01` (Password & Crypto):** Salt ngẫu nhiên 16 byte/tài khoản, lưu dạng `scrypt$<saltHex>$<hashHex>`; xác minh bằng `crypto.timingSafeEqual`; `AUTH_SECRET` tối thiểu 32 byte khi chạy production.
- **`NFR-SEC-02` (Cookie Security):** `HttpOnly; SameSite=Lax; Path=/` bắt buộc; tự động gắn `Secure` khi `NODE_ENV === 'production'`.
- **`NFR-SEC-03` (Zero Leak & PII Masking):** Tuyệt đối không xuất `passwordHash`, `AUTH_SECRET`, JWT hay email/SĐT chưa mask vào log/response (theo `SEC-01` và `.sdd/constraints/business.md` §2).
- **`NFR-REL-01` (Concurrency):** Đăng ký trùng định danh đồng thời được bảo đảm duy nhất ở tầng repository/DB (`409 AUTH_IDENTIFIER_EXISTS`).
- **Formal Invariants:**
  - **`INV-AUTH-01`:** `∀ u ∈ UserAccount: u.email !== null || u.phone !== null`.
  - **`INV-AUTH-02`:** Mọi `UserAccount` sinh từ `/api/v1/auth/register` luôn có `role === 'WORKER'`.
  - **`INV-AUTH-03`:** Không response hay log nào được chứa `password_hash`, `password`, hoặc `AUTH_SECRET`.
  - **`INV-AUTH-04`:** Không request nào thiếu JWT hợp lệ hoặc mang `jti` đã thu hồi vượt qua được `requireWorkerAuth` / `requireAdminAuth`, bất kể `x-user-*` headers.
  - **`INV-AUTH-05`:** Mọi JWT đã đi qua `/api/v1/auth/logout` đều vô hiệu vĩnh viễn cho tới khi hết hạn.

---

## 5. Mô hình Dữ liệu (Technology-Neutral Data Model)

- **`UserAccount`:** `id` (UUID), `email` (string?, unique, max 254), `phone` (string?, unique, max 20), `full_name` (string, 2–100), `password_hash` (string, max 255), `role` (`WORKER | ADMIN`), `status` (`ACTIVE | SUSPENDED`), `created_at` (UTC), `updated_at` (UTC).
- **`AuthTokenClaims`:** `sub` (`user.id`), `role` (`WORKER | ADMIN`), `jti` (UUID), `iat` (epoch sec), `exp` (epoch sec).
- **`RevokedToken`:** `jti` (string, unique), `expires_at` (UTC), `revoked_at` (UTC).
- **Chính sách dữ liệu (`DATA-01`):** Không hard-delete `UserAccount` vì liên kết lịch sử nhiệm vụ, ví Xu và rút tiền; khi cần vô hiệu hóa chuyển `status = 'SUSPENDED'`. Bản ghi `RevokedToken` hết hạn (`expires_at < now`) được phép dọn định kỳ.

---

## 6. Hợp đồng Xử lý Lỗi (Error Handling Contract — `ENG-02`)

Định dạng phản hồi chuẩn: `{ "success": false, "error": { "code": "<ERROR_CODE>", "message": "<safe_vi_message>", "details"?: [...] } }`.

| HTTP | Error Code | Điều kiện kích hoạt |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Sai định dạng email/SĐT/họ tên/mật khẩu hoặc thiếu cả email và SĐT |
| `401` | `AUTH_INVALID_CREDENTIALS` | Sai định danh, sai mật khẩu, hoặc sai cổng vai trò khi đăng nhập |
| `401` | `AUTH_UNAUTHORIZED` | Thiếu cookie/token, chữ ký sai, token hết hạn hoặc đã logout |
| `403` | `AUTH_ACCOUNT_SUSPENDED` | Tài khoản bị tạm khóa (`SUSPENDED`) |
| `403` | `UNAUTHORIZED_CREATOR` / `UNAUTHORIZED_WORKER` | Phiên hợp lệ nhưng không đúng vai trò `ADMIN` / `WORKER` |
| `409` | `AUTH_IDENTIFIER_EXISTS` | Email hoặc Số điện thoại đã được đăng ký bởi tài khoản khác |
| `429` | `AUTH_TOO_MANY_ATTEMPTS` | Vượt quá 5 lần đăng nhập thất bại trong 15 phút |

---

## 7. Tiêu chí Nghiệm thu (BDD) & Adversarial Quality Pass

### 7.1 Acceptance Criteria (BDD)
- **AC-01 (Worker đăng ký & sử dụng đầu-cuối):** Given `GUEST` tại `/`, When đăng ký bằng email/SĐT + họ tên + mật khẩu hợp lệ, Then nhận `201` + Cookie `HttpOnly`, Navbar hiển thị tên Worker (không có tab Admin/Dev Role Switcher), và Worker nhận việc/vào Ví bằng chính `user.id` của mình.
- **AC-02 (Chặn leo thang đặc quyền & giả mạo header):** Given request gửi `x-user-role: ADMIN` không có JWT, When gọi `POST /api/v1/tasks` hoặc `POST /api/v1/admin/withdrawals/:id/pay`, Then trả `401 AUTH_UNAUTHORIZED`; Given `WORKER` gửi `role: "ADMIN"` trong body `/api/v1/auth/register`, Then tài khoản tạo ra vẫn là `WORKER` và gọi API Admin trả `403`.
- **AC-03 (Admin đăng nhập riêng tại `/admin`):** Given `GUEST` hoặc `WORKER` mở `/admin`, Then thấy form Đăng nhập Admin và không tải được dữ liệu Dashboard; When đăng nhập đúng tài khoản Admin bootstrap từ env, Then nhận Cookie phiên `ADMIN` (TTL 8h) và sử dụng đủ 3 tab Quản trị.
- **AC-04 (Logout thu hồi token):** Given phiên đã đăng nhập, When gọi `POST /api/v1/auth/logout`, Then Cookie bị xóa và dùng lại `access_token` cũ gọi `GET /api/v1/auth/me` trả `401 AUTH_UNAUTHORIZED`.

### 7.2 Adversarial Quality Pass (Pre-mortem & Domain Walkthrough)
| # | Kịch bản sự cố (Pre-mortem / Walkthrough) | Tác động | Disposition |
| :--- | :--- | :--- | :--- |
| **F1** | Kẻ tấn công gửi `role: "ADMIN"` trong body đăng ký (Mass Assignment) | Leo thang đặc quyền toàn hệ thống | **Clarified rule:** `REQ-AUTH-004`, `INV-AUTH-02` cố định `role = 'WORKER'` ở use case. |
| **F2** | Trích xuất JWT bị đánh cắp sau khi user đã bấm Đăng xuất | Tiếp tục rút Xu hoặc duyệt bài trong thời gian TTL | **Clarified rule:** `REQ-AUTH-014`, `INV-AUTH-05` thu hồi theo `jti` cho đến `exp`. |
| **F3** | Kẻ tấn công gửi mật khẩu dài 1MB gây treo CPU (`scrypt` DoS) | Sập dịch vụ xác thực | **Clarified rule:** `REQ-AUTH-002` giới hạn mật khẩu tối đa `128` ký tự trước khi hash. |
| **F4** | Quên cấu hình `AUTH_SECRET` khi deploy production dùng secret yếu mặc định | Kẻ tấn công tự ký JWT `ADMIN` | **Clarified rule:** `REQ-AUTH-009` fail-fast nếu `NODE_ENV=production` thiếu secret `>= 32` ký tự. |
| **F5** | Quên xóa đường dẫn fallback header cũ trong `worker-auth.guard.ts` hoặc test | Để lại backdoor giả mạo `worker-001` | **Clarified rule:** `REQ-AUTH-015`, `REQ-AUTH-016` xóa tuyệt đối header giả + negative tests bắt buộc. |
| **F6** | Rate limit in-memory mất trạng thái khi restart server nhiều node | Giảm hiệu quả chặn brute-force đa node | **Approved assumption:** Ghi rõ giới hạn hiện tại (Cache = `OPTIONAL`); nâng cấp Redis khi scale. |

---

## 8. Out of Scope & Feature Lock

- **Out of Scope:** Quên mật khẩu/OTP qua Email/SMS, xác thực OTP khi đăng ký, OAuth mạng xã hội, 2FA/MFA, phân quyền đa cấp RBAC động, màn hình quản trị khóa/mở khóa tài khoản, đổi mật khẩu/cập nhật hồ sơ nâng cao.

## Feature Lock
- **Locked scope:** Toàn bộ `REQ-AUTH-001`..`REQ-AUTH-024`, `NFR-PERF-01`, `NFR-SEC-01..03`, `NFR-REL-01`, `INV-AUTH-01..05`, mô hình `UserAccount`/`RevokedToken`, hợp đồng lỗi và cập nhật UI/test suite tương ứng.
- **Deferred work:** Email/SMS OTP, Reset Password, OAuth2, 2FA/MFA, Multi-level RBAC, Redis-backed rate limiter/session store.
- **Change path:** `/sdd-update --feature=user-auth --artifact=spec --bump=<patch|minor|major> --reason="..."`
- **Lock boundary:** Chỉ khóa phạm vi feature `user-auth`; không khóa các feature độc lập khác.

---

## Changelog
- **v1.0.0 (2026-11-27):** Khởi tạo đặc tả EARS + FORMAL đầu tiên cho hệ thống Xác thực và Phân quyền thật (`user-auth`).

## AI Agent Recommendation
- Status: PENDING HUMAN REVIEW
- Scope: `.sdd/features/user-auth/SPEC.md` v1.0.0 (`Status: DRAFT`, `Depth: FORMAL`)
- Recommendation: Phê duyệt và khóa (`APPROVED & LOCKED`) đặc tả `SPEC.md` v1.0.0 cho `user-auth` để chuyển sang Pha 2 `/sdd-plan --feature=user-auth`. Toàn bộ 8 thành phần Spec, 24 yêu cầu EARS (đủ cặp Happy/Unwanted), 5 Formal Invariants, Adversarial Quality Pass và Feature Lock đã hoàn thiện trong giới hạn <= 300 dòng.
- Evidence: Kế thừa `.sdd/features/user-auth/CONTEXT.md` (`APPROVED`), đối chiếu `CONSTITUTION.md` v1.1.0, `.sdd/architecture-profile.md` v1.1.0 (`APPROVED`), `.sdd/constraints/{global,business,safety}.md` và `src/interface/http/error-handler.ts`.
- Risks and assumptions: Rủi ro mức `high` (auth/security lõi + thay đổi schema DB `users` + phá bỏ header giả trên 35 bộ test cũ). Đã ghi rõ 4 recorded assumptions bổ sung ở mục 1.2 (auto-login sau đăng ký, tách `/api/v1/auth/admin/login`, chuẩn hóa SĐT, cookie `jobzz_session` + `scrypt N=16384`).
- Alternatives considered: (1) Gộp chung 1 endpoint `/api/v1/auth/login` cho cả Worker và Admin — không chọn vì tách `/api/v1/auth/admin/login` cô lập rõ cổng quản trị `/admin` và giảm rủi ro nhầm luồng. (2) Không auto-login sau đăng ký — không chọn vì làm giảm trải nghiệm Worker mới.
- Required human decision: Human Reviewer xác nhận 4 recorded assumptions ở mục 1.2, các yêu cầu EARS/Invariants/Error Contract và phê duyệt khóa Spec (`APPROVED & LOCKED`) qua `/sdd-review`.

## Human Final Review
- Status: APPROVED
- Decision: Phê duyệt và khóa SPEC.md user-auth v1.0.0 (FORMAL), đồng ý 4 recorded assumptions mục 1.2, 24 yêu cầu EARS, 5 Security Invariants và Feature Lock.
- Reviewer: Admin
- Reviewed at: 2026-11-27T22:51:42+07:00
- Follow-up: /sdd-plan --feature=user-auth
