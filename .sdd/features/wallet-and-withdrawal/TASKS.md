# Danh sách tác vụ: Ví Xu cá nhân và Rút tiền về Ngân hàng (wallet-and-withdrawal)

# Version: 1.0.0
# Status: APPROVED
# Feature Slug: wallet-and-withdrawal
# Depth: DETAILED
# Architecture Profile: v1.1.0 (APPROVED — Fastify + PostgreSQL + Prisma + Zod + Vitest)
# Plan Reference: .sdd/features/wallet-and-withdrawal/PLAN.md (APPROVED)
# Spec Reference: .sdd/features/wallet-and-withdrawal/SPEC.md (APPROVED & LOCKED)

---

## 1. Tổng quan phân rã tác vụ (Task Breakdown Overview)

| Task ID | Tiêu đề tác vụ | Layer | Owner | Phụ thuộc (blockedBy) | Ước lượng | Sizing Signal | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **T001-WAW** | Xây dựng Domain Layer: Thực thể `WithdrawalRequest`, mở rộng `WorkerWallet` (`holdForWithdrawal`, `releaseRefund`), VOs `BankInfo`, `WithdrawalStatus` & Domain Errors | Domain | `@backend-agent` | None | 2.5 giờ | `within-guideline` | `[x]` COMPLETED |
| **T002-WAW** | Xây dựng Infra Layer: Cổng `WithdrawalRequestRepositoryPort`, cập nhật `WalletPort`, Prisma schema (`WithdrawalRequest`), triển khai `InMemoryWithdrawalRequestRepository` & `PrismaWithdrawalRequestRepository` | Infra | `@infra-agent` | `T001-WAW` | 3.5 giờ | `within-guideline` | `[x]` COMPLETED |
| **T003-WAW** | Xây dựng Worker Use Cases: `GetWorkerWalletUseCase` (tra cứu số dư, locked Xu, lịch sử 20 giao dịch), `CreateWithdrawalRequestUseCase` (kiểm tra hạn mức, tạm khóa Xu ví) & `ListWorkerWithdrawalsUseCase` | Usecase | `@backend-agent` | `T002-WAW` | 3.0 giờ | `within-guideline` | `[x]` COMPLETED |
| **T004-WAW** | Xây dựng Admin Use Cases: `ListAdminWithdrawalsUseCase` (phân trang, lọc status đối soát), `ProcessWithdrawalPayoutUseCase` (xác nhận chuyển khoản `PAID`) & `RejectWithdrawalPayoutUseCase` (từ chối kèm lý do, tự động hoàn Xu 100%) | Usecase | `@backend-agent` | `T002-WAW` | 3.0 giờ | `within-guideline` | `[x]` COMPLETED |
| **T005-WAW** | Triển khai Concurrency OCC Mutex & Atomic Transactions: Chống rút kép đồng thời (Double Spending), chống duyệt/từ chối đúp và Rollback an toàn | Infra / Concurrency | `@tester-agent` | `T003-WAW`, `T004-WAW` | 3.0 giờ | `within-guideline` | `[x]` COMPLETED |
| **T006-WAW** | Xây dựng Interface HTTP Layer: Controllers (`WorkerWalletController`, `AdminWithdrawalController`), DTOs Zod, Guards (`workerAuthGuard`, `adminAuthGuard`) & Routes Fastify | Interface | `@backend-agent` | `T003-WAW`, `T004-WAW` | 3.5 giờ | `within-guideline` | `[x]` COMPLETED |
| **T007-WAW** | Xây dựng Web UI Client: Tab "Ví & Rút tiền" cho Worker (thẻ ví mockup ATM, form rút tiền realtime validation, bảng lịch sử), Tab "Quản lý Chi trả" cho Admin (bảng chi trả, nút sao chép STK, modal xác nhận, modal từ chối hoàn Xu) | Web Frontend | `@frontend-agent` | `T006-WAW` | 4.0 giờ | `within-guideline` | `[x]` COMPLETED |
| **T008-WAW** | Kiểm thử Toàn diện Hồi quy, Clean Architecture Audit & Pre-delivery Gate (`npm test; npx tsc --noEmit; npm run build`) | Verification | `@tester-agent` | `T005-WAW`, `T007-WAW` | 2.5 giờ | `within-guideline` | `[x]` COMPLETED |

---

## 2. Chi tiết từng tác vụ (Detailed Task Records)

