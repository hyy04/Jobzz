import { ApiClient } from '../api.js';
import { setCurrentUser } from '../auth-state.js';
import { escapeHtml } from '../utils/html-escaper.js';
import { showToast } from './toast-modal.js';

/**
 * Modal Đăng nhập / Đăng ký dành cho Người làm (Worker)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-021..022
 */
export function openAuthModal(initialMode = 'login', onAuthSuccess = null, contextMessage = '') {
  const container = document.getElementById('modal-container');
  if (!container) return;

  let mode = initialMode === 'register' ? 'register' : 'login';

  const closeModal = () => {
    container.innerHTML = '';
  };

  const render = () => {
    const isRegister = mode === 'register';
    container.innerHTML = `
      <div id="auth-modal-backdrop" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
        <div class="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
          <div class="px-6 pt-6 pb-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 class="text-lg font-black text-slate-900">
                ${isRegister ? 'Tạo tài khoản Người làm' : 'Đăng nhập Jobzz'}
              </h3>
              <p class="text-xs text-slate-500 mt-0.5">
                ${
                  contextMessage
                    ? escapeHtml(contextMessage)
                    : isRegister
                    ? 'Đăng ký miễn phí để nhận việc, tích lũy Xu và rút tiền về ngân hàng'
                    : 'Đăng nhập bằng Email hoặc Số điện thoại đã đăng ký'
                }
              </p>
            </div>
            <button id="btn-close-auth-modal" class="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition cursor-pointer">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
          </div>

          <div class="px-6 pt-4">
            <div class="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button type="button" id="tab-auth-login" class="py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${!isRegister ? 'bg-white text-brand-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}">
                Đăng nhập
              </button>
              <button type="button" id="tab-auth-register" class="py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${isRegister ? 'bg-white text-brand-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}">
                Đăng ký mới
              </button>
            </div>
          </div>

          <form id="worker-auth-form" class="p-6 space-y-4">
            <div id="auth-form-error" class="hidden p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700"></div>

            ${
              isRegister
                ? `
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Họ và tên <span class="text-rose-500">*</span></label>
                <input type="text" id="auth-full-name" required minlength="2" maxlength="100" placeholder="Ví dụ: Nguyễn Văn An" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Email (nhập Email hoặc SĐT, hoặc cả hai)</label>
                <input type="email" id="auth-email" maxlength="254" placeholder="ban@example.com" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Số điện thoại</label>
                <input type="tel" id="auth-phone" maxlength="20" placeholder="0912345678" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
              </div>
            `
                : `
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Email hoặc Số điện thoại <span class="text-rose-500">*</span></label>
                <input type="text" id="auth-identifier" required placeholder="ban@example.com hoặc 0912345678" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
              </div>
            `
            }

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Mật khẩu <span class="text-rose-500">*</span></label>
              <input type="password" id="auth-password" required minlength="${isRegister ? 8 : 1}" maxlength="128" placeholder="${isRegister ? 'Tối thiểu 8 ký tự, gồm cả chữ và số' : 'Nhập mật khẩu của bạn'}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
            </div>

            <button type="submit" id="btn-submit-worker-auth" class="w-full py-2.5 px-4 rounded-xl text-sm font-bold text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50 transition shadow-md cursor-pointer">
              ${isRegister ? 'Đăng ký & Bắt đầu làm việc' : 'Đăng nhập ngay'}
            </button>
          </form>
        </div>
      </div>
    `;

    container.querySelector('#btn-close-auth-modal')?.addEventListener('click', closeModal);
    container.querySelector('#tab-auth-login')?.addEventListener('click', () => {
      mode = 'login';
      render();
    });
    container.querySelector('#tab-auth-register')?.addEventListener('click', () => {
      mode = 'register';
      render();
    });

    const form = container.querySelector('#worker-auth-form');
    const errorBox = container.querySelector('#auth-form-error');
    const submitBtn = container.querySelector('#btn-submit-worker-auth');

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (errorBox) {
        errorBox.classList.add('hidden');
        errorBox.textContent = '';
      }

      const password = container.querySelector('#auth-password')?.value || '';
      submitBtn.disabled = true;
      submitBtn.textContent = isRegister ? 'Đang tạo tài khoản...' : 'Đang xác thực...';

      try {
        let res;
        if (isRegister) {
          const fullName = container.querySelector('#auth-full-name')?.value?.trim() || '';
          const email = container.querySelector('#auth-email')?.value?.trim() || undefined;
          const phone = container.querySelector('#auth-phone')?.value?.trim() || undefined;
          if (!email && !phone) {
            throw new Error('Vui lòng nhập ít nhất Email hoặc Số điện thoại.');
          }
          res = await ApiClient.registerWorker({ full_name: fullName, email, phone, password });
          showToast(`Chào mừng ${res.data.user.full_name} đến với Jobzz!`, 'success');
        } else {
          const identifier = container.querySelector('#auth-identifier')?.value?.trim() || '';
          res = await ApiClient.loginWorker(identifier, password);
          showToast(`Xin chào trở lại, ${res.data.user.full_name}!`, 'success');
        }

        setCurrentUser(res.data.user);
        closeModal();
        if (typeof onAuthSuccess === 'function') {
          onAuthSuccess(res.data.user);
        }
      } catch (err) {
        const msg = err?.data?.error?.details?.[0]?.message || err?.data?.error?.message || err.message || 'Xác thực thất bại.';
        if (errorBox) {
          errorBox.textContent = msg;
          errorBox.classList.remove('hidden');
        }
        submitBtn.disabled = false;
        submitBtn.textContent = isRegister ? 'Đăng ký & Bắt đầu làm việc' : 'Đăng nhập ngay';
      }
    });
  };

  render();
}
