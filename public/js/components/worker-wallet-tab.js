import { ApiClient } from '../api.js';
import { openAuthModal } from './auth-modal.js';
import { showToast } from './toast-modal.js';

/**
 * Component Giao diện Tab Ví & Rút tiền của Người làm (Worker Wallet Tab)
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#REQ-WAW-001..010
 */
export class WorkerWalletTab {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.walletData = null;
    this.withdrawals = [];
    this.isLoading = false;
  }

  init() {
    this.render();
    this.loadData();
  }

  async loadData() {
    this.isLoading = true;
    this.render();

    try {
      const [walletRes, withdrawalsRes] = await Promise.all([
        ApiClient.getWorkerWallet(),
        ApiClient.getWorkerWithdrawals(),
      ]);

      this.walletData = walletRes?.data || null;
      this.withdrawals = withdrawalsRes?.data || [];
    } catch (err) {
      if (err.status === 403 || err.status === 401) {
        this.renderUnauthorized();
        return;
      } else {
        showToast(err.message || 'Không thể tải thông tin ví. Vui lòng thử lại!', 'error');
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
        <div class="w-16 h-16 mx-auto rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center text-2xl font-bold">
          🔒
        </div>
        <h3 class="text-base font-bold text-slate-800">Vui lòng đăng nhập tài khoản Người làm (Worker)</h3>
        <p class="text-xs text-slate-500">
          Đăng nhập hoặc tạo tài khoản mới để xem số dư Xu tích lũy, lịch sử giao dịch và gửi yêu cầu rút tiền về ngân hàng.
        </p>
        <div class="pt-2">
          <button id="btn-wallet-open-login" class="px-5 py-2.5 text-xs font-bold text-white bg-brand-600 hover:bg-brand-700 rounded-xl shadow-xs transition cursor-pointer">
            Đăng nhập / Đăng ký ngay
          </button>
        </div>
      </div>
    `;
    this.container.querySelector('#btn-wallet-open-login')?.addEventListener('click', () => {
      openAuthModal('login', () => this.loadData());
    });
  }

  render() {
    if (!this.container) return;
    if (this.isLoading && !this.walletData) {
      this.container.innerHTML = `
        <div class="p-12 text-center text-slate-400 text-sm animate-pulse">
          Đang tải dữ liệu Ví Xu & Lịch sử giao dịch...
        </div>
      `;
      return;
    }

    const balance = this.walletData?.balance || 0;
    const lockedBalance = this.walletData?.lockedBalance || 0;
    const totalWithdrawn = this.walletData?.totalWithdrawn || 0;
    const hasPending = Boolean(this.walletData?.hasPendingWithdrawal);
    const transactions = this.walletData?.transactions || [];

    this.container.innerHTML = `
      <div class="space-y-8 max-w-6xl mx-auto">
        
        <!-- Header & Thẻ Ngân Hàng Ảo Mockup -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          <!-- Thẻ ATM ảo Mockup sang trọng -->
          <div class="lg:col-span-1 bg-gradient-to-tr from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-3xl shadow-xl border border-indigo-500/20 relative overflow-hidden flex flex-col justify-between min-h-[220px]">
            <div class="absolute -right-8 -bottom-8 w-40 h-40 bg-indigo-500/10 rounded-full blur-2xl"></div>
            
            <div class="flex items-center justify-between relative z-10">
              <div class="flex items-center space-x-2">
                <span class="text-xs font-black tracking-widest text-indigo-300 uppercase">JOBZZ COIN WALLET</span>
              </div>
              <span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                1 Xu = 1 VNĐ
              </span>
            </div>

            <!-- Chip & Sóng không tiếp xúc mockup -->
            <div class="flex items-center space-x-3 my-4 relative z-10">
              <div class="w-10 h-7 rounded-md bg-gradient-to-tr from-amber-300 to-amber-500 border border-amber-200/40 shadow-inner flex items-center justify-center">
                <div class="w-6 h-4 border border-amber-700/30 rounded-xs"></div>
              </div>
              <svg class="w-5 h-5 text-indigo-300/60" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"></path></svg>
            </div>

            <div class="relative z-10 space-y-1">
              <span class="text-[11px] font-medium text-slate-400">Số dư khả dụng</span>
              <div class="text-3xl font-black text-amber-300 tracking-tight flex items-baseline space-x-1.5">
                <span>${balance.toLocaleString('vi-VN')}</span>
                <span class="text-sm font-bold text-amber-400/80">Xu</span>
              </div>
            </div>

            <div class="pt-4 border-t border-white/10 flex items-center justify-between text-xs text-slate-300 relative z-10">
              <div>
                <span class="text-slate-400 block text-[10px]">Đang rút:</span>
                <span class="font-bold text-amber-400">${lockedBalance.toLocaleString('vi-VN')} Xu</span>
              </div>
              <div class="text-right">
                <span class="text-slate-400 block text-[10px]">Đã thanh toán:</span>
                <span class="font-bold text-emerald-400">${totalWithdrawn.toLocaleString('vi-VN')} Xu</span>
              </div>
            </div>
          </div>

          <!-- Form Yêu Cầu Rút Tiền -->
          <div class="lg:col-span-2 bg-white p-6 sm:p-7 rounded-3xl border border-slate-200 shadow-2xs space-y-5">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 class="text-base font-bold text-slate-800">Đổi Xu Rút Tiền Về Ngân Hàng</h3>
                <p class="text-xs text-slate-500 mt-0.5">Tối thiểu 10.000 Xu. Tiền sẽ được Admin chuyển vào tài khoản ngân hàng của bạn.</p>
              </div>
              <span class="text-xs font-semibold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                Miễn phí GD
              </span>
            </div>

            ${
              hasPending
                ? `
              <div class="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start space-x-3 text-amber-800">
                <span class="text-xl">⏳</span>
                <div class="text-xs space-y-1">
                  <p class="font-bold">Bạn đang có một yêu cầu rút tiền đang chờ xử lý!</p>
                  <p class="text-amber-700/90">
                    Số Xu của lệnh trước đang được tạm khóa an toàn. Bạn có thể tạo thêm yêu cầu rút tiền mới sau khi Quản trị viên hoàn tất chuyển khoản hoặc từ chối lệnh hiện tại.
                  </p>
                </div>
              </div>
            `
                : ''
            }

            <form id="form-create-withdrawal" class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                <!-- Ngân hàng -->
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1">
                    Ngân hàng thụ hưởng <span class="text-rose-500">*</span>
                  </label>
                  <select id="wdr-bank-name" required ${hasPending ? 'disabled' : ''} class="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
                    <option value="">-- Chọn ngân hàng --</option>
                    <option value="Vietcombank">Vietcombank (VCB)</option>
                    <option value="MB Bank">MB Bank (Quân Đội)</option>
                    <option value="Techcombank">Techcombank (TCB)</option>
                    <option value="VietinBank">VietinBank (CTG)</option>
                    <option value="BIDV">BIDV (Đầu tư & Phát triển)</option>
                    <option value="ACB">ACB (Á Châu)</option>
                    <option value="VPBank">VPBank (Việt Nam Thịnh Vượng)</option>
                    <option value="TPBank">TPBank (Tiên Phong)</option>
                    <option value="Sacombank">Sacombank</option>
                    <option value="Agribank">Agribank (Nông Nghiệp)</option>
                    <option value="HDBank">HDBank</option>
                    <option value="OCB">OCB (Phương Đông)</option>
                    <option value="SHB">SHB (Sài Gòn - Hà Nội)</option>
                  </select>
                </div>

                <!-- Số tài khoản -->
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1">
                    Số tài khoản ngân hàng <span class="text-rose-500">*</span>
                  </label>
                  <input type="text" id="wdr-account-number" required placeholder="Ví dụ: 0987654321 (6 - 25 số)" pattern="\\d{6,25}" ${hasPending ? 'disabled' : ''} class="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
                </div>

                <!-- Tên chủ tài khoản -->
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1">
                    Tên chủ tài khoản (In hoa) <span class="text-rose-500">*</span>
                  </label>
                  <input type="text" id="wdr-account-holder" required placeholder="NGUYEN VAN A" ${hasPending ? 'disabled' : ''} class="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold uppercase focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
                </div>

                <!-- Số Xu rút -->
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1">
                    Số Xu muốn rút <span class="text-rose-500">*</span>
                  </label>
                  <input type="number" id="wdr-amount" required min="10000" step="1000" max="${balance}" placeholder="Tối thiểu 10.000 Xu" ${hasPending || balance < 10000 ? 'disabled' : ''} class="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-amber-700 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
                </div>
              </div>

              <!-- Nút chọn nhanh số tiền -->
              <div class="flex flex-wrap items-center gap-2 pt-1">
                <span class="text-[11px] font-semibold text-slate-500">Chọn nhanh:</span>
                <button type="button" class="btn-quick-amount px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 hover:bg-slate-50 transition" data-amount="10000" ${hasPending || balance < 10000 ? 'disabled' : ''}>10.000 Xu</button>
                <button type="button" class="btn-quick-amount px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 hover:bg-slate-50 transition" data-amount="20000" ${hasPending || balance < 20000 ? 'disabled' : ''}>20.000 Xu</button>
                <button type="button" class="btn-quick-amount px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 hover:bg-slate-50 transition" data-amount="50000" ${hasPending || balance < 50000 ? 'disabled' : ''}>50.000 Xu</button>
                <button type="button" class="btn-quick-amount px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 hover:bg-slate-50 transition" data-amount="100000" ${hasPending || balance < 100000 ? 'disabled' : ''}>100.000 Xu</button>
                <button type="button" class="btn-quick-amount px-2.5 py-1 text-[11px] font-bold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition" data-amount="${balance}" ${hasPending || balance < 10000 ? 'disabled' : ''}>Rút toàn bộ (${balance.toLocaleString('vi-VN')} Xu)</button>
              </div>

              <!-- Realtime Preview -->
              <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                <span class="text-slate-600 font-medium">Số tiền thực nhận vào tài khoản:</span>
                <span id="preview-receive-amount" class="text-base font-extrabold text-emerald-600">0 VNĐ</span>
              </div>

              <div class="flex items-center justify-end space-x-3 pt-2">
                <button type="submit" id="btn-submit-withdrawal" ${hasPending || balance < 10000 ? 'disabled' : ''} class="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition shadow-md shadow-brand-500/20 cursor-pointer disabled:cursor-not-allowed">
                  ${hasPending ? 'Đang Chờ Xử Lý Lệnh Trước' : balance < 10000 ? 'Số Dư Dưới 10.000 Xu' : 'Xác Nhận Rút Tiền'}
                </button>
              </div>
            </form>
          </div>
        </div>

        <!-- Section 2: Lịch Sử Các Yêu Cầu Rút Tiền -->
        <div class="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200 shadow-2xs space-y-4">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 class="text-base font-bold text-slate-800">Lịch Sử Các Yêu Cầu Rút Tiền</h3>
            <span class="text-xs text-slate-400 font-medium">${this.withdrawals.length} yêu cầu</span>
          </div>

          ${
            this.withdrawals.length === 0
              ? `
            <div class="py-8 text-center text-slate-400 text-xs">
              Bạn chưa có yêu cầu rút tiền nào. Hãy tích lũy tối thiểu 10.000 Xu từ nhiệm vụ để đổi quà nhé!
            </div>
          `
              : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead>
                  <tr class="text-slate-400 border-b border-slate-100 uppercase tracking-wider text-[10px]">
                    <th class="py-3 px-3 font-semibold">Mã YC</th>
                    <th class="py-3 px-3 font-semibold">Thời Gian</th>
                    <th class="py-3 px-3 font-semibold">Ngân Hàng</th>
                    <th class="py-3 px-3 font-semibold">Số TK / Chủ Thẻ</th>
                    <th class="py-3 px-3 font-semibold text-right">Số Xu Rút</th>
                    <th class="py-3 px-3 font-semibold text-center">Trạng Thái</th>
                    <th class="py-3 px-3 font-semibold">Ghi Chú / Mã GD</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 font-medium text-slate-700">
                  ${this.withdrawals
                    .map((item) => {
                      let statusBadge = '';
                      if (item.status === 'PENDING_PAYOUT') {
                        statusBadge = '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">Chờ chi trả</span>';
                      } else if (item.status === 'PAID') {
                        statusBadge = '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Đã chuyển</span>';
                      } else {
                        statusBadge = '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Đã từ chối</span>';
                      }

                      return `
                      <tr class="hover:bg-slate-50/60 transition">
                        <td class="py-3 px-3 font-mono text-[11px] text-slate-500">${item.id}</td>
                        <td class="py-3 px-3 text-slate-500">${new Date(item.createdAt).toLocaleString('vi-VN')}</td>
                        <td class="py-3 px-3 font-bold text-slate-800">${item.bankName}</td>
                        <td class="py-3 px-3">
                          <span class="font-mono text-slate-900 font-semibold">${item.accountNumber}</span>
                          <span class="block text-[10px] text-slate-400 uppercase">${item.accountHolderName}</span>
                        </td>
                        <td class="py-3 px-3 font-black text-right text-amber-700">${item.amountCoins.toLocaleString('vi-VN')} Xu</td>
                        <td class="py-3 px-3 text-center">${statusBadge}</td>
                        <td class="py-3 px-3 text-slate-500 text-[11px]">
                          ${
                            item.status === 'PAID'
                              ? `<span class="text-emerald-700 font-mono font-medium">Ref: ${item.payoutRefCode || 'Đã tất toán'}</span>`
                              : item.status === 'REJECTED'
                              ? `<span class="text-rose-600 font-medium" title="${item.rejectionReason}">Lý do: ${item.rejectionReason}</span>`
                              : '<span class="text-slate-400 italic">Đang đối soát...</span>'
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

        <!-- Section 3: Lịch Sử Biến Động Số Dư (20 Giao Dịch Gần Nhất) -->
        <div class="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200 shadow-2xs space-y-4">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 class="text-base font-bold text-slate-800">Biến Động Số Dư</h3>
              <p class="text-xs text-slate-500">Lịch sử cộng thưởng nhiệm vụ, rút tiền và hoàn tiền gần nhất</p>
            </div>
            <span class="text-xs text-slate-400 font-medium">${transactions.length} giao dịch</span>
          </div>

          ${
            transactions.length === 0
              ? `
            <div class="py-8 text-center text-slate-400 text-xs">
              Chưa có giao dịch biến động số dư nào.
            </div>
          `
              : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead>
                  <tr class="text-slate-400 border-b border-slate-100 uppercase tracking-wider text-[10px]">
                    <th class="py-3 px-3 font-semibold">Thời Gian</th>
                    <th class="py-3 px-3 font-semibold">Loại GD</th>
                    <th class="py-3 px-3 font-semibold text-right">Biến Động</th>
                    <th class="py-3 px-3 font-semibold text-right">Số Dư Sau</th>
                    <th class="py-3 px-3 font-semibold">Mô Tả Chi Tiết</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 font-medium text-slate-700">
                  ${transactions
                    .map((tx) => {
                      let typeBadge = '';
                      let amountDisplay = '';
                      if (tx.type === 'TASK_REWARD') {
                        typeBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">+ Thưởng Task</span>';
                        amountDisplay = `<span class="text-emerald-600 font-black">+${tx.amount.toLocaleString('vi-VN')} Xu</span>`;
                      } else if (tx.type === 'WITHDRAWAL') {
                        typeBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">- Rút Tiền</span>';
                        amountDisplay = `<span class="text-rose-600 font-black">-${tx.amount.toLocaleString('vi-VN')} Xu</span>`;
                      } else if (tx.type === 'REFUND') {
                        typeBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">+ Hoàn Tiền</span>';
                        amountDisplay = `<span class="text-indigo-600 font-black">+${tx.amount.toLocaleString('vi-VN')} Xu</span>`;
                      } else {
                        typeBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">${tx.type}</span>`;
                        amountDisplay = `<span class="font-bold">${tx.amount.toLocaleString('vi-VN')} Xu</span>`;
                      }

                      return `
                      <tr class="hover:bg-slate-50/60 transition">
                        <td class="py-3 px-3 text-slate-500 font-mono text-[11px]">${new Date(tx.createdAt).toLocaleString('vi-VN')}</td>
                        <td class="py-3 px-3">${typeBadge}</td>
                        <td class="py-3 px-3 text-right">${amountDisplay}</td>
                        <td class="py-3 px-3 text-right font-bold text-slate-900">${tx.balanceAfter.toLocaleString('vi-VN')} Xu</td>
                        <td class="py-3 px-3 text-slate-600 text-[11px]">${tx.description}</td>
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
    `;

    this.bindEvents();
  }

  bindEvents() {
    const amountInput = document.getElementById('wdr-amount');
    const previewEl = document.getElementById('preview-receive-amount');
    const holderInput = document.getElementById('wdr-account-holder');
    const form = document.getElementById('form-create-withdrawal');

    // Auto uppercase tên chủ tài khoản
    if (holderInput) {
      holderInput.addEventListener('input', (e) => {
        e.target.value = e.target.value.toUpperCase();
      });
    }

    // Realtime preview số tiền thực nhận
    const updatePreview = () => {
      const val = parseInt(amountInput?.value || '0', 10);
      if (previewEl) {
        if (!isNaN(val) && val > 0) {
          previewEl.textContent = `${val.toLocaleString('vi-VN')} VNĐ`;
        } else {
          previewEl.textContent = '0 VNĐ';
        }
      }
    };

    if (amountInput) {
      amountInput.addEventListener('input', updatePreview);
    }

    // Nút chọn nhanh số tiền
    const quickBtns = this.container.querySelectorAll('.btn-quick-amount');
    quickBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const amt = btn.getAttribute('data-amount');
        if (amountInput && amt) {
          amountInput.value = amt;
          updatePreview();
        }
      });
    });

    // Submit form
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const bankName = document.getElementById('wdr-bank-name')?.value;
        const accountNumber = document.getElementById('wdr-account-number')?.value?.trim();
        const accountHolderName = document.getElementById('wdr-account-holder')?.value?.trim();
        const amountCoins = parseInt(amountInput?.value || '0', 10);

        if (!bankName) {
          showToast('Vui lòng chọn ngân hàng thụ hưởng!', 'warning');
          return;
        }
        if (!accountNumber || !/^\d{6,25}$/.test(accountNumber)) {
          showToast('Số tài khoản ngân hàng chỉ chứa số, độ dài từ 6 đến 25 ký tự!', 'warning');
          return;
        }
        if (!accountHolderName || accountHolderName.length < 2) {
          showToast('Tên chủ tài khoản ngân hàng không hợp lệ!', 'warning');
          return;
        }
        if (!amountCoins || amountCoins < 10000) {
          showToast('Hạn mức rút tiền tối thiểu là 10.000 Xu!', 'warning');
          return;
        }

        const submitBtn = document.getElementById('btn-submit-withdrawal');
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Đang xử lý...';
        }

        try {
          await ApiClient.createWithdrawal({
            bank_name: bankName,
            account_number: accountNumber,
            account_holder_name: accountHolderName,
            amount_coins: amountCoins,
          });

          showToast('Tạo yêu cầu rút tiền thành công! Số Xu đã được tạm khóa để chờ chi trả.', 'success', 5000);
          await this.loadData();
        } catch (err) {
          showToast(err.message || 'Không thể tạo yêu cầu rút tiền!', 'error');
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Xác Nhận Rút Tiền';
          }
        }
      });
    }
  }
}

