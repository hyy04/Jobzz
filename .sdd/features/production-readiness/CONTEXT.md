# Ngữ cảnh tính năng: Sẵn sàng Hạ tầng Production & Vận hành 24/7 (production-readiness)

# Version: 1.0.0
# Status: PENDING HUMAN REVIEW
# Feature Slug: production-readiness
# Owner: Platform & Infrastructure Team (@architecture-team)
# Mô hình: Chuẩn hóa lưu trữ tệp bền vững ngoài máy chủ, bảo mật mạng sau Reverse Proxy, quan sát sức khỏe hệ thống (Health Check) và tự động hóa đóng gói/triển khai để đưa nền tảng Jobzz vận hành ổn định 24/7 trên Internet.

---

## 1. Intent Packet

- **WHAT:** Hoàn thiện năng lực sẵn sàng vận hành trên môi trường Production Internet cho nền tảng Jobzz qua 3 nhóm hành vi quan sát được:
  1. **Lưu trữ ảnh bằng chứng bền vững (Durable Cloud Proof Storage & Local Fallback):**
     - Ảnh bằng chứng do Worker tải lên (`UploadProofImageUseCase` qua `StoragePort`) được lưu trữ vĩnh viễn trên dịch vụ lưu trữ đối tượng đám mây (Cloud Object Storage) thay vì phụ thuộc ổ đĩa tạm (ephemeral disk) của container/PaaS, đảm bảo ảnh không bị mất sau khi khởi động lại hoặc triển khai phiên bản mới.
     - Trả về URL truy cập ảnh ổn định, tương thích trực tiếp với quy trình nộp bài (`SubmittedProofItem`) và giao diện duyệt bài của Admin mà không phá vỡ trải nghiệm hiện hữu.
     - Tự động chuyển sang chế độ lưu trữ đám mây khi có cấu hình môi trường đầy đủ và tự động lùi về lưu trữ cục bộ (Local Storage) khi phát triển/kiểm thử tại máy cục bộ, giữ nguyên ràng buộc 0 dependency bên thứ ba mới.
  2. **Bảo mật kết nối sau Reverse Proxy & Quan sát sức khỏe hệ thống (Proxy Security & Deep Health Observability):**
     - Khi chạy trên môi trường Production phía sau Reverse Proxy / Load Balancer, hệ thống tin cậy header chuyển tiếp IP chuẩn để nhận diện đúng địa chỉ IP thực của người dùng cuối — bảo đảm cơ chế chống dò mật khẩu (Login Rate Limiting) hoạt động chính xác theo từng người dùng thay vì gom chung IP của proxy.
     - Endpoint kiểm tra sức khỏe (`/health`) báo cáo rõ trạng thái kết nối cơ sở dữ liệu thực tế (đang kết nối PostgreSQL, mất kết nối, hay đang chạy chế độ cục bộ In-Memory) và chế độ lưu trữ tệp đang kích hoạt (Cloud hay Local), trả mã trạng thái phản ánh đúng sức khỏe hệ thống mà không để lộ bất kỳ thông tin nhạy cảm nào.
  3. **Tự động hóa Đóng gói, Đồng bộ Schema & Tài liệu Triển khai (Reproducible Build, Packaging & Deployment Runbook):**
     - Cung cấp kịch bản vòng đời cài đặt/xây dựng và đồng bộ lược đồ cơ sở dữ liệu chuẩn hóa, giảm thao tác thủ công dễ sai sót khi triển khai.
     - Cung cấp cấu hình đóng gói container nhẹ, an toàn (multi-stage, người dùng không phải root) và tệp khai báo hạ tầng triển khai đám mây (Infrastructure-as-Code) sẵn sàng sử dụng.
     - Cung cấp đầy đủ danh mục biến môi trường mẫu (không chứa giá trị bí mật thật) và tài liệu hướng dẫn triển khai từng bước từ đầu đến khi vận hành 24/7 (bao gồm kiểm chứng sau triển khai và quy trình sao lưu/khôi phục).

- **WHY:**
  1. *Nguy cơ mất toàn bộ ảnh bằng chứng khi đưa lên PaaS/Container:* Hiện `src/app.ts` đang gắn cứng `LocalStorageAdapter` lưu ảnh vào `public/uploads/proofs/`. Trên các nền tảng PaaS phổ biến (như Render, container không gắn persistent disk), hệ thống tệp cục bộ là tạm thời (ephemeral) và sẽ bị xóa sạch mỗi lần redeploy hoặc restart, làm hỏng toàn bộ bài nộp chờ Admin duyệt và lịch sử đối soát.
  2. *Lỗ hổng/sai lệch chống brute-force phía sau Reverse Proxy:* Hiện `Fastify({ logger: false })` chưa bật `trustProxy`. Khi vận hành sau Reverse Proxy HTTPS trên Internet, mọi request có thể dùng chung IP nội bộ của proxy, khiến bộ giới hạn đăng nhập (`InMemoryLoginThrottleAdapter` dùng khóa `(identifier, clientIp)`) nhận sai IP thật hoặc làm giảm hiệu lực cô lập nguồn tấn công.
  3. *Thiếu tín hiệu sức khỏe thực tế cho hệ thống giám sát 24/7:* Endpoint `/health` hiện luôn trả cứng `{ status: 'UP' }` ngay cả khi cơ sở dữ liệu PostgreSQL bị ngắt kết nối, khiến load balancer/monitoring không phát hiện được sự cố sớm.
  4. *Chưa có quy trình build/deploy lặp lại được:* Dự án hiện chưa có `postinstall` sinh Prisma Client, chưa có script DB production, chưa có `Dockerfile`, chưa có `render.yaml` và chưa có `docs/deployment-guide.md`.

