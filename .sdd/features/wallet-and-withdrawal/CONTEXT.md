# Ngữ cảnh tính năng: Ví Xu cá nhân và Rút tiền về Ngân hàng (wallet-and-withdrawal)

# Version: 1.0.0
# Status: APPROVED
# Feature Slug: wallet-and-withdrawal
# Owner: Finance & Worker Experience Team (@architecture-team)
# Mô hình: Người làm (Worker) quản lý số dư Xu cá nhân, theo dõi lịch sử giao dịch và gửi Yêu cầu rút tiền về Ngân hàng (Withdrawal Request). Quản trị viên (Admin) đối soát tài khoản và phê duyệt chi trả chuyển khoản (PAID) hoặc từ chối hoàn Xu (REJECTED).

---

## 1. Intent Packet

- **WHAT:** Cung cấp hệ thống quản lý Tài chính vi mô (Micro-Finance) toàn diện trên nền tảng Jobzz gồm 4 trụ cột nghiệp vụ:
  1. **Ví Xu cá nhân của Người làm (Worker Personal Wallet):**
     - Tra cứu số dư Xu khả dụng (`balance_coins`), số Xu đang chờ chi trả (`locked_coins`/`pending_coins`), và tổng số Xu đã rút thành công tích lũy (`total_withdrawn_coins`).
     - Lịch sử biến động số dư chi tiết (`WalletTransaction`): Ghi nhận rõ ràng loại giao dịch (`TASK_REWARD` - cộng thưởng nhiệm vụ, `WITHDRAWAL_HOLD` - tạm khóa rút tiền, `WITHDRAWAL_PAID` - đã thanh toán thành công, `WITHDRAWAL_REFUND` - hoàn trả do từ chối), số Xu biến động, số dư sau giao dịch (`balance_after`), mã tham chiếu (`reference_id`), và thời điểm giao dịch.
  2. **Yêu cầu Rút tiền về Ngân hàng (Worker Withdrawal Request Flow):**
     - Cho phép Worker gửi yêu cầu đổi Xu lấy tiền mặt chuyển khoản về tài khoản ngân hàng nội địa Việt Nam.
     - Kiểm tra hạn mức rút tiền: Số Xu rút phải là số nguyên dương, tối thiểu bằng hạn mức quy định (`min_withdrawal_coins = 10.000 Xu`), và không vượt quá số dư Xu khả dụng hiện tại.
     - Khai báo thông tin thụ hưởng chính xác: Tên ngân hàng (`bank_name`), Số tài khoản ngân hàng (`account_number`), Tên chủ tài khoản (`account_holder_name` - viết hoa không dấu hoặc có dấu hợp lệ).
     - **Cơ chế Tạm khóa Xu an toàn (Balance Lock / Hold):** Ngay khi tạo yêu cầu rút tiền thành công, trạng thái yêu cầu là `PENDING_PAYOUT`, số Xu tương ứng được tạm khóa/khấu trừ khỏi số dư khả dụng (`balance = balance - amount`) để ngăn chặn việc Worker dùng cùng một số Xu để gửi nhiều yêu cầu rút tiền trùng lặp (Double Spending).
     - Ràng buộc giới hạn: Mỗi Worker chỉ được phép có tối đa 01 yêu cầu rút tiền ở trạng thái `PENDING_PAYOUT` tại một thời điểm để đảm bảo tính an toàn dòng tiền và tránh spam lệnh rút.
  3. **Cổng Quản lý Chi trả cho Quản trị viên (Admin Payout Hub):**
     - Cung cấp danh sách tổng hợp toàn bộ các yêu cầu rút tiền trên hệ thống với bộ lọc theo trạng thái (`PENDING_PAYOUT`, `PAID`, `REJECTED`), tìm kiếm theo `worker_id`, `account_number` hoặc mã yêu cầu.
     - Xem chi tiết thông tin đối soát: Họ tên thụ hưởng, ngân hàng, số tài khoản, số Xu quy đổi (1 Xu = 1 VNĐ), thời gian yêu cầu.
     - **Hành động 1 - Xác nhận đã chuyển khoản (`Xác nhận thanh toán / PAID`):** Admin sau khi thực hiện chuyển khoản ngân hàng thành công sẽ nhấn nút xác nhận, ghi nhận `paid_at = now()`, `processed_by = admin_id`, mã tham chiếu giao dịch ngân hàng (`payout_ref_code` tùy chọn). Số Xu tạm khóa chính thức được tất toán vĩnh viễn.
     - **Hành động 2 - Từ chối yêu cầu rút tiền (`Từ chối / REJECTED`):** Admin từ chối nếu thông tin tài khoản sai, tên chủ thẻ không khớp hoặc có dấu hiệu bất thường. Bắt buộc nhập lý do từ chối (`rejection_reason` từ 10 đến 500 ký tự). Hệ thống tự động kích hoạt giao dịch hoàn Xu (`WITHDRAWAL_REFUND`), cộng trả 100% số Xu đã tạm khóa trở lại số dư khả dụng của Worker.
  4. **Giao diện Web tương tác (Frontend Web Experience):**
     - **Worker Interface:** Bổ sung tab "💰 Ví & Rút tiền" trên thanh điều hướng. Hiển thị thẻ Thống kê số dư (Thẻ ATM mockup hiện đại), form nhập yêu cầu rút tiền với kiểm tra validation thời gian thực, bảng lịch sử giao dịch và danh sách các yêu cầu rút tiền cá nhân.
     - **Admin Interface:** Bổ sung tab "💳 Quản lý Chi trả" trên Admin Dashboard. Bảng duyệt lệnh rút tiền trực quan, nút "Xác nhận chuyển khoản" (xanh lá) có popup xác nhận thông tin STK, nút "Từ chối" (đỏ) mở modal nhập lý do hoàn tiền.

