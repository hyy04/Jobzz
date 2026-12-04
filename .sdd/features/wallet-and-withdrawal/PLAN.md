# Kế hoạch Kiến trúc Kỹ thuật: Ví Xu cá nhân và Rút tiền về Ngân hàng (wallet-and-withdrawal)

# Version: 1.0.0
# Status: APPROVED
# Feature Slug: wallet-and-withdrawal
# Depth: DETAILED
# Methodology Profile: Depth=DETAILED; Risk Posture=MEDIUM-HIGH; High-risk review route=Financial Coin Mutation, Balance Locking & Bank Payout Auditing; Unresolved-decision owner=Admin
# Architecture Profile: v1.1.0 (Fastify + PostgreSQL + Prisma + Zod + Vitest)
# Spec Reference: .sdd/features/wallet-and-withdrawal/SPEC.md (APPROVED & LOCKED)

---

## 1. Kiến trúc Tổng thể & Phương pháp Tiếp cận (Architectural Approach)

### 1.1 Nguyên tắc Thiết kế Cốt lõi
Tuân thủ nghiêm ngặt **Clean Architecture 4 lớp (Hexagonal Architecture)** theo `CONSTITUTION.md` ARCH-01 và `architecture-profile.md` v1.1.0:
1. **Domain Layer (`src/domain/`) — Độc lập và Thuần túy:**
   - Không chứa bất kỳ framework hay thư viện bên ngoài nào (Zero Third-party Dependencies).
   - Chứa thực thể mới `WithdrawalRequest` với vòng đời trạng thái (`PENDING_PAYOUT`, `PAID`, `REJECTED`).
   - Mở rộng thực thể `WorkerWallet` với các phương thức trừu tượng: `holdForWithdrawal(amount)`, `releaseRefund(amount)`.
   - Chứa Value Objects: `BankInfo` (chuẩn hóa tên ngân hàng, STK regex, tên chủ thẻ viết HOA), `WithdrawalStatus`.
   - Chứa Domain Errors kế thừa `DomainError` theo chuẩn RFC 7807 (`claim-errors.ts` hoặc `withdrawal-errors.ts`).
2. **Use Case Layer (`src/usecase/`) — Điều phối Nghiệp vụ Ứng dụng:**
   - Đảm nhận toàn bộ luồng nghiệp vụ tài chính: tra cứu số dư ví, nộp yêu cầu rút tiền, admin duyệt chuyển khoản, admin từ chối hoàn Xu.
   - Xác định rõ Ports (Interfaces): `WithdrawalRequestRepositoryPort`, `WalletPort`.
   - Các Use Cases độc lập:
     - `GetWorkerWalletUseCase`: Lấy số dư khả dụng, locked balance, và 20 giao dịch gần nhất.
     - `CreateWithdrawalRequestUseCase`: Kiểm tra hạn mức, số dư, tạm khóa Xu và tạo lệnh rút.
     - `ListWorkerWithdrawalsUseCase`: Worker xem lịch sử các yêu cầu rút tiền của mình.
     - `ListAdminWithdrawalsUseCase`: Admin xem danh sách toàn bộ yêu cầu rút tiền toàn hệ thống.
     - `ProcessWithdrawalPayoutUseCase`: Admin xác nhận đã chuyển khoản (`PAID`), tất toán số Xu.
     - `RejectWithdrawalPayoutUseCase`: Admin từ chối (`REJECTED`) kèm lý do, tự động hoàn trả 100% Xu.
3. **Interface Layer (`src/interface/`) — Giao tiếp Ngoại vi & Trình diễn:**
   - Controllers: `WorkerWalletController`, `AdminWithdrawalController`.
   - DTOs Zod: Xác thực định dạng input nghiêm ngặt (`createWithdrawalSchema`, `rejectPayoutSchema`, `listWithdrawalsQuerySchema`).
   - Guards: `requireWorkerAuth` (xác thực vai trò `WORKER`), `requireAdminAuth` (xác thực vai trò `ADMIN`).
   - Web UI Components:
     - `WorkerWalletTab` (`public/js/components/worker-wallet-tab.js`): Thẻ ví ATM mockup, form rút tiền với realtime validation, bảng lịch sử giao dịch.
     - `AdminPayoutsTab` (`public/js/components/admin-payouts-tab.js`): Bảng danh sách chi trả, nút sao chép STK nhanh 1-click, modal xác nhận thanh toán, modal từ chối hoàn Xu.