### T001-WAW — Xây dựng Domain Layer: Thực thể `WithdrawalRequest`, mở rộng `WorkerWallet`, VOs `BankInfo`, `WithdrawalStatus` & Domain Errors
- **Intent reference:** Kế thừa từ `PLAN.md` §1.1, §2, §4.1 và `SPEC.md` `REQ-WAW-005..009`, `REQ-WAW-012..021`, §5.1. Xây dựng các thực thể và Value Objects thuần túy trong Domain layer làm nền tảng cho việc quản lý ví và xử lý yêu cầu rút tiền.
- **Input and expected outcome:**
  - *Input:* Chưa có thực thể `WithdrawalRequest`, VO `BankInfo`, VO `WithdrawalStatus`; thực thể `WorkerWallet` chưa có phương thức `holdForWithdrawal` và `releaseRefund`.
  - *Outcome:*
    - Tạo `src/domain/entities/withdrawal-request.entity.ts`: quản lý `id`, `workerId`, `amountCoins`, `bankInfo`, `status`, `rejectionReason`, `payoutRefCode`, `processedBy`, `paidAt`, `rejectedAt`, `createdAt`, `updatedAt`; methods: `pay(adminId, refCode, now)`, `reject(adminId, reason, now)`.
    - Mở rộng `src/domain/entities/worker-wallet.entity.ts`: bổ sung `holdForWithdrawal(amount: number, now?: Date)` (kiểm tra `amount <= balance`, trừ số dư) và `releaseRefund(amount: number, now?: Date)` (hoàn Xu vào số dư).
    - Tạo `src/domain/value-objects/bank-info.vo.ts`: kiểm tra `bankName` $\ge 2$ ký tự, `accountNumber` gồm 6-25 chữ số (`/^\d{6,25}$/`), `accountHolderName` $\ge 3$ ký tự (tự động uppercase và sanitize).
    - Tạo `src/domain/value-objects/withdrawal-status.vo.ts`: hỗ trợ 3 trạng thái `'PENDING_PAYOUT' | 'PAID' | 'REJECTED'`.
    - Cập nhật `src/shared/errors/claim-errors.ts` (hoặc tạo `src/shared/errors/withdrawal-errors.ts`): bổ sung `InsufficientWalletBalanceError`, `MinimumWithdrawalNotMetError`, `PendingWithdrawalExistsError`, `InvalidBankAccountInfoError`, `WithdrawalAlreadyProcessedError`, `WithdrawalNotFoundError`, `InvalidRejectionReasonError`.
    - Viết unit tests kiểm tra 100% logic domain: `tests/unit/domain/entities/withdrawal-request.spec.ts`.
- **Layer and file boundary:**
  - `src/domain/entities/withdrawal-request.entity.ts`
  - `src/domain/entities/worker-wallet.entity.ts`
  - `src/domain/value-objects/bank-info.vo.ts`
  - `src/domain/value-objects/withdrawal-status.vo.ts`
  - `src/shared/errors/claim-errors.ts`
  - `tests/unit/domain/entities/withdrawal-request.spec.ts`
- **Owner and dependencies:** `@backend-agent` (Thực thi) / Admin (Accountable); `blockedBy: none`.
- **Estimated effort:** 2.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:**
  - *Profile binding:* TypeScript thuần túy (Clean Architecture ARCH-01), Vitest.
  - *Exact command:* `npx vitest run tests/unit/domain/entities/withdrawal-request.spec.ts`
