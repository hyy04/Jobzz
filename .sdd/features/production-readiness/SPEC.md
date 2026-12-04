# Đặc tả Yêu cầu Kỹ thuật: Sẵn sàng Hạ tầng Production & Vận hành 24/7 (production-readiness)

# Version: 1.0.0
# Status: APPROVED & LOCKED
# Feature Slug: production-readiness
# Depth: DETAILED
# Methodology Profile: Depth=DETAILED; Risk Posture=high; High-risk review route=Human Final Review tại từng cổng + Security Audit (SEC-01 zero secret leak, trustProxy non-prod isolation, Dockerfile non-root, render.yaml sync:false) + Post-code Review; Unresolved-decision owner=Tech Lead / Authorized Human Reviewer (@architecture-team)
# Architecture Profile: v1.1.0 (APPROVED — Fastify + PostgreSQL + Prisma + Zod + Vitest + Node.js v20+ built-in fetch + Docker/Node.js)
# Context Reference: .sdd/features/production-readiness/CONTEXT.md (APPROVED — 2026-12-04T21:31:50+07:00)

---

## 1. Ngữ cảnh, Mục tiêu & Clarification-First Assumptions

### 1.1 Mục tiêu
Hoàn thiện lớp hạ tầng sẵn sàng vận hành 24/7 trên Internet cho nền tảng Jobzz gồm: (1) lưu trữ ảnh bằng chứng vĩnh viễn trên Supabase Storage qua `StoragePort` bằng Node.js built-in `fetch` (0 third-party dependency mới) tự động fallback `LocalStorageAdapter` ở local; (2) bật `trustProxy` khi chạy production để nhận diện đúng IP thực của người dùng cho anti-brute-force rate limiter và nâng cấp `GET /health` kiểm tra thực tế kết nối DB cùng storage mode; (3) tự động hóa đóng gói và triển khai qua `package.json`, multi-stage `Dockerfile`, `render.yaml`, `.env.example` và `docs/deployment-guide.md`.

### 1.2 Quyết định đã chốt từ Context & Recorded Assumptions (Clarification-First)
- **Đã chốt (Human APPROVED trong `CONTEXT.md`):**
  - **Q1:** Dùng **Supabase Public Bucket** kèm tên tệp UUID ngẫu nhiên (`proof-<uuid><ext>`) để trả URL tĩnh bền vững tương thích 100% `StoragePort` & `SubmittedProofItem`.
  - **Q2:** Bổ sung đầy đủ `postinstall` (`prisma generate`), `db:generate`, `db:push`, `db:migrate:deploy` trong `package.json`, kèm quy trình backup & rollback trong `docs/deployment-guide.md` (không sửa schema bảng nghiệp vụ).
  - **Q3–Q6:** Fail-fast khi cấu hình Supabase nửa vời + tùy chọn `REQUIRE_CLOUD_STORAGE=true`; `trustProxy` tự bật trên production (tùy chỉnh qua `TRUST_PROXY`); `/health` tương thích ngược trả HTTP `200`/`503` kèm DB + storage mode không lộ secret; `Dockerfile` multi-stage dựa trên `node:20-slim` chạy `USER node`.
- **Recorded Assumptions kỹ thuật bổ sung (xác nhận khi duyệt Spec):**
  1. *Timeout upload Cloud Storage:* Giới hạn `15_000 ms` (`15s`) cho mỗi lời gọi `fetch` tới Supabase Storage để tránh treo request khi mạng gặp sự cố.
  2. *Timeout kiểm tra DB tại `/health`:* Giới hạn `3_000 ms` (`3s`) cho truy vấn ping `SELECT 1` để health probe của Render/Load Balancer luôn phản hồi nhanh.
  3. *Đường dẫn đối tượng trên Bucket:* Lưu tại khóa `proofs/proof-<uuid><ext>` với header `x-upsert: false`; URL công khai có dạng `<SUPABASE_URL>/storage/v1/object/public/<bucket>/proofs/proof-<uuid><ext>`.
  4. *Kiểm định định dạng `SUPABASE_URL` & tên Bucket:* `SUPABASE_URL` phải dùng giao thức `https://` (chỉ cho phép `http://localhost` hoặc `http://127.0.0.1` trong môi trường non-production để test); tên bucket chỉ chứa `[a-zA-Z0-9._-]` (1–63 ký tự) chống path injection.