- **WHY:**
  1. *Khép kín vòng đời giá trị (Value Realization):* Xu tích lũy từ việc làm nhiệm vụ chỉ thực sự có ý nghĩa khi Worker có thể quy đổi thành tiền mặt chuyển về tài khoản ngân hàng của họ.
  2. *Bảo vệ an toàn quỹ tiền và chống gian lận:* Khóa số dư ngay khi đặt lệnh rút tiền loại bỏ rủi ro gian lận chi tiêu đúp (Double Spending) hoặc rút vượt số dư cho phép.
  3. *Tự động hóa đối soát & Giảm tải vận hành:* Quản trị viên có bảng điều khiển tập trung để sao kê, đối chiếu và xác nhận chuyển khoản ngân hàng một cách chuẩn xác, hạn chế sai sót số tài khoản.
  4. *Trải nghiệm minh bạch, giữ chân người dùng:* Worker theo dõi được từng bước biến động của dòng tiền: từ lúc làm xong nhiệm vụ nhận Xu, đặt lệnh rút, đến khi tiền về tài khoản ngân hàng.

- **Definition of Done (DoD):**
  1. **Domain & Data Model:**
     - Thiết kế thực thể `WithdrawalRequest` với trạng thái rõ ràng (`PENDING_PAYOUT`, `PAID`, `REJECTED`), lưu trữ ngân hàng, số tài khoản, chủ tài khoản, số xu, lý do từ chối.
     - Mở rộng thực thể `WorkerWallet` hỗ trợ các nghiệp vụ: `holdForWithdrawal(amount)`, `releaseRefund(amount)`, `confirmPaid(amount)`.
     - Cập nhật Value Objects (`BankInfo`, `WithdrawalAmount`) và Domain Errors RFC 7807 (`INSUFFICIENT_WALLET_BALANCE`, `MINIMUM_WITHDRAWAL_NOT_MET`, `PENDING_WITHDRAWAL_EXISTS`, `INVALID_BANK_ACCOUNT`, `WITHDRAWAL_ALREADY_PROCESSED`).
  2. **Application Ports & Use Cases:**
     - `GetWorkerWalletUseCase`: Lấy số dư ví và lịch sử giao dịch của Worker.
     - `CreateWithdrawalRequestUseCase`: Kiểm tra số dư, tạm khóa Xu và tạo yêu cầu rút tiền.
     - `ListWithdrawalRequestsUseCase`: Admin truy vấn danh sách yêu cầu rút tiền có phân trang, lọc theo trạng thái.
     - `ProcessWithdrawalPayoutUseCase`: Admin xác nhận đã chuyển khoản (`PAID`), tất toán số Xu.
     - `RejectWithdrawalPayoutUseCase`: Admin từ chối chi trả (`REJECTED`), hoàn trả số Xu vào ví Worker.
  3. **Interface HTTP & Endpoints:**
     - `GET /api/v1/worker/wallet`: Xem số dư ví và lịch sử giao dịch của Worker đang đăng nhập.
     - `POST /api/v1/worker/withdrawals`: Tạo yêu cầu rút tiền mới (`amount_coins`, `bank_name`, `account_number`, `account_holder_name`).
     - `GET /api/v1/worker/withdrawals`: Xem danh sách các yêu cầu rút tiền của chính Worker.
     - `GET /api/v1/admin/withdrawals`: Admin xem danh sách tất cả yêu cầu rút tiền.
     - `POST /api/v1/admin/withdrawals/:id/pay`: Admin xác nhận đã chuyển khoản thành công.
     - `POST /api/v1/admin/withdrawals/:id/reject`: Admin từ chối rút tiền kèm lý do hoàn tiền.
  4. **Giao diện Web:**
     - Tab "Ví & Rút tiền" phía Worker: Giao diện thẻ ví sang trọng, form rút tiền trực quan, bảng lịch sử giao dịch.
     - Tab "Quản lý Chi trả" phía Admin: Bảng quản trị lệnh chi trả, modal xác nhận thanh toán, modal từ chối hoàn tiền.
  5. **Kiểm thử tự động:**
     - 100% tests PASS (Unit tests domain/usecase, Concurrency rút tiền đồng thời, API integration tests, E2E UI tests).
     - Đảm bảo Clean Architecture, zero secret, typecheck 0 lỗi.

