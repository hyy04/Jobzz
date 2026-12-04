# Đặc tả Yêu cầu Kỹ thuật: Ví Xu cá nhân và Rút tiền về Ngân hàng (wallet-and-withdrawal)

# Version: 1.0.0
# Status: APPROVED & LOCKED
# Feature Slug: wallet-and-withdrawal
# Depth: DETAILED
# Methodology Profile: Depth=DETAILED; Risk Posture=MEDIUM-HIGH; High-risk review route=Financial Coin Mutation, Balance Locking & Bank Payout Auditing; Unresolved-decision owner=Admin
# Architecture Profile: v1.1.0 (Fastify + PostgreSQL + Prisma + Zod + Vitest)
# Context Reference: .sdd/features/wallet-and-withdrawal/CONTEXT.md (APPROVED)

---

## 1. Ngữ cảnh & Mục tiêu (Context & Goal)

### 1.1 Mục tiêu nghiệp vụ (Business Goal)
Tính năng **Ví Xu cá nhân và Rút tiền về Ngân hàng (`wallet-and-withdrawal`)** khép kín toàn bộ vòng tuần hoàn kinh tế trên nền tảng Jobzz. Tính năng cho phép Người làm (Worker) quản lý thành quả lao động, theo dõi minh bạch số Xu tích lũy từ các nhiệm vụ đã được duyệt, và thực hiện chuyển đổi Xu thành tiền mặt gửi về tài khoản ngân hàng cá nhân một cách an toàn, thuận tiện. Đồng thời, tính năng cung cấp cho Quản trị viên (Admin) trung tâm đối soát chi trả (Payout Hub) để thực hiện chuyển khoản ngoài và xác nhận tất toán hoặc từ chối hoàn trả Xu tự động.

### 1.2 Phạm vi nghiệp vụ (Scope)
- **Nằm trong phạm vi (In-Scope):**
  1. *Truy vấn Ví & Lịch sử giao dịch:* Lấy số dư Xu khả dụng (`balance`), số Xu tạm khóa đang rút (`locked_balance`), và danh sách lịch sử biến động số dư (`WalletTransaction`).
  2. *Tạo yêu cầu rút tiền:* Worker nhập số Xu muốn rút (tối thiểu `10.000 Xu`, không vượt quá số dư khả dụng) và thông tin tài khoản ngân hàng thụ hưởng (`bank_name`, `account_number`, `account_holder_name`).
  3. *Tạm khóa số dư an toàn (Atomic Balance Lock):* Khấu trừ Xu khả dụng ngay lập tức khi tạo yêu cầu, ghi nhận giao dịch `WITHDRAWAL`, ngăn chặn gian lận chi tiêu kép (Double Spending).
  4. *Giới hạn lệnh chờ:* Ràng buộc mỗi Worker chỉ có tối đa 01 yêu cầu rút tiền ở trạng thái `PENDING_PAYOUT` đồng thời.
  5. *Quản trị viên đối soát & Phê duyệt chi trả (`PAID`):* Admin đối soát thông tin tài khoản, chuyển khoản qua ngân hàng thực tế, bấm xác nhận hoàn tất chi trả, tất toán Xu vĩnh viễn.
  6. *Quản trị viên từ chối chi trả & Hoàn Xu (`REJECTED`):* Bắt buộc Admin nhập lý do từ chối (từ 10 đến 500 ký tự). Hệ thống tự động hoàn 100% số Xu vào ví Worker và ghi nhận giao dịch `REFUND`.
  7. *Giao diện Web:* Tab "Ví & Rút tiền" trên giao diện Worker và tab "Quản lý Chi trả" trên Admin Dashboard.
- **Nằm ngoài phạm vi (Out-of-Scope):**
  1. Tự động kết nối API ngân hàng chuyển khoản tự động (Napas247 / VietQR Payment Gateway).
  2. Khấu trừ thuế thu nhập cá nhân (TNCN) tại nguồn.
  3. Rút tiền qua ví điện tử (MoMo, ZaloPay, ViettelMoney) hoặc thẻ cào điện thoại.

---

## 2. Tác nhân & Phân quyền (Actors & Roles)

