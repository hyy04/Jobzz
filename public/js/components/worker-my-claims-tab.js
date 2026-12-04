import { ApiClient } from '../api.js';
import { escapeHtml } from '../utils/html-escaper.js';
import { openTaskClaimModal } from './task-claim-modal.js';
import { openAuthModal } from './auth-modal.js';
import { showToast } from './toast-modal.js';

const FILTER_TABS = [
  { id: 'ALL', label: '📋 Tất cả' },
  { id: 'IN_PROGRESS', label: '⏳ Đang làm' },
  { id: 'SUBMITTED', label: '📨 Chờ duyệt' },
  { id: 'APPROVED', label: '✅ Đã duyệt' },
  { id: 'REJECTED', label: '❌ Bị từ chối' },
  { id: 'CANCELED_OR_EXPIRED', label: '🚫 Hủy / Hết hạn' },
];

function formatRemaining(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins} phút ${secs < 10 ? '0' : ''}${secs} giây`;
}

/**
 * Tab "Việc Đã Nhận" của Người làm (Worker)
 * Cho phép xem lại toàn bộ nhiệm vụ đã nhận, nộp bài tiếp, hủy slot, xem lý do từ chối và lịch sử duyệt
 */
export class WorkerMyClaimsTab {
  constructor(containerId = 'worker-my-claims-container') {
    this.container = document.getElementById(containerId);
    this.items = [];
    this.summary = { total: 0, in_progress: 0, submitted: 0, approved: 0, rejected: 0, canceled_or_expired: 0 };
    this.filterStatus = 'ALL';
    this.isLoading = false;
  }

  async loadData() {
    if (!this.container) return;
    this.isLoading = true;
    this.render();

    try {
      const res = await ApiClient.getMyClaims(this.filterStatus);
      this.items = res?.data?.items || [];
      this.summary = res?.data?.summary || this.summary;
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        this.isLoading = false;
        this.renderUnauthorized();
        return;
      }
      showToast(err.message || 'Không thể tải danh sách việc đã nhận.', 'error');
    } finally {
      this.isLoading = false;
      this.render();
    }
  }

  renderUnauthorized() {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="p-8 text-center bg-white rounded-3xl border border-slate-200 shadow-2xs space-y-4 max-w-xl mx-auto my-8">
        <div class="w-16 h-16 mx-auto rounded-2xl bg-indigo-50 text-brand-600 flex items-center justify-center text-2xl font-bold">
          📋
        </div>
        <h3 class="text-base font-bold text-slate-800">Đăng nhập để xem Việc Đã Nhận</h3>
        <p class="text-xs text-slate-500">
          Theo dõi các nhiệm vụ bạn đang làm, nộp bằng chứng nhận Xu, và kiểm tra kết quả xét duyệt từ Quản trị viên.
        </p>
        <div class="pt-2">
          <button id="btn-my-claims-login" class="px-5 py-2.5 text-xs font-bold text-white bg-brand-600 hover:bg-brand-700 rounded-xl shadow-xs transition cursor-pointer">
            Đăng nhập / Đăng ký ngay
          </button>
        </div>
      </div>
    `;
    this.container.querySelector('#btn-my-claims-login')?.addEventListener('click', () => {
      openAuthModal('login', () => this.loadData());
    });
  }

  renderStatusBadge(status) {
    if (status === 'IN_PROGRESS') {
      return '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">⏳ Đang làm</span>';
    }
    if (status === 'SUBMITTED') {
      return '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">📨 Chờ duyệt</span>';
    }
    if (status === 'APPROVED') {
      return '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">✅ Đã duyệt</span>';
    }
    if (status === 'REJECTED') {
      return '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">❌ Bị từ chối</span>';
    }
    if (status === 'CANCELED') {
      return '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">🚫 Đã hủy</span>';
    }
    return '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200">⌛ Hết hạn</span>';
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div class="space-y-6 max-w-6xl mx-auto">
        <!-- Header -->
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
          <div>
            <h2 class="text-lg font-black text-slate-900 tracking-tight flex items-center space-x-2">
              <span>📋 Việc Đã Nhận Của Tôi</span>
              <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                ${this.summary.total} lượt
              </span>
            </h2>
            <p class="text-xs text-slate-500 mt-0.5">Quản lý tiến độ nhiệm vụ đang làm, nộp bằng chứng và theo dõi kết quả duyệt Xu</p>
          </div>
          <button id="btn-refresh-my-claims" class="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition shadow-2xs w-fit cursor-pointer">
            <span>🔄 Làm mới</span>
          </button>
        </div>

        <!-- Summary Cards -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Đang làm</span>
            <div class="text-2xl font-black text-indigo-600 mt-1">${this.summary.in_progress}</div>
            <p class="text-[11px] text-slate-500 mt-0.5">Cần nộp trước khi hết hạn</p>
          </div>
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Chờ duyệt</span>
            <div class="text-2xl font-black text-amber-600 mt-1">${this.summary.submitted}</div>
            <p class="text-[11px] text-slate-500 mt-0.5">Admin đang thẩm định</p>
          </div>
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Đã duyệt</span>
            <div class="text-2xl font-black text-emerald-600 mt-1">${this.summary.approved}</div>
            <p class="text-[11px] text-slate-500 mt-0.5">Đã cộng Xu vào ví</p>
          </div>
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Bị từ chối</span>
            <div class="text-2xl font-black text-rose-600 mt-1">${this.summary.rejected}</div>
            <p class="text-[11px] text-slate-500 mt-0.5">Xem lý do để rút kinh nghiệm</p>
          </div>
        </div>

        <!-- Filter Tabs -->
        <div class="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit border border-slate-200">
          ${FILTER_TABS.map(
            (t) => `
            <button data-status="${t.id}" class="my-claims-filter-btn px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
              this.filterStatus === t.id ? 'bg-white text-brand-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }">
              ${t.label}
            </button>
          `
          ).join('')}
        </div>

        <!-- Claims List -->
        <div class="space-y-3">
          ${
            this.isLoading
              ? `
            <div class="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-400 text-sm animate-pulse">
              Đang tải danh sách công việc đã nhận...
            </div>
          `
              : this.items.length === 0
              ? `
            <div class="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-2">
              <div class="text-3xl">📭</div>
              <p class="text-sm font-bold text-slate-700">Chưa có công việc nào trong mục này</p>
              <p class="text-xs text-slate-500">Hãy sang tab "Tìm Việc Làm" để chọn nhiệm vụ phù hợp và nhận việc ngay!</p>
            </div>
          `
              : this.items
                  .map((item) => {
                    const safeTitle = escapeHtml(item.task_title);
                    const safeCategory = escapeHtml(item.task_category);
                    const claimedTime = new Date(item.claimed_at).toLocaleString('vi-VN');
                    const rewardStr = (item.reward_coins || 0).toLocaleString('vi-VN');

                    let extraInfo = '';
                    if (item.status === 'IN_PROGRESS') {
                      extraInfo = `<div class="text-xs font-semibold text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-100 inline-flex items-center space-x-1.5">
                        <span>⏱️ Còn lại: <strong>${formatRemaining(item.remaining_seconds)}</strong></span>
                      </div>`;
                    } else if (item.status === 'REJECTED' && item.rejection_reason) {
                      extraInfo = `<div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                        <strong class="block text-[11px] uppercase tracking-wider text-rose-700 mb-0.5">Lý do bị từ chối:</strong>
                        ${escapeHtml(item.rejection_reason)}
                      </div>`;
                    } else if (item.status === 'APPROVED') {
                      const reviewedStr = item.reviewed_at ? new Date(item.reviewed_at).toLocaleString('vi-VN') : '';
                      extraInfo = `<div class="text-xs font-semibold text-emerald-700">✅ Đã cộng +${rewardStr} Xu vào ví ${reviewedStr ? `lúc ${reviewedStr}` : ''}</div>`;
                    } else if (item.status === 'SUBMITTED' && item.submitted_at) {
                      extraInfo = `<div class="text-xs text-amber-700">📨 Đã nộp ${item.proofs_count} bằng chứng lúc ${new Date(item.submitted_at).toLocaleString('vi-VN')}</div>`;
                    }

                    let actionsHtml = '';
                    if (item.status === 'IN_PROGRESS') {
                      actionsHtml = `
                        <button type="button" class="btn-my-claim-submit px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition cursor-pointer" data-claim-id="${escapeHtml(item.claim_id)}" data-task-id="${escapeHtml(item.task_id)}">
                          📤 Nộp bài ngay
                        </button>
                        <button type="button" class="btn-my-claim-cancel px-3.5 py-2 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition cursor-pointer" data-task-id="${escapeHtml(item.task_id)}">
                          Hủy nhận việc
                        </button>
                      `;
                    } else if (item.status === 'SUBMITTED' || item.status === 'APPROVED' || item.status === 'REJECTED') {
                      actionsHtml = `
                        <button type="button" class="btn-my-claim-view px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer" data-claim-id="${escapeHtml(item.claim_id)}" data-task-id="${escapeHtml(item.task_id)}">
                          👁️ Xem lại bài nộp
                        </button>
                      `;
                    }

                    return `
                      <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-brand-300 transition space-y-3">
                        <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div class="space-y-1.5 flex-1">
                            <div class="flex flex-wrap items-center gap-2">
                              ${this.renderStatusBadge(item.status)}
                              <span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">${safeCategory}</span>
                              <span class="text-[11px] text-slate-400 font-mono">#${escapeHtml(item.claim_id.slice(0, 8))}</span>
                            </div>
                            <h3 class="text-sm font-bold text-slate-900">${safeTitle}</h3>
                            <p class="text-[11px] text-slate-500">Nhận việc lúc: ${claimedTime}</p>
                          </div>

                          <div class="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                            <div class="text-right">
                              <span class="text-[10px] font-semibold uppercase text-slate-400 block">Thù lao</span>
                              <span class="text-base font-black text-amber-600">+${rewardStr} Xu</span>
                            </div>
                            <div class="flex items-center space-x-2">
                              ${actionsHtml}
                            </div>
                          </div>
                        </div>
                        ${extraInfo}
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      </div>
    `;

    this.bindEvents();
  }

  bindEvents() {
    this.container.querySelector('#btn-refresh-my-claims')?.addEventListener('click', () => {
      this.loadData();
    });

    this.container.querySelectorAll('.my-claims-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filterStatus = btn.getAttribute('data-status') || 'ALL';
        this.loadData();
      });
    });

    // Nút Nộp bài ngay (IN_PROGRESS)
    this.container.querySelectorAll('.btn-my-claim-submit').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const claimId = btn.getAttribute('data-claim-id');
        const taskId = btn.getAttribute('data-task-id');
        try {
          const [detailRes, claimRes] = await Promise.all([
            ApiClient.getPublicTaskDetails(taskId),
            ApiClient.getClaimDetails(claimId),
          ]);
          const claimData = claimRes?.data || {};
          openTaskClaimModal(
            detailRes.data,
            null,
            () => this.loadData(),
            { ...claimData, id: claimData.claim_id || claimId, taskId },
            () => {
              showToast('Đã nộp bằng chứng thành công! Đang chờ Admin duyệt.', 'success');
              this.loadData();
            }
          );
        } catch (err) {
          showToast(err.message || 'Không thể mở hộp nộp bài lúc này.', 'error');
        }
      });
    });

    // Nút Hủy nhận việc
    this.container.querySelectorAll('.btn-my-claim-cancel').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const taskId = btn.getAttribute('data-task-id');
        if (!taskId) return;
        btn.disabled = true;
        btn.textContent = 'Đang hủy...';
        try {
          await ApiClient.cancelTaskClaim(taskId);
          showToast('Đã hủy nhận việc và hoàn trả slot thành công.', 'info');
          await this.loadData();
        } catch (err) {
          showToast(err.message || 'Không thể hủy nhận việc lúc này.', 'error');
          btn.disabled = false;
          btn.textContent = 'Hủy nhận việc';
        }
      });
    });

    // Nút Xem lại bài nộp (SUBMITTED / APPROVED / REJECTED)
    this.container.querySelectorAll('.btn-my-claim-view').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const claimId = btn.getAttribute('data-claim-id');
        const taskId = btn.getAttribute('data-task-id');
        try {
          const [detailRes, claimRes] = await Promise.all([
            ApiClient.getPublicTaskDetails(taskId),
            ApiClient.getClaimDetails(claimId),
          ]);
          const claimData = claimRes?.data || {};
          // Mở modal ở chế độ chỉ xem bài đã nộp
          openTaskClaimModal(
            detailRes.data,
            null,
            null,
            { ...claimData, status: 'SUBMITTED' },
            null
          );
        } catch (err) {
          showToast(err.message || 'Không thể tải chi tiết bài nộp.', 'error');
        }
      });
    });
  }
}