---

## 2. Tác nhân & Ma trận Trách nhiệm (Actors & Roles)

| Tác nhân | Vai trò | Quyền & Tương tác chính |
| :--- | :--- | :--- |
| **Người làm (`WORKER`)** | Người dùng cuối | Tải ảnh bằng chứng qua `POST /api/v1/uploads/proof-image`; nhận URL bền vững từ Cloud Storage (hoặc local khi dev); đăng nhập bị giới hạn theo đúng IP thật. |
| **Quản trị viên (`ADMIN`)** | Vận hành nghiệp vụ | Xem trực tiếp ảnh bằng chứng từ URL bền vững khi duyệt bài nộp; đăng nhập `/admin` được bảo vệ chống brute-force theo đúng IP thật. |
| **Người vận hành (`OPERATOR`)** | DevOps / Chủ nền tảng | Cấu hình biến môi trường bí mật trên Render/Docker, chạy lệnh đồng bộ DB sau khi backup, theo dõi `GET /health` và thực hiện deploy/rollback theo `docs/deployment-guide.md`. |
| **Hệ thống Giám sát / Proxy (`PROBE`)** | Reverse Proxy & Health Monitor | Chuyển tiếp header `X-Forwarded-For` tới ứng dụng và gọi định kỳ `GET /health` (không cần đăng nhập) để xác nhận readiness/liveness. |

---

## 3. Yêu cầu Chức năng (Functional Requirements — EARS)

### 3.1 Lưu trữ Ảnh Đám mây (`SupabaseStorageAdapter`) & Chọn Chế độ Lưu trữ
- **`REQ-PROD-001` (Event-driven):** **WHEN** ứng dụng khởi tạo với đầy đủ 3 biến hợp lệ `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` và `SUPABASE_STORAGE_BUCKET`, the system **SHALL** khởi tạo `SupabaseStorageAdapter` triển khai `StoragePort` sử dụng Node.js built-in `fetch` (0 third-party dependency mới) và đặt chế độ lưu trữ hiện hành là `supabase`.
- **`REQ-PROD-002` (Event-driven):** **WHEN** `SupabaseStorageAdapter.saveFile()` nhận tệp hợp lệ (`image/png`, `image/jpeg`, `image/webp`; kích thước `<= 5MB`), the system **SHALL** sinh tên tệp UUID ngẫu nhiên (`proof-<uuid><ext>`), gửi HTTP `POST` tới `<SUPABASE_URL>/storage/v1/object/<bucket>/proofs/<fileName>` kèm header `Authorization: Bearer <key>`, `apikey: <key>`, `Content-Type: <mimeType>`, `x-upsert: false` (timeout `<= 15s`), và trả về `SaveFileResult` với `fileUrl = "<SUPABASE_URL>/storage/v1/object/public/<bucket>/proofs/<fileName>"`, `fileName`, `fileSize`, `mimeType`.
- **`REQ-PROD-003` (Unwanted):** **IF** tệp truyền vào `SupabaseStorageAdapter.saveFile()` có MIME type nằm ngoài `['image/png', 'image/jpeg', 'image/webp']` hoặc kích thước vượt quá `5 * 1024 * 1024` bytes, **THEN** the system **SHALL** từ chối ngay trước khi gọi mạng bằng `InvalidFileTypeError` (`400`) hoặc `FileTooLargeError` (`400`).
- **`REQ-PROD-004` (Unwanted):** **IF** lời gọi HTTP tới Supabase Storage trả mã khác `2xx`, gặp lỗi mạng hoặc vượt quá timeout `15s`, **THEN** the system **SHALL** ném lỗi ứng dụng `StorageUploadError` (HTTP `502`, mã `STORAGE_UPLOAD_FAILED`) với thông báo an toàn và tuyệt đối không ghi hoặc trả `SUPABASE_SERVICE_ROLE_KEY` hay header xác thực vào log/response.
- **`REQ-PROD-005` (State-driven):** **WHILE** cả 3 biến Supabase đều không được thiết lập và `REQUIRE_CLOUD_STORAGE !== 'true'`, the system **SHALL** tự động sử dụng `LocalStorageAdapter` (chế độ lưu trữ `local`), đồng thời xuất cảnh báo rõ ràng trên console khi `NODE_ENV === 'production'`.
- **`REQ-PROD-006` (Unwanted):** **IF** chỉ khai báo 1 hoặc 2 trong 3 biến Supabase (cấu hình nửa vời), hoặc `SUPABASE_URL` không đúng định dạng URL an toàn (`https://` trên production), hoặc `SUPABASE_STORAGE_BUCKET` chứa ký tự không hợp lệ, hoặc `REQUIRE_CLOUD_STORAGE === 'true'` mà thiếu cấu hình Supabase, **THEN** the system **SHALL** dừng khởi chạy ngay lập tức (fail-fast) bằng `StorageConfigError` không lộ secret.