- **Definition of Done (DoD):**
  1. Khi có đầy đủ biến môi trường Cloud Storage hợp lệ, upload ảnh bằng chứng đi qua adapter lưu trữ đám mây (không dùng thư viện bên thứ ba ngoài Node.js built-in) và trả URL hợp lệ dùng được ngay trong luồng nộp bài/duyệt bài; khi chạy local/test không có cấu hình cloud, hệ thống tự động dùng `LocalStorageAdapter` như hiện tại.
  2. Khi cấu hình Cloud Storage bị thiếu một phần (cấu hình nửa vời) hoặc không hợp lệ, hệ thống phát hiện rõ ràng theo chính sách cấu hình an toàn, tuyệt đối không rò rỉ khóa bí mật vào log hay error response (`SEC-01`).
  3. Ở chế độ Production (`NODE_ENV=production`), ứng dụng xử lý đúng `X-Forwarded-For` qua `trustProxy` để `request.ip` phản ánh IP thật của client cho cơ chế giới hạn đăng nhập; kiểm thử tự động xác minh hành vi này.
  4. Endpoint `GET /health` báo rõ trạng thái DB (thực hiện kiểm tra kết nối thật ở chế độ PostgreSQL và phản ánh đúng chế độ In-Memory khi chạy local) cùng chế độ lưu trữ (`supabase` / `local`), trả HTTP `503` khi DB gặp lỗi kết nối và không lộ secret/connection string.
  5. `package.json`, `Dockerfile` (multi-stage, gọn nhẹ, chạy non-root), `render.yaml`, `.env.example` và `docs/deployment-guide.md` đầy đủ, nhất quán với nhau và không chứa bất kỳ secret thật nào.
  6. Toàn bộ kiểm thử tự động cũ và mới đạt 100% PASS cùng typecheck theo exact command trong Architecture Profile (`npx tsc --noEmit`, `npx vitest run`), với 0 third-party dependency mới.

- **Boundaries (Phạm vi bao gồm):**
  - Adapter lưu trữ ảnh bằng chứng đám mây (triển khai `StoragePort` hiện có bằng Node.js built-in `fetch`) và bộ nạp cấu hình / factory chọn adapter tự động (`Supabase` vs `Local`).
  - Cấu hình `trustProxy` có kiểm soát theo môi trường trong bootstrap ứng dụng Fastify.
  - Nâng cấp `GET /health` kiểm tra thực tế kết nối DB (có timeout hợp lý) và báo chế độ storage/DB không rò rỉ thông tin nhạy cảm.
  - Cập nhật `package.json` (`postinstall`, script DB production), tạo `Dockerfile`, `.dockerignore` (nếu cần), `render.yaml`, cập nhật `.env.example`, và soạn `docs/deployment-guide.md`.
  - Bổ sung unit/integration tests cho Cloud Storage adapter (mock `fetch`), factory chọn storage, `trustProxy` IP resolution và `/health` (DB healthy / DB down / In-Memory / storage modes).

- **Exclusions (Phạm vi loại trừ / Giai đoạn sau):**
  - Không thực thi lệnh deploy thực tế lên Render/Supabase, không thao tác tài khoản cloud thật và không `git push` tự động (`AGT-S-03`).
  - Không thay đổi lược đồ bảng dữ liệu nghiệp vụ (`prisma/schema.prisma`) và không xóa/di chuyển ảnh đã tải lên ở máy local cũ.
  - Không triển khai Redis / distributed rate-limiting hoặc multi-region CDN custom domain (nằm ngoài Architecture Profile hiện tại).
  - Không xây dựng pipeline CI/CD GitHub Actions hoàn chỉnh hay hệ thống APM/Prometheus/Grafana (có thể bổ sung ở feature Observability/CI riêng).
  - Không thêm cơ chế xóa ảnh tự động theo vòng đời (GC orphan proofs) trong phạm vi đợt này.

- **Decision owner:** Tech Lead & Platform Owner (`@architecture-team` — theo `Project Ownership: team` trong `.sdd/shared_context.md`).

---

## 2. Hồ sơ Kiến trúc & Chứng cứ Repository (Architecture Profile Preflight)