- **Scope category:** `none` (Mở rộng code TypeScript thuần, không side-effect).
- **Human checkpoint:** `N/A`.
- **Shared contract and sync-back:** Mở rộng entity `WorkerWallet` và bổ sung entity `WithdrawalRequest`.
- **High-risk review route:** `N/A`.
- **Post-code review:** `N/A` (Domain unit work).
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T002-WAW — Xây dựng Infra Layer: Cổng `WithdrawalRequestRepositoryPort`, cập nhật `WalletPort`, Prisma schema, triển khai `InMemoryWithdrawalRequestRepository` & `PrismaWithdrawalRequestRepository`
- **Intent reference:** Kế thừa từ `PLAN.md` §1.1, §4.2, §4.4, §5.1 và `SPEC.md` §5.1. Khai báo cổng Repository trong Use Case layer, khai báo model trong Prisma schema và triển khai In-Memory / Prisma repositories.
- **Input and expected outcome:**
  - *Input:* Chưa có `WithdrawalRequestRepositoryPort`; schema Prisma chưa có model `WithdrawalRequest`.
  - *Outcome:*
    - Tạo `src/usecase/ports/withdrawal-request-repository.port.ts`: định nghĩa các phương thức `save(request)`, `findById(id)`, `findPendingByWorkerId(workerId)`, `findByWorkerId(workerId)`, `findAll(filter)`, `createAtomic(...)`, `payAtomic(...)`, `rejectAtomic(...)`.
    - Cập nhật `src/usecase/ports/wallet.port.ts`: bổ sung phương thức `getLockedBalance(workerId): Promise<number>` tính tổng số Xu đang ở trạng thái `PENDING_PAYOUT`.
    - Cập nhật `prisma/schema.prisma`: bổ sung model `WithdrawalRequest` với các index `[worker_id, status]` và `[status, created_at]`.
    - Tạo `src/infra/repositories/in-memory-withdrawal-request.repository.ts`: hiện thực hóa lưu trữ bộ nhớ hỗ trợ tìm kiếm, lọc phân trang, và các thao tác nguyên tử `createAtomic`, `payAtomic`, `rejectAtomic`.
    - Tạo `src/infra/repositories/prisma-withdrawal-request.repository.ts`: hiện thực hóa PostgreSQL qua Prisma ORM có Transaction `$transaction`.
    - Viết integration test: `tests/integration/infra/withdrawal-repositories.spec.ts`.
- **Layer and file boundary:**
  - `src/usecase/ports/withdrawal-request-repository.port.ts`
  - `src/usecase/ports/wallet.port.ts`
  - `prisma/schema.prisma`
  - `src/infra/repositories/in-memory-withdrawal-request.repository.ts`
  - `src/infra/repositories/prisma-withdrawal-request.repository.ts`
  - `tests/integration/infra/withdrawal-repositories.spec.ts`
- **Owner and dependencies:** `@infra-agent` (Thực thi) / Admin (Accountable); `blockedBy: T001-WAW`.
- **Estimated effort:** 3.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:**
  - *Profile binding:* TypeScript, Prisma ORM, Vitest.
  - *Exact command:* `npx vitest run tests/integration/infra/withdrawal-repositories.spec.ts`
- **Scope category:** `persistence schema/business-data mutation`.
- **Human checkpoint:** `N/A` (Đã duyệt trong PLAN.md §5.1).
- **Shared contract and sync-back:** Bổ sung model `WithdrawalRequest` vào Prisma schema.
- **High-risk review route:** `Financial Coin Mutation, Balance Locking & Bank Payout Auditing`.
- **Post-code review:** `required` (Thay đổi persistence schema và cổng lưu trữ tài chính).
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T003-WAW — Xây dựng Worker Use Cases: `GetWorkerWalletUseCase`, `CreateWithdrawalRequestUseCase` & `ListWorkerWithdrawalsUseCase`
- **Intent reference:** Kế thừa từ `PLAN.md` §2, §3.1 và `SPEC.md` `REQ-WAW-001..010`. Triển khai các use case nghiệp vụ cho Worker tra cứu ví, kiểm tra số dư và đặt lệnh rút tiền.
- **Input and expected outcome:**
  - *Input:* Chưa có use cases phục vụ các nghiệp vụ ví và rút tiền của Worker.
  - *Outcome:*
    - Tạo `src/usecase/get-worker-wallet.usecase.ts`: lấy ví Worker (tự động tạo nếu chưa có với balance = 0), tính `locked_balance` từ các lệnh `PENDING_PAYOUT`, tính `total_withdrawn`, lấy 20 giao dịch gần nhất.
    - Tạo `src/usecase/create-withdrawal-request.usecase.ts`: kiểm tra không có lệnh chờ khác (`PENDING_WITHDRAWAL_EXISTS`), kiểm tra số Xu $\ge 10.000$ Xu và $\le balance$, gọi `createAtomic` để khấu trừ ví và tạo `WithdrawalRequest`.
    - Tạo `src/usecase/list-worker-withdrawals.usecase.ts`: lấy toàn bộ danh sách yêu cầu rút tiền của Worker, sắp xếp `created_at DESC`.
    - Viết unit tests kiểm thử use cases: `tests/unit/usecase/worker-wallet-usecases.spec.ts`.