| Tác nhân (Actor) | Vai trò hệ thống | Quyền hạn & Trách nhiệm |
| :--- | :--- | :--- |
| **Người làm việc (Worker)** | `WORKER` | Tra cứu số dư ví của chính mình; xem lịch sử giao dịch cá nhân; tạo yêu cầu rút tiền mới; xem danh sách yêu cầu rút tiền của mình. |
| **Quản trị viên (Admin)** | `ADMIN` | Xem danh sách tất cả yêu cầu rút tiền trên toàn hệ thống; tra cứu đối soát thông tin ngân hàng của Worker; xác nhận đã chuyển khoản (`PAID`); từ chối yêu cầu rút tiền (`REJECTED`) kèm lý do hoàn tiền. |
| **Khách vãng lai / Ẩn danh** | `ANONYMOUS` | Bị từ chối truy cập toàn bộ các endpoint Ví và Rút tiền (`401 Unauthorized` hoặc `403 Forbidden`). |

---

## 3. Yêu cầu Chức năng (Functional Requirements - EARS)

### 3.1 Nhóm 1: Truy vấn Ví & Lịch sử Giao dịch của Worker (Wallet Inquiry API)

- **`REQ-WAW-001` (Event-driven):**
  - **WHEN** Worker gửi yêu cầu `GET /api/v1/worker/wallet`, the system **SHALL** trả về thông tin ví của Worker đó bao gồm: mã ví `id`, mã worker `worker_id`, số dư khả dụng `balance`, số Xu đang chờ chi trả `locked_balance`, tổng số Xu đã rút thành công `total_withdrawn`, và danh sách 20 giao dịch biến động số dư gần nhất sắp xếp theo thời gian giảm dần (`created_at DESC`).

- **`REQ-WAW-002` (Ubiquitous):**
  - The system **SHALL** tự động khởi tạo ví mới với số dư ban đầu `balance = 0` nếu Worker lần đầu truy vấn ví và chưa từng có bản ghi ví trong hệ thống.

- **`REQ-WAW-003` (Unwanted):**
  - **IF** người gửi yêu cầu `GET /api/v1/worker/wallet` không có vai trò `WORKER`, **THEN** the system **SHALL** từ chối và trả về mã lỗi HTTP 403 `UNAUTHORIZED_WORKER`.

- **`REQ-WAW-004` (Event-driven):**
  - **WHEN** Worker gửi yêu cầu `GET /api/v1/worker/wallet/transactions` kèm tham số phân trang (`page`, `limit`), the system **SHALL** trả về toàn bộ lịch sử giao dịch ví của Worker đó kèm thông tin phân trang chuẩn.

---

### 3.2 Nhóm 2: Khởi tạo Yêu cầu Rút tiền & Tạm khóa Xu (Worker Withdrawal Request API)

- **`REQ-WAW-005` (Event-driven):**
  - **WHEN** Worker gửi yêu cầu `POST /api/v1/worker/withdrawals` kèm payload hợp lệ (`amount_coins`, `bank_name`, `account_number`, `account_holder_name`), the system **SHALL**:
    1. Kiểm tra không có yêu cầu rút tiền nào khác của Worker đang ở trạng thái `PENDING_PAYOUT`.
    2. Kiểm tra số Xu rút `amount_coins` thoả mãn: là số nguyên dương $\ge 10.000$ Xu và $\le balance$ (số dư khả dụng).
    3. Thực hiện khấu trừ số dư ví nguyên tử: `balance = balance - amount_coins`.
    4. Ghi nhận một giao dịch ví biến động số dư `WalletTransaction` với `type = 'WITHDRAWAL'`, số tiền `-amount_coins`, và số dư sau giao dịch.
    5. Tạo bản ghi `WithdrawalRequest` mới với trạng thái `PENDING_PAYOUT`, lưu thông tin ngân hàng thụ hưởng, thời gian tạo `created_at = now()`.
    6. Trả về mã HTTP 201 Created kèm dữ liệu chi tiết của yêu cầu rút tiền vừa tạo và số dư ví mới.

- **`REQ-WAW-006` (Unwanted):**
  - **IF** Worker đang có một yêu cầu rút tiền khác ở trạng thái `PENDING_PAYOUT` chưa được xử lý, **THEN** the system **SHALL** từ chối tạo mới và trả về mã lỗi HTTP 409 `PENDING_WITHDRAWAL_EXISTS`.