- **Architecture Profile tham chiếu:** `.sdd/architecture-profile.md` v1.1.0 (`Status: APPROVED`, duyệt ngày `2026-11-19T15:14:21+07:00`).
- **Core-only baseline:** TypeScript + Node.js (`v20+ LTS`) + Clean Architecture / Hexagonal (`src/domain/`, `src/usecase/`, `src/interface/`, `src/infra/`, `src/shared/`, `tests/`).
- **Approved bindings hiện có:** Fastify (`^4.28.1`), PostgreSQL (`v15+`), Prisma ORM (`^5.22.0`), Zod (`^3.23.8`), Vitest (`^2.1.4`), TypeScript (`tsc`), Deployment environment `Docker / Node.js (OPTIONAL)`.
- **Evidence hiện trạng phát hiện trong repository:**
  - `src/usecase/ports/storage.port.ts`: Đã định nghĩa sạch interface `StoragePort` (`saveFile(fileBuffer, mimeType, originalFilename?) => Promise<SaveFileResult>`), tuân thủ `ARCH-01`.
  - `src/infra/storage/local-storage.adapter.ts`: Hiện là adapter duy nhất triển khai `StoragePort`; kiểm tra `ALLOWED_MIME_TYPES` (`image/png`, `image/jpeg`, `image/webp`) và `MAX_FILE_SIZE_BYTES` (5MB), ghi tệp vào `public/uploads/proofs/` với tên `proof-<uuid><ext>`.
  - `src/domain/value-objects/submitted-proof.vo.ts` (dòng 49): Đã chấp nhận sẵn định dạng URL `^(https?:\/\/|\/uploads\/|\/public\/uploads\/).+` cho `SCREENSHOT_IMAGE` → tương thích sẵn với URL công khai HTTPS từ Cloud Storage mà không cần sửa Domain Entity.
  - `src/app.ts`:
    - Dòng 106: `const app = Fastify({ logger: false });` — chưa bật `trustProxy`.
    - Dòng 126–130: `GET /health` hiện trả tĩnh `{ status: 'UP', service, timestamp }`, chưa kiểm tra kết nối DB và chưa báo chế độ lưu trữ.
    - Dòng 137: `const storagePort = options.storagePort || new LocalStorageAdapter();` — gắn cứng lưu trữ cục bộ.
  - `src/interface/http/controllers/auth.controller.ts` (dòng 57, 81): Truyền `clientIp: request.ip || 'unknown'` vào `LoginWorkerUseCase` và `LoginAdminUseCase` để rate limit.
  - `src/infra/database/prisma-client.ts`: Dùng singleton `getPrismaClient()` cho kết nối PostgreSQL.
  - `src/infra/config/auth-config.ts`: Đã có `loadLocalEnvFile()` (0 dependency) và `loadAuthConfig()` (fail-fast trên production).
  - `package.json`: Hiện chỉ có `build`, `start`, `test`, `test:watch`, `typecheck`; chưa có `postinstall` (`prisma generate`) hay script đồng bộ DB production; giữ đúng 3 runtime dependencies (`@prisma/client`, `fastify`, `zod`).
  - `tsconfig.json`: `"include": ["src/**/*", "tests/**/*"]`, `"outDir": "./dist"` — cần lưu ý khi đóng gói multi-stage `Dockerfile` (builder stage có `devDependencies` để chạy `tsc`, runtime stage chỉ cần `dist/src`, `public/`, `prisma/` và production dependencies).
  - `prisma/schema.prisma`: Đã đầy đủ các bảng nghiệp vụ nhưng chưa có thư mục `prisma/migrations/`.
  - `.env.example`: Mới có cấu hình `NODE_ENV`, `PORT`, `HOST`, `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_*`; chưa có cấu hình Cloud Storage và proxy.
  - `Dockerfile`, `render.yaml`, `docs/deployment-guide.md`: Chưa tồn tại trong repository.
- **Profile Unknowns liên quan feature `production-readiness`:**
  1. **Object Storage Binding (Supabase Storage qua native `fetch`):** Profile v1.1.0 chưa ghi nhận mục Object Storage binding. Hướng đề xuất của người dùng dùng Node.js v20+ built-in `fetch` (0 third-party dependency) giao tiếp Supabase Storage REST API nên không cần cài thêm package, nhưng cần Human xác nhận chính thức là ràng buộc/quyết định được duyệt cho adapter tầng `src/infra/storage/`.
  2. **Deployment Target Binding (`Dockerfile` + `render.yaml`):** Profile v1.1.0 đang đặt `Deployment environment: Docker / Node.js` ở trạng thái `OPTIONAL`. Cần Human xác nhận bổ sung cấu hình Render Blueprint (`render.yaml`) cùng multi-stage `Dockerfile` vào phạm vi feature.
  3. **DB Schema Sync Strategy trên Production:** Vì repository chưa có `prisma/migrations/`, cần Human chốt rõ chiến lược áp schema khi deploy production (`prisma db push` kèm bước backup bắt buộc vs. khởi tạo migration baseline `prisma migrate deploy`).

---

## 3. Bối cảnh Nghiệp vụ & Vấn đề Cần giải quyết (Business Problem & User Pain)

### 3.1 Vấn đề hiện tại
1. **Mất bằng chứng nghiệp vụ trên môi trường đám mây:** Worker hoàn thành nhiệm vụ và tải ảnh bằng chứng lên; nếu server chạy trên nền tảng container/PaaS không có ổ đĩa bền vững và xảy ra restart/redeploy trước khi Admin duyệt, ảnh trên `public/uploads/proofs/` biến mất hoàn toàn, dẫn tới tranh chấp thù lao Xu.
2. **Bảo vệ chống brute-force bị suy yếu sau Reverse Proxy:** Trên môi trường Internet thực tế (Render/Cloudflare/Nginx), kết nối TLS kết thúc tại lớp proxy. Nếu Fastify không bật `trustProxy`, mọi request có thể mang chung IP proxy nội bộ, khiến khóa chống brute-force `(identifier, clientIp)` hoạt động thiếu chính xác.
3. **Không phát hiện được sự cố cơ sở dữ liệu qua Health Check:** Nền tảng vận hành (Render health check, Uptime monitor) gọi `/health` và vẫn thấy HTTP `200 UP` kể cả khi PostgreSQL bị ngắt hoặc cấu hình sai `DATABASE_URL`, gây tình trạng "treo ngầm" (silent outage).
4. **Rào cản vận hành khi đưa lên mạng:** Người vận hành chưa có bộ đóng gói chuẩn (`Dockerfile`, `render.yaml`), thiếu hook sinh Prisma Client tự động khi cài đặt, và chưa có runbook hướng dẫn từng bước thiết lập DB + Cloud Storage + biến môi trường an toàn.