- **Layer and file boundary:**
  - `src/usecase/get-worker-wallet.usecase.ts`
  - `src/usecase/create-withdrawal-request.usecase.ts`
  - `src/usecase/list-worker-withdrawals.usecase.ts`
  - `tests/unit/usecase/worker-wallet-usecases.spec.ts`
- **Owner and dependencies:** `@backend-agent` (Thực thi) / Admin (Accountable); `blockedBy: T002-WAW`.
- **Estimated effort:** 3.0 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:**
  - *Profile binding:* TypeScript thuần túy, Vitest.
  - *Exact command:* `npx vitest run tests/unit/usecase/worker-wallet-usecases.spec.ts`
- **Scope category:** `none` (Logic điều phối usecase).
- **Human checkpoint:** `N/A`.
- **Shared contract and sync-back:** Tương tác với `WalletPort` và `WithdrawalRequestRepositoryPort`.
- **High-risk review route:** `Financial Coin Mutation, Balance Locking & Bank Payout Auditing`.
- **Post-code review:** `N/A`.
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T004-WAW — Xây dựng Admin Use Cases: `ListAdminWithdrawalsUseCase`, `ProcessWithdrawalPayoutUseCase` & `RejectWithdrawalPayoutUseCase`
- **Intent reference:** Kế thừa từ `PLAN.md` §2, §3.2, §3.3 và `SPEC.md` `REQ-WAW-011..021`. Triển khai các use case cho Quản trị viên đối soát, xác nhận chi trả hoặc từ chối hoàn Xu.
- **Input and expected outcome:**
  - *Input:* Chưa có use cases phục vụ nghiệp vụ đối soát và xử lý lệnh chi trả của Admin.
  - *Outcome:*
    - Tạo `src/usecase/list-admin-withdrawals.usecase.ts`: truy vấn danh sách yêu cầu rút tiền toàn hệ thống có phân trang (`page`, `limit`), lọc theo `status`, sắp xếp `created_at ASC` cho lệnh chờ đối soát.
    - Tạo `src/usecase/process-withdrawal-payout.usecase.ts`: kiểm tra trạng thái `PENDING_PAYOUT`, chuyển sang `PAID`, ghi nhận `paid_at`, `processed_by`, `payout_ref_code`, tất toán số Xu.
    - Tạo `src/usecase/reject-withdrawal-payout.usecase.ts`: kiểm tra trạng thái `PENDING_PAYOUT`, kiểm tra lý do từ chối (10 - 500 ký tự), chuyển sang `REJECTED`, thực thi hoàn 100% số Xu vào ví Worker và tạo giao dịch `REFUND`.
    - Viết unit tests kiểm thử use cases: `tests/unit/usecase/admin-withdrawal-usecases.spec.ts`.
- **Layer and file boundary:**
  - `src/usecase/list-admin-withdrawals.usecase.ts`
  - `src/usecase/process-withdrawal-payout.usecase.ts`
  - `src/usecase/reject-withdrawal-payout.usecase.ts`
  - `tests/unit/usecase/admin-withdrawal-usecases.spec.ts`
- **Owner and dependencies:** `@backend-agent` (Thực thi) / Admin (Accountable); `blockedBy: T002-WAW`.
- **Estimated effort:** 3.0 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:**
  - *Profile binding:* TypeScript thuần túy, Vitest.
  - *Exact command:* `npx vitest run tests/unit/usecase/admin-withdrawal-usecases.spec.ts`