### 3.2 Bảo mật Reverse Proxy (`trustProxy`)
- **`REQ-PROD-007` (State-driven):** **WHILE** `NODE_ENV === 'production'` (và `TRUST_PROXY !== 'false'`) hoặc biến `TRUST_PROXY` được đặt tường minh (`'true'` hoặc số nguyên hop `1..10`), the system **SHALL** bật `trustProxy` tương ứng khi khởi tạo HTTP server để `request.ip` phản ánh đúng địa chỉ IP gốc của client từ `X-Forwarded-For` và truyền IP đó vào cơ chế chống brute-force (`LoginThrottlePort`).
- **`REQ-PROD-008` (State-driven):** **WHILE** `NODE_ENV !== 'production'` và không đặt `TRUST_PROXY`, the system **SHALL** giữ `trustProxy = false` để ngăn giả mạo header `X-Forwarded-For` ở môi trường không đứng sau proxy.
- **`REQ-PROD-009` (Unwanted):** **IF** biến `TRUST_PROXY` chứa giá trị không hợp lệ (không thuộc `'true'`, `'false'`, hoặc số nguyên trong khoảng `1..10`), **THEN** the system **SHALL** dừng khởi chạy ngay lập tức (fail-fast) với `RuntimeConfigError`.

### 3.3 Quan sát Sức khỏe Hệ thống (`GET /health`)
- **`REQ-PROD-010` (Event-driven):** **WHEN** nhận yêu cầu `GET /health` và cơ sở dữ liệu hoạt động bình thường (chế độ PostgreSQL thực thi thành công kiểm tra kết nối `SELECT 1` trong `<= 3s`, hoặc đang chạy chế độ `in-memory`), the system **SHALL** trả về HTTP `200 OK` gồm `status: 'UP'`, `service`, `timestamp`, `environment`, `database: { mode, status, latency_ms }` và `storage: { mode: 'supabase' | 'local' }`.
- **`REQ-PROD-011` (Unwanted):** **IF** ứng dụng chạy ở chế độ PostgreSQL và kiểm tra kết nối DB tại `GET /health` gặp lỗi hoặc quá timeout `3s`, **THEN** the system **SHALL** trả về HTTP `503 Service Unavailable` với `status: 'DEGRADED'`, `database: { mode: 'postgresql', status: 'disconnected', latency_ms }`, `storage: { mode }` và tuyệt đối không tiết lộ `DATABASE_URL`, thông tin xác thực DB hay stack trace.
- **`REQ-PROD-012` (Ubiquitous):** The system **SHALL** giữ `GET /health` là endpoint công khai (không yêu cầu đăng nhập) và bảo toàn các trường tương thích ngược `status`, `service`, `timestamp`.