### 3.2 Trải nghiệm mong muốn (Desired Behavior)
- **Người làm (Worker) & Quản trị viên (Admin):** Tải lên và xem ảnh bằng chứng mượt mà, nhanh chóng và bền vững qua mọi lần nâng cấp/khởi động lại server.
- **Người vận hành (Operator / DevOps):** Chỉ cần cấu hình biến môi trường trên nền tảng đám mây (PostgreSQL, Auth secrets, Supabase Storage) theo đúng `docs/deployment-guide.md` và `render.yaml` (hoặc build từ `Dockerfile`), hệ thống tự sinh Prisma Client, khởi chạy ổn định 24/7, và báo cáo rõ sức khỏe DB + chế độ storage tại `/health`.
- **Lập trình viên (Developer ở local):** Chạy máy cục bộ hoặc bộ test tự động không cần tài khoản Supabase thật — hệ thống tự fallback sang `LocalStorageAdapter` và toàn bộ kiểm thử chạy offline nhanh, ổn định.

---

## 4. Thuật ngữ Miền, Thực thể & Quy tắc Nghiệp vụ

### 4.1 Thuật ngữ Miền & Vận hành (Domain & Operational Glossary)
- **Durable Object Storage (Lưu trữ đối tượng bền vững):** Kho lưu trữ tệp tách rời khỏi vòng đời máy chủ ứng dụng (off-instance), đảm bảo ảnh bằng chứng tồn tại vĩnh viễn qua restart/redeploy.
- **Storage Mode (Chế độ lưu trữ):** Trạng thái vận hành của `StoragePort` tại runtime — gồm `supabase` (lưu trên Cloud Object Storage) và `local` (lưu cục bộ tại thư mục tĩnh của máy chủ).
- **Reverse Proxy Trust (`trustProxy`):** Cơ chế cấu hình tầng HTTP chỉ tin cậy các header chuyển tiếp nguồn gốc (`X-Forwarded-For`, `X-Forwarded-Proto`) khi ứng dụng chạy phía sau lớp proxy đáng tin cậy trên Production.
- **Deep Health Check (Kiểm tra sức khỏe chuyên sâu):** Endpoint quan sát (`/health`) đánh giá đồng thời trạng thái tiến trình ứng dụng, khả năng kết nối thực tế tới cơ sở dữ liệu và chế độ lưu trữ đang kích hoạt.
- **Ephemeral Filesystem (Hệ thống tệp tạm thời):** Ổ đĩa container trên PaaS bị đặt lại về trạng thái gốc mỗi khi container khởi động lại hoặc triển khai bản mới.
- **Deployment Blueprint (Bản khai báo triển khai):** Tệp khai báo cấu hình dịch vụ (`Dockerfile`, `render.yaml`) mô tả chuẩn hóa cách build, biến môi trường bắt buộc (không chứa giá trị thật) và đường dẫn kiểm tra sức khỏe.

### 4.2 Vòng đời Lựa chọn Adapter Lưu trữ & Health Check

```mermaid
stateDiagram-v2
    [*] --> ReadEnv : Khởi tạo ứng dụng (buildApp)
    ReadEnv --> SupabaseMode : Đủ SUPABASE_URL + SERVICE_ROLE_KEY + BUCKET
    ReadEnv --> ConfigError : Thiếu một phần bộ biến Supabase (cấu hình dở dang)
    ReadEnv --> LocalMode : Không đặt biến Supabase (Local/Test/Self-host)
    SupabaseMode --> CloudUpload : saveFile() -> HTTP PUT/POST built-in fetch
    LocalMode --> DiskUpload : saveFile() -> Ghi vào public/uploads/proofs/
```

```mermaid
stateDiagram-v2
    [*] --> HealthRequest : GET /health
    HealthRequest --> CheckDb : Kiểm tra chế độ DB
    CheckDb --> HealthyUp : In-Memory OK hoặc PostgreSQL SELECT 1 thành công (HTTP 200)
    CheckDb --> DegradedDown : PostgreSQL lỗi kết nối hoặc quá thời gian chờ (HTTP 503)
```