4. **Infrastructure Layer (`src/infra/`) — Hiện thực Hóa Cổng Giao tiếp:**
   - `PrismaWithdrawalRequestRepository`: Hiện thực hóa lưu trữ PostgreSQL qua Prisma ORM với Database Transaction (`$transaction`) có Mutex Lock chống Double Spending và Race Condition.
   - `InMemoryWithdrawalRequestRepository`: Hiện thực hóa bộ nhớ cho Unit/Integration Tests chạy nhanh, độc lập và cô lập hoàn toàn.

---

## 2. Ánh xạ Yêu cầu sang Thành phần (REQ-to-Component Mapping)

| Mã Yêu cầu (EARS) | Thành phần phụ trách (Component) | Lớp (Layer) | Đường dẫn tệp (File Path) | Trách nhiệm chính |
| :--- | :--- | :--- | :--- | :--- |
| **REQ-WAW-001..004** | `GetWorkerWalletUseCase` | Use Case | `src/usecase/get-worker-wallet.usecase.ts` | Lấy số dư khả dụng, locked balance, danh sách 20 giao dịch gần nhất và phân trang toàn bộ lịch sử giao dịch. |
| **REQ-WAW-002** | `WorkerWallet` | Domain | `src/domain/entities/worker-wallet.entity.ts` | Tự động khởi tạo ví với số dư ban đầu `balance = 0` nếu chưa tồn tại. |
| **REQ-WAW-003** | `requireWorkerAuth` | Interface | `src/interface/http/guards/worker-auth.guard.ts` | Chặn truy cập nếu không phải vai trò `WORKER` (`403 Forbidden`). |
| **REQ-WAW-005..009** | `CreateWithdrawalRequestUseCase` | Use Case | `src/usecase/create-withdrawal-request.usecase.ts` | Kiểm tra không có lệnh chờ khác, kiểm tra $\ge 10.000$ Xu, $\le balance$, khấu trừ số dư ví nguyên tử, ghi giao dịch `WITHDRAWAL`, tạo `WithdrawalRequest`. |
| **REQ-WAW-006** | `WithdrawalRequestRepositoryPort` | Port | `src/usecase/ports/withdrawal-request-repository.port.ts` | Truy vấn kiểm tra xem Worker đã có lệnh `PENDING_PAYOUT` nào chưa (`findPendingByWorkerId`). |
| **REQ-WAW-007..009** | `BankInfo`, `WithdrawalRequest` | Domain | `src/domain/value-objects/bank-info.vo.ts`, `src/domain/entities/withdrawal-request.entity.ts` | Validation số tiền tối thiểu, định dạng ngân hàng, số tài khoản, tên chủ thẻ. |
| **REQ-WAW-010** | `ListWorkerWithdrawalsUseCase` | Use Case | `src/usecase/list-worker-withdrawals.usecase.ts` | Lấy danh sách các yêu cầu rút tiền cá nhân của Worker. |
| **REQ-WAW-011** | `ListAdminWithdrawalsUseCase` | Use Case | `src/usecase/list-admin-withdrawals.usecase.ts` | Admin xem danh sách toàn bộ yêu cầu rút tiền toàn hệ thống có phân trang và lọc status. |
| **REQ-WAW-012..016** | `ProcessWithdrawalPayoutUseCase` | Use Case | `src/usecase/process-withdrawal-payout.usecase.ts` | Admin xác nhận đã chuyển khoản (`PAID`), tất toán Xu vĩnh viễn, lưu `paid_at`, `processed_by`. |
| **REQ-WAW-013..015** | Domain & Guards | Domain/Interface | `src/shared/errors/claim-errors.ts`, `src/interface/http/guards/admin-auth.guard.ts` | Chặn thao tác lại lệnh đã xử lý (`409`), kiểm tra quyền Admin (`403`). |
| **REQ-WAW-017..021** | `RejectWithdrawalPayoutUseCase` | Use Case | `src/usecase/reject-withdrawal-payout.usecase.ts` | Admin từ chối rút tiền, lưu lý do (10 - 500 ký tự), hoàn Xu nguyên tử 100% vào ví Worker, tạo transaction `REFUND`. |
| **REQ-WAW-021** | `PrismaWithdrawalRequestRepository` | Infra | `src/infra/repositories/prisma-withdrawal-request.repository.ts` | Transaction nguyên tử đảm bảo đổi trạng thái `REJECTED` và hoàn Xu đồng thời 100%. |
| **REQ-WAW-022..023** | `WorkerWalletTab` | Web UI | `public/js/components/worker-wallet-tab.js` | Tab "Ví & Rút tiền" phía Worker, thẻ ví mockup ATM, form rút tiền realtime validation, bảng lịch sử. |
| **REQ-WAW-024..026** | `AdminPayoutsTab` | Web UI | `public/js/components/admin-payouts-tab.js` | Tab "Quản lý Chi trả" phía Admin, bảng chi trả, nút sao chép STK, popup xác nhận, modal từ chối hoàn tiền, loading spinner. |