### 3.4 Tự động hóa Đóng gói, Scripts, `.env.example` & Tài liệu Triển khai
- **`REQ-PROD-013` (Ubiquitous):** The project manifest (`package.json`) **SHALL** định nghĩa đầy đủ các script vận hành chuẩn an toàn: `postinstall` (`prisma generate`), `db:generate` (`prisma generate`), `db:push` (`prisma db push --skip-generate`), `db:migrate:deploy` (`prisma migrate deploy`), giữ nguyên các script hiện có (`build`, `start`, `test`, `typecheck`) và không thêm third-party runtime dependency mới.
- **`REQ-PROD-014` (Ubiquitous):** The repository **SHALL** cung cấp `Dockerfile` multi-stage dựa trên `node:20-slim` (có `openssl` và `ca-certificates` tương thích Prisma), tách biệt stage builder và stage runtime, chạy tiến trình bằng người dùng không có quyền root (`USER node`), khai báo `HEALTHCHECK` tới `/health`, loại bỏ `tests/` và `.env` khỏi image cuối thông qua `.dockerignore`.
- **`REQ-PROD-015` (Ubiquitous):** The repository **SHALL** cung cấp `render.yaml` mô tả Web Service dùng `Dockerfile`, cấu hình `healthCheckPath: /health`, đặt `NODE_ENV=production`, `TRUST_PROXY=true`, `REQUIRE_CLOUD_STORAGE=true`, và bắt buộc `sync: false` cho toàn bộ biến chứa bí mật hoặc cấu hình môi trường riêng (`DATABASE_URL`, `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`).
- **`REQ-PROD-016` (Ubiquitous):** The repository **SHALL** cập nhật đầy đủ `.env.example` (mô tả rõ từng nhóm biến: App/Proxy, Database, Auth/Admin, Supabase Storage, không chứa giá trị thật) và tạo `docs/deployment-guide.md` hướng dẫn từng bước thiết lập PostgreSQL, Supabase Storage Public Bucket, triển khai Render/Docker, quy trình backup + đồng bộ schema DB + rollback (`DB-S-05`, `DB-S-06`), và danh mục kiểm chứng sau triển khai.

---

## 4. Yêu cầu Phi chức năng (Non-Functional Requirements)

- **`NFR-SEC-01` (Zero Secret Leak):** `0` khóa bí mật thật (`SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_PASSWORD`) xuất hiện trong mã nguồn, `Dockerfile`, `render.yaml`, `.env.example`, `docs/deployment-guide.md`, log ứng dụng hoặc JSON response của `/health` và lỗi upload (`CONSTITUTION.md` SEC-01).
- **`NFR-PERF-01` (Health Latency & Timeout):** `GET /health` phản hồi p95 `< 50ms` ở chế độ In-Memory và có ngưỡng timeout cứng `<= 3_000 ms` khi kiểm tra kết nối PostgreSQL; upload lên Supabase Storage có ngưỡng timeout cứng `<= 15_000 ms`.
- **`NFR-REL-01` (Backward Compatibility & Offline Tests):** `100%` bộ test hiện có (40 files, 284 tests) cùng toàn bộ test mới cho `production-readiness` chạy PASS hoàn toàn offline không cần kết nối Internet hay tài khoản Supabase thật.
- **`NFR-MNT-01` (Zero New Dependency & File Sizing):** `0` third-party dependency mới trong `package.json`; mỗi source file mới/chỉnh sửa tuân thủ giới hạn `<= 200` dòng và method `<= 50` dòng (`global.md` §3).

---

## 5. Mô hình Dữ liệu & Cấu hình (Technology-Neutral Contracts)

- **`StorageRuntimeConfig`:**
  - `mode`: `'supabase' | 'local'`
  - `requireCloudStorage`: `boolean`
  - `supabase`: `{ url: string; serviceRoleKey: string; bucket: string; timeoutMs: number } | null`
- **`ProxyRuntimeConfig`:**
  - `trustProxy`: `boolean | number` (mặc định `true` khi `NODE_ENV=production`, `false` ở non-production, hoặc theo `TRUST_PROXY`)