- **Scope category:** `none`.
- **Human checkpoint:** `N/A`.
- **Shared contract and sync-back:** Tương tác với `WithdrawalRequestRepositoryPort` và `WalletPort`.
- **High-risk review route:** `Financial Coin Mutation, Balance Locking & Bank Payout Auditing`.
- **Post-code review:** `N/A`.
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T005-WAW — Triển khai Concurrency OCC Mutex & Atomic Transactions: Chống rút kép đồng thời, chống duyệt/từ chối đúp và Rollback an toàn
- **Intent reference:** Kế thừa từ `PLAN.md` §3.1, §7 và `SPEC.md` `REQ-WAW-005`, `REQ-WAW-016`, `REQ-WAW-021`, `NFR-RELI-01`, §8. Kiểm thử và bảo vệ toàn vẹn dữ liệu trong các kịch bản chạy đồng thời (Concurrency / Race Condition).
- **Input and expected outcome:**
  - *Input:* Nguy cơ race condition khi Worker bấm rút tiền 2 lần đồng thời, hoặc 2 Admin cùng thao tác trên một yêu cầu rút tiền.
  - *Outcome:*
    - Triển khai cơ chế Mutex Lock theo `worker_id` và `withdrawal_id` trong Repository.
    - Viết Integration Concurrency Tests: `tests/integration/concurrency/withdrawal-concurrency.spec.ts`:
      1. Worker có 20.000 Xu, gửi 2 request rút 15.000 Xu cùng lúc: Đúng 1 request thành công (`201 Created`), request còn lại bị từ chối với `409 PENDING_WITHDRAWAL_EXISTS` hoặc `400 INSUFFICIENT_WALLET_BALANCE`. Số dư ví không bị âm.
      2. 2 Admin cùng bấm duyệt chi trả (`PAID`) hoặc cùng từ chối (`REJECTED`) cho 1 yêu cầu: Đúng 1 request thành công, request còn lại trả về `409 WITHDRAWAL_ALREADY_PROCESSED`.
      3. Khi Admin từ chối, kiểm tra số dư ví Worker được cộng hoàn lại chính xác 100% không bị cộng thừa/thiếu.
- **Layer and file boundary:**
  - `src/infra/repositories/in-memory-withdrawal-request.repository.ts`
  - `src/infra/repositories/prisma-withdrawal-request.repository.ts`
  - `tests/integration/concurrency/withdrawal-concurrency.spec.ts`
- **Owner and dependencies:** `@tester-agent` (Thực thi) / Admin (Accountable); `blockedBy: T003-WAW, T004-WAW`.
- **Estimated effort:** 3.0 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:**
  - *Profile binding:* TypeScript, Vitest Concurrency Test.
  - *Exact command:* `npx vitest run tests/integration/concurrency/withdrawal-concurrency.spec.ts`
- **Scope category:** `none`.
- **Human checkpoint:** `N/A`.
- **Shared contract and sync-back:** Bảo đảm an toàn giao dịch ví và bất biến tài chính.
- **High-risk review route:** `Financial Coin Mutation, Balance Locking & Bank Payout Auditing`.
- **Post-code review:** `N/A`.
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T006-WAW — Xây dựng Interface HTTP Layer: Controllers, DTOs Zod, Guards & Routes Fastify
- **Intent reference:** Kế thừa từ `PLAN.md` §1.1, §4.3 và `SPEC.md` `REQ-WAW-001..021`. Xây dựng các tầng giao tiếp HTTP, kiểm thực dữ liệu đầu vào và phân quyền an toàn.
- **Input and expected outcome:**
  - *Input:* Chưa có Controllers, DTOs và Routes cho các nghiệp vụ Ví và Rút tiền.
  - *Outcome:*
    - Tạo `src/interface/http/dto/withdrawal.dto.ts`: Schemas Zod cho `createWithdrawalSchema` (amount >= 10000, bank_name, account_number 6-25 digits, account_holder_name), `rejectPayoutSchema` (rejection_reason 10-500 chars), `listWithdrawalsQuerySchema`.
    - Tạo `src/interface/http/guards/worker-auth.guard.ts`: xác thực vai trò `WORKER` (trả `403` nếu không phải Worker).
    - Tạo `src/interface/http/controllers/worker-wallet.controller.ts`: xử lý `getWallet`, `createWithdrawal`, `listMyWithdrawals`.
    - Tạo `src/interface/http/controllers/admin-withdrawal.controller.ts`: xử lý `listWithdrawals`, `confirmPayout`, `rejectPayout`.
    - Tạo `src/interface/http/routes/worker-wallet.routes.ts` & `src/interface/http/routes/admin-withdrawal.routes.ts`.
    - Đăng ký routes vào `src/app.ts` và DI cấu hình trong `src/server.ts`.
    - Viết integration test: `tests/integration/api/withdrawal-api.spec.ts` (kiểm tra đầy đủ 6 HTTP endpoints, headers phân quyền, validation errors và status codes 200, 201, 400, 403, 404, 409).