---

## 3. Luồng Dữ liệu Chi tiết (Data Flow & Sequence)

### 3.1 Luồng 1: Worker Tạo Yêu cầu Rút tiền & Tạm khóa Xu (REQ-WAW-005..009)
```
[Client Worker]
     │
     ▼ (POST /api/v1/worker/withdrawals)
[requireWorkerAuth] (Xác thực role == WORKER)
     │
     ▼
[WorkerWalletController.createWithdrawal]
     │ (Zod Validation: amount >= 10000, bank_name, account_number, account_holder_name)
     ▼
[CreateWithdrawalRequestUseCase.execute]
     │
     ▼
[WithdrawalRequestRepositoryPort.createAtomic]
     │
     ▼ [Bắt đầu Database Transaction Nguyên Tử]
     ├── 1. Khóa hàng WorkerWallet theo worker_id (SELECT FOR UPDATE)
     │      └── Nếu balance < amount ──► Ném InsufficientWalletBalanceError (400)
     ├── 2. Kiểm tra yêu cầu rút tiền đang chờ:
     │      └── Nếu tồn tại request PENDING_PAYOUT ──► Ném PendingWithdrawalExistsError (409)
     ├── 3. Giảm số dư khả dụng ví: wallet.holdForWithdrawal(amount)
     ├── 4. Ghi nhận WalletTransaction (type='WITHDRAWAL', amount=-amount, balance_after)
     └── 5. Lưu bản ghi WithdrawalRequest (status='PENDING_PAYOUT')
     │
     ▼ [Commit Transaction]
[Trả về DTO WithdrawalRequest vừa tạo + số dư ví mới] ──► [HTTP 201 Created]
```
- **Phân loại thay đổi trạng thái (State-change Category):** `persistence schema & business-data mutation` (Khấu trừ số dư ví, tạo bản ghi yêu cầu rút tiền và bản ghi giao dịch).
- **Yêu cầu Checkpoint:** Bắt buộc chạy kiểm thử đồng thời (Concurrency Test) để xác nhận không thể rút âm tiền khi gửi 2 request cùng lúc.

---

### 3.2 Luồng 2: Quản trị viên Xác nhận Chi trả (REQ-WAW-012..016)
```
[Client Admin]
     │
     ▼ (POST /api/v1/admin/withdrawals/:id/pay)
[requireAdminAuth] (Xác thực role == ADMIN)
     │
     ▼
[AdminWithdrawalController.pay]
     │
     ▼
[ProcessWithdrawalPayoutUseCase.execute]
     │
     ▼
[WithdrawalRequestRepositoryPort.payAtomic(id, adminId, payoutRefCode, now)]
     │
     ▼ [Bắt đầu Database Transaction Nguyên Tử]
     ├── 1. Khóa bản ghi WithdrawalRequest với điều kiện `status = 'PENDING_PAYOUT'`
     │      └── Nếu không tìm thấy hoặc status != 'PENDING_PAYOUT' ──► Ném WithdrawalAlreadyProcessedError (409)
     └── 2. Chuyển trạng thái sang PAID, gán paid_at = now, processed_by = adminId, payout_ref_code
     │
     ▼ [Commit Transaction]
[Trả về DTO kết quả thanh toán thành công] ──► [HTTP 200 OK]
```
- **Phân loại thay đổi trạng thái:** `business-data mutation` (Chuyển trạng thái yêu cầu sang trạng thái kết thúc `PAID`).
- **Yêu cầu Checkpoint:** Kiểm tra tính bất biến (Immutable), không thể tiếp tục thanh toán hay từ chối một yêu cầu đã `PAID`.

