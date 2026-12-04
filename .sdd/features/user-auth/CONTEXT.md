# Ngữ cảnh tính năng: Hệ thống Xác thực và Phân quyền Người dùng (user-auth)

# Version: 1.0.0
# Status: PENDING HUMAN REVIEW
# Feature Slug: user-auth
# Owner: Security & Platform Team (@architecture-team)
# Mô hình: Xây dựng hệ thống định danh, xác thực và phân quyền thật (Authentication & Authorization) tách biệt cho Người làm (Worker) và Quản trị viên (Admin), loại bỏ hoàn toàn cơ chế giả lập vai trò phục vụ giai đoạn phát triển.

---

## 1. Intent Packet

- **WHAT:** Xây dựng năng lực Xác thực (Authentication) và Phân quyền (Authorization) thật trên toàn bộ nền tảng Jobzz gồm 4 nhóm hành vi quan sát được:
  1. **Quản lý Tài khoản & Phiên của Người làm (Worker Account & Session):**
     - Cho phép người dùng mới tự đăng ký tài khoản với vai trò cố định là `WORKER` bằng thông tin định danh (email và/hoặc số điện thoại duy nhất), họ tên hiển thị và mật khẩu đạt chuẩn bảo mật (lưu trữ dưới dạng băm một chiều an toàn, tuyệt đối không lưu plaintext).
     - Cho phép Worker đăng nhập bằng thông tin định danh đã đăng ký + mật khẩu, đăng xuất kết thúc phiên làm việc an toàn, và truy vấn thông tin hồ sơ cá nhân hiện tại của phiên đang đăng nhập (`/me`).
  2. **Tách biệt Tài khoản & Phân quyền Quản trị viên (Admin Isolation & Bootstrap):**
     - Tách biệt rõ ràng vai trò `ADMIN` khỏi `WORKER`; mọi luồng đăng ký công khai tuyệt đối không cho phép tạo mới hoặc tự nâng quyền thành `ADMIN`.
     - Tài khoản `ADMIN` chỉ được khởi tạo (bootstrap) an toàn từ cấu hình môi trường bên ngoài mã nguồn; không lưu mật khẩu hay khóa bí mật dạng plaintext trong mã nguồn.
  3. **Bảo mật Phiên & Kiểm soát Truy cập Thật (Real Session Security & Access Control):**
     - Thiết lập phiên làm việc có xác thực mật mã (dựa trên token đã ký và/hoặc cookie bảo vệ phía máy chủ không thể đọc từ script phía trình duyệt) thay thế hoàn toàn cơ chế giả lập định danh qua HTTP header không tin cậy (`x-user-role`, `x-worker-id`, `x-user-id`, `x-admin-id`) tại các bộ kiểm soát truy cập hiện hữu (`admin-auth.guard`, `worker-auth.guard`).
     - Mọi hành động thay đổi trạng thái hoặc truy cập dữ liệu riêng tư (nhận việc, nộp bằng chứng, xem ví, yêu cầu rút tiền, quản trị nhiệm vụ, duyệt bài nộp, đối soát chi trả) đều phải xác thực phiên hợp lệ và kiểm tra đúng vai trò/quyền sở hữu.
  4. **Trải nghiệm Giao diện Web cho Người dùng Thật (Production-Ready Web UI):**
     - Xóa bỏ hoàn toàn thanh chuyển đổi vai trò kiểm thử (`Dev Role Switcher`) khỏi thanh điều hướng và loại bỏ mọi logic lưu/giả lập vai trò bằng `localStorage`.
     - Trang chủ (`/`) mặc định hiển thị trực tiếp màn hình **Tìm Việc Làm** cho khách vãng lai (Guest) và Worker đã đăng nhập; khách vãng lai có thể xem danh sách và chi tiết nhiệm vụ công khai nhưng hệ thống yêu cầu đăng nhập khi nhấn **Nhận việc**, **Nộp bài**, hoặc truy cập **Ví & Rút tiền**.
     - Cung cấp màn hình/luồng **Đăng nhập / Đăng ký** trực quan cho Worker (kèm hiển thị thông tin người dùng và nút Đăng xuất khi đã đăng nhập).
     - Cung cấp trang **Đăng nhập Quản trị riêng biệt** để truy cập khu vực `/admin` (quản trị nhiệm vụ, duyệt bài nộp, quản lý chi trả); từ chối và điều hướng về màn hình đăng nhập quản trị nếu người dùng chưa đăng nhập hoặc không có quyền `ADMIN`.

- **WHY:**
  1. *Loại bỏ lỗ hổng bảo mật nghiêm trọng trước khi vận hành thật:* Hiện tại hệ thống tin tưởng trực tiếp các header `x-user-role` và `x-user-id` từ phía client (`src/interface/http/guards/admin-auth.guard.ts`, `worker-auth.guard.ts`, `public/js/api.js`), khiến bất kỳ ai cũng có thể giả mạo thành `ADMIN` để tạo nhiệm vụ, duyệt bài nộp hoặc xác nhận chi trả, hoặc giả mạo thành Worker khác để rút Xu.
  2. *Sẵn sàng cho người dùng thật đăng ký và tích lũy tài sản:* Người làm thật cần tài khoản cá nhân định danh duy nhất để nhận việc, theo dõi lịch sử nộp bài, tích lũy Xu trong ví riêng và rút tiền an toàn.
  3. *Bảo vệ trải nghiệm công khai và khu vực quản trị:* Hiện tại trang chủ `/` mặc định hiển thị giao diện Quản trị Admin cùng thanh chọn vai trò `ADMIN / WORKER / GUEST` (`public/index.html`, `public/js/app.js`), không phù hợp để đưa ra người dùng cuối.