- **Layer and file boundary:**
  - `src/interface/http/dto/withdrawal.dto.ts`
  - `src/interface/http/guards/worker-auth.guard.ts`
  - `src/interface/http/controllers/worker-wallet.controller.ts`
  - `src/interface/http/controllers/admin-withdrawal.controller.ts`
  - `src/interface/http/routes/worker-wallet.routes.ts`
  - `src/interface/http/routes/admin-withdrawal.routes.ts`
  - `src/app.ts`
  - `src/server.ts`
  - `tests/integration/api/withdrawal-api.spec.ts`
- **Owner and dependencies:** `@backend-agent` (Thực thi) / Admin (Accountable); `blockedBy: T003-WAW, T004-WAW`.
- **Estimated effort:** 3.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:**
  - *Profile binding:* Fastify, Zod, Vitest API Inject.
  - *Exact command:* `npx vitest run tests/integration/api/withdrawal-api.spec.ts`
- **Scope category:** `shared/public contract`.
- **Human checkpoint:** `N/A`.
- **Shared contract and sync-back:** Đăng ký 6 endpoints mới vào hệ thống REST API của Jobzz.
- **High-risk review route:** `Financial Coin Mutation, Balance Locking & Bank Payout Auditing`.
- **Post-code review:** `required` (Thêm mới API endpoints tài chính và guards phân quyền).
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T007-WAW — Xây dựng Web UI Client: Tab "Ví & Rút tiền" cho Worker và Tab "Quản lý Chi trả" cho Admin
- **Intent reference:** Kế thừa từ `PLAN.md` §1.1, §4.5 và `SPEC.md` `REQ-WAW-022..026`. Xây dựng giao diện web tương tác mượt mà cho Worker và Admin.
- **Input and expected outcome:**
  - *Input:* Chưa có giao diện Ví & Rút tiền trên frontend.
  - *Outcome:*
    - Cập nhật `public/js/api.js`: thêm các phương thức `getWorkerWallet`, `createWithdrawal`, `getWorkerWithdrawals`, `getAdminWithdrawals`, `payWithdrawal`, `rejectWithdrawal`.
    - Tạo `public/js/components/worker-wallet-tab.js`:
      - Thẻ ví ATM mockup hiển thị số dư khả dụng, locked Xu, tổng rút.
      - Form rút tiền: dropdown chọn ngân hàng phổ biến (Vietcombank, MB, Techcombank...), ô nhập STK, tên chủ thẻ tự động uppercase, ô nhập số Xu kèm nút "Rút tất cả", realtime validation.
      - Bảng lịch sử các yêu cầu rút tiền của tôi (badge trạng thái PENDING_PAYOUT, PAID, REJECTED kèm lý do).
      - Bảng lịch sử biến động số dư ví (màu xanh cho thưởng, màu đỏ cho rút, màu cam cho hoàn tiền).
    - Tạo `public/js/components/admin-payouts-tab.js`:
      - Bảng danh sách chi trả cho Admin: tên Worker, ngân hàng, STK kèm nút sao chép 1-click, tên chủ thẻ, số tiền, ngày tạo, badge trạng thái.
      - Nút "Xác nhận đã chuyển khoản" (xanh lá) mở popup xác nhận đối soát STK.
      - Nút "Từ chối" (đỏ) mở modal nhập lý do từ chối (10-500 ký tự).
    - Cập nhật `public/index.html` và `public/js/app.js`: thêm nút điều hướng trên Navbar ("💰 Ví & Rút tiền" cho Worker, "💳 Quản lý Chi trả" cho Admin kèm badge số lượng chờ duyệt) và router chuyển tab.
    - Viết E2E UI test: `tests/e2e/withdrawal-ui.spec.ts`.
- **Layer and file boundary:**
  - `public/js/api.js`
  - `public/js/components/worker-wallet-tab.js`
  - `public/js/components/admin-payouts-tab.js`
  - `public/index.html`
  - `public/js/app.js`
  - `tests/e2e/withdrawal-ui.spec.ts`
- **Owner and dependencies:** `@frontend-agent` (Thực thi) / Admin (Accountable); `blockedBy: T006-WAW`.
- **Estimated effort:** 4.0 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:**
  - *Profile binding:* Native ES6 Modules (Zero TS syntax in client JS), Tailwind CSS, Vitest E2E DOM test.
  - *Exact command:* `npx vitest run tests/e2e/withdrawal-ui.spec.ts`
