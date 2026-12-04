# Hướng dẫn Triển khai Production 24/7 cho Nền tảng Jobzz

Tài liệu này hướng dẫn từng bước đưa nền tảng **Jobzz** lên Internet vận hành ổn định 24/7 với kiến trúc **stateless container** (không mất ảnh bằng chứng khi khởi động lại), cơ sở dữ liệu **PostgreSQL** bền vững, lưu trữ ảnh trên **Supabase Storage** (sử dụng Node.js built-in `fetch`, 0 third-party dependency mới) và triển khai qua **Render** hoặc **Docker**.

---

## 1. Tổng quan Kiến trúc Production

```text
Internet Users (Worker / Admin)
        │ HTTPS
        ▼
Reverse Proxy (Render / Cloudflare — X-Forwarded-For)
        │ HTTP (trustProxy=true)
        ▼
Jobzz Web Service (Docker node:20-slim, non-root USER node)
  ├── PostgreSQL (Supabase / Neon)   ← Dữ liệu Task, Claim, Wallet, User, RevokedToken
  └── Supabase Storage (Public Bucket) ← Ảnh bằng chứng bền vững (proofs/proof-<uuid>.<ext>)
```

### Quy tắc Bảo mật Bắt buộc (`SEC-01`, `DB-S-01..06`)
- **Tuyệt đối không commit file `.env`** hay dán mật khẩu, `DATABASE_URL`, `AUTH_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` vào mã nguồn, `render.yaml`, `Dockerfile` hoặc Git history.
- Toàn bộ khóa bí mật phải nhập trực tiếp qua trình quản lý Environment Variables của Render/Docker (`sync: false` trong `render.yaml`).
- Luôn tạo bản sao lưu (backup) trước khi đồng bộ lược đồ cơ sở dữ liệu trên production; **cấm** các lệnh phá hủy dữ liệu (`DROP`, `TRUNCATE`, `--force-reset`, `--accept-data-loss`).

---

## 2. Bước 1 — Khởi tạo Cơ sở dữ liệu PostgreSQL & Supabase Storage