- **Definition of Done (DoD):**
  1. Khách vãng lai vào `/` thấy ngay danh sách nhiệm vụ công khai (Tìm Việc Làm), không thấy bất kỳ nút quản trị Admin hay thanh Dev Role Switcher nào.
  2. Khách vãng lai có thể đăng ký tài khoản `WORKER` mới bằng email hoặc số điện thoại + họ tên + mật khẩu hợp lệ, sau đó đăng nhập, xem hồ sơ `/me`, nhận việc, nộp bài, xem ví và đăng xuất.
  3. Tài khoản `ADMIN` được khởi tạo từ cấu hình môi trường; không tồn tại đường dẫn API hay UI nào cho phép đăng ký tự do thành `ADMIN` hoặc leo thang đặc quyền.
  4. Mọi nỗ lực gửi header giả mạo (`x-user-role: ADMIN`, `x-worker-id: worker-001`, ...) mà không có phiên xác thực hợp lệ đều bị từ chối với lỗi xác thực (`401 Unauthorized` / `403 Forbidden`).
  5. Worker đã đăng nhập bị từ chối khi truy cập các endpoint `/api/v1/tasks` (quản trị), `/api/v1/admin/*` hoặc khu vực `/admin`; Admin truy cập `/admin` phải đăng nhập qua trang đăng nhập quản trị riêng.
  6. Dữ liệu nhạy cảm (mật khẩu, mã băm mật khẩu, token phiên, khóa ký bí mật) tuyệt đối không xuất hiện trong mã nguồn, response API hay log ứng dụng (`CONSTITUTION.md` SEC-01, `.sdd/constraints/business.md` §2).
  7. Toàn bộ kiểm thử tự động mới và hiện hữu (sau khi chuyển đổi sang xác thực thật) đạt 100% PASS cùng các kiểm tra kiểu dữ liệu theo lệnh đã được Architecture Profile phê duyệt.

- **Boundaries (Phạm vi bao gồm):**
  - Đăng ký tài khoản Worker, Đăng nhập (Worker & Admin), Đăng xuất, Lấy thông tin người dùng hiện tại (`/me`).
  - Khởi tạo tài khoản Admin từ cấu hình môi trường an toàn (hỗ trợ cả chế độ Persistence đã duyệt và In-Memory demo/test).
  - Băm mật khẩu an toàn, tạo/xác thực/thu hồi phiên đăng nhập, giới hạn thử đăng nhập sai (anti-brute-force).
  - Thay thế toàn bộ cơ chế xác thực giả lập tại tầng HTTP guard và client API (`ApiClient`).
  - Giao diện Web: Xóa Dev Role Switcher, trang chủ mặc định Tìm Việc Làm, luồng Đăng nhập/Đăng ký Worker, màn hình Đăng nhập Admin cho `/admin`, ẩn/hiện tab điều hướng theo đúng vai trò thực tế.
  - Cập nhật đồng bộ các kiểm thử tích hợp/E2E hiện hữu vốn đang dựa trên header giả lập.

- **Exclusions (Phạm vi loại trừ / Giai đoạn sau):**
  - Luồng Quên mật khẩu / Đặt lại mật khẩu qua gửi Email hoặc SMS OTP (chưa có email/SMS provider binding).
  - Xác thực email/số điện thoại bằng mã OTP khi đăng ký.
  - Đăng nhập bên thứ ba (OAuth2 / Social Login: Google, Facebook, Apple).
  - Xác thực hai lớp (2FA / MFA / Passkeys).
  - Hệ thống phân quyền động nhiều cấp (RBAC chi tiết như Moderator, Kế toán, Super Admin) và màn hình Admin quản lý/khóa/mở khóa tài khoản Worker.
  - Chức năng đổi mật khẩu hoặc chỉnh sửa thông tin cá nhân chuyên sâu (có thể mở rộng ở feature hồ sơ tài khoản sau).

- **Decision owner:** Tech Lead & Product Owner (`@architecture-team` — theo `Project Ownership: team` trong `.sdd/shared_context.md`).

---

## 2. Hồ sơ Kiến trúc & Chứng cứ Repository (Architecture Profile Preflight)

