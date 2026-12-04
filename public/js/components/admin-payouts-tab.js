import { ApiClient } from '../api.js';
import { showToast } from './toast-modal.js';

/**
 * Component Giao diện Quản lý Chi trả (Admin Payout Hub Tab)
 * Cho phép Quản trị viên đối soát, sao chép thông tin chuyển khoản ngân hàng, duyệt hoặc từ chối hoàn Xu
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#REQ-WAW-011..021
 */
export class AdminPayoutsTab {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.withdrawals = [];
    this.filterStatus = 'PENDING_PAYOUT'; // Mặc định hiển thị danh sách chờ chi trả
    this.isLoading = false;
    this.total = 0;
  }

  init() {
    this.render();
    this.loadWithdrawals();
  }

  async loadWithdrawals() {
    this.isLoading = true;
    this.render();

    try {
      const res = await ApiClient.getAdminWithdrawals({
        status: this.filterStatus || undefined,
        limit: 50,
      });

      this.withdrawals = res?.data?.items || [];
      this.total = res?.data?.total || 0;
    } catch (err) {
      if (err.status === 403) {
        this.renderUnauthorized();
        return;
      } else {
        showToast(err.message || 'Không thể tải danh sách chi trả. Vui lòng kiểm tra quyền Admin!', 'error');
      }
    } finally {
      this.isLoading = false;
      this.render();
    }
  }

  renderUnauthorized() {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="p-8 text-center bg-white rounded-3xl border border-slate-200 shadow-2xs space-y-4 max-w-xl mx-auto my-8">
        <div class="w-16 h-16 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center text-2xl font-bold">
          🚫
        </div>
        <h3 class="text-base font-bold text-slate-800">Quyền truy cập bị từ chối</h3>
        <p class="text-xs text-slate-500">
          Chức năng Quản lý Chi trả chỉ dành cho Quản trị viên. Vui lòng chuyển vai trò thành <span class="font-bold text-brand-600">ADMIN</span> trên thanh Navbar để sử dụng.
        </p>
      </div>
    `;
  }

  render() {
    if (!this.container) return;

    // Tính thống kê nhanh từ danh sách
    const pendingCount = this.withdrawals.filter((w) => w.status === 'PENDING_PAYOUT').length;
    const pendingCoins = this.withdrawals
      .filter((w) => w.status === 'PENDING_PAYOUT')
      .reduce((sum, w) => sum + w.amountCoins, 0);

    this.container.innerHTML = `
      <div class="space-y-6 max-w-6xl mx-auto">
        
        <!-- Header & Thống kê nhanh -->
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-4">
          <div>
            <h2 class="text-lg font-black text-slate-900 tracking-tight flex items-center space-x-2">
              <span>💳 Trung Tâm Đối Soát & Chi Trả Ngân Hàng</span>
              <span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">Payout Hub</span>
            </h2>
            <p class="text-xs text-slate-500 mt-0.5">Xác nhận chuyển khoản ngân hàng tất toán Xu hoặc từ chối hoàn trả 100% Xu cho Worker</p>
          </div>
          <div class="flex items-center space-x-2">
            <button id="btn-refresh-payouts" class="flex items-center space-x-1 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition shadow-2xs">
              <svg class="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        <!-- Metric Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
            <span class="text-xs font-semibold text-slate-400 block uppercase tracking-wider">Đang chờ chi trả</span>
            <div class="flex items-baseline justify-between">
              <span class="text-2xl font-black text-amber-600">${pendingCount}</span>
              <span class="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">Cần xử lý</span>
            </div>
            <p class="text-[11px] text-slate-500">Tổng Xu cần chuyển: <span class="font-bold text-slate-800">${pendingCoins.toLocaleString('vi-VN')} Xu</span></p>
          </div>

          <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
            <span class="text-xs font-semibold text-slate-400 block uppercase tracking-wider">Tỷ lệ quy đổi</span>
            <div class="text-2xl font-black text-emerald-600">1 Xu = 1 VNĐ</div>
            <p class="text-[11px] text-slate-500">Chi trả qua Chuyển khoản NAPAS 24/7</p>
          </div>

          <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
            <span class="text-xs font-semibold text-slate-400 block uppercase tracking-wider">Cơ chế an toàn (OCC)</span>
            <div class="text-2xl font-black text-indigo-600">Atomic Lock</div>
            <p class="text-[11px] text-slate-500">Chống Race Condition & Double Payout</p>
          </div>
        </div>

        <!-- Bộ Lọc Trạng Thái Tabs -->
        <div class="flex items-center space-x-2 bg-slate-100 p-1 rounded-xl w-fit border border-slate-200">
          <button class="filter-status-btn px-3 py-1 text-xs font-bold rounded-lg transition ${this.filterStatus === 'PENDING_PAYOUT' ? 'bg-white text-brand-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}" data-status="PENDING_PAYOUT">
            ⏳ Chờ Chi Trả
          </button>
          <button class="filter-status-btn px-3 py-1 text-xs font-bold rounded-lg transition ${this.filterStatus === 'PAID' ? 'bg-white text-brand-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}" data-status="PAID">
            ✅ Đã Thanh Toán
          </button>
          <button class="filter-status-btn px-3 py-1 text-xs font-bold rounded-lg transition ${this.filterStatus === 'REJECTED' ? 'bg-white text-brand-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}" data-status="REJECTED">
            ❌ Đã Từ Chối
          </button>
          <button class="filter-status-btn px-3 py-1 text-xs font-bold rounded-lg transition ${!this.filterStatus ? 'bg-white text-brand-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}" data-status="">
            📋 Tất Cả
          </button>
        </div>

        <!-- Bảng Yêu Cầu Rút Tiền -->
        <div class="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden">
          ${
            this.isLoading
              ? `
            <div class="py-16 text-center text-slate-400 text-sm animate-pulse">
              Đang tải danh sách yêu cầu rút tiền...
            </div>
          `
              : this.withdrawals.length === 0
              ? `
            <div class="py-16 text-center text-slate-400 text-xs space-y-1">
              <p class="font-bold text-slate-600 text-sm">Không có yêu cầu rút tiền nào trong mục này</p>
              <p>Mọi yêu cầu rút tiền mới của Worker sẽ hiển thị ở đây để Admin đối soát và chuyển khoản.</p>
            </div>
          `
              : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead>
                  <tr class="bg-slate-50/75 border-b border-slate-100 text-slate-400 uppercase tracking-wider text-[10px]">
                    <th class="py-3.5 px-4 font-semibold">Mã YC / Ngày Tạo</th>
                    <th class="py-3.5 px-4 font-semibold">Worker</th>
                    <th class="py-3.5 px-4 font-semibold">Thông Tin Ngân Hàng Thụ Hưởng</th>
                    <th class="py-3.5 px-4 font-semibold text-right">Số Tiền (VNĐ)</th>
                    <th class="py-3.5 px-4 font-semibold text-center">Trạng Thái</th>
                    <th class="py-3.5 px-4 font-semibold text-center">Thao Tác Đối Soát</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 font-medium text-slate-700">
                  ${this.withdrawals
                    .map((item) => {
                      let statusBadge = '';
                      if (item.status === 'PENDING_PAYOUT') {
                        statusBadge = '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">Chờ chi trả</span>';
                      } else if (item.status === 'PAID') {
                        statusBadge = '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Đã thanh toán</span>';
                      } else {
                        statusBadge = '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Đã từ chối</span>';
                      }

                      const copyPayload = `${item.bankName} | ${item.accountNumber} | ${item.accountHolderName} | ${item.amountCoins}`;

                      return `
                      <tr class="hover:bg-slate-50/60 transition" data-id="${item.id}">
                        <td class="py-4 px-4">
                          <span class="font-mono text-[11px] font-bold text-indigo-900 block">${item.id}</span>
                          <span class="text-[10px] text-slate-400">${new Date(item.createdAt).toLocaleString('vi-VN')}</span>
                        </td>
                        <td class="py-4 px-4">
                          <span class="font-semibold text-slate-900 block font-mono text-[11px]">${item.workerId}</span>
                        </td>
                        <td class="py-4 px-4 space-y-0.5">
                          <div class="font-bold text-slate-800 flex items-center space-x-1.5">
                            <span>${item.bankName}</span>
                          </div>
                          <div class="font-mono text-xs font-semibold text-indigo-700 flex items-center space-x-2">
                            <span>STK: ${item.accountNumber}</span>
                            <button type="button" class="btn-copy-ck text-[10px] text-slate-400 hover:text-indigo-600 font-sans cursor-pointer underline" data-copy="${copyPayload}" title="Sao chép toàn bộ thông tin CK">
                              [Copy]
                            </button>
                          </div>
                          <div class="text-[11px] text-slate-500 uppercase font-bold">
                            Chủ TK: ${item.accountHolderName}
                          </div>
                        </td>
                        <td class="py-4 px-4 text-right">
                          <span class="text-sm font-black text-amber-700 block">${item.amountCoins.toLocaleString('vi-VN')} đ</span>
                          <span class="text-[10px] text-slate-400">(${item.amountCoins.toLocaleString('vi-VN')} Xu)</span>
                        </td>
                        <td class="py-4 px-4 text-center">
                          ${statusBadge}
                          ${
                            item.status === 'PAID'
                              ? `<span class="block text-[10px] text-slate-400 mt-1 font-mono">${item.payoutRefCode || 'Đã tất toán'}</span>`
                              : item.status === 'REJECTED'
                              ? `<span class="block text-[10px] text-rose-500 mt-1 truncate max-w-[140px]" title="${item.rejectionReason}">Lý do: ${item.rejectionReason}</span>`
                              : ''
                          }
                        </td>
                        <td class="py-4 px-4 text-center">
                          ${
                            item.status === 'PENDING_PAYOUT'
                              ? `
                            <div class="flex items-center justify-center space-x-1.5">
                              <button type="button" class="btn-action-pay px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-2xs flex items-center space-x-1" data-id="${item.id}" data-amount="${item.amountCoins}" data-bank="${item.bankName}" data-account="${item.accountNumber}" data-name="${item.accountHolderName}">
                                <span>Xác Nhận Đã Chuyển</span>
                              </button>
                              <button type="button" class="btn-action-reject px-2.5 py-1.5 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-bold transition" data-id="${item.id}" data-amount="${item.amountCoins}">
                                <span>Từ Chối</span>
                              </button>
                            </div>
                          `
                              : `
                            <span class="text-[11px] text-slate-400 italic">
                              Đã xử lý bởi ${item.processedBy || 'Admin'}
                            </span>
                          `
                          }
                        </td>
                      </tr>
                    `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          `
          }
        </div>

      </div>

      <!-- Modal Xác Nhận Thanh Toán (PAID) -->
      <div id="modal-pay-withdrawal" class="hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
        <div class="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h4 class="text-base font-bold text-slate-800">Xác Nhận Đã Chuyển Khoản</h4>
            <button type="button" class="btn-close-modal text-slate-400 hover:text-slate-600 text-lg font-bold">✕</button>
          </div>
          <div id="modal-pay-info" class="text-xs text-slate-600 bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-1"></div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Mã tham chiếu ngân hàng (FT/Mã giao dịch - Không bắt buộc)</label>
            <input type="text" id="input-payout-ref-code" placeholder="Ví dụ: FT261124888 hoặc VCB-999888" class="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
          </div>
          <p class="text-[11px] text-amber-700 bg-amber-50 p-2.5 rounded-xl border border-amber-200 font-medium">
            ⚠️ Thao tác này sẽ tất toán vĩnh viễn số Xu đã tạm khóa của Worker. Vui lòng chắc chắn rằng bạn đã thực hiện lệnh chuyển khoản trên ứng dụng ngân hàng thành công!
          </p>
          <div class="flex items-center justify-end space-x-2 pt-2">
            <button type="button" class="btn-close-modal px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition">Hủy bỏ</button>
            <button type="button" id="btn-confirm-pay" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition shadow-md shadow-emerald-600/20">Xác Nhận Hoàn Tất</button>
          </div>
        </div>
      </div>

      <!-- Modal Từ Chối Chi Trả (REJECTED) -->
      <div id="modal-reject-withdrawal" class="hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
        <div class="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h4 class="text-base font-bold text-slate-800">Từ Chối Chi Trả & Hoàn Xu</h4>
            <button type="button" class="btn-close-modal text-slate-400 hover:text-slate-600 text-lg font-bold">✕</button>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Lý do từ chối (Bắt buộc, 10 - 500 ký tự) <span class="text-rose-500">*</span></label>
            <textarea id="input-reject-reason" rows="3" minlength="10" maxlength="500" placeholder="Ví dụ: Sai số tài khoản ngân hàng thụ hưởng, ngân hàng báo không tồn tại..." class="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition"></textarea>
          </div>
          <p class="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
            ℹ️ Hệ thống sẽ hoàn trả lại <span class="font-bold text-indigo-600">100% số Xu</span> vào ví của Worker kèm lý do bạn cung cấp.
          </p>
          <div class="flex items-center justify-end space-x-2 pt-2">
            <button type="button" class="btn-close-modal px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition">Hủy bỏ</button>
            <button type="button" id="btn-confirm-reject" class="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition shadow-md shadow-rose-600/20">Xác Nhận Từ Chối</button>
          </div>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  bindEvents() {
    // 1. Nút làm mới
    document.getElementById('btn-refresh-payouts')?.addEventListener('click', () => {
      this.loadWithdrawals();
    });

    // 2. Lọc trạng thái tabs
    const filterBtns = this.container.querySelectorAll('.filter-status-btn');
    filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filterStatus = btn.getAttribute('data-status') || '';
        this.loadWithdrawals();
      });
    });

    // 3. Nút Copy thông tin CK
    const copyBtns = this.container.querySelectorAll('.btn-copy-ck');
    copyBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const text = btn.getAttribute('data-copy');
        if (text && navigator?.clipboard) {
          navigator.clipboard.writeText(text);
          showToast(`Đã sao chép: ${text}`, 'info', 3000);
        }
      });
    });

    // 4. Modal Pay
    const payModal = document.getElementById('modal-pay-withdrawal');
    const payInfo = document.getElementById('modal-pay-info');
    const payRefInput = document.getElementById('input-payout-ref-code');
    const confirmPayBtn = document.getElementById('btn-confirm-pay');
    let targetPayId = null;

    const payBtns = this.container.querySelectorAll('.btn-action-pay');
    payBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        targetPayId = btn.getAttribute('data-id');
        const amount = btn.getAttribute('data-amount');
        const bank = btn.getAttribute('data-bank');
        const acc = btn.getAttribute('data-account');
        const name = btn.getAttribute('data-name');

        if (payInfo) {
          payInfo.innerHTML = `
            <div><strong>Ngân hàng:</strong> ${bank}</div>
            <div><strong>Số tài khoản:</strong> <span class="font-mono font-bold text-indigo-700">${acc}</span></div>
            <div><strong>Chủ tài khoản:</strong> <span class="font-bold">${name}</span></div>
            <div><strong>Số tiền chuyển:</strong> <span class="font-black text-amber-700">${parseInt(amount || '0', 10).toLocaleString('vi-VN')} VNĐ</span></div>
          `;
        }
        if (payRefInput) payRefInput.value = '';
        payModal?.classList.remove('hidden');
      });
    });

    if (confirmPayBtn) {
      confirmPayBtn.addEventListener('click', async () => {
        if (!targetPayId) return;
        const refCode = payRefInput?.value?.trim() || null;

        confirmPayBtn.disabled = true;
        confirmPayBtn.textContent = 'Đang xử lý...';

        try {
          await ApiClient.payWithdrawal(targetPayId, { payout_ref_code: refCode });
          showToast('Xác nhận chuyển khoản thành công, tất toán số Xu!', 'success');
          payModal?.classList.add('hidden');
          await this.loadWithdrawals();
        } catch (err) {
          showToast(err.message || 'Lỗi xác nhận chuyển khoản!', 'error');
        } finally {
          confirmPayBtn.disabled = false;
          confirmPayBtn.textContent = 'Xác Nhận Hoàn Tất';
        }
      });
    }

    // 5. Modal Reject
    const rejectModal = document.getElementById('modal-reject-withdrawal');
    const rejectReasonInput = document.getElementById('input-reject-reason');
    const confirmRejectBtn = document.getElementById('btn-confirm-reject');
    let targetRejectId = null;

    const rejectBtns = this.container.querySelectorAll('.btn-action-reject');
    rejectBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        targetRejectId = btn.getAttribute('data-id');
        if (rejectReasonInput) rejectReasonInput.value = '';
        rejectModal?.classList.remove('hidden');
      });
    });

    if (confirmRejectBtn) {
      confirmRejectBtn.addEventListener('click', async () => {
        if (!targetRejectId) return;
        const reason = rejectReasonInput?.value?.trim();
        if (!reason || reason.length < 10) {
          showToast('Lý do từ chối tối thiểu 10 ký tự!', 'warning');
          return;
        }

        confirmRejectBtn.disabled = true;
        confirmRejectBtn.textContent = 'Đang hoàn tiền...';

        try {
          await ApiClient.rejectWithdrawal(targetRejectId, reason);
          showToast('Đã từ chối lệnh rút tiền và hoàn trả 100% Xu cho Worker thành công!', 'success');
          rejectModal?.classList.add('hidden');
          await this.loadWithdrawals();
        } catch (err) {
          showToast(err.message || 'Lỗi khi từ chối yêu cầu!', 'error');
        } finally {
          confirmRejectBtn.disabled = false;
          confirmRejectBtn.textContent = 'Xác Nhận Từ Chối';
        }
      });
    }

    // Đóng modals
    const closeBtns = this.container.querySelectorAll('.btn-close-modal');
    closeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        payModal?.classList.add('hidden');
        rejectModal?.classList.add('hidden');
      });
    });
  }
}