- **`REQ-WAW-007` (Unwanted):**
  - **IF** số Xu yêu cầu rút `amount_coins < 10000`, **THEN** the system **SHALL** từ chối và trả về mã lỗi HTTP 400 `MINIMUM_WITHDRAWAL_NOT_MET` với thông báo hạn mức rút tối thiểu là 10.000 Xu.

- **`REQ-WAW-008` (Unwanted):**
  - **IF** số Xu yêu cầu rút `amount_coins > balance` (vượt quá số dư khả dụng hiện tại), **THEN** the system **SHALL** từ chối và trả về mã lỗi HTTP 400 `INSUFFICIENT_WALLET_BALANCE`.

- **`REQ-WAW-009` (Unwanted):**
  - **IF** thông tin tài khoản ngân hàng không hợp lệ (`bank_name` rỗng, `account_number` không phải từ 6 đến 25 chữ số, hoặc `account_holder_name` rỗng/dưới 3 ký tự), **THEN** the system **SHALL** từ chối và trả về mã lỗi HTTP 400 `INVALID_BANK_ACCOUNT_INFO`.

- **`REQ-WAW-010` (Event-driven):**
  - **WHEN** Worker gửi yêu cầu `GET /api/v1/worker/withdrawals`, the system **SHALL** trả về danh sách toàn bộ các yêu cầu rút tiền của chính Worker đó, sắp xếp theo thời gian tạo giảm dần (`created_at DESC`).

---

### 3.3 Nhóm 3: Quản trị viên Phê duyệt Chi trả (Admin Confirm Payout API)

- **`REQ-WAW-011` (Event-driven):**
  - **WHEN** Admin gửi yêu cầu `GET /api/v1/admin/withdrawals` (có thể lọc theo `status`, `page`, `limit`), the system **SHALL** trả về danh sách các yêu cầu rút tiền của toàn hệ thống kèm thông tin tài khoản ngân hàng đối soát, sắp xếp theo `created_at ASC` cho các yêu cầu đang chờ duyệt (`PENDING_PAYOUT`).

- **`REQ-WAW-012` (Event-driven):**
  - **WHEN** Admin gửi yêu cầu `POST /api/v1/admin/withdrawals/:id/pay` (tùy chọn kèm `payout_ref_code`) cho một yêu cầu đang ở trạng thái `PENDING_PAYOUT`, the system **SHALL**:
    1. Chuyển trạng thái yêu cầu sang `PAID`.
    2. Ghi nhận thời điểm thanh toán `paid_at = now()`, người xử lý `processed_by = admin_id`, và mã tham chiếu chuyển khoản `payout_ref_code` (nếu có).
    3. Giữ nguyên số dư ví Worker (vì số Xu đã được khấu trừ tạm khóa từ lúc tạo yêu cầu).
    4. Trả về mã HTTP 200 OK kèm thông báo chi trả thành công và dữ liệu cập nhật.

- **`REQ-WAW-013` (Unwanted):**
  - **IF** yêu cầu rút tiền không ở trạng thái `PENDING_PAYOUT` (ví dụ: đã `PAID` hoặc đã `REJECTED`), **THEN** the system **SHALL** từ chối thao tác và trả về mã lỗi HTTP 409 `WITHDRAWAL_ALREADY_PROCESSED`.

- **`REQ-WAW-014` (Unwanted):**
  - **IF** mã yêu cầu rút tiền `:id` không tồn tại trong hệ thống, **THEN** the system **SHALL** từ chối và trả về mã lỗi HTTP 404 `WITHDRAWAL_NOT_FOUND`.

- **`REQ-WAW-015` (Unwanted):**
  - **IF** người gửi yêu cầu xác nhận chi trả không có vai trò `ADMIN`, **THEN** the system **SHALL** từ chối và trả về mã lỗi HTTP 403 `FORBIDDEN_NOT_ADMIN`.

- **`REQ-WAW-016` (Ubiquitous):**
  - The system **SHALL** bảo đảm việc cập nhật trạng thái `PAID` được thực thi nguyên tử, chống race condition khi 2 admin cùng bấm duyệt chi trả đồng thời.