- **Architecture Profile tham chiếu:** `.sdd/architecture-profile.md` v1.1.0 (`Status: APPROVED`, duyệt ngày `2026-11-19T15:14:21+07:00`).
- **Core-only baseline:** TypeScript + Node.js (v20+ LTS) + Clean Architecture / Hexagonal (`src/domain/`, `src/usecase/`, `src/interface/`, `src/infra/`, `src/shared/`, `tests/`).
- **Approved bindings hiện có:** Fastify (`^4.28.1`), PostgreSQL (`v15+`), Prisma ORM (`^5.22.0`), Zod (`^3.23.8`), Vitest (`^2.1.4`), TypeScript (`tsc`).
- **Evidence hiện trạng phát hiện trong repository:**
  - `src/interface/http/guards/admin-auth.guard.ts`: Hiện đang đọc trực tiếp `x-worker-id`, `x-user-id`, `x-admin-id`, `x-user-role` (mặc định fallback `WORKER` và `anonymous-user`), chưa có xác thực mật mã.
  - `src/interface/http/guards/worker-auth.guard.ts`: Phụ thuộc `authenticateUser` giả lập trên.
  - `public/js/components/navbar.js` & `public/index.html`: Có `Dev Role Switcher` (`#dev-role-select`) lưu vào `localStorage('jobzz_dev_role')`, mặc định `ADMIN`.
  - `public/js/api.js`: Tự gắn header giả `'x-user-role'` và `'x-user-id': role === 'ADMIN' ? 'adm-001' : 'worker-001'`.
  - `public/js/app.js`: Mặc định mở tab `admin` nếu không có hash `#worker`.
  - `src/interface/http/routes/web.routes.ts`: Cả `/` và `/admin` hiện phục vụ chung `public/index.html`.
  - `prisma/schema.prisma`: Hiện có các model `Task`, `TaskAuditLog`, `TaskClaim`, `WorkerWallet`, `WalletTransaction`, `WithdrawalRequest` — chưa có model `User` / tài khoản người dùng; tất cả các trường `creator_id`, `worker_id`, `reviewer_id`, `processed_by` đang là kiểu chuỗi (`String`).
  - `package.json`: Hiện chỉ có 3 runtime dependencies (`@prisma/client`, `fastify`, `zod`) — chưa có package xác thực, cookie hay băm mật khẩu bên thứ ba.
- **Profile Unknowns liên quan feature `user-auth` (cần Human xác nhận trước `/sdd-plan`):**
  1. **Cơ chế phiên/token (Session/Token Transport Binding):** Profile chưa quy định dùng Signed Token đặt trong `HttpOnly` Cookie, hay Bearer JWT qua Header, hay cả hai; cũng chưa quyết định dùng Node.js native `crypto` hay thêm thư viện ngoài.
  2. **Cơ chế băm mật khẩu (Password Hashing Binding):** Profile chưa quyết định dùng Node.js built-in `crypto.scrypt` (zero new dependency) hay phê duyệt thêm package bên thứ ba (`bcrypt` / `argon2`).
  3. **Lưu trữ thu hồi phiên / giới hạn thử sai (Revocation & Throttle State):** Profile hiện đặt Cache ở trạng thái `OPTIONAL` (không dùng Redis). Cần chốt chính sách lưu trạng thái thu hồi phiên và chống brute-force phù hợp với ràng buộc `.sdd/constraints/business.md` §3.

---

## 3. Bối cảnh Nghiệp vụ & Vấn đề Cần giải quyết (Business Problem & User Pain)

### 3.1 Vấn đề hiện tại
1. **Rủi ro an ninh nghiêm trọng (Zero Trust Violation):** Mọi lời gọi API quản trị hoặc rút tiền đều có thể bị giả mạo bằng cách sửa HTTP header; toàn bộ quỹ Xu và dữ liệu nhiệm vụ không được bảo vệ trước người dùng độc hại.
2. **Không có danh tính người dùng thật:** Hệ thống hiện gán cứng `worker-001` cho mọi phiên Worker trên web, khiến nhiều người dùng thật không thể sử dụng đồng thời mà không đè dữ liệu và dùng chung ví Xu của nhau.
3. **Lẫn lộn không gian công khai và quản trị:** Khi mở trang chủ `/`, người dùng bị đưa thẳng vào trang Quản trị Task của Admin và thấy toàn bộ các tab nội bộ (`Quản Trị Task`, `Duyệt Bài Nộp`, `Quản Lý Chi Trả`) cùng công cụ chuyển vai trò phát triển.

### 3.2 Trải nghiệm mong muốn (Desired Behavior)
- **Khách vãng lai (Guest):** Truy cập `/` thấy ngay giao diện **Tìm Việc Làm** sạch sẽ, chuyên nghiệp kèm nút **Đăng nhập** và **Đăng ký** trên thanh điều hướng. Có thể tìm kiếm, lọc và xem chi tiết nhiệm vụ công khai. Khi bấm **Nhận việc**, **Nộp bài** hoặc vào **Ví & Rút tiền**, hệ thống nhắc và chuyển mượt mà sang màn hình đăng nhập/đăng ký.
- **Người làm (Worker):** Sau khi đăng ký hoặc đăng nhập, thanh điều hướng hiển thị tên người dùng, số dư/lối vào **Ví & Rút tiền**, tab **Tìm Việc Làm** và nút **Đăng xuất**; hoàn toàn không hiển thị các tab quản trị Admin. Mọi lượt nhận việc, nộp bài và ví Xu gắn chặt với định danh duy nhất của tài khoản đó.
- **Quản trị viên (Admin):** Truy cập `/admin` sẽ gặp màn hình **Đăng nhập Quản trị** riêng biệt (nếu chưa có phiên `ADMIN` hợp lệ). Sau khi xác thực thành công, Admin truy cập đầy đủ các chức năng Quản trị Task, Duyệt Bài Nộp và Quản lý Chi Trả, đồng thời có thể Đăng xuất an toàn.

