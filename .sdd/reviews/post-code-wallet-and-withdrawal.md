# Biên bản nghiệm thu hậu kiểm mã nguồn: Ví Xu cá nhân và Rút tiền về Ngân hàng (wallet-and-withdrawal)

# Version: 1.0.0
# Feature: wallet-and-withdrawal
# Target Commit Range: T001-WAW .. T008-WAW
# Review Date: 2026-11-24T15:15:00+07:00
# Methodology Profile: Depth=DETAILED; Risk Posture=balanced; High-risk review route=Financial Coin Mutation, Balance Locking & Bank Payout Auditing

---

## 1. Kết quả Kiểm định Cổng Chất lượng (Quality Verification Gates)

| Tiêu chuẩn / Cổng kiểm định | Lệnh kiểm tra thực tế (Exact Command) | Kết quả | Chi tiết quan sát |
| :--- | :--- | :--- | :--- |
| **TypeScript Typecheck** | `npx tsc --noEmit` | **`PASS`** | 0 lỗi compilation, strict type safety 100%. |
| **Unit, Integration & E2E Tests** | `npm test` (`vitest run`) | **`PASS`** | **35/35 test files**, **257/257 tests pass 100%** (thời gian chạy: 2.52s). |
| **Production Build** | `npm run build` | **`PASS`** | Biên dịch TypeScript production thành công (`tsc` 0 warnings). |
| **Clean Architecture Audit** | Repository Inspection | **`PASS`** | Tuân thủ tuyệt đối quy tắc chiều phụ thuộc (`domain` -> `usecase` -> `interface` / `infra`). Lớp Domain hoàn toàn thuần TypeScript không phụ thuộc third-party. |
| **Concurrency & Atomic Mutex** | `npx vitest run tests/integration/concurrency/withdrawal-concurrency.spec.ts` | **`PASS`** | 3/3 tests PASS. Loại trừ triệt để Double Spending, Double Payout, và Race Condition khi đặt lệnh hoặc xử lý đồng thời. |
| **Zero Secret Policy** | Static Scan | **`PASS`** | Không có bất kỳ API key, secret, mật khẩu hay connection string nào bị ghi cứng vào mã nguồn. |

---

## 2. Danh mục Thành phần Đã Triển khai (Delivered Artifacts)

### 2.1 Domain Layer (`src/domain/`)
- Thực thể `WithdrawalRequest` (`src/domain/entities/withdrawal-request.entity.ts`):
  - Quản lý các trường: `id`, `workerId`, `amountCoins`, `bankInfo`, `status`, `rejectionReason`, `payoutRefCode`, `processedBy`, `paidAt`, `rejectedAt`, `createdAt`, `updatedAt`.
  - Phương thức nghiệp vụ: `pay(adminId, payoutRefCode, now)` và `reject(adminId, rejectionReason, now)`.
  - Khóa bất biến: ném `WithdrawalAlreadyProcessedError` nếu thao tác trên lệnh đã ở trạng thái kết thúc (`PAID` hoặc `REJECTED`).
- Mở rộng thực thể `WorkerWallet` (`src/domain/entities/worker-wallet.entity.ts`):
  - Phương thức `holdForWithdrawal(amount, now)`: kiểm tra số dư khả dụng, tạm khóa Xu ngay khi đặt lệnh.
  - Phương thức `releaseRefund(amount, now)`: hoàn trả 100% số Xu vào số dư khả dụng khi yêu cầu bị từ chối.
- Value Object `BankInfo` (`src/domain/value-objects/bank-info.vo.ts`):
  - Tự động chuẩn hóa tên chủ tài khoản thành chữ IN HOA không dấu.
  - Ràng buộc số tài khoản chỉ gồm chữ số (độ dài 6 - 25 ký tự).
- Value Object `WithdrawalStatus` (`src/domain/value-objects/withdrawal-status.vo.ts`):
  - Quản lý 3 trạng thái: `PENDING_PAYOUT` (Chờ chi trả), `PAID` (Đã chuyển khoản), `REJECTED` (Đã từ chối).
- Domain Errors RFC 7807 (`src/shared/errors/claim-errors.ts`):
  - `InsufficientWalletBalanceError` (HTTP 400).
  - `MinimumWithdrawalNotMetError` (HTTP 400, hạn mức tối thiểu 10.000 Xu).
  - `PendingWithdrawalExistsError` (HTTP 409, tối đa 01 yêu cầu chờ duyệt đồng thời).
  - `WithdrawalAlreadyProcessedError` (HTTP 409).
  - `WithdrawalNotFoundError` (HTTP 404).
  - `InvalidRejectionReasonError` (HTTP 400, độ dài 10 - 500 ký tự).
  - `WithdrawalValidationError` (HTTP 400).

### 2.2 Infrastructure Layer (`src/infra/`)
- Cổng `WithdrawalRequestRepositoryPort` (`src/usecase/ports/withdrawal-request-repository.port.ts`).
- Mở rộng `WalletPort` (`src/usecase/ports/wallet.port.ts`): bổ sung `getLockedBalance(workerId)`.
- Cập nhật Prisma Schema (`prisma/schema.prisma`): bổ sung model `WithdrawalRequest` có index `[worker_id, status]` và `[status, created_at]`.
- Triển khai `InMemoryWithdrawalRequestRepository` & `PrismaWithdrawalRequestRepository`:
  - Hỗ trợ thao tác nguyên tử `createAtomic`: trừ ví + ghi transaction `WITHDRAWAL` + lưu request.
  - Hỗ trợ thao tác nguyên tử `payAtomic`: đổi trạng thái sang `PAID` + ghi nhận thông tin đối soát.
  - Hỗ trợ thao tác nguyên tử `rejectAtomic`: đổi trạng thái sang `REJECTED` + hoàn 100% Xu vào ví + ghi transaction `REFUND`.
  - Cơ chế OCC Mutex Lock bảo vệ dữ liệu chống tranh chấp đồng thời.