---

### 3.4 Nhóm 4: Quản trị viên Từ chối Chi trả & Hoàn Xu (Admin Reject Payout API)

- **`REQ-WAW-017` (Event-driven):**
  - **WHEN** Admin gửi yêu cầu `POST /api/v1/admin/withdrawals/:id/reject` kèm `rejection_reason` hợp lệ (từ 10 đến 500 ký tự) cho một yêu cầu đang ở trạng thái `PENDING_PAYOUT`, the system **SHALL**:
    1. Chuyển trạng thái yêu cầu sang `REJECTED`.
    2. Lưu trữ nội dung `rejection_reason`, thời điểm từ chối `rejected_at = now()`, người xử lý `processed_by = admin_id`.
    3. Thực hiện hoàn Xu nguyên tử: Hoàn trả 100% số Xu `amount_coins` trở lại số dư khả dụng của Worker (`balance = balance + amount_coins`).
    4. Ghi nhận một giao dịch ví biến động số dư `WalletTransaction` với `type = 'REFUND'`, số tiền `+amount_coins`, mã tham chiếu là ID yêu cầu rút tiền, và mô tả nêu rõ hoàn tiền do yêu cầu bị từ chối.
    5. Giải phóng trạng thái khóa để Worker có thể tạo yêu cầu rút tiền mới nếu muốn.
    6. Trả về mã HTTP 200 OK kèm thông tin yêu cầu bị từ chối và số dư ví mới của Worker.

- **`REQ-WAW-018` (Unwanted):**
  - **IF** trường `rejection_reason` bị thiếu hoặc có độ dài nhỏ hơn 10 ký tự hoặc vượt quá 500 ký tự, **THEN** the system **SHALL** từ chối thao tác và trả về mã lỗi HTTP 400 `INVALID_REJECTION_REASON`.

- **`REQ-WAW-019` (Unwanted):**
  - **IF** yêu cầu rút tiền không ở trạng thái `PENDING_PAYOUT`, **THEN** the system **SHALL** từ chối và trả về mã lỗi HTTP 409 `WITHDRAWAL_ALREADY_PROCESSED`.

- **`REQ-WAW-020` (Unwanted):**
  - **IF** người gửi yêu cầu từ chối không có vai trò `ADMIN`, **THEN** the system **SHALL** từ chối và trả về mã lỗi HTTP 403 `FORBIDDEN_NOT_ADMIN`.

- **`REQ-WAW-021` (Ubiquitous):**
  - The system **SHALL** thực thi chuỗi hành vi đổi trạng thái sang `REJECTED`, hoàn Xu ví và ghi log giao dịch trong một Transaction nguyên tử duy nhất (Atomic Rollback on failure).

---

### 3.5 Nhóm 5: Giao diện Web Người làm và Quản trị viên (Web UI Requirements)

- **`REQ-WAW-022` (Ubiquitous):**
  - The system **SHALL** cung cấp tab điều hướng "💰 Ví & Rút tiền" trên thanh Navbar dành riêng cho Worker, cho phép chuyển đổi mượt mà không reload trang.

- **`REQ-WAW-023` (Ubiquitous):**
  - Phía giao diện Worker, the system **SHALL** hiển thị:
    1. Thẻ ví hiển thị số dư khả dụng định dạng phân tách hàng nghìn (ví dụ: `25.000 Xu`), số Xu đang chờ duyệt rút, và tổng tiền quy đổi VNĐ tương ứng.
    2. Biểu mẫu tạo yêu cầu rút tiền gồm: Dropdown chọn nhanh Ngân hàng phổ biến (Vietcombank, MB, Techcombank, BIDV, Agribank, VietinBank, VPBank, ACB, OCB...), ô nhập Số tài khoản, ô nhập Tên chủ thẻ (tự động chuyển thành chữ HOA), và ô nhập Số Xu muốn rút kèm nút chọn nhanh "Tất cả" (Rút toàn bộ số dư khả dụng).
    3. Kiểm tra tính hợp lệ tức thời (Realtime Client Validation) trước khi gửi form.
    4. Bảng danh sách các yêu cầu rút tiền cá nhân và bảng lịch sử giao dịch ví kèm phân loại màu sắc trực quan (màu xanh cho tiền cộng, màu đỏ/cam cho tiền trừ).