### 2.1 Tạo Project và lấy `DATABASE_URL`
1. Đăng nhập [Supabase](https://supabase.com/) (hoặc [Neon](https://neon.tech/)) và tạo một Project mới (chọn khu vực gần người dùng Việt Nam, ví dụ **Singapore — `ap-southeast-1`**).
2. Vào **Project Settings → Database → Connection string (URI)** để lấy chuỗi kết nối PostgreSQL dạng:
   ```text
   postgresql://<USER>:<PASSWORD>@<HOST>:5432/postgres?sslmode=require
   ```
   *(Nếu dùng Supabase Transaction Pooler cổng `6543`, thêm `&pgbouncer=true` theo hướng dẫn Prisma cho Supabase).*

### 2.2 Tạo Supabase Storage Public Bucket lưu ảnh bằng chứng
1. Tại Supabase Dashboard, mở mục **Storage → New bucket**.
2. Đặt tên bucket: `proofs` (chỉ dùng ký tự `[a-zA-Z0-9._-]`).
3. Bật tùy chọn **Public bucket = ON** (tên tệp được hệ thống sinh bằng UUID v4 ngẫu nhiên dạng `proofs/proof-<uuid>.<ext>`, tương thích trực tiếp với màn hình duyệt bài của Admin mà không hết hạn link).
4. Vào **Project Settings → API** và sao chép 2 giá trị bảo mật:
   - **Project URL** → dùng cho biến `SUPABASE_URL` (dạng `https://<project-ref>.supabase.co`).
   - **`service_role` secret key** → dùng cho biến `SUPABASE_SERVICE_ROLE_KEY`.
   > ⚠️ **Cảnh báo bảo mật:** `SUPABASE_SERVICE_ROLE_KEY` chỉ lưu ở biến môi trường phía server (Render/Docker), tuyệt đối không đưa vào mã frontend (`public/js/`) hay kho Git.

---

## 3. Bước 2 — Sao lưu & Đồng bộ Lược đồ Database Production (`DB-S-05`, `DB-S-06`)

### 3.1 Sao lưu trước khi cập nhật schema (Bắt buộc với DB đang có dữ liệu)
- **Trên Supabase / Neon Dashboard:** Tạo bản backup thủ công / snapshot trước khi chạy lệnh DB.
- **Hoặc sao lưu cục bộ qua `pg_dump`:**
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --file="backups/jobzz-pre-deploy-$(date +%Y%m%d-%H%M%S).dump"
  ```

### 3.2 Đẩy schema lên PostgreSQL Production
Trên máy quản trị (hoặc Render Shell), sau khi thiết lập biến `DATABASE_URL` trong phiên shell:

- **Lần triển khai đầu tiên trên DB mới (chưa có thư mục `prisma/migrations/`):**
  ```bash
  npm run db:generate
  npm run db:push
  ```
- **Khi dự án đã khởi tạo migration SQL (`prisma/migrations/`):**
  ```bash
  npm run db:migrate:deploy
  ```

> ❌ **Cấm chạy:** `npx prisma db push --force-reset` hoặc `npx prisma db push --accept-data-loss` trên production.

### 3.3 Kế hoạch Rollback khi xảy ra sự cố (`DB-S-05`)
1. **Rollback ứng dụng:** Trên Render Dashboard → **Events / Deploys** → chọn bản deploy ổn định gần nhất → nhấn **Rollback to this deploy**.
2. **Rollback cơ sở dữ liệu (nếu có thay đổi schema):** Khôi phục từ snapshot Supabase/Neon hoặc từ bản `pg_dump` đã tạo ở bước 3.1:
   ```bash
   pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" backups/<ten-file-backup>.dump
   ```

---

## 4. Bước 3 — Triển khai lên Render bằng `render.yaml` Blueprint

1. Đảm bảo toàn bộ thay đổi đã được Human review, kiểm định (`/git-validate`) và đẩy lên nhánh `main` trên GitHub.
2. Truy cập [Render Dashboard](https://dashboard.render.com/) → **New + → Blueprint** → kết nối repository `Jobzz`.
3. Render tự đọc tệp `render.yaml` (dùng multi-stage `Dockerfile`, `healthCheckPath: /health`, `NODE_ENV=production`, `TRUST_PROXY=true`, `REQUIRE_CLOUD_STORAGE=true`).
4. Tạo chuỗi `AUTH_SECRET` ngẫu nhiên an toàn (64 ký tự hex) trên máy của bạn:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
5. Nhập đầy đủ các biến đánh dấu `sync: false` trên Render Dashboard:

| Biến môi trường | Bắt buộc (Prod) | Mô tả & Giá trị gợi ý |
| :--- | :---: | :--- |
| `DATABASE_URL` | Có | Connection string PostgreSQL có `?sslmode=require` |
| `AUTH_SECRET` | Có | Chuỗi ngẫu nhiên `>= 32` ký tự dùng ký JWT `HS256` |
| `ADMIN_EMAIL` | Có | Email đăng nhập Quản trị viên tại `/admin` |
| `ADMIN_PASSWORD` | Có | Mật khẩu mạnh (`>= 8` ký tự, có chữ + số + ký tự đặc biệt) |
| `ADMIN_FULL_NAME` | Tùy chọn | Tên hiển thị Admin (mặc định `Quản Trị Viên Jobzz`) |
| `SUPABASE_URL` | Có* | `https://<project-ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Có* | Khóa `service_role` từ Supabase Project Settings → API |
| `SUPABASE_STORAGE_BUCKET` | Có* | Tên Public Bucket đã tạo (ví dụ `proofs`) |
| `TRUST_PROXY` | Khuyến nghị | `true` (hoặc `1` trên Render; `2` nếu đặt sau Cloudflare + Render) |
| `REQUIRE_CLOUD_STORAGE` | Khuyến nghị | `true` trên Render để fail-fast nếu cấu hình Supabase bị thiếu |

*\*Bắt buộc khi `REQUIRE_CLOUD_STORAGE=true` (mặc định trong `render.yaml`).*

6. Nhấn **Apply** để Render tự động build Docker image và triển khai dịch vụ.
7. *(Tùy chọn 24/7 không ngủ đông)* Đổi `plan: starter` trong Render để dịch vụ luôn thức 24/7 không có cold-start.

---

## 5. Bước 4 — Triển khai Tự chủ bằng Docker (VPS / Local Container Test)

### 5.1 Build Docker Image cục bộ
```bash
docker build -t jobzz:production .
```

### 5.2 Chạy Container với file `.env` (không copy `.env` vào image)
```bash
docker run -d \
  --name jobzz-app \
  --restart unless-stopped \
  -p 3000:3000 \
  --env-file .env \
  jobzz:production
```

*(Nếu tự vận hành trên VPS không dùng Supabase Storage, bỏ 3 biến `SUPABASE_*`, không đặt `REQUIRE_CLOUD_STORAGE=true`, và gắn volume bền vững: `-v /var/lib/jobzz/uploads:/app/public/uploads/proofs`).*

---

## 6. Bước 5 — Danh mục Kiểm chứng sau Triển khai (Post-Deploy Smoke Test)

Sau khi dịch vụ chuyển trạng thái **Live**, thực hiện lần lượt các bước kiểm chứng sau:

1. **Kiểm tra Health Check:**
   Mở `https://<your-domain>/health` và xác nhận HTTP **`200 OK`** với phản hồi:
   ```json
   {
     "status": "UP",
     "service": "Jobzz Bounty Task Platform",
     "environment": "production",
     "database": { "mode": "postgresql", "status": "connected", "latency_ms": 12 },
     "storage": { "mode": "supabase" }
   }
   ```
   - Nếu trả HTTP **`503 DEGRADED`** (`database.status: "disconnected"`): kiểm tra lại `DATABASE_URL`, firewall IP hoặc trạng thái PostgreSQL.
2. **Kiểm tra Trang chủ công khai (`/`):** Mở `https://<your-domain>/` → hiển thị trực tiếp **Tìm Việc Làm** cho Guest, không có `Dev Role Switcher` hay tab quản trị.
3. **Kiểm tra Cổng Quản trị (`/admin`):** Đăng nhập bằng `ADMIN_EMAIL` / `ADMIN_PASSWORD` → xác nhận Cookie `jobzz_session` có đủ cờ `HttpOnly; Secure; SameSite=Lax` trong DevTools → tạo và xuất bản 1 nhiệm vụ thử nghiệm.
4. **Kiểm tra Lưu trữ Ảnh Vĩnh viễn (Supabase Storage):** Đăng ký 1 tài khoản Worker → nhận việc → tải lên 1 ảnh PNG/JPG → xác nhận URL ảnh trả về bắt đầu bằng `https://<project-ref>.supabase.co/storage/v1/object/public/<bucket>/proofs/proof-...` → mở link ảnh trong tab mới và xác nhận Admin xem được ảnh ngay cả sau khi restart container.
5. **Kiểm tra Chống Brute-Force qua Proxy:** Thử đăng nhập sai 5 lần liên tiếp từ 1 mạng → lần thứ 6 trả HTTP `429 AUTH_TOO_MANY_ATTEMPTS`, trong khi thiết bị từ mạng/IP khác vẫn đăng nhập bình thường.