---

## 4. Thuật ngữ Miền, Thực thể & Quy tắc Nghiệp vụ

### 4.1 Thuật ngữ Miền (Domain Glossary)
- **UserAccount (Tài khoản người dùng):** Thực thể gốc đại diện cho một danh tính thật trên nền tảng Jobzz, sở hữu `id` duy nhất, họ tên (`fullName`), thông tin định danh đăng nhập (`email` và/hoặc `phone`), mật khẩu đã băm (`passwordHash`), vai trò (`role`) và trạng thái tài khoản (`status`).
- **UserRole (Vai trò người dùng):** Tập giá trị đóng gồm `WORKER` (Người làm nhiệm vụ) và `ADMIN` (Quản trị viên nền tảng).
- **LoginIdentifier (Định danh đăng nhập):** Chuỗi định danh duy nhất dùng để đăng nhập — là địa chỉ Email (chuẩn hóa chữ thường, cắt khoảng trắng) hoặc Số điện thoại Việt Nam/quốc tế chuẩn hóa.
- **AuthenticatedPrincipal (Chủ thể đã xác thực):** Ngữ cảnh định danh đáng tin cậy (`userId`, `role`, `fullName`) do hệ thống xác thực trích xuất từ phiên hợp lệ và truyền vào use case.
- **AuthSession / Credential Token (Phiên xác thực):** Bằng chứng mật mã do máy chủ cấp phát sau khi xác thực thành công, có thời hạn sử dụng hữu hạn và cơ chế vô hiệu hóa khi đăng xuất.
- **Admin Bootstrap (Khởi tạo Quản trị viên):** Quy trình tạo hoặc đồng bộ tài khoản `ADMIN` ban đầu từ cấu hình môi trường bảo mật lúc khởi chạy ứng dụng, đảm bảo không có mật khẩu mặc định lộ trong mã nguồn.

### 4.2 Vòng đời Tài khoản & Phiên (State Lifecycle)

```mermaid
stateDiagram-v2
    [*] --> GUEST : Truy cập trang chủ /
    GUEST --> WORKER_AUTHENTICATED : Đăng ký thành công hoặc Đăng nhập WORKER
    GUEST --> ADMIN_AUTHENTICATED : Đăng nhập ADMIN tại /admin
    WORKER_AUTHENTICATED --> GUEST : Đăng xuất hoặc Phiên hết hạn
    ADMIN_AUTHENTICATED --> GUEST : Đăng xuất hoặc Phiên hết hạn
```

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Worker đăng ký thành công hoặc Admin Bootstrap
    ACTIVE --> SUSPENDED : Quản trị hệ thống tạm khóa (giai đoạn sau)
    SUSPENDED --> ACTIVE : Mở khóa tài khoản