- **`REQ-WAW-024` (Ubiquitous):**
  - The system **SHALL** cung cấp tab điều hướng "💳 Quản lý Chi trả" trên thanh Navbar Admin Dashboard, hiển thị badge số lượng yêu cầu đang chờ duyệt thanh toán (`PENDING_PAYOUT`).

- **`REQ-WAW-025` (Ubiquitous):**
  - Phía giao diện Admin, the system **SHALL** hiển thị:
    1. Bảng quản trị danh sách yêu cầu rút tiền: Worker ID, Ngân hàng, Số tài khoản (có nút bấm sao chép nhanh 1-click), Tên chủ tài khoản, Số tiền VNĐ, Thời gian yêu cầu, Trạng thái (badge màu).
    2. Nút "Xác nhận đã chuyển khoản" (màu xanh lá) mở popup xác nhận đối soát STK trước khi gửi API.
    3. Nút "Từ chối" (màu đỏ) mở modal bắt buộc nhập lý do từ chối với bộ đếm ký tự (10 - 500 ký tự).

- **`REQ-WAW-026` (State-driven):**
  - **WHILE** một thao tác rút tiền, duyệt chi trả hoặc từ chối đang được xử lý qua mạng, the system **SHALL** vô hiệu hóa nút bấm tương ứng và hiển thị biểu tượng loading quay tròn để ngăn chặn người dùng nhấp chuột nhiều lần liên tiếp.

---

## 4. Yêu cầu Phi chức năng (Non-Functional Requirements - NFR)

- **`NFR-SEC-01` (Bảo mật tài chính & Zero Secret Policy):**
  - Tuyệt đối không lưu trữ, không yêu cầu mã PIN thẻ, mật khẩu ngân hàng, CVV hoặc mã OTP.
  - Áp dụng kiểm tra phân quyền nghiêm ngặt: Worker chỉ có quyền xem và tạo yêu cầu cho chính mình (`x-worker-id`), Admin có quyền xem và duyệt chi trả toàn hệ thống (`x-user-role = 'ADMIN'`).
- **`NFR-PERF-01` (Thời gian phản hồi API):**
  - Thời gian xử lý các API truy vấn ví, tạo yêu cầu rút tiền, và duyệt chi trả phải đạt $\le 200\text{ms}$ ở điều kiện tải thông thường (P95 $\le 500\text{ms}$).
- **`NFR-RELI-01` (Tính toàn vẹn & Chống Race Condition):**
  - Các thao tác thay đổi số dư ví (`credit`, `hold`, `refund`) và cập nhật trạng thái yêu cầu rút tiền bắt buộc phải chạy trong khối Mutex / DB Transaction có cơ chế khóa lạc quan (OCC) hoặc khóa hàng (Row-level lock).
  - Ngăn chặn hoàn toàn tình trạng gửi đồng thời 2 yêu cầu rút tiền làm âm số dư ví (Balance Invariance: `balance >= 0` luôn đúng).
- **`NFR-USAB-01` (Trải nghiệm người dùng):**
  - Giao diện đáp ứng mượt mà (Responsive Design) trên cả thiết bị di động (Mobile) và máy tính để bàn (Desktop).
  - Tự động định dạng số tiền có dấu chấm phân cách hàng nghìn (ví dụ: `15.000 Xu`), cung cấp nút sao chép số tài khoản 1-click giúp Admin dễ dàng dán vào App ngân hàng.

---

## 5. Mô hình Dữ liệu (Data Model)

### 5.1 Thực thể `WithdrawalRequest` (Bảng `withdrawal_requests`)

| Trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `String` (UUID) | Primary Key | Mã định danh duy nhất của yêu cầu rút tiền |
| `worker_id` | `String` (VarChar 100) | Indexed | Định danh Worker yêu cầu |
| `amount_coins` | `Int` | $\ge 10000$ | Số Xu yêu cầu rút (tương đương VNĐ) |
| `bank_name` | `String` (VarChar 100) | Not Null | Tên ngân hàng thụ hưởng |
| `account_number` | `String` (VarChar 50) | Not Null | Số tài khoản ngân hàng thụ hưởng |
| `account_holder_name` | `String` (VarChar 150)| Not Null | Tên chủ tài khoản thụ hưởng (chữ HOA) |
| `status` | `String` (VarChar 20) | Indexed | `PENDING_PAYOUT`, `PAID`, `REJECTED` |
| `rejection_reason` | `String` (Text) | Nullable | Lý do từ chối (bắt buộc khi REJECTED) |
| `payout_ref_code` | `String` (VarChar 100)| Nullable | Mã tham chiếu chuyển khoản ngân hàng |
| `processed_by` | `String` (VarChar 100)| Nullable | Admin ID thực hiện duyệt / từ chối |
| `paid_at` | `DateTime` | Nullable | Thời điểm Admin xác nhận thanh toán |
| `rejected_at` | `DateTime` | Nullable | Thời điểm Admin từ chối hoàn tiền |
| `created_at` | `DateTime` | Default `now()` | Thời điểm tạo yêu cầu |
| `updated_at` | `DateTime` | Auto update | Thời điểm cập nhật cuối cùng |

### 5.2 Mở rộng Thực thể `WorkerWallet` (Bảng `worker_wallets`)

- `id`: `String` (UUID / Primary Key)
- `worker_id`: `String` (Unique, VarChar 100)
- `balance`: `Int` (Default 0, số dư khả dụng)
- `created_at`, `updated_at`: `DateTime`

### 5.3 Mở rộng Loại Giao dịch Ví `WalletTransaction` (Bảng `wallet_transactions`)

Các loại giá trị của trường `type`:
- `TASK_REWARD`: Cộng Xu thưởng từ bài nộp nhiệm vụ được duyệt (`amount > 0`).
- `WITHDRAWAL`: Khấu trừ Xu khi tạo yêu cầu rút tiền (`amount < 0`).
- `REFUND`: Hoàn Xu trở lại số dư khả dụng khi yêu cầu rút tiền bị từ chối (`amount > 0`).

---

## 6. Xử lý Lỗi & Ma trận Lỗi RFC 7807 (Error Matrix RFC 7807)

| Mã lỗi (Error Code) | HTTP Status | Điều kiện kích hoạt (Trigger Condition) | Thông điệp người dùng (Message) |
| :--- | :---: | :--- | :--- |
| `INSUFFICIENT_WALLET_BALANCE` | 400 | Worker yêu cầu rút số Xu lớn hơn số dư khả dụng hiện có | Số dư Xu khả dụng không đủ để thực hiện yêu cầu rút tiền này. |
| `MINIMUM_WITHDRAWAL_NOT_MET` | 400 | Số Xu yêu cầu rút nhỏ hơn hạn mức tối thiểu 10.000 Xu | Hạn mức rút tiền tối thiểu là 10.000 Xu (tương đương 10.000 VNĐ). |
| `INVALID_BANK_ACCOUNT_INFO` | 400 | Tên ngân hàng, số tài khoản hoặc tên chủ tài khoản không đúng định dạng | Thông tin tài khoản ngân hàng không hợp lệ. Vui lòng kiểm tra lại. |
| `INVALID_REJECTION_REASON` | 400 | Lý do từ chối rỗng hoặc độ dài ngoài khoảng 10 - 500 ký tự | Lý do từ chối yêu cầu rút tiền phải có độ dài từ 10 đến 500 ký tự. |
| `PENDING_WITHDRAWAL_EXISTS` | 409 | Worker đã có một lệnh rút tiền đang ở trạng thái `PENDING_PAYOUT` | Bạn đang có một yêu cầu rút tiền đang chờ xử lý. Vui lòng đợi hoàn tất trước khi tạo lệnh mới. |
| `WITHDRAWAL_ALREADY_PROCESSED` | 409 | Admin cố tình xác nhận thanh toán hoặc từ chối một yêu cầu đã `PAID` hoặc `REJECTED` | Yêu cầu rút tiền này đã được xử lý trước đó, không thể thao tác lại. |
| `WITHDRAWAL_NOT_FOUND` | 404 | Mã yêu cầu rút tiền không tồn tại trong hệ thống | Không tìm thấy thông tin yêu cầu rút tiền yêu cầu. |
| `UNAUTHORIZED_WORKER` | 403 | Người dùng không phải vai trò `WORKER` gọi API ví worker | Chỉ tài khoản Người làm (WORKER) mới có quyền thực hiện thao tác ví này. |
| `FORBIDDEN_NOT_ADMIN` | 403 | Người dùng không phải vai trò `ADMIN` gọi API quản trị chi trả | Bạn không có quyền truy cập chức năng quản trị chi trả rút tiền. |