- **`HealthStatusResponse`:**
  ```json
  {
    "status": "UP | DEGRADED",
    "service": "Jobzz Bounty Task Platform",
    "timestamp": "ISO-8601 UTC",
    "environment": "development | test | production",
    "database": {
      "mode": "postgresql | in-memory",
      "status": "connected | disconnected | in-memory",
      "latency_ms": 0
    },
    "storage": {
      "mode": "supabase | local"
    }
  }
  ```
- **Lưu ý Schema DB:** Không thay đổi bất kỳ bảng dữ liệu nào trong `prisma/schema.prisma` (`DATA-01` giữ nguyên toàn vẹn).

---

## 6. Hợp đồng Xử lý Lỗi (Error Handling Contract — `ENG-02`)

Định dạng phản hồi HTTP lỗi chuẩn: `{ "success": false, "error": { "code": "<ERROR_CODE>", "message": "<safe_vi_message>" } }`.

| Tình huống | Loại lỗi / HTTP | Mã lỗi (`code`) | Hành vi an toàn |
| :--- | :--- | :--- | :--- |
| Ảnh sai MIME (`png/jpeg/webp`) | HTTP `400` | `INVALID_FILE_TYPE` | Chặn trước khi gọi `fetch` |
| Ảnh vượt quá `5MB` | HTTP `400` | `FILE_TOO_LARGE` | Chặn trước khi gọi `fetch` |
| Supabase HTTP != 2xx / network / timeout `15s` | HTTP `502` | `STORAGE_UPLOAD_FAILED` | Trả thông báo chung an toàn; không lộ URL nội bộ hoặc service key |
| Thiếu một phần bộ biến Supabase / sai định dạng / `REQUIRE_CLOUD_STORAGE=true` không có cấu hình | Startup Fail-Fast | `STORAGE_CONFIG_ERROR` | Dừng khởi chạy trước khi mở port; không in giá trị key |
| Giá trị `TRUST_PROXY` không hợp lệ | Startup Fail-Fast | `RUNTIME_CONFIG_ERROR` | Dừng khởi chạy trước khi mở port |
| DB PostgreSQL mất kết nối / timeout `3s` tại `/health` | HTTP `503` | `status: "DEGRADED"` | Không trả stack trace hay connection string |

---

## 7. Tiêu chí Nghiệm thu (BDD) & Adversarial Quality Pass

### 7.1 Acceptance Criteria (BDD)
- **AC-01 (Upload lên Supabase Storage thành công):** Given cấu hình đầy đủ `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`, When Worker tải ảnh PNG `<= 5MB` qua `POST /api/v1/uploads/proof-image`, Then adapter gọi `fetch` tới `/storage/v1/object/<bucket>/proofs/proof-<uuid>.png` với `Authorization`/`apikey` đúng và trả HTTP `201` có `file_url` bắt đầu bằng `<SUPABASE_URL>/storage/v1/object/public/<bucket>/proofs/`.
- **AC-02 (Fallback Local & Chặn cấu hình nửa vời):** Given không có biến Supabase ở local, When khởi tạo app, Then `/health` báo `storage.mode = "local"` và upload dùng `LocalStorageAdapter`; Given chỉ đặt `SUPABASE_URL` mà thiếu `SUPABASE_SERVICE_ROLE_KEY`, When khởi tạo app, Then ném `StorageConfigError` fail-fast.
- **AC-03 (TrustProxy đọc đúng IP thật cho Rate Limiter):** Given app chạy với `trustProxy` bật (`NODE_ENV=production` hoặc `TRUST_PROXY=true`), When 5 request đăng nhập sai gửi kèm `X-Forwarded-For: 203.0.113.10`, Then lần thứ 6 từ `203.0.113.10` bị chặn `429 AUTH_TOO_MANY_ATTEMPTS`, trong khi request từ `203.0.113.99` (cùng proxy socket) không bị chặn oan.
- **AC-04 (Deep Health Check `200` / `503`):** Given chế độ PostgreSQL với ping DB thành công, When gọi `GET /health`, Then trả HTTP `200` với `status: "UP"`, `database.status: "connected"`, `storage.mode`; Given ping DB ném lỗi hoặc timeout, When gọi `GET /health`, Then trả HTTP `503` với `status: "DEGRADED"`, `database.status: "disconnected"` và không chứa `DATABASE_URL` trong body.
- **AC-05 (Packaging & Runbook đầy đủ):** Given các tệp `package.json`, `Dockerfile`, `.dockerignore`, `render.yaml`, `.env.example`, `docs/deployment-guide.md`, When rà soát tự động & thủ công, Then có đủ `postinstall`, `db:push`, `db:migrate:deploy`, multi-stage `USER node`, `sync: false` cho toàn bộ biến bí mật, `0` secret thật, và `npx tsc --noEmit` + `npx vitest run` PASS 100%.