```

### 4.3 Quy tắc Nghiệp vụ Cốt lõi (Core Business Rules)
- **RULE-AUTH-001 (Tính duy nhất của định danh):** Mỗi địa chỉ `email` (không phân biệt hoa thường) và mỗi `phone` (sau chuẩn hóa) chỉ được gắn với duy nhất 01 tài khoản trên toàn hệ thống. Đăng ký trùng trả lỗi nghiệp vụ rõ ràng nhưng không làm lộ dữ liệu nhạy cảm của tài khoản khác.
- **RULE-AUTH-002 (Cố định vai trò đăng ký công khai):** Luồng đăng ký công khai luôn gán `role = WORKER`, bỏ qua hoặc từ chối mọi trường `role` do client cố tình gửi kèm (chống Mass Assignment / Privilege Escalation).
- **RULE-AUTH-003 (Chính sách mật khẩu tối thiểu):** Mật khẩu đăng ký phải đáp ứng độ dài và độ phức tạp tối thiểu (đề xuất tối thiểu 8 ký tự, tối đa 128 ký tự, có cả chữ và số); mật khẩu được băm một chiều kèm salt ngẫu nhiên riêng cho từng tài khoản trước khi lưu trữ.
- **RULE-AUTH-004 (Chống dò tìm tài khoản khi đăng nhập sai):** Khi đăng nhập thất bại do sai định danh hoặc sai mật khẩu, hệ thống trả về thông báo lỗi chung nhất quán (ví dụ: *"Thông tin đăng nhập không chính xác"*) và sử dụng so sánh thời gian hằng (constant-time comparison) để tránh lộ thông tin tài khoản tồn tại hay không.
- **RULE-AUTH-005 (Khởi tạo Admin an toàn):** Tài khoản `ADMIN` không thể đăng ký qua API công khai; chỉ được khởi tạo từ cấu hình môi trường an toàn. Không ghi plaintext password của Admin vào mã nguồn hay log (`SEC-01`).
- **RULE-AUTH-006 (Tách biệt phạm vi truy cập theo vai trò):**
  - Không có phiên hợp lệ → `401 Unauthorized` cho mọi endpoint yêu cầu đăng nhập.
  - Có phiên `WORKER` nhưng gọi endpoint của `ADMIN` (hoặc ngược lại: `ADMIN` gọi endpoint thao tác ví/nhận việc của `WORKER`) → `403 Forbidden`.
  - Mọi header định danh tự gửi từ client (`x-user-role`, `x-worker-id`, `x-user-id`, `x-admin-id`) bị bỏ qua hoàn toàn.
- **RULE-AUTH-007 (Kiểm soát quyền sở hữu ở Use Case):** Tầng interface chỉ trích xuất `AuthenticatedPrincipal` đã xác thực và chuyển vào use case; kiểm tra quyền sở hữu tài nguyên (claim của Worker nào, ví của Worker nào) nằm trong use case (`SEC-02`, `.sdd/constraints/business.md` §1).
- **RULE-AUTH-008 (Bảo mật PII trong log và lỗi):** Email, số điện thoại, mật khẩu và token phiên phải được mask/redact trước khi ghi log (`usr_***@domain.com`, `***-***-1234`, `[REDACTED]`, `[TOKEN]`) và không bao giờ trả `passwordHash` trong bất kỳ API response nào.
- **RULE-AUTH-009 (Bảo vệ chống dò mật khẩu):** Áp dụng giới hạn số lần đăng nhập thất bại liên tiếp trong cửa sổ thời gian xác định để ngăn brute-force.
- **RULE-AUTH-010 (Tách biệt luồng Web công khai và Quản trị):**
  - `/` phục vụ trực tiếp trang **Tìm Việc Làm** cho Guest/Worker; ẩn hoàn toàn khu vực quản trị.
  - `/admin` chỉ hiển thị bảng điều khiển quản trị khi phiên hiện tại là `ADMIN`; nếu chưa đăng nhập hoặc là `WORKER`, hiển thị màn hình Đăng nhập Admin riêng biệt (có cảnh báo rõ nếu đang đăng nhập bằng tài khoản Worker).

---

## 5. Stakeholders, Constraints & Open Questions

### 5.1 Stakeholders
| Stakeholder | Vai trò & Quyền lợi |
| :--- | :--- |
| **Khách vãng lai (Guest)** | Khám phá danh sách nhiệm vụ công khai trên `/` mà không bị cản trở; chuyển đổi dễ dàng sang đăng ký/đăng nhập khi muốn nhận việc. |
| **Người làm (Worker)** | Tự tạo tài khoản bảo mật, bảo vệ số dư Xu và lịch sử làm việc riêng tư, đăng nhập/đăng xuất thuận tiện. |
| **Quản trị viên (Admin)** | Đăng nhập vào cổng `/admin` riêng biệt, bảo vệ toàn vẹn ngân sách nhiệm vụ, quy trình duyệt bài và chi trả. |
| **Tech Lead / Security Reviewer** | Chịu trách nhiệm phê duyệt kiến trúc bảo mật, cơ chế phiên, dependency và tuân thủ `CONSTITUTION.md` (`SEC-01`, `SEC-02`, `DATA-01`). |

### 5.2 Ràng buộc (Constraints)
- **C-01 (Clean Architecture — `ARCH-01`):** Domain (`UserAccount`, Value Objects) là TypeScript thuần, không phụ thuộc Fastify, Prisma hay thư viện crypto/JWT bên thứ ba. Việc băm mật khẩu và phát hành/xác thực token đi qua Port ở tầng `src/usecase/ports/` và được triển khai ở `src/infra/`.
- **C-02 (Zero Hardcoded Secrets — `SEC-01` & `safety.md` §3):** Không hardcode `AUTH_SECRET`, mật khẩu Admin hay JWT key trong source code; chỉ đọc từ biến môi trường và mô tả key mẫu (không chứa giá trị thật) trong `.env.example`.
- **C-03 (No Unauthorized Dependencies — `AGENTS.md` §3 & `global.md` §1):** Không tự ý cài thêm package bên thứ ba (`jsonwebtoken`, `bcrypt`, `@fastify/cookie`, ...) nếu chưa có Human approval và cập nhật `.sdd/architecture-profile.md`.
- **C-04 (Code & Artifact Sizing — `global.md` §3):** Source file tối đa 200 dòng, method tối đa 50 dòng, `SPEC.md` và `PLAN.md` tối đa 300 dòng.
- **C-05 (Schema Change Gate — `safety.md` AGT-S-05):** Bổ sung bảng `users` (và bảng phiên nếu có) vào `prisma/schema.prisma` là thay đổi schema dữ liệu (material state change), bắt buộc qua Human Final Review trước khi thực thi.
- **C-06 (Frontend Pure ES6):** Giao diện web sử dụng HTML + Tailwind CDN + ES6 JavaScript thuần trong `public/js/` (không dùng cú pháp TypeScript ở phía client).

### 5.3 Câu hỏi mở & Trạng thái quyết định (Material Open Questions & Dispositions)

| # | Câu hỏi / Điểm cần làm rõ | Đề xuất của Agent | Disposition | Tác động nếu thay đổi |
| :--- | :--- | :--- | :--- | :--- |
| **Q1** | **Cơ chế phiên (JWT vs HttpOnly Cookie):** Nên lưu token ở đâu và truyền thế nào? | **Đề xuất:** Sử dụng **JWT ký bằng mật mã (HS256) đặt trong `HttpOnly; SameSite=Lax; Path=/` Cookie** (`Secure` khi `NODE_ENV=production`) cho Web Browser (chống XSS đánh cắp token qua `localStorage`), đồng thời hỗ trợ đọc `Authorization: Bearer <token>` để tiện cho API client/kiểm thử tự động. | **blocking** (cần Human xác nhận trước `/sdd-spec`) | Thay đổi cách bảo vệ CSRF, cách `ApiClient` gửi credential và cách thu hồi phiên khi đăng xuất. |
| **Q2** | **Dependency cho Password Hashing & JWT/Cookie:** Có thêm thư viện bên thứ ba hay dùng chuẩn built-in của Node.js? | **Đề xuất:** Dùng hoàn toàn **Node.js v20+ built-in `crypto`** (`crypto.scrypt` + 16-byte random salt + `crypto.timingSafeEqual` cho mật khẩu; `crypto.createHmac('sha256')` cho JWT RFC 7519; parse/serialize cookie chuẩn RFC 6265) → **0 dependency mới**, bảo mật cao, không cần sửa Architecture Profile. | **blocking** (cần Human xác nhận giữ zero-dependency hay approve package mới) | Nếu chọn package ngoài (`bcryptjs`/`argon2`/`@fastify/jwt`/`@fastify/cookie`), phải cập nhật và duyệt lại `.sdd/architecture-profile.md` trước `/sdd-plan`. |
| **Q3** | **Định danh đăng ký Worker (Email và/hoặc Số điện thoại):** Bắt buộc cả hai hay cho chọn 1 trong 2? | **Đề xuất:** Form đăng ký cho phép nhập **Email hoặc Số điện thoại** (tối thiểu 1 trường bắt buộc, cho phép nhập cả 2 nếu muốn; mỗi giá trị nhập vào phải hợp lệ và duy nhất trên hệ thống) + **Họ tên** (2–100 ký tự) + **Mật khẩu** (tối thiểu 8 ký tự). Khi đăng nhập, người dùng nhập Email hoặc SĐT vào cùng một ô `identifier`. | **approved assumption** (chờ Human duyệt cùng Context) | Ảnh hưởng validation schema, ràng buộc unique nullable trong DB và giao diện form đăng ký. |
| **Q4** | **Thời hạn phiên & Cơ chế thu hồi khi Đăng xuất:** Access token sống bao lâu và đăng xuất xử lý thế nào? | **Đề xuất:** Phiên `WORKER` hết hạn sau **24 giờ**, phiên `ADMIN` hết hạn sau **8 giờ**. Khi gọi Đăng xuất (`POST /api/v1/auth/logout`), server xóa `HttpOnly` cookie và ghi nhận `jti` (token ID) vào danh sách thu hồi (hoặc đánh dấu phiên đã thu hồi) để token cũ không thể bị tái sử dụng trước khi hết hạn. | **approved assumption** (chờ Human duyệt cùng Context) | Ảnh hưởng đến việc có cần bảng `auth_sessions` / `revoked_tokens` trong Persistence hay chỉ stateless cookie clear. |
| **Q5** | **Chống Brute-Force (Rate Limiting đăng nhập):** Ngưỡng giới hạn đăng nhập sai là bao nhiêu? | **Đề xuất:** Tối đa **5 lần đăng nhập thất bại trong 15 phút** theo cặp `(identifier, client_ip)` → tạm khóa 15 phút với mã lỗi `429 Too Many Requests` (`AUTH_TOO_MANY_ATTEMPTS`). Ghi rõ giới hạn in-memory ở bản không có Redis theo `.sdd/constraints/business.md` §3. | **approved assumption** (chờ Human duyệt cùng Context) | Nếu yêu cầu bền vững qua restart trên nhiều instance, cần bổ sung persistence/cache binding ở tương lai. |
| **Q6** | **Khởi tạo Admin & Môi trường Local Demo:** Xử lý thế nào khi thiếu biến môi trường `ADMIN_*` / `AUTH_SECRET`? | **Đề xuất:** Ở `NODE_ENV=production`: bắt buộc phải có `AUTH_SECRET` (tối thiểu 32 ký tự), `ADMIN_EMAIL` và `ADMIN_PASSWORD` — thiếu là fail-fast không khởi chạy server. Ở `development`/`test` (chạy local): ưu tiên đọc từ `.env`/env vars; nếu chạy local In-Memory demo chưa cấu hình `.env`, chỉ cho phép bootstrap từ cấu hình dev cục bộ có cảnh báo rõ trên console (tuyệt đối không dùng secret cứng cho production). | **approved assumption** (chờ Human duyệt cùng Context) | Đảm bảo không làm gãy trải nghiệm chạy thử local mà vẫn đạt chuẩn `SEC-01` trên production. |
| **Q7** | **Khả năng tương thích với 35 bộ test hiện hữu:** Xử lý 257 test hiện tại đang dùng `x-user-role` thế nào? | **Đề xuất:** Thay thế hoàn toàn cơ chế header giả lập trong `admin-auth.guard.ts` và `worker-auth.guard.ts`; cung cấp test helper đăng nhập thật để cập nhật đồng bộ các integration/E2E test hiện có, đảm bảo toàn bộ bộ test xanh 100% dưới cơ chế xác thực mới. | **approved assumption** (chờ Human duyệt cùng Context) | Tăng phạm vi cập nhật file test trong `tests/integration/` và `tests/e2e/`, nhưng đảm bảo không để sót backdoor header giả lập. |

---

## 6. Methodology Profile

- **Depth:** `FORMAL`
- **Rationale:** Tính năng `user-auth` thuộc nhóm **Security / Authentication / Authorization** cốt lõi, bảo vệ trực tiếp toàn bộ luồng tài chính (Ví Xu, Rút tiền, Phê duyệt thưởng) và quản trị hệ thống, đồng thời thay đổi schema lưu trữ dữ liệu và phá bỏ cơ chế guard cũ của tất cả endpoint hiện hữu. Cần đặc tả hình thức hóa trạng thái, invariant bảo mật, ma trận phân quyền đầy đủ và kiểm định chống leo thang đặc quyền / giả mạo phiên.
- **Risk posture:** `high`
- **High-risk review route:** Bắt buộc Human Final Review bền vững qua `/sdd-review` ở từng cổng (`CONTEXT` → `SPEC` → `PLAN` → `TASKS`) và bắt buộc Post-code Review + Security Audit (`SEC-01`, `SEC-02`, OWASP Auth checklist, kiểm thử negative cases: header spoofing, role escalation, XSS cookie access, brute-force, password hash leak) trước khi đánh dấu hoàn thành.
- **Unresolved-decision owner:** Tech Lead / Authorized Human Reviewer (`@architecture-team`).

---

## 7. Describe-back record

- **WHAT understood:** Xây dựng hệ thống tài khoản, xác thực phiên và phân quyền thật cho Jobzz nhằm thay thế hoàn toàn cơ chế giả lập vai trò (`x-user-role`/`x-worker-id` và Dev Role Switcher): Worker có thể tự đăng ký (email/SĐT, họ tên, mật khẩu băm an toàn), đăng nhập, đăng xuất và xem `/me`; Admin được tách biệt hoàn toàn, chỉ khởi tạo từ biến môi trường an toàn và đăng nhập qua cổng `/admin` riêng; trang chủ `/` mặc định là giao diện Tìm Việc Làm cho Guest/Worker và chỉ yêu cầu đăng nhập khi thực hiện thao tác cần danh tính (Nhận việc, Nộp bài, Ví & Rút tiền).
- **WHY understood:** Hiện tại bất kỳ người dùng nào cũng có thể tự chuyển sang vai trò `ADMIN` trên trình duyệt hoặc giả mạo HTTP header để thao tác dữ liệu quản trị và tài chính; đồng thời người dùng thật chưa thể tạo tài khoản riêng biệt để làm nhiệm vụ và giữ Xu cá nhân. Việc triển khai xác thực thật là điều kiện tiên quyết để Jobzz vận hành an toàn cho người dùng thật.
- **Definition of Done understood:** Toàn bộ API cũ và mới xác thực bằng phiên mật mã thật; mọi header giả lập bị từ chối; không có mật khẩu/secret plaintext trong code hay log; Worker đăng ký/đăng nhập/làm việc/rút tiền bằng danh tính riêng; Admin đăng nhập độc lập vào `/admin`; Dev Role Switcher bị xóa khỏi UI; trang chủ `/` mở thẳng Tìm Việc Làm; toàn bộ kiểm thử tự động (bao gồm kiểm thử bảo mật và các test hiện hữu đã chuyển sang auth thật) PASS 100%.
- **Boundaries and exclusions understood:** Bao gồm toàn bộ luồng đăng ký Worker, đăng nhập/đăng xuất Worker & Admin, `/me`, bootstrap Admin từ env, thay thế guard & `ApiClient`, cập nhật UI tách biệt `/` và `/admin`, và đồng bộ test suite. Loại trừ: quên mật khẩu qua email/SMS OTP, xác thực OTP khi đăng ký, OAuth mạng xã hội, 2FA/MFA, phân quyền đa cấp RBAC động và màn hình quản trị danh sách user.
- **Assumptions and unknowns:**
  - *Unknowns mang tính blocking (Q1, Q2):* Quyết định cuối cùng về transport phiên (Signed JWT trong `HttpOnly` Cookie + tùy chọn Bearer header) và chiến lược dependency (Node.js native `crypto.scrypt` + HMAC-SHA256 không thêm package vs. cài thêm thư viện ngoài cần cập nhật Architecture Profile).
  - *Assumptions chờ xác nhận (Q3–Q7):* Cho phép đăng ký bằng Email hoặc SĐT (tối thiểu 1), TTL phiên 24h (Worker) / 8h (Admin) kèm thu hồi khi logout, rate limit 5 lần sai/15 phút, fail-fast biến môi trường trên production, và cập nhật đồng bộ 35 test suites hiện hữu sang dùng phiên thật.
- **Material questions and disposition:** Tổng 7 câu hỏi material đều đã được gán disposition rõ ràng: 2 câu `blocking` (`Q1`, `Q2`) yêu cầu Human chốt quyết định trước khi sang Spec/Plan; 5 câu `approved assumption` (`Q3`–`Q7`) đi kèm đề xuất cụ thể và tác động để Human phê duyệt hoặc điều chỉnh khi review Context.
- **Consistency check:** Đã đối chiếu chặt chẽ với `CONSTITUTION.md` (`SEC-01`, `SEC-02`, `DATA-01`, `ARCH-01`, `ENG-02`), `.sdd/architecture-profile.md` v1.1.0 (`APPROVED`), `.sdd/constraints/{global,business,safety}.md` và mã nguồn hiện hữu (`admin-auth.guard.ts`, `worker-auth.guard.ts`, `public/index.html`, `public/js/app.js`, `public/js/api.js`, `prisma/schema.prisma`). Không phát hiện mâu thuẫn với Architecture Profile; không tự chọn package bên thứ ba trái phép; không trộn implementation detail chưa duyệt vào Intent Packet.

---

## AI Agent Recommendation
- Status: PENDING HUMAN REVIEW
- Scope: `.sdd/features/user-auth/CONTEXT.md` (SDD Phase 0 — Context Discovery cho tính năng Xác thực và Phân quyền thật `user-auth`)
- Recommendation: Phê duyệt `CONTEXT.md` v1.0.0 kèm quyết định của Human cho 2 câu hỏi `blocking` (`Q1`: dùng Signed Token đặt trong `HttpOnly` Cookie + hỗ trợ `Authorization: Bearer`; `Q2`: giữ zero-dependency dùng Node.js built-in `crypto.scrypt` + HMAC-SHA256 hay cập nhật Architecture Profile để thêm package ngoài) và xác nhận 5 giả định `Q3`–`Q7` trước khi chuyển sang Pha 1 `/sdd-spec --feature=user-auth`.
- Evidence: Đã kiểm tra `CONSTITUTION.md` v1.1.0, `.sdd/architecture-profile.md` v1.1.0 (`APPROVED`), `.sdd/shared_context.md` v2.0.0 (`Project Ownership: team`, `Agent Execution: direct`), `.sdd/constraints/{global,business,safety}.md`, `package.json`, `prisma/schema.prisma`, `src/interface/http/guards/{admin,worker}-auth.guard.ts`, `src/interface/http/routes/web.routes.ts`, `public/index.html`, `public/js/{app,api}.js`, `public/js/components/navbar.js`.
- Risks and assumptions: Rủi ro mức `high` do liên quan trực tiếp đến bảo mật xác thực, chống leo thang đặc quyền, bảo vệ tài chính ví Xu và ảnh hưởng diện rộng tới toàn bộ API guard + 35 bộ test hiện có. Cần chốt rõ `Q1` và `Q2` để tránh phải sửa lại đặc tả hoặc vi phạm cổng Architecture Profile khi sang Pha Plan.
- Alternatives considered:
  1. *Chỉ dùng JWT lưu trong `localStorage`:* Không chọn làm đề xuất chính vì dễ bị đánh cắp token nếu xảy ra lỗ hổng XSS trên trình duyệt.
  2. *Chỉ dùng Server-side Stateful Session Cookie thuần (không hỗ trợ Bearer):* Khó tích hợp với API client/mobile trong tương lai; phương án JWT trong `HttpOnly` Cookie kèm thu hồi phiên khi logout cân bằng tốt giữa bảo mật Web và khả năng mở rộng.
  3. *Giữ lại một cờ fallback cho header `x-user-role` ở môi trường dev:* Bị loại bỏ hoàn toàn vì trái yêu cầu người dùng ("thay thế hoàn toàn cơ chế giả lập") và tạo rủi ro cấu hình nhầm thành backdoor trên production.
- Required human decision: Human Reviewer có thẩm quyền phê duyệt `CONTEXT.md` và xác nhận quyết định cho `Q1` (cơ chế phiên), `Q2` (zero-dependency native `crypto` hay package ngoài), cùng các giả định `Q3`–`Q7` qua `/sdd-review`.

## Human Final Review
- Status: APPROVED
- Decision: Duyệt CONTEXT.md user-auth v1.0.0. Chốt Q1: dùng JWT (HS256) trong HttpOnly SameSite=Lax Cookie kèm hỗ trợ Authorization Bearer. Chốt Q2: dùng Node.js built-in crypto (scrypt + HMAC-SHA256) giữ 0 third-party dependency mới. Đồng ý toàn bộ giả định Q3-Q7.
- Reviewer: Admin
- Reviewed at: 2026-11-27T22:43:27+07:00
- Follow-up: /sdd-spec --feature=user-auth