- **Boundaries (Phạm vi bao gồm):**
  - Quản lý số dư Xu và nhật ký giao dịch ví Worker.
  - Tạo yêu cầu rút tiền, tạm khóa số dư ví.
  - Quản trị viên đối soát thủ công và duyệt lệnh chi trả (Chuyển khoản ngoài rồi bấm xác nhận `PAID`).
  - Từ chối lệnh chi trả và tự động hoàn Xu vào ví Worker.
  - Giao diện web cho Worker và Admin.

- **Exclusions (Phạm vi loại trừ / Tính năng sau):**
  - Tự động gọi API ngân hàng chuyển khoản tự động (VietQR / Napas247 Payment Gateway Auto-Disbursement). Sẽ phát triển ở giai đoạn tích hợp cổng thanh toán ngân hàng tự động.
  - Thuế thu nhập cá nhân (TNCN) khấu trừ tự động tại nguồn.
  - Rút tiền qua ví điện tử (MoMo, ZaloPay, ViettelMoney) hoặc thẻ cào điện thoại (hiện tại tập trung ngân hàng nội địa).

- **Decision owner:** Architecture Team & Product Owner (@architecture-team).

---

## 2. Bối cảnh Nghiệp vụ & Vấn đề Cần giải quyết (Business Problem & User Pain)