---

### 3.3 Luồng 3: Quản trị viên Từ chối Chi trả & Hoàn Xu (REQ-WAW-017..021)
```
[Client Admin]
     │
     ▼ (POST /api/v1/admin/withdrawals/:id/reject kèm { rejection_reason })
[requireAdminAuth] (Xác thực role == ADMIN)
     │
     ▼
[AdminWithdrawalController.reject]
     │ (Zod Validation: rejection_reason từ 10 đến 500 ký tự)
     ▼
[RejectWithdrawalPayoutUseCase.execute]
     │
     ▼
[WithdrawalRequestRepositoryPort.rejectAtomic(id, adminId, rejectionReason, now)]
     │
     ▼ [Bắt đầu Database Transaction Nguyên Tử]
     ├── 1. Khóa bản ghi WithdrawalRequest với điều kiện `status = 'PENDING_PAYOUT'`
     │      └── Nếu status != 'PENDING_PAYOUT' ──► Ném WithdrawalAlreadyProcessedError (409)
     ├── 2. Chuyển trạng thái sang REJECTED, lưu rejection_reason, rejected_at = now, processed_by = adminId
     ├── 3. Hoàn Xu vào ví Worker: wallet.releaseRefund(request.amountCoins)
     └── 4. Ghi nhận WalletTransaction (type='REFUND', amount=+amountCoins, balance_after)
     │
     ▼ [Commit Transaction]
[Trả về DTO kết quả từ chối + số dư ví được hoàn trả của Worker] ──► [HTTP 200 OK]
```
- **Phân loại thay đổi trạng thái:** `business-data mutation` (Hoàn trả số dư ví và cập nhật trạng thái yêu cầu sang `REJECTED`).
- **Yêu cầu Checkpoint:** Kiểm thử Rollback toàn bộ nếu bất kỳ thao tác hoàn Xu hoặc ghi log giao dịch thất bại.

---

## 4. Danh mục Thành phần Chi tiết theo 4 Lớp Clean Architecture

### 4.1 Lớp Miền Nghiệp vụ (Domain Layer)
- `src/domain/entities/withdrawal-request.entity.ts`: Thực thể Yêu cầu rút tiền.
- `src/domain/entities/worker-wallet.entity.ts`: Mở rộng thực thể Ví với `holdForWithdrawal` và `releaseRefund`.
- `src/domain/entities/wallet-transaction.entity.ts`: Thực thể Giao dịch ví (đã có từ feature trước, tái sử dụng hoàn toàn).
- `src/domain/value-objects/bank-info.vo.ts`: Value Object thông tin ngân hàng thụ hưởng.
- `src/domain/value-objects/withdrawal-status.vo.ts`: Value Object trạng thái yêu cầu rút tiền.
- `src/shared/errors/claim-errors.ts`: Mở rộng các Domain Errors chuẩn RFC 7807 cho nghiệp vụ ví và rút tiền.

### 4.2 Lớp Use Case (Application Layer)
- `src/usecase/ports/withdrawal-request-repository.port.ts`: Cổng lưu trữ yêu cầu rút tiền.
- `src/usecase/ports/wallet.port.ts`: Cổng ví tiền (bổ sung truy vấn số tiền đang bị khóa `locked_coins`).
- `src/usecase/get-worker-wallet.usecase.ts`: Lấy số dư ví, số tiền chờ rút và danh sách giao dịch gần nhất.
- `src/usecase/create-withdrawal-request.usecase.ts`: Tạo yêu cầu rút tiền và khóa số dư ví.
- `src/usecase/list-worker-withdrawals.usecase.ts`: Worker xem danh sách yêu cầu rút tiền cá nhân.
- `src/usecase/list-admin-withdrawals.usecase.ts`: Admin xem danh sách đối soát chi trả toàn hệ thống.
- `src/usecase/process-withdrawal-payout.usecase.ts`: Admin xác nhận đã chuyển khoản (`PAID`).
- `src/usecase/reject-withdrawal-payout.usecase.ts`: Admin từ chối chuyển khoản (`REJECTED`) và hoàn Xu.