---

## 7. Tiêu chí Chấp nhận BDD (Acceptance Criteria)

### Kịch bản 1: Worker tạo yêu cầu rút tiền thành công
```gherkin
Given Worker "worker-01" có số dư ví khả dụng là 50.000 Xu
And Worker không có yêu cầu rút tiền nào đang ở trạng thái PENDING_PAYOUT
When Worker gửi yêu cầu rút 20.000 Xu về ngân hàng "Vietcombank", STK "0123456789", Tên "NGUYEN VAN A"
Then Hệ thống phản hồi mã HTTP 201 Created
And Số dư ví khả dụng của Worker giảm xuống còn 30.000 Xu
And Một giao dịch ví loại "WITHDRAWAL" được ghi nhận với số tiền -20.000 Xu
And Một yêu cầu rút tiền mới được tạo với trạng thái "PENDING_PAYOUT"
```

### Kịch bản 2: Worker bị từ chối khi rút vượt quá số dư ví
```gherkin
Given Worker "worker-02" có số dư ví khả dụng là 5.000 Xu
When Worker gửi yêu cầu rút 10.000 Xu về tài khoản ngân hàng
Then Hệ thống phản hồi mã HTTP 400 Bad Request
And Mã lỗi trả về là "INSUFFICIENT_WALLET_BALANCE"
And Số dư ví của Worker không bị thay đổi (vẫn là 5.000 Xu)
```

### Kịch bản 3: Worker bị chặn tạo 2 lệnh rút tiền đồng thời
```gherkin
Given Worker "worker-03" đã có 01 yêu cầu rút tiền đang ở trạng thái "PENDING_PAYOUT"
When Worker cố tình gửi thêm một yêu cầu rút tiền mới
Then Hệ thống phản hồi mã HTTP 409 Conflict
And Mã lỗi trả về là "PENDING_WITHDRAWAL_EXISTS"
```

### Kịch bản 4: Admin xác nhận đã chuyển khoản ngân hàng thành công (PAID)
```gherkin
Given Yêu cầu rút tiền "req-01" của "worker-01" đang ở trạng thái "PENDING_PAYOUT" với số tiền 20.000 Xu
When Admin "admin-01" nhấn nút "Xác nhận đã chuyển khoản" kèm mã tham chiếu "VCB-889922"
Then Hệ thống cập nhật trạng thái của "req-01" sang "PAID"
And Ghi nhận thời gian paid_at và người duyệt là "admin-01"
And Số dư ví khả dụng của Worker không đổi (vì đã được trừ lúc tạo lệnh)
And Yêu cầu chuyển sang trạng thái kết thúc vĩnh viễn
```

### Kịch bản 5: Admin từ chối rút tiền và hệ thống hoàn Xu tự động (REJECTED)
```gherkin
Given Yêu cầu rút tiền "req-02" của "worker-04" đang ở trạng thái "PENDING_PAYOUT" với số tiền 15.000 Xu
When Admin "admin-01" nhấn "Từ chối" kèm lý do "Số tài khoản không tồn tại tại ngân hàng thụ hưởng"
Then Hệ thống cập nhật trạng thái của "req-02" sang "REJECTED"
And Ghi nhận nội dung rejection_reason hợp lệ
And Hệ thống tự động hoàn trả +15.000 Xu vào số dư ví khả dụng của "worker-04"
And Một giao dịch ví loại "REFUND" được tạo với số tiền +15.000 Xu
And Worker "worker-04" được giải phóng để có thể tạo yêu cầu rút tiền mới
```

---

## 8. Adversarial Quality Pass (Đánh giá Rủi ro & Tấn công Thử nghiệm)