### 2.1 Khó khăn thực tế của Worker (Worker Pains)
1. **Không biết số Xu của mình có giá trị gì:** Worker hoàn thành nhiều nhiệm vụ, nhìn thấy Xu trong tài khoản nhưng không có nút bấm để rút thành tiền thật, gây tâm lý e ngại nền tảng lừa đảo hoặc "tiền ảo không rút được".
2. **Không có lịch sử biến động số dư rõ ràng:** Worker không kiểm tra được số Xu mình nhận được từ nhiệm vụ nào, đã tiêu vào đâu hay đã từng đặt lệnh rút nào, thiếu tính minh bạch tài chính.
3. **Lo sợ bị mất Xu khi rút tiền:** Worker lo lắng nếu gửi yêu cầu rút tiền bị lỗi hoặc bị từ chối thì số Xu của mình có bị biến mất vĩnh viễn không.

### 2.2 Khó khăn của Quản trị viên (Admin Pains)
1. **Chuyển khoản thủ công dễ nhầm lẫn số tài khoản:** Nếu Worker gửi thông tin ngân hàng qua tin nhắn/email rời rạc, Admin rất dễ chuyển khoản nhầm số tài khoản hoặc sai tên người nhận.
2. **Nguy cơ Worker gian lận rút tiền vượt số dư:** Nếu không có cơ chế tạm khóa Xu (Balance Lock) ngay lập tức, Worker có thể vừa đặt lệnh rút tiền vừa tiếp tục thao tác tiêu Xu hoặc đặt nhiều lệnh rút cùng lúc dẫn đến thất thoát ngân sách.
3. **Khó xử lý hoàn tiền khi thông tin sai:** Khi chuyển khoản ngân hàng báo lỗi "Số tài khoản không tồn tại" hoặc "Tên chủ tài khoản không khớp", Admin phải mất nhiều thao tác thủ công để tính toán và cộng bù lại Xu cho Worker.

### 2.3 Giải pháp Nghiệp vụ của Nền tảng (Platform Solution)
1. **Quy chuẩn tỷ lệ quy đổi minh bạch:** $1 \text{ Xu} = 1 \text{ VNĐ}$, giúp Worker dễ dàng tính toán số tiền thực nhận.
2. **Quy trình State Machine chặt chẽ:**
   $$\text{PENDING\_PAYOUT} \xrightarrow{\text{Admin Pay}} \text{PAID (Tất toán vĩnh viễn)}$$
   $$\text{PENDING\_PAYOUT} \xrightarrow{\text{Admin Reject}} \text{REJECTED (Hoàn Xu vào ví 100\%)}$$
3. **Bảo toàn Số dư Ví (Balance Invariance):**
   $$\text{balance\_available} + \text{balance\_locked} = \text{total\_earned} - \text{total\_withdrawn\_paid}$$

---

## 3. Thuật ngữ Miền & Mô hình Trạng thái (Domain Glossary & State Transitions)

### 3.1 Thuật ngữ Miền (Domain Glossary)
- **WorkerWallet (Ví Người làm):** Thực thể lưu trữ tài khoản tài chính của Worker trên hệ thống Jobzz, gắn liền với `worker_id`.
- **Available Balance (Số dư khả dụng):** Số Xu mà Worker có thể sử dụng ngay để đặt lệnh rút tiền mới.
- **WithdrawalRequest (Yêu cầu rút tiền):** Thực thể đại diện cho một lệnh xin đổi Xu lấy tiền mặt chuyển khoản ngân hàng do Worker khởi tạo.
- **BankInfo (Thông tin ngân hàng):** Value Object chứa bộ ba thông tin thụ hưởng: Tên ngân hàng (`bank_name`), Số tài khoản (`account_number`), Tên chủ tài khoản (`account_holder_name`).
- **Payout (Chi trả):** Hành động chuyển tiền mặt từ tài khoản ngân hàng của nền tảng đến tài khoản ngân hàng thụ hưởng của Worker.
- **Refund (Hoàn Xu):** Hành động hoàn trả lại số Xu đã tạm khóa vào số dư khả dụng của Worker khi yêu cầu rút tiền bị từ chối.

