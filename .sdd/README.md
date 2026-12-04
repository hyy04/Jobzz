# Vòng đời SDD và sổ đăng ký nhiều feature

> **Lần đầu dùng template?** Làm theo [Bắt đầu nhanh SDD + ADD](../docs/sdd-add-quickstart.md). Đây là lộ trình chính từ Context đến delivery.

## Governance dùng chung

- [`CONSTITUTION.md`](../CONSTITUTION.md): hard quality/security rules.
- [`AGENTS.md`](../AGENTS.md): phạm vi và quyền của Agent.
- [`CLAUDE.md`](../CLAUDE.md): bộ nhớ kiến trúc cho con người.
- [`architecture-profile.md`](./architecture-profile.md): tech binding, evidence và exact verification command canonical.
- [`shared_context.md`](./shared_context.md): shared contract/state.
- [`constraints/`](./constraints/): global, business và safety constraints.
- [`mcp-config.yaml`](./mcp-config.yaml): MCP/worker-execution policy, không phải runtime enforcement evidence.

## Sổ đăng ký feature

| Feature slug | Tên feature | Owner | Status | Path |
| :--- | :--- | :--- | :--- | :--- |
| `post-job` | Đăng việc / Nhiệm vụ Freelance tự do (Micro-Task) | Admin (@admin) | TASKS_APPROVED | `.sdd/features/post-job/` |
| `post-job-ui` | Giao diện web quản trị nhiệm vụ Jobzz (Frontend UI) | Admin (@admin) | TASKS_APPROVED | `.sdd/features/post-job-ui/` |
| `browse-and-claim-task` | Xem danh sách nhiệm vụ và Nhận việc cho Worker | Worker Team (@worker-team) | IMPLEMENTED | `.sdd/features/browse-and-claim-task/` |
| `submit-task-proof` | Nộp bằng chứng nhiệm vụ (Submit Proof) cho Worker | Worker Team (@worker-team) | IMPLEMENTED | `.sdd/features/submit-task-proof/` |
| `review-task-submission` | Xem và Duyệt bài nộp bằng chứng (Review Submissions) cho Admin | Admin (@admin) | IMPLEMENTED | `.sdd/features/review-task-submission/` |
| `wallet-and-withdrawal` | Ví Xu cá nhân và Rút tiền về Ngân hàng cho Worker | Worker Team (@worker-team) & Admin | IMPLEMENTED | `.sdd/features/wallet-and-withdrawal/` |
| `user-auth` | Hệ thống Xác thực và Phân quyền Người dùng (Authentication & Authorization) | Security & Platform Team (@architecture-team) | IMPLEMENTED | `.sdd/features/user-auth/` |
| `production-readiness` | Sẵn sàng Hạ tầng Production & Vận hành 24/7 (Cloud Storage, Proxy, Health, Docker/Render) | Platform & Infrastructure Team (@architecture-team) | IMPLEMENTED | `.sdd/features/production-readiness/` |

## Cấu trúc feature

Mỗi feature nằm trong `.sdd/features/{feature-slug}/`:

- `CONTEXT.md`: Intent Packet, Describe-back, Methodology Profile, glossary và question disposition.
- `SPEC.md`: executable requirements, Feature Lock và review/lock.
- `PLAN.md`: architecture/data flow, profile evidence, consistency và risk.
- `TASKS.md`: atomic tasks, owner, command, checkpoint, sizing và delivery trigger.

Context/Spec có thể core-only. Plan/Tasks cần binding/command liên quan từ Architecture Profile đã `APPROVED`.

## Cập nhật artifact

Dùng `/sdd-update --feature=<slug> --artifact=<context|spec|plan|tasks> --bump=<patch|minor|major> --reason="..."` để cập nhật artifact đã approved. `--bump` bắt buộc khi `--artifact=spec`. Update material invalidate review bị ảnh hưởng, tạo recommendation mới và cần Human review trước downstream work.