- **Scope category:** `none`.
- **Human checkpoint:** `N/A`.
- **Shared contract and sync-back:** Tích hợp giao diện client vào ứng dụng web SPA.
- **High-risk review route:** `N/A`.
- **Post-code review:** `N/A`.
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

### T008-WAW — Kiểm thử Toàn diện Hồi quy, Clean Architecture Audit & Pre-delivery Gate
- **Intent reference:** Kế thừa từ `PLAN.md` §6 và `CONSTITUTION.md` ARCH-01, SEC-01. Xác minh 100% hệ thống không phát sinh lỗi hồi quy, tuân thủ Clean Architecture và đạt chuẩn trước khi giao cho Human nghiệm thu.
- **Input and expected outcome:**
  - *Input:* Toàn bộ mã nguồn tính năng đã hoàn thiện tại các tác vụ T001..T007.
  - *Outcome:*
    - Chạy toàn bộ test suite của repository: 100% tests PASS (không có test nào bị skip hoặc fail).
    - Chạy TypeScript typecheck: `npx tsc --noEmit` đạt 0 lỗi.
    - Chạy production build: `npm run build` thành công xuất ra thư mục `dist/`.
    - Kiểm tra bảo mật Zero Secret Policy: không commit API keys, mật khẩu, private keys.
    - Chạy seed dữ liệu mẫu rút tiền trong `src/server.ts` để sẵn sàng demo cho Human kiểm thử trực tiếp trên trình duyệt.
- **Layer and file boundary:**
  - `src/server.ts`
  - Toàn bộ test suite trong `tests/`
- **Owner and dependencies:** `@tester-agent` (Thực thi) / Admin (Accountable); `blockedBy: T005-WAW, T007-WAW`.
- **Estimated effort:** 2.5 giờ.
- **Sizing signal:** `within-guideline`.
- **Profile binding and exact verification command:**
  - *Profile binding:* Vitest, TypeScript `tsc`.
  - *Exact command:* `npm test; npx tsc --noEmit; npm run build`
- **Scope category:** `none`.
- **Human checkpoint:** `required` (Biên bản nghiệm thu mã nguồn Post-code Review).
- **Shared contract and sync-back:** Hoàn tất toàn bộ tính năng `wallet-and-withdrawal`.
- **High-risk review route:** `Financial Coin Mutation, Balance Locking & Bank Payout Auditing`.
- **Post-code review:** `required`.
- **Execution readiness:** `single-owned; direct; exclusive boundary`.

---

## 3. Bản đồ Phụ thuộc Tác vụ (Task Dependency Graph)

```mermaid
graph TD
    T1[T001-WAW: Domain Layer & VOs] --> T2[T002-WAW: Ports & Repositories]
    T2 --> T3[T003-WAW: Worker Use Cases]
    T2 --> T4[T004-WAW: Admin Use Cases]
    T3 --> T5[T005-WAW: Concurrency & Atomic Lock]
    T4 --> T5
    T3 --> T6[T006-WAW: Interface HTTP & Fastify Routes]
    T4 --> T6
    T6 --> T7[T007-WAW: Web UI Client]
    T5 --> T8[T008-WAW: Full Verification Gate]
    T7 --> T8
```

---

## 4. AI Agent Recommendation

- **Trạng thái:** `PENDING HUMAN REVIEW`
- **Đề xuất:** Phê duyệt Danh mục Tác vụ `TASKS.md` v1.0.0 cho tính năng Ví Xu và Rút tiền về Ngân hàng (`wallet-and-withdrawal`). Toàn bộ 8 tác vụ (`T001-WAW` đến `T008-WAW`) đã được phân rã nguyên tử, xác định rõ ownership, dependencies, layer boundaries, sizing guideline, và lệnh kiểm định exact approved command theo chuẩn SDD.
- **Hành động tiếp theo sau khi Human phê duyệt:** Bắt đầu Pha 4–5 ADD: Điều phối và thực thi tác vụ (`/add-execute --feature=wallet-and-withdrawal --all`).

---

## 5. Human Final Review

- **Trạng thái:** `APPROVED`
- **Quyết định (Decision):** Duyệt TASKS.md wallet-and-withdrawal v1.0.0
- **Người duyệt (Reviewer):** Admin
- **Thời điểm duyệt (Reviewed at):** 2026-11-24T14:56:02+07:00
- **Hành động tiếp theo (Follow-up):** /add-execute --feature=wallet-and-withdrawal --all