### 3.2 Vòng đời Trạng thái Yêu cầu Rút tiền (Withdrawal Lifecycle State Machine)

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYOUT : Worker gửi yêu cầu rút tiền\n(Khấu trừ Xu khả dụng, ghi Hold)
    
    PENDING_PAYOUT --> PAID : Admin bấm 'Xác nhận đã chuyển khoản'\n(Ghi nhận mã giao dịch, tất toán Xu)
    PENDING_PAYOUT --> REJECTED : Admin bấm 'Từ chối rút tiền'\n(Bắt buộc nhập lý do, Hoàn Xu 100%)
    
    PAID --> [*] : Trạng thái kết thúc (Terminal State)\nBất biến, không thể sửa đổi
    REJECTED --> [*] : Trạng thái kết thúc (Terminal State)\nBất biến, slot yêu cầu được giải phóng
```

---

## 4. Quy tắc Nghiệp vụ Cốt lõi (Core Business Rules)

- **RULE-WAL-001 (Tỷ giá quy đổi cố định):** $1 \text{ Xu} = 1 \text{ VNĐ}$. Hệ thống không thu phí rút tiền ở giai đoạn này (Phí rút = 0 VNĐ).
- **RULE-WAL-002 (Hạn mức rút tiền tối thiểu):** Mỗi lần rút tiền, Worker phải rút tối thiểu **`10.000 Xu`** ($10.000$ VNĐ). Không chấp nhận số Xu lẻ thập phân (bắt buộc số nguyên dương).
- **RULE-WAL-003 (Kiểm tra số dư khả dụng):** Số Xu yêu cầu rút (`amount`) phải nhỏ hơn hoặc bằng số dư khả dụng (`balance`) tại thời điểm tạo yêu cầu. Nếu `amount > balance`, từ chối ngay với lỗi `INSUFFICIENT_WALLET_BALANCE`.
- **RULE-WAL-004 (Tạm khóa số dư nguyên tử):** Ngay khi tạo yêu cầu rút tiền, số dư khả dụng của Worker bị giảm ngay một lượng bằng `amount`, và tạo một giao dịch ví kiểu `WITHDRAWAL` với số âm `-amount`.
- **RULE-WAL-005 (Chống spam yêu cầu rút tiền):** Mỗi Worker chỉ được phép có **tối đa 01 yêu cầu rút tiền ở trạng thái `PENDING_PAYOUT`** chưa được xử lý. Nếu cố tạo thêm yêu cầu khi đang có lệnh chờ duyệt, hệ thống từ chối với lỗi `PENDING_WITHDRAWAL_EXISTS`.
- **RULE-WAL-006 (Xác thực thông tin tài khoản ngân hàng):**
  - `bank_name`: Tên ngân hàng không được để trống (tối thiểu 2 ký tự, ví dụ: "Vietcombank", "MBBank", "Techcombank", "BIDV", ...).
  - `account_number`: Số tài khoản chỉ gồm chữ số (từ 6 đến 25 chữ số), không chứa khoảng trắng hoặc ký tự đặc biệt.
  - `account_holder_name`: Tên chủ tài khoản không được để trống, từ 3 đến 100 ký tự (chuẩn hóa viết hoa).
- **RULE-WAL-007 (Xác nhận chi trả PAID):** Khi Admin nhấn xác nhận thanh toán, yêu cầu chuyển sang `PAID`, lưu lại `paid_at = now()`, `processed_by = admin_id`. Giao dịch này không thay đổi số dư vì Xu đã được khấu trừ từ lúc tạo lệnh.
- **RULE-WAL-008 (Từ chối chi trả & Hoàn Xu REJECTED):** Khi Admin từ chối, yêu cầu chuyển sang `REJECTED`, bắt buộc có `rejection_reason` (10 - 500 ký tự). Hệ thống tự động cộng hoàn lại 100% số Xu (`+amount`) vào ví Worker và ghi nhận giao dịch ví với kiểu `REFUND`.
- **RULE-WAL-009 (Tính bất biến của trạng thái kết thúc):** Các yêu cầu đã ở trạng thái `PAID` hoặc `REJECTED` là bất biến (Immutable), không thể tiếp tục thanh toán, từ chối hay chỉnh sửa thông tin.

---

## 5. Stakeholders & Vai trò

| Stakeholder | Vai trò & Trách nhiệm trong tính năng |
| :--- | :--- |
| **Worker (Người làm việc)** | Theo dõi số dư Xu tích lũy, nhập thông tin ngân hàng và gửi yêu cầu rút tiền; theo dõi trạng thái lệnh rút và lịch sử giao dịch. |
| **Admin (Quản trị viên / Thủ quỹ)** | Xem danh sách các yêu cầu rút tiền, thực hiện chuyển khoản ngoài qua ngân hàng (Banking App), bấm xác nhận `PAID` hoặc từ chối `REJECTED` kèm lý do. |
| **System Engine (Hệ thống)** | Kiểm soát số dư, đảm bảo tính nguyên tử của giao dịch ví (Atomic Transaction), chống gian lận rút kép, tự động hoàn Xu khi bị từ chối. |

---

## 6. Ràng buộc Nghiệp vụ & Quyết định Giả định (Constraints & Assumptions)

### 6.1 Ràng buộc (Constraints)
- **C-01 (Công nghệ):** Kế thừa kiến trúc Clean Architecture, TypeScript, Fastify, Prisma ORM và Zod đã được phê duyệt trong [architecture-profile.md](../../architecture-profile.md).
- **C-02 (Bảo mật tài chính):** Zero Secret Policy — Tuyệt đối không lưu mã PIN ngân hàng, mật khẩu internet banking hoặc OTP. Chỉ lưu thông tin số tài khoản công khai để phục vụ chuyển khoản.
- **C-03 (Toàn vẹn dữ liệu):** Mọi thao tác trừ Xu, hoàn Xu và đổi trạng thái lệnh rút tiền phải thực hiện trong một Transaction nguyên tử (Atomic Lock) chống Race Condition.

### 6.2 Bảng Quyết định Giả định Nghiệp vụ (Assumptions & Question Dispositions)

| # | Câu hỏi / Nghiệp vụ giả định | Phương án đề xuất | Trạng thái (Disposition) | Tác động nếu thay đổi |
| :--- | :--- | :--- | :--- | :--- |
| **Q1** | Hạn mức rút tiền tối thiểu là bao nhiêu? | Cố định `min_withdrawal_coins = 10.000 Xu` (tương đương 10.000 VNĐ) để tránh tạo quá nhiều giao dịch vi mô gây tải cho Admin thủ quỹ. | **APPROVED ASSUMPTION** | Có thể cấu hình thành biến động trong config nếu cần. |
| **Q2** | Tỷ giá quy đổi Xu sang tiền mặt VNĐ? | Tỷ lệ $1:1$ ($1 \text{ Xu} = 1 \text{ VNĐ}$), miễn phí giao dịch rút tiền cho Worker. | **APPROVED ASSUMPTION** | Nếu sau này thu phí rút tiền (ví dụ 1.000đ/lệnh) sẽ cần cập nhật thêm logic trừ phí. |
| **Q3** | Mỗi worker được tạo bao nhiêu lệnh rút đang chờ? | Tối đa **01 lệnh rút** ở trạng thái `PENDING_PAYOUT`. Phải đợi lệnh hiện tại được duyệt hoặc từ chối mới được tạo tiếp. | **APPROVED ASSUMPTION** | Giúp quản trị viên dễ kiểm soát, tránh worker tạo hàng loạt lệnh rút nhỏ lẻ liên tục. |
| **Q4** | Cơ chế chuyển khoản ngân hàng là tự động hay thủ công? | Giai đoạn này là **Thủ công có đối soát (Manual Payout with Verification)**: Admin thực hiện chuyển khoản ngoài trên App ngân hàng, sau đó vào hệ thống bấm nút "Xác nhận đã chuyển khoản". | **APPROVED ASSUMPTION** | Bước đệm vững chắc trước khi tích hợp API tự động (VietQR/Napas247) ở các bản cập nhật sau. |
| **Q5** | Lý do từ chối có bắt buộc không? | **Bắt buộc** tối thiểu 10 ký tự và tối đa 500 ký tự (tương tự như quy chuẩn từ chối bài nộp `review-task-submission`). | **APPROVED ASSUMPTION** | Đảm bảo tính minh bạch, Worker biết lý do để cập nhật lại thông tin ngân hàng đúng. |

---

## 7. Methodology Profile

- **Recommended Depth:** `DETAILED`
- **Rationale:** Tính năng liên quan trực tiếp đến dòng tiền, số dư tài khoản và thông tin tài khoản ngân hàng của người dùng. Cần đặc tả chi tiết các ràng buộc số liệu, trạng thái nguyên tử, ma trận lỗi RFC 7807 và kiểm thử tải đồng thời (Concurrency Testing) để chống thất thoát quỹ tiền.
- **Risk Posture:** `MEDIUM-HIGH` (Rủi ro tài chính vi mô, rủi ro Race Condition / Double Spending nếu không khóa số dư đúng cách).
- **Review Route:** Bắt buộc Human Reviewer (Admin/Tech Lead) phê duyệt `CONTEXT.md` trước khi bước vào lập đặc tả chi tiết `SPEC.md`.

---

## 8. Describe-Back Record (Bản ghi đối chiếu hiểu bài)

- **Agent diễn giải lại mục tiêu cốt lõi (WHAT & WHY):**
  - Tính năng `wallet-and-withdrawal` giải quyết bài toán cốt tử của nền tảng: Giúp Worker nhìn thấy số dư tích lũy từ các nhiệm vụ đã làm, và thực hiện đổi Xu rút tiền thật về tài khoản ngân hàng của mình một cách thuận tiện, an toàn.
  - Phía Admin được trang bị trung tâm chi trả (Payout Hub) để kiểm tra số tài khoản, tên chủ thẻ, đối soát số tiền cần thanh toán và thao tác 1-Click xác nhận chuyển khoản hoặc từ chối kèm lý do hoàn Xu tự động.
- **Kiểm tra tính nhất quán với Kiến trúc:**
  - Tận dụng các entity đã tạo từ feature trước: `WorkerWallet`, `WalletTransaction`.
  - Mở rộng thêm thực thể mới `WithdrawalRequest` và cổng nghiệp vụ tương ứng theo đúng mô hình Clean Architecture (Domain -> Usecase -> Interface -> Infra).
  - Hoàn toàn độc lập với các thư viện bên ngoài, logic nghiệp vụ ví tiền nằm trọn vẹn trong tầng Domain Entity.

---

## 9. AI Agent Recommendation

- **Trạng thái:** `PENDING HUMAN REVIEW`
- **Đề xuất:** Phê duyệt ngữ cảnh nghiệp vụ `CONTEXT.md` v1.0.0 cho tính năng Ví Xu cá nhân và Rút tiền về Ngân hàng (`wallet-and-withdrawal`). Toàn bộ phạm vi, quy tắc nghiệp vụ, cơ chế tạm khóa Xu an toàn và quy trình đối soát Admin đã được thiết kế đầy đủ, bảo đảm tính toàn vẹn và chống chi tiêu đúp.
- **Hành động tiếp theo sau khi Human phê duyệt:** Tiến hành chuyển sang Pha 1 SDD: Lập đặc tả yêu cầu chi tiết EARS và Ma trận lỗi RFC 7807 (`/sdd-spec --feature=wallet-and-withdrawal`).

---

## 10. Human Final Review

- **Trạng thái:** `APPROVED`
- **Quyết định (Decision):** Duyệt CONTEXT.md wallet-and-withdrawal v1.0.0
- **Người duyệt (Reviewer):** Admin
- **Thời điểm duyệt (Reviewed at):** 2026-11-24T14:44:33+07:00
- **Hành động tiếp theo (Follow-up):** /sdd-spec --feature=wallet-and-withdrawal