### 8.1 Pre-mortem Analysis (Giả định Thất bại & Giải pháp Chặn trước)
1. **Rủi ro Race Condition / Double Withdrawal:** Worker mở 2 tab trình duyệt hoặc dùng script gửi đồng thời 2 request rút tiền cùng lúc khi số dư chỉ đủ cho 1 lần.
   - *Biện pháp chặn:* Khóa Mutex theo `worker_id` và kiểm tra số dư ngay trong transaction nguyên tử. Lệnh thứ hai chắc chắn thất bại với `PENDING_WITHDRAWAL_EXISTS` hoặc `INSUFFICIENT_WALLET_BALANCE`.
2. **Rủi ro Chuyển khoản trùng lặp:** 2 Admin cùng mở trang quản trị và cùng bấm "Xác nhận chuyển khoản" cho một yêu cầu rút tiền.
   - *Biện pháp chặn:* Kiểm tra trạng thái nghiêm ngặt trước khi cập nhật (`WHERE status = 'PENDING_PAYOUT'`). Request đến sau sẽ nhận lỗi HTTP 409 `WITHDRAWAL_ALREADY_PROCESSED`.
3. **Rủi ro Thất thoát Xu khi Từ chối lỗi:** Admin từ chối nhưng lỗi DB khiến trạng thái đổi sang `REJECTED` mà Xu không được hoàn trả vào ví.
   - *Biện pháp chặn:* Bọc thao tác đổi trạng thái sang `REJECTED` và thao tác cộng hoàn Xu `refundAtomic` vào cùng một Database Transaction duy nhất. Nếu hoàn Xu lỗi, toàn bộ transaction tự động rollback.

### 8.2 Invariants (Bất biến Tài chính)
$$\forall \text{ worker}, \quad \text{balance} \ge 0$$
$$\text{balance\_available} + \sum \text{amount}(\text{PENDING\_PAYOUT}) = \sum \text{TASK\_REWARD} + \sum \text{REFUND} - \sum \text{PAID}$$

---

## 9. Feature Lock

- **Locked Scope:**
  - Nghiệp vụ Ví Xu cá nhân: Xem số dư, danh sách giao dịch biến động số dư.
  - Nghiệp vụ Rút tiền: Tạo yêu cầu rút tiền tối thiểu 10.000 Xu, tạm khóa số dư ví.
  - Nghiệp vụ Quản trị Chi trả: Admin xem danh sách đối soát, xác nhận `PAID` hoặc từ chối `REJECTED` kèm lý do hoàn Xu 100%.
  - Giao diện Web Client cho Worker và Admin.
- **Deferred Work:**
  - Tự động gọi API ngân hàng chuyển khoản tự động (VietQR / Napas247 Gateway).
  - Tự động khấu trừ thuế TNCN.
- **Change Path:**
  - Mọi thay đổi phạm vi sau khi khóa phải dùng `/sdd-update --feature=wallet-and-withdrawal --artifact=spec --bump=<patch|minor|major>`.
- **Lock Boundary:**
  - Giới hạn trong phạm vi feature `wallet-and-withdrawal`, không ảnh hưởng các feature khác đã hoàn thành.

---

## 10. AI Agent Recommendation

- **Trạng thái:** `PENDING HUMAN REVIEW`
- **Đề xuất:** Phê duyệt tài liệu Đặc tả Kỹ thuật `SPEC.md` v1.0.0 cho tính năng Ví Xu và Rút tiền về Ngân hàng (`wallet-and-withdrawal`). Tài liệu đã tuân thủ 100% cú pháp EARS, ma trận lỗi RFC 7807, kịch bản BDD và cơ chế bất biến an toàn tài chính.
- **Hành động tiếp theo sau khi Human phê duyệt:** Tiến hành chuyển sang Pha 2 SDD: Lập Kế hoạch Kiến trúc & Luồng dữ liệu Clean Architecture (`/sdd-plan --feature=wallet-and-withdrawal`).

---

## 11. Human Final Review

- **Trạng thái:** `APPROVED`
- **Quyết định (Decision):** Duyệt SPEC.md wallet-and-withdrawal v1.0.0
- **Người duyệt (Reviewer):** Admin
- **Thời điểm duyệt (Reviewed at):** 2026-11-24T14:47:48+07:00
- **Hành động tiếp theo (Follow-up):** /sdd-plan --feature=wallet-and-withdrawal