### 4.3 Lớp Giao diện (Interface Layer)
- `src/interface/http/dto/withdrawal.dto.ts`: Schemas Zod xác thực input.
- `src/interface/http/controllers/worker-wallet.controller.ts`: Controller phục vụ Worker.
- `src/interface/http/controllers/admin-withdrawal.controller.ts`: Controller phục vụ Admin.
- `src/interface/http/routes/worker-wallet.routes.ts`: Đăng ký routes `/api/v1/worker/wallet`, `/api/v1/worker/withdrawals`.
- `src/interface/http/routes/admin-withdrawal.routes.ts`: Đăng ký routes `/api/v1/admin/withdrawals`.
- `src/interface/http/guards/worker-auth.guard.ts`: Guard kiểm tra vai trò `WORKER`.
- `src/interface/http/guards/admin-auth.guard.ts`: Guard kiểm tra vai trò `ADMIN` (đã có, tái sử dụng).

### 4.4 Lớp Hạ tầng (Infrastructure Layer)
- `prisma/schema.prisma`: Khai báo model `WithdrawalRequest`.
- `src/infra/repositories/prisma-withdrawal-request.repository.ts`: Hiện thực hóa PostgreSQL qua Prisma ORM.
- `src/infra/repositories/in-memory-withdrawal-request.repository.ts`: Hiện thực hóa bộ nhớ cho Unit/Integration Test.

### 4.5 Giao diện Web Client
- `public/js/components/worker-wallet-tab.js`: Component quản lý tab Ví & Rút tiền của Worker.
- `public/js/components/admin-payouts-tab.js`: Component quản lý tab Chi trả của Admin.
- `public/js/api.js`: Bổ sung các phương thức API: `getWorkerWallet`, `createWithdrawal`, `getWorkerWithdrawals`, `getAdminWithdrawals`, `payWithdrawal`, `rejectWithdrawal`.
- `public/index.html` & `public/js/app.js`: Tích hợp các tab mới vào thanh điều hướng và router chuyển tab.

---

## 5. Tác động Hợp đồng & Cơ sở Dữ liệu (Shared-Contract & Schema Impact)

### 5.1 Cập nhật Schema Cơ sở Dữ liệu (`prisma/schema.prisma`)
Bổ sung Model mới `WithdrawalRequest`:
```prisma
model WithdrawalRequest {
  id                  String    @id @default(uuid())
  worker_id           String    @db.VarChar(100)
  amount_coins        Int
  bank_name           String    @db.VarChar(100)
  account_number      String    @db.VarChar(50)
  account_holder_name String    @db.VarChar(150)
  status              String    @default("PENDING_PAYOUT") @db.VarChar(20)
  rejection_reason    String?   @db.Text
  payout_ref_code     String?   @db.VarChar(100)
  processed_by        String?   @db.VarChar(100)
  paid_at             DateTime?
  rejected_at         DateTime?
  created_at          DateTime  @default(now())
  updated_at          DateTime  @updatedAt

  @@index([worker_id, status])
  @@index([status, created_at])
  @@map("withdrawal_requests")
}
```
- **Tương thích ngược:** Không thay đổi bất kỳ trường hiện có nào của `tasks`, `task_claims`, `worker_wallets` hay `wallet_transactions`. Hoàn toàn tương thích ngược 100%.

---

## 6. Bản đồ Tính Nhất quán (Consistency Map)