### 7.2 Adversarial Quality Pass (Pre-mortem & Domain Walkthrough)
| # | Kịch bản sự cố (Pre-mortem / Walkthrough) | Tác động | Disposition |
| :--- | :--- | :--- | :--- |
| **F1** | Quên khai báo `SUPABASE_STORAGE_BUCKET` trên Render nhưng đã đặt `SUPABASE_URL`; app âm thầm fallback `LocalStorageAdapter` | Mất toàn bộ ảnh bằng chứng sau lần redeploy đầu tiên | **Clarified rule:** `REQ-PROD-006` fail-fast ngay khi cấu hình nửa vời hoặc bật `REQUIRE_CLOUD_STORAGE=true`. |
| **F2** | Supabase trả HTTP 403/500 và adapter in nguyên lỗi/header vào log hoặc API response | Rò rỉ `SUPABASE_SERVICE_ROLE_KEY` (toàn quyền DB/Storage) | **Clarified rule:** `REQ-PROD-004`, `NFR-SEC-01` chỉ trả `StorageUploadError` an toàn, tuyệt đối không log header/key. |
| **F3** | Kẻ tấn công ở môi trường không có proxy gửi giả `X-Forwarded-For` ngẫu nhiên mỗi request để né rate limit | Vô hiệu hóa chống brute-force mật khẩu | **Clarified rule:** `REQ-PROD-008` giữ `trustProxy = false` ở non-production trừ khi bật tường minh; ghi rõ trong `docs/deployment-guide.md` chỉ bật `TRUST_PROXY` phía sau reverse proxy chuẩn. |
| **F4** | `GET /health` gọi query DB bị treo vô hạn khi PostgreSQL đang khởi động lại | Kiệt quệ connection pool và làm treo health probe | **Clarified rule:** `REQ-PROD-011`, `NFR-PERF-01` áp timeout cứng `3_000 ms` bằng `Promise.race` / abort timer, trả `503 DEGRADED`. |
| **F5** | `Dockerfile` chạy `npm run build` lỗi vì `tsconfig.json` include `tests/`, hoặc image cuối bị phình nặng và chạy quyền `root` | Lỗi build container trên Render hoặc rủi ro leo thang đặc quyền container | **Clarified rule:** `REQ-PROD-014` dùng multi-stage `node:20-slim` (`builder` cài full deps để build, `runtime` chỉ copy `dist/src`, `public`, `prisma` + `npm ci --omit=dev` + `USER node`). |
| **F6** | Chạy lệnh đồng bộ schema DB production mà không backup trước dẫn tới mất dữ liệu | Mất dữ liệu người dùng/ví Xu trên production (`DB-S-05/06`) | **Clarified rule:** `REQ-PROD-013`, `REQ-PROD-016` cấm cờ phá hủy dữ liệu (`--accept-data-loss`/`--force-reset`) và ghi quy trình backup/rollback bắt buộc trong `docs/deployment-guide.md`. |

---

## 8. Out of Scope & Feature Lock

- **Out of Scope:** Không tự thực thi deploy lên Render/Supabase hay `git push`; không sửa lược đồ bảng dữ liệu `prisma/schema.prisma`; không thêm Redis distributed rate limiter; không tạo CI/CD GitHub Actions hoặc hệ thống APM; không làm garbage collector dọn ảnh cũ; không triển khai Private Signed URL.