### 4.3 Quy tắc Vận hành & Bảo mật Cốt lõi (Core Operational & Security Rules)
- **RULE-PROD-001 (Zero New Third-Party Dependency):** Triển khai Cloud Storage adapter hoàn toàn bằng Node.js v20+ built-in `fetch` và module chuẩn (`crypto`, `path`), không thêm package bên thứ ba (`@supabase/supabase-js`, `aws-sdk`, ...) trừ khi có Human approval và cập nhật Architecture Profile.
- **RULE-PROD-002 (Bảo toàn Validation Tệp Ảnh):** Cloud Storage adapter phải thực thi cùng quy tắc an toàn với `LocalStorageAdapter`: chỉ chấp nhận `image/png`, `image/jpeg`, `image/webp`, dung lượng tối đa 5MB, sinh tên tệp UUID ngẫu nhiên chống ghi đè và chống Path Traversal.
- **RULE-PROD-003 (Zero Secret Leakage — `SEC-01`):** `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_PASSWORD` tuyệt đối không được hardcode trong mã nguồn, `Dockerfile`, `render.yaml`, `docs/deployment-guide.md`, log ứng dụng hay response của `/health` và lỗi upload.
- **RULE-PROD-004 (An toàn Cấu hình Nửa vời — Fail-Fast on Partial Config):** Nếu người vận hành chỉ khai báo một phần trong bộ 3 biến Supabase (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`), hệ thống phải báo lỗi cấu hình rõ ràng khi khởi động thay vì âm thầm rơi về lưu trữ cục bộ gây mất ảnh bất ngờ.
- **RULE-PROD-005 (Bảo vệ IP thật & Chống giả mạo Proxy):** Chỉ bật `trustProxy` khi chạy ở môi trường Production (hoặc khi được bật tường minh qua cấu hình proxy), bảo đảm ở môi trường không đứng sau proxy không bị client tự ý giả mạo header `X-Forwarded-For`.
- **RULE-PROD-006 (Health Check An toàn & Có Timeout):** Kiểm tra kết nối DB tại `/health` phải sử dụng truy vấn tối giản không sửa dữ liệu (`SELECT 1`), giới hạn thời gian chờ (timeout ngắn) để không làm treo request health probe, và không trả stack trace hay chuỗi kết nối DB khi thất bại.
- **RULE-PROD-007 (An toàn Dữ liệu Production — `DB-S-01..06`):** Mọi script/hướng dẫn đồng bộ schema DB production tuyệt đối cấm lệnh phá hủy dữ liệu (`DROP`, `TRUNCATE`, `--force-reset`, `--accept-data-loss`), đồng thời tài liệu triển khai phải ghi rõ bước sao lưu (backup) và kế hoạch rollback trước khi cập nhật schema.
- **RULE-PROD-008 (Container Hardening):** `Dockerfile` sử dụng kiến trúc multi-stage (tách công cụ build/devDependencies khỏi image chạy thật), chạy tiến trình ứng dụng bằng tài khoản không có đặc quyền root (`non-root user`), không đóng gói `.env` hay thư mục `tests/` vào runtime image.

---

## 5. Stakeholders, Constraints & Open Questions

### 5.1 Stakeholders
| Stakeholder | Vai trò & Quyền lợi |
| :--- | :--- |
| **Chủ nền tảng / Người vận hành (Operator / Admin)** | Đưa Jobzz lên Internet chạy 24/7 với chi phí tối ưu, cấu hình rõ ràng, dễ theo dõi tình trạng DB/Storage và không bị mất ảnh bằng chứng khi redeploy. |
| **Người làm (Worker)** | Tải ảnh bằng chứng ổn định, không bị mất bài nộp sau khi hệ thống cập nhật hay khởi động lại. |
| **Tech Lead / Security Reviewer** | Bảo đảm tuân thủ `CONSTITUTION.md` (`SEC-01`, `ARCH-01`, `DATA-01`), không rò rỉ `SUPABASE_SERVICE_ROLE_KEY`, không mở lỗ hổng IP spoofing và không thêm dependency trái phép. |
| **Lập trình viên (Developer)** | Vẫn chạy phát triển và bộ test cục bộ (`npx vitest run`) hoàn toàn offline không cần kết nối mạng hay khóa Supabase thật. |

### 5.2 Ràng buộc (Constraints)
- **C-01 (Clean Architecture — `ARCH-01`):** Không sửa interface `StoragePort` theo hướng gắn đặc thù vendor (giữ technology-neutral); `SupabaseStorageAdapter` và bộ nạp cấu hình lưu trữ nằm trong `src/infra/storage/` và `src/infra/config/`.
- **C-02 (Zero Unauthorized Dependencies — `AGENTS.md` §3 & `global.md` §1):** Giữ nguyên danh sách dependency đã duyệt; dùng Node.js v20+ built-in `fetch` cho HTTP client gọi Supabase Storage REST API.
- **C-03 (Code & Artifact Sizing — `global.md` §3):** Mỗi file nguồn tối đa 200 dòng, mỗi method tối đa 50 dòng, `SPEC.md` và `PLAN.md` tối đa 300 dòng. Lưu ý `src/app.ts` hiện đã dài 233 dòng → khi thêm cấu hình storage/health/proxy, cần tách helper/module gọn (`src/infra/config/storage-config.ts`, `src/interface/http/routes/health.routes.ts`) để giảm độ dài `src/app.ts` thay vì phình to thêm.
- **C-04 (Zero Secret Policy — `SEC-01` & `safety.md` §3):** Cấm ghi giá trị bí mật thật vào `.env.example`, `render.yaml`, `Dockerfile`, `docs/deployment-guide.md`, mã nguồn hay log. Trong `render.yaml`, mọi biến bí mật phải đặt `sync: false`.
- **C-05 (No Autonomous Push/Deploy — `AGENTS.md` §3 & `safety.md` AGT-S-03):** Agent chỉ chuẩn bị mã nguồn, cấu hình và tài liệu; Human trực tiếp thực hiện `git push`, tạo dịch vụ trên Supabase/Render và chạy lệnh đồng bộ DB production.
- **C-06 (Backward Compatibility):** Toàn bộ 40 bộ test hiện có (284 tests) phải tiếp tục PASS 100% mà không cần biến môi trường Supabase hay kết nối Internet.

### 5.3 Câu hỏi mở & Trạng thái quyết định (Material Open Questions & Dispositions)

| # | Câu hỏi / Điểm cần làm rõ | Đề xuất của Agent | Disposition | Tác động nếu thay đổi |
| :--- | :--- | :--- | :--- | :--- |
| **Q1** | **Chế độ truy cập Bucket ảnh bằng chứng trên Supabase Storage (Public Bucket vs Private Signed URL):** Ảnh bằng chứng nên lưu trong Public Bucket hay Private Bucket dùng Signed URL có thời hạn? | **Đề xuất:** Dùng **Public Bucket** (tên tệp sinh ngẫu nhiên dạng `proof-<uuid>.<ext>` không thể đoán) để trả về URL tĩnh bền vững `https://<project>/storage/v1/object/public/<bucket>/<fileName>`. Tương thích 100% với `StoragePort` hiện có, `SubmittedProofItem` và giao diện Admin xem bài nộp lâu dài không bị lỗi hết hạn URL. | **blocking** (cần Human xác nhận trước `/sdd-spec`) | Nếu chọn Private Bucket + Signed URL, cần thay đổi luồng đọc bài nộp (tạo signed URL động mỗi lần Admin mở xem ảnh) và tăng phạm vi sửa ở nhiều use case/controller. |
| **Q2** | **Chiến lược đồng bộ Schema DB trên Production (`prisma db push` vs `prisma migrate deploy`):** Hiện repo chưa có thư mục `prisma/migrations/`. Khi deploy lần đầu và các lần sau lên PostgreSQL Production nên dùng cơ chế nào? | **Đề xuất:** Thêm đầy đủ script chuẩn vào `package.json`: `postinstall` (`prisma generate`), `db:generate`, `db:push` (`prisma db push --skip-generate`) cho lần khởi tạo nhanh trên DB mới, và `db:migrate:deploy` (`prisma migrate deploy`) cho vận hành dài hạn; ghi rõ trong `docs/deployment-guide.md` quy trình backup trước khi chạy (`DB-S-05`, `DB-S-06`). | **blocking** (cần Human xác nhận trước `/sdd-spec`) | Nếu bắt buộc `migrate deploy` ngay từ lần deploy đầu trên `render.yaml`, cần tạo thêm initial SQL migration trong `prisma/migrations/` (và phê duyệt riêng theo `AGT-S-05`). |
| **Q3** | **Hành vi khi chạy `NODE_ENV=production` nhưng chưa đặt cả 3 biến Supabase:** Nên fail-fast từ chối khởi động hay cho phép fallback `LocalStorageAdapter` kèm cảnh báo? | **Đề xuất:** **Thiếu 1–2 trong 3 biến** (cấu hình nửa vời) → luôn **fail-fast** để tránh lỗi cấu hình nhầm. **Thiếu cả 3 biến**: mặc định fallback `LocalStorageAdapter` kèm log cảnh báo nổi bật trên console khi `NODE_ENV=production` (hỗ trợ người dùng self-host Docker có gắn persistent volume), đồng thời hỗ trợ biến tùy chọn `REQUIRE_CLOUD_STORAGE=true` (mặc định bật trong `render.yaml`) để ép fail-fast nếu chạy trên PaaS không có ổ đĩa bền vững. | **approved assumption** (chờ Human duyệt cùng Context) | Nếu ép fail-fast hoàn toàn mọi trường hợp `NODE_ENV=production` không có Supabase, người dùng tự chạy Docker VPS có volume cục bộ sẽ không khởi chạy được. |
| **Q4** | **Chi tiết cấu hình `trustProxy`:** Dùng giá trị boolean `true` hay cho phép cấu hình linh hoạt số hop proxy? | **Đề xuất:** Khi `NODE_ENV=production`, mặc định bật `trustProxy: true` (hoặc tùy chỉnh qua biến môi trường `TRUST_PROXY` hỗ trợ `'true'`, `'false'`, hoặc số nguyên hop như `'1'`); khi không phải production mặc định `false` (trừ khi `TRUST_PROXY` được đặt tường minh). | **approved assumption** (chờ Human duyệt cùng Context) | Ảnh hưởng cách xử lý nhiều lớp proxy (ví dụ Cloudflare + Render = 2 hops) nếu về sau cần siết chặt số hop cụ thể. |
| **Q5** | **Định dạng response và HTTP status của `GET /health`:** Khi PostgreSQL mất kết nối nên trả mã nào và cấu trúc JSON ra sao? | **Đề xuất:** Trả HTTP `200` khi khỏe (`status: 'UP'`) và HTTP `503` khi DB PostgreSQL lỗi/timeout (`status: 'DEGRADED'`), với JSON tối giản không lộ secret: `{ status, service, timestamp, environment, database: { mode: 'postgresql' | 'in-memory', status: 'connected' | 'disconnected' | 'in-memory', latency_ms }, storage: { mode: 'supabase' | 'local' } }`. Giữ tương thích ngược các trường cũ `status`, `service`, `timestamp` để không làm gãy test hiện có (`task-api.spec.ts`). | **approved assumption** (chờ Human duyệt cùng Context) | Đảm bảo cả Render health check (`healthCheckPath: /health`) lẫn bộ test hiện hữu đều hoạt động trơn tru. |
| **Q6** | **Base image & Build strategy cho `Dockerfile`:** Chọn `node:20-slim` hay `node:20-alpine`? | **Đề xuất:** Dùng **`node:20-slim` (Debian-based)** multi-stage kèm cài tối thiểu `openssl` và `ca-certificates` (tránh lỗi tương thích Prisma Query Engine / musl OpenSSL thường gặp trên Alpine), chạy runtime dưới user không phải root (`USER node`), không copy `tests/` và `.env` vào image cuối. | **approved assumption** (chờ Human duyệt cùng Context) | Ảnh hưởng kích thước image (~200MB vs ~160MB) nhưng tăng độ ổn định của Prisma Engine trên production. |

---

## 6. Methodology Profile

- **Depth:** `DETAILED`
- **Rationale:** Tính năng `production-readiness` không thay đổi lõi nghiệp vụ tài chính hay schema bảng dữ liệu, nhưng tích hợp dịch vụ bên thứ ba (Supabase Storage HTTP API), thay đổi cấu hình bảo mật mạng (`trustProxy`, xử lý `SUPABASE_SERVICE_ROLE_KEY`), nâng cấp hợp đồng quan sát (`/health`), và tạo bộ cấu hình đóng gói/triển khai production (`package.json`, `Dockerfile`, `render.yaml`). Cần đặc tả rõ ràng các trường hợp biên, lỗi mạng/timeout, bảo mật secret và kiểm thử giả lập đầy đủ.
- **Risk posture:** `high`
- **High-risk review route:** Bắt buộc Human Final Review bền vững qua `/sdd-review` ở từng cổng (`CONTEXT` → `SPEC` → `PLAN` → `TASKS`) và bắt buộc Post-code Review + Security Check (`SEC-01` không rò rỉ `SUPABASE_SERVICE_ROLE_KEY`, không IP spoofing ở non-prod, kiểm tra `Dockerfile` non-root, xác minh `render.yaml` dùng `sync: false` cho toàn bộ biến bí mật, xác minh `npx tsc --noEmit` & `npx vitest run` PASS 100%) trước khi hoàn tất.
- **Unresolved-decision owner:** Tech Lead / Authorized Human Reviewer (`@architecture-team`).

---

## 7. Describe-back record

- **WHAT understood:** Chuẩn bị toàn diện lớp hạ tầng sẵn sàng cho môi trường Production Internet 24/7 của Jobzz gồm: (1) lưu trữ ảnh bằng chứng bền vững trên Supabase Storage qua `StoragePort` dùng Node.js built-in `fetch` (0 dependency mới) tự động bật khi có cấu hình và fallback về `LocalStorageAdapter` khi chạy local; (2) bật `trustProxy` khi chạy production để nhận diện đúng IP thực của người dùng cho anti-brute-force rate limiter, và nâng cấp `GET /health` báo rõ tình trạng kết nối DB thực tế cùng chế độ lưu trữ; (3) hoàn thiện tự động hóa build/deploy gồm cập nhật `package.json`, tạo multi-stage `Dockerfile`, `render.yaml`, cập nhật `.env.example` và tài liệu `docs/deployment-guide.md`.
- **WHY understood:** Hiện tại Jobzz mới dừng ở mức chạy ổn định tại máy local — nếu đẩy trực tiếp lên PaaS/Container Internet sẽ gặp 4 rủi ro lớn: mất toàn bộ ảnh bằng chứng khi container restart do dùng đĩa tạm, sai IP rate limiter sau reverse proxy, không phát hiện được sự cố mất kết nối DB qua `/health`, và thiếu bộ cấu hình build/deploy chuẩn hóa.
- **Definition of Done understood:** Cloud Storage adapter dùng built-in `fetch` (0 package mới) và fallback local hoạt động chính xác kèm kiểm thử; fail-fast khi cấu hình nửa vời; `trustProxy` hoạt động đúng trên production; `/health` phản ánh đúng trạng thái DB (200/503) và storage mode mà không lộ secret; `package.json`, multi-stage non-root `Dockerfile`, `render.yaml`, `.env.example` và `docs/deployment-guide.md` đồng bộ và sạch secret; toàn bộ bộ test cũ và mới cùng typecheck PASS 100%.
- **Boundaries and exclusions understood:** Bao gồm Cloud Storage adapter + config loader, `trustProxy`, nâng cấp `/health`, `package.json` scripts/postinstall, `Dockerfile`, `render.yaml`, `.env.example`, `docs/deployment-guide.md` và test tự động liên quan. Loại trừ: không tự chạy deploy/push lên cloud thật, không thay đổi bảng nghiệp vụ DB, không thêm Redis/APM/CI workflow phức tạp, không thêm cơ chế dọn ảnh mồ côi.
- **Assumptions and unknowns:**
  - *Unknowns mang tính `blocking` (Q1, Q2):* Xác nhận dùng Public Bucket (tên file UUID ngẫu nhiên) hay Private Signed URL cho Supabase Storage; xác nhận chiến lược đồng bộ DB production (`db:push` kèm hướng dẫn backup vs khởi tạo `prisma/migrations/` cho `migrate deploy`).
  - *Assumptions chờ xác nhận (Q3–Q6):* Chính sách fail-fast khi cấu hình Supabase nửa vời và hỗ trợ cờ `REQUIRE_CLOUD_STORAGE=true`; `trustProxy` mặc định bật ở production (tùy chỉnh được qua `TRUST_PROXY`); định dạng JSON + mã HTTP 200/503 tương thích ngược cho `/health`; dùng `node:20-slim` multi-stage non-root cho `Dockerfile`.
- **Material questions and disposition:** Tổng 6 câu hỏi material đều đã được gán disposition rõ ràng: 2 câu `blocking` (`Q1`, `Q2`) cần Human chốt trước `/sdd-spec`, và 4 câu `approved assumption` (`Q3`–`Q6`) kèm đề xuất và đánh giá tác động để Human xác nhận hoặc điều chỉnh.
- **Consistency check:** Đã đối chiếu với `CONSTITUTION.md` (`SEC-01`, `ARCH-01`, `DATA-01`, `ENG-01..03`), `.sdd/architecture-profile.md` v1.1.0 (`APPROVED`), `.sdd/shared_context.md` (`Project Ownership: team`, `Agent Execution: direct`), `.sdd/constraints/{global,business,safety}.md` và mã nguồn thực tế (`src/app.ts`, `src/server.ts`, `src/usecase/ports/storage.port.ts`, `src/infra/storage/local-storage.adapter.ts`, `src/domain/value-objects/submitted-proof.vo.ts`, `src/interface/http/controllers/auth.controller.ts`, `src/infra/database/prisma-client.ts`, `package.json`, `tsconfig.json`, `prisma/schema.prisma`, `.env.example`). Không phát hiện mâu thuẫn với Architecture Profile; giữ đúng ràng buộc 0 dependency bên thứ ba mới; nhận diện sớm vấn đề độ dài `src/app.ts` (233 dòng) để tách module gọn trong Pha Plan.

---

## AI Agent Recommendation
- Status: PENDING HUMAN REVIEW
- Scope: `.sdd/features/production-readiness/CONTEXT.md` (SDD Phase 0 — Context Discovery cho tính năng `production-readiness`)
- Recommendation: Phê duyệt `CONTEXT.md` v1.0.0 kèm quyết định của Human cho 2 câu hỏi `blocking` (`Q1`: xác nhận dùng Public Bucket với tên tệp UUID ngẫu nhiên trên Supabase Storage; `Q2`: xác nhận cung cấp script `db:push` + `db:migrate:deploy` kèm hướng dẫn backup/rollback mà chưa tạo migration SQL mới, hay tạo initial migration baseline) và xác nhận các giả định `Q3`–`Q6` trước khi chuyển sang Pha 1 `/sdd-spec --feature=production-readiness`.
- Evidence: Đã kiểm tra `.sdd/architecture-profile.md` v1.1.0 (`APPROVED`), `.sdd/shared_context.md` v2.0.0, `.sdd/constraints/{global,business,safety}.md`, `package.json`, `tsconfig.json`, `.env.example`, `prisma/schema.prisma`, `src/app.ts`, `src/server.ts`, `src/usecase/ports/storage.port.ts`, `src/infra/storage/local-storage.adapter.ts`, `src/domain/value-objects/submitted-proof.vo.ts`, `src/interface/http/controllers/auth.controller.ts`, `src/infra/database/prisma-client.ts`, `src/infra/config/auth-config.ts`.
- Risks and assumptions: Rủi ro mức `high` do liên quan trực tiếp đến bảo mật khóa `SUPABASE_SERVICE_ROLE_KEY`, tin cậy header proxy chống brute-force và vận hành dữ liệu trên PostgreSQL Production. Lưu ý thêm `src/app.ts` hiện có 233 dòng (vượt nhẹ ngưỡng 200 dòng tại `global.md` §3) nên cần tách riêng module cấu hình storage và route `/health` khi thiết kế Pha Plan.
- Alternatives considered:
  1. *Cài đặt SDK chính thức `@supabase/supabase-js` hoặc `@aws-sdk/client-s3`:* Không chọn vì kéo thêm nhiều dependency ngoài, tăng dung lượng container và yêu cầu cập nhật + duyệt lại Architecture Profile, trong khi Supabase Storage REST API chỉ cần 1 lời gọi HTTP `POST/PUT` chuẩn qua Node.js v20+ built-in `fetch`.
  2. *Dùng Render Persistent Disk thay cho Cloud Object Storage:* Không chọn làm mặc định vì gắn chặt vào một nhà cung cấp PaaS, mất tính không trạng thái (stateless) của container và không có miễn phí trên gói khởi điểm.
  3. *Giữ nguyên `/health` tĩnh và chỉ kiểm tra port đang mở:* Không chọn vì không phát hiện được lỗi mất kết nối PostgreSQL hoặc sai cấu hình `DATABASE_URL` trên production.
- Required human decision: Human Reviewer có thẩm quyền phê duyệt `CONTEXT.md` v1.0.0 và chốt quyết định cho `Q1`, `Q2` (cùng xác nhận hoặc điều chỉnh `Q3`–`Q6`) qua `/sdd-review`.

## Human Final Review
- Status: APPROVED
- Decision: Duyệt CONTEXT.md production-readiness v1.0.0. Chốt Q1: dùng Supabase Public Bucket với tên file UUID ngẫu nhiên. Chốt Q2: bổ sung đầy đủ postinstall (prisma generate), db:generate, db:push, db:migrate:deploy kèm hướng dẫn backup/rollback trong docs/deployment-guide.md. Đồng ý toàn bộ giả định Q3-Q6.
- Reviewer: Admin
- Reviewed at: 2026-12-04T21:31:50+07:00
- Follow-up: /sdd-spec --feature=production-readiness