### 2.3 Use Case Layer (`src/usecase/`)
- `GetWorkerWalletUseCase` (`src/usecase/get-worker-wallet.usecase.ts`): truy vấn ví Worker, số dư khả dụng, Xu đang rút, tổng Xu đã nhận, cờ có lệnh chờ rút hay không, và 20 giao dịch biến động số dư gần nhất.
- `CreateWithdrawalRequestUseCase` (`src/usecase/create-withdrawal-request.usecase.ts`): Worker đặt lệnh rút Xu, kiểm tra hạn mức $\ge 10.000$ Xu, kiểm tra số dư khả dụng, tạm khóa Xu.
- `ListWorkerWithdrawalsUseCase` (`src/usecase/list-worker-withdrawals.usecase.ts`): truy vấn lịch sử yêu cầu rút tiền của Worker.
- `ListAdminWithdrawalsUseCase` (`src/usecase/list-admin-withdrawals.usecase.ts`): Quản trị viên truy vấn danh sách yêu cầu rút tiền toàn hệ thống có phân trang và bộ lọc trạng thái.
- `ProcessWithdrawalPayoutUseCase` (`src/usecase/process-withdrawal-payout.usecase.ts`): Admin xác nhận đã chuyển khoản ngân hàng thành công (`PAID`).
- `RejectWithdrawalPayoutUseCase` (`src/usecase/reject-withdrawal-payout.usecase.ts`): Admin từ chối yêu cầu kèm lý do và hoàn 100% số Xu cho Worker.

### 2.4 Interface & Web UI Layer (`src/interface/`, `public/`)
- DTOs Zod Validation (`src/interface/http/dto/withdrawal.dto.ts`).
- Controllers: `WorkerWalletController`, `AdminWithdrawalController`.
- Tuyến đường HTTP: `worker-wallet.routes.ts`, `admin-withdrawal.routes.ts`.
- Giao diện Người dùng Web:
  - Tab "💰 Ví & Rút tiền" (`public/js/components/worker-wallet-tab.js`):
    - Thẻ ngân hàng ảo Jobzz Coin Mockup sang trọng hiển thị số dư, số Xu đang rút, số Xu đã thanh toán.
    - Form rút tiền: chọn ngân hàng thụ hưởng, nhập STK, nhập tên chủ thẻ (auto-uppercase), chọn nhanh các mức Xu (10k, 20k, 50k, 100k, rút hết), realtime tính số tiền nhận (1 Xu = 1 VNĐ).
    - Cảnh báo tạm khóa Xu và banner vô hiệu hóa nếu đang có yêu cầu chờ xử lý.
    - Bảng lịch sử yêu cầu rút tiền và bảng 20 giao dịch biến động số dư gần nhất.
  - Tab "💳 Quản lý Chi trả" (`public/js/components/admin-payouts-tab.js`):
    - Thẻ thống kê: số lệnh chờ chi trả, tổng Xu cần chuyển.
    - Bộ lọc trạng thái: Chờ chi trả, Đã thanh toán, Đã từ chối, Tất cả.
    - Bảng danh sách đối soát: nút "📋 Copy CK" sao chép thông tin STK vào clipboard.
    - Modal Xác nhận đã chuyển (nhập mã tham chiếu FT).
    - Modal Từ chối rút tiền (nhập lý do từ chối 10 - 500 ký tự).

---

## 3. Khuyến nghị của AI Agent (AI Agent Recommendation)

- **Status:** PENDING HUMAN REVIEW
- **Scope:** Toàn bộ mã nguồn, tài liệu và giao diện thuộc tính năng `wallet-and-withdrawal` (T001-WAW đến T008-WAW).
- **Recommendation:** Kính trình Human Reviewer có thẩm quyền (Admin) xem xét và phê duyệt `APPROVED` biên bản nghiệm thu hậu kiểm mã nguồn để chính thức công nhận hoàn tất tính năng và cập nhật trạng thái feature sang `IMPLEMENTED`.
- **Evidence:**
  - 100% 8/8 tasks hoàn thành.
  - 257/257 tests pass, 0 type errors, production build thành công.
  - Kiểm tra tranh chấp đồng thời đạt yêu cầu: loại trừ triệt để Double Spending và Double Payout.
  - Giao diện người dùng tích hợp đầy đủ 2 tabs, hoạt động trực quan và mượt mà trên nền tảng web.
- **Risks and assumptions:** Không phát hiện rủi ro tồn đọng.
- **Required human decision:** Admin phê duyệt nghiệm thu `APPROVED`.

---

## 4. Phê duyệt Cuối cùng của Con người (Human Final Review)

- **Status:** APPROVED
- **Decision:** Nghiệm thu toàn diện tính năng Ví Xu cá nhân và Rút tiền về Ngân hàng (wallet-and-withdrawal v1.0.0)
- **Reviewer:** Admin
- **Reviewed at:** 2026-11-24T15:15:30+07:00