| Yêu cầu Spec (`REQ-WAW`) | Thành phần Plan phụ trách | Nhiệm vụ Task dự kiến | Lệnh Kiểm định Phê duyệt (Approved Command) | Bằng chứng Kiểm thử (Test Evidence) |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-WAW-001..004` | `WorkerWallet`, `GetWorkerWalletUseCase` | `T001-WAW` | `npx vitest run tests/unit/usecase/get-worker-wallet.spec.ts` | Unit test truy vấn số dư và lịch sử giao dịch ví. |
| `REQ-WAW-005..009` | `BankInfo`, `CreateWithdrawalRequestUseCase` | `T002-WAW` | `npx vitest run tests/unit/domain/entities/withdrawal-request.spec.ts` | Unit test tạo lệnh rút tiền, kiểm tra hạn mức và khóa số dư. |
| `REQ-WAW-010..011` | `ListWorkerWithdrawals`, `ListAdminWithdrawals` | `T003-WAW` | `npx vitest run tests/unit/usecase/list-withdrawals.spec.ts` | Unit test phân trang và lọc trạng thái danh sách chi trả. |
| `REQ-WAW-012..021` | `ProcessWithdrawalPayout`, `RejectWithdrawalPayout` | `T004-WAW` | `npx vitest run tests/unit/usecase/process-payout.spec.ts` | Unit test Admin duyệt thanh toán `PAID` và từ chối `REJECTED` hoàn Xu. |
| `REQ-WAW-005,016,021` | `InMemoryWithdrawalRequestRepo`, `PrismaWithdrawalRequestRepo` | `T005-WAW` | `npx vitest run tests/integration/concurrency/withdrawal-concurrency.spec.ts` | Integration Concurrency test: chống rút kép, chống duyệt đúp. |
| `REQ-WAW-001..021` | Controllers, Routes, DTOs Fastify | `T006-WAW` | `npx vitest run tests/integration/api/withdrawal-api.spec.ts` | Integration API test cho toàn bộ 6 HTTP endpoints. |
| `REQ-WAW-022..026` | Web UI Client: `worker-wallet-tab.js`, `admin-payouts-tab.js` | `T007-WAW` | `npx vitest run tests/e2e/withdrawal-ui.spec.ts` | E2E Web UI test cho tab Ví của Worker và tab Chi trả của Admin. |
| Toàn bộ Feature | System Integrity Gate | `T008-WAW` | `npm test; npx tsc --noEmit; npm run build` | Full test suite regression test + TypeScript typecheck. |

---

## 7. Đánh giá Rủi ro Kỹ thuật & Biện pháp Giảm thiểu (Technical Risks & Mitigations)

### Rủi ro 1: Gian lận Rút kép (Double Spending Concurrency Attack)
- **Mức độ rủi ro:** CAO (Thất thoát ngân sách tiền mặt).
- **Nguyên nhân:** Worker cố tình mở 2 phiên trình duyệt hoặc gửi hàng loạt request rút tiền song song với cùng một số dư ví.
- **Biện pháp giảm thiểu (Mitigation):**
  - Khóa hàng tài khoản ví `SELECT FOR UPDATE` trong Transaction của cơ sở dữ liệu.
  - Sử dụng Mutex in-memory khóa theo `workerId` đối với môi trường bộ nhớ demo.
  - Kiểm tra điều kiện `balance >= amount` và không có yêu cầu nào khác đang `PENDING_PAYOUT` ngay bên trong khối khóa nguyên tử.

### Rủi ro 2: Bất đồng bộ giữa Hành động Từ chối và Hoàn Xu (Inconsistent Rejection & Refund)
- **Mức độ rủi ro:** TRUNG BÌNH (Worker bị mất Xu oan uổng nếu trạng thái đổi sang `REJECTED` nhưng ví không được cộng hoàn tiền).
- **Nguyên nhân:** Lỗi kết nối DB hoặc crash hệ thống đúng thời điểm giữa câu lệnh cập nhật trạng thái và câu lệnh hoàn Xu.
- **Biện pháp giảm thiểu (Mitigation):**
  - Bọc cả 3 câu lệnh (Cập nhật status `WithdrawalRequest`, cộng `balance` trong `WorkerWallet`, ghi bản ghi `WalletTransaction`) vào một Transaction nguyên tử duy nhất (`$transaction`). Nếu có bất kỳ lỗi nào, toàn bộ thao tác tự động Rollback nguyên trạng.

### Rủi ro 3: Sai sót thông tin chuyển khoản ngân hàng do nhập liệu thủ công
- **Mức độ rủi ro:** THẤP (Người nhận chuyển sai người hoặc ngân hàng từ chối giao dịch).
- **Nguyên nhân:** Worker nhập số tài khoản thừa/thiếu số, hoặc tên chủ tài khoản viết sai chính tả.
- **Biện pháp giảm thiểu (Mitigation):**
  - Validation chặt chẽ qua Zod: Tên ngân hàng bắt buộc, Số tài khoản phải là chuỗi từ 6 đến 25 chữ số (`/^\d{6,25}$/`), Tên chủ tài khoản tự động loại bỏ ký tự đặc biệt và uppercase.
  - Phía giao diện Admin cung cấp nút sao chép nhanh số tài khoản 1-click kèm đầy đủ tên ngân hàng và họ tên in hoa để dán trực tiếp vào App ngân hàng đối soát.

---

## 8. Câu hỏi cho Người đánh giá (Questions for Human Reviewer)

### Q1: Giới hạn số lượng yêu cầu rút tiền đang chờ xử lý
- **Điều chưa rõ:** Spec quy định mỗi Worker chỉ có tối đa 01 yêu cầu `PENDING_PAYOUT` tại một thời điểm. Liệu sau này có cần nâng lên cho phép nhiều yêu cầu hay không?
- **Assumption hiện tại:** Kế hoạch hiện tại khóa chặt chẽ: mỗi Worker chỉ được phép có tối đa **01 yêu cầu rút tiền ở trạng thái `PENDING_PAYOUT`**. Chỉ khi yêu cầu này được Admin xác nhận `PAID` hoặc `REJECTED` thì Worker mới được tạo yêu cầu tiếp theo.
- **Ảnh hưởng nếu assumption sai:** Sẽ cần bỏ ràng buộc `findPendingByWorkerId` và tính toán lại `locked_balance` bằng tổng của nhiều yêu cầu đang chờ.
- **Câu hỏi cụ thể:** Ràng buộc tối đa 01 yêu cầu `PENDING_PAYOUT` đồng thời cho mỗi Worker đã hoàn toàn phù hợp với quy trình vận hành của bạn chưa? (Đề xuất: YES).

### Q2: Quản lý danh mục ngân hàng hỗ trợ
- **Điều chưa rõ:** Worker tự nhập tự do tên ngân hàng hay chọn từ danh sách ngân hàng cố định?
- **Assumption hiện tại:** Trên giao diện Web Client cung cấp Dropdown chọn nhanh các ngân hàng phổ biến tại Việt Nam (Vietcombank, MBBank, Techcombank, BIDV, Agribank, VietinBank, VPBank, ACB, OCB, TPBank, Sacombank...), đồng thời cho phép nhập tùy chọn nếu dùng ngân hàng khác.
- **Ảnh hưởng nếu assumption sai:** Cần tạo riêng một bảng danh mục ngân hàng trong cơ sở dữ liệu.
- **Câu hỏi cụ thể:** Cung cấp danh sách các ngân hàng lớn phổ biến kèm ô nhập linh hoạt đã đáp ứng đủ nhu cầu chưa? (Đề xuất: YES).

---

## 9. AI Agent Recommendation

- **Trạng thái:** `PENDING HUMAN REVIEW`
- **Đề xuất:** Phê duyệt Kế hoạch Kiến trúc Kỹ thuật `PLAN.md` v1.0.0 cho tính năng Ví Xu và Rút tiền về Ngân hàng (`wallet-and-withdrawal`). Kế hoạch đã thiết kế đầy đủ 4 tầng Clean Architecture, ánh xạ 100% 26 tiêu chí EARS, sơ đồ luồng dữ liệu nguyên tử chống Double Spending, và bản đồ kiểm định nhất quán.
- **Hành động tiếp theo sau khi Human phê duyệt:** Tiến hành chuyển sang Pha 3 SDD: Phân rã Kế hoạch thành Danh mục Tác vụ Chi tiết (`/sdd-tasks --feature=wallet-and-withdrawal`).

---

## 10. Human Final Review

- **Trạng thái:** `APPROVED`
- **Quyết định (Decision):** Duyệt PLAN.md wallet-and-withdrawal v1.0.0
- **Người duyệt (Reviewer):** Admin
- **Thời điểm duyệt (Reviewed at):** 2026-11-24T14:53:09+07:00
- **Hành động tiếp theo (Follow-up):** /sdd-tasks --feature=wallet-and-withdrawal