## Feature Lock
- **Locked scope:** Toàn bộ `REQ-PROD-001`..`REQ-PROD-016`, `NFR-SEC-01`, `NFR-PERF-01`, `NFR-REL-01`, `NFR-MNT-01`, các cấu trúc `StorageRuntimeConfig`, `ProxyRuntimeConfig`, `HealthStatusResponse`, hợp đồng lỗi `StorageUploadError`/`StorageConfigError`/`RuntimeConfigError`, cùng bộ artifact `package.json`, `Dockerfile`, `.dockerignore`, `render.yaml`, `.env.example`, `docs/deployment-guide.md` và test tương ứng.
- **Deferred work:** Private Signed URL cho ảnh bằng chứng, Redis rate limiter đa node, GitHub Actions CI/CD, APM/Prometheus monitoring, dọn ảnh mồ côi định kỳ, initial SQL migration folder (khi team chuyển hẳn sang `migrate dev/deploy`).
- **Change path:** `/sdd-update --feature=production-readiness --artifact=spec --bump=<patch|minor|major> --reason="..."`
- **Lock boundary:** Chỉ khóa phạm vi feature `production-readiness`; không khóa các feature độc lập khác.

---

## Changelog
- **v1.0.0 (2026-12-04):** Khởi tạo đặc tả EARS (`DETAILED`) cho tính năng Sẵn sàng Hạ tầng Production & Vận hành 24/7 (`production-readiness`).

## AI Agent Recommendation
- Status: PENDING HUMAN REVIEW
- Scope: `.sdd/features/production-readiness/SPEC.md` v1.0.0 (`Status: DRAFT`, `Depth: DETAILED`)
- Recommendation: Phê duyệt và khóa (`APPROVED & LOCKED`) đặc tả `SPEC.md` v1.0.0 cho `production-readiness` để chuyển sang Pha 2 `/sdd-plan --feature=production-readiness`. Toàn bộ 8 thành phần Spec, 16 yêu cầu EARS (đủ cặp Happy/Unwanted), 4 NFR đo được, 6 kịch bản Adversarial Quality Pass và Feature Lock đã hoàn thiện gọn trong giới hạn <= 300 dòng.
- Evidence: Kế thừa `.sdd/features/production-readiness/CONTEXT.md` (`APPROVED`, Admin, `2026-12-04T21:31:50+07:00`), đối chiếu `CONSTITUTION.md` v1.1.0, `.sdd/architecture-profile.md` v1.1.0 (`APPROVED`), `.sdd/constraints/{global,business,safety}.md`, `src/usecase/ports/storage.port.ts`, `src/infra/storage/local-storage.adapter.ts`, `src/app.ts`, `package.json`, `tsconfig.json`.
- Risks and assumptions: Rủi ro mức `high` liên quan bảo mật `SUPABASE_SERVICE_ROLE_KEY`, cấu hình `trustProxy` và vận hành DB production. Đã ghi rõ 4 recorded assumptions kỹ thuật ở mục 1.2 (timeout upload 15s, timeout health DB ping 3s, khóa đối tượng `proofs/proof-<uuid><ext>` với `x-upsert: false`, và kiểm định URL/bucket an toàn).
- Alternatives considered: (1) Cài `@supabase/supabase-js` thay vì native `fetch` — bị loại vì phát sinh dependency ngoài và cần cập nhật lại Architecture Profile; (2) Để `/health` luôn trả HTTP 200 kể cả khi DB lỗi — bị loại vì Render không phát hiện được sự cố mất DB.
- Required human decision: Human Reviewer xác nhận 4 recorded assumptions ở mục 1.2, 16 yêu cầu EARS, hợp đồng lỗi và phê duyệt khóa Spec (`APPROVED & LOCKED`) qua `/sdd-review`.

## Human Final Review
- Status: APPROVED
- Decision: Phê duyệt và khóa SPEC.md production-readiness v1.0.0, đồng ý 4 recorded assumptions mục 1.2, 16 yêu cầu EARS, Error Contract và Feature Lock.
- Reviewer: Admin
- Reviewed at: 2026-12-04T21:41:49+07:00
- Follow-up: /sdd-plan --feature=production-readiness
