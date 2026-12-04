import { ApiClient } from '../api.js';
import { setCurrentUser } from '../auth-state.js';
import { escapeHtml } from '../utils/html-escaper.js';
import { showToast } from './toast-modal.js';

/**
 * Trang Đăng nhập Quản trị riêng biệt cho khu vực /admin (REQ-AUTH-023)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-023
 */
export function renderAdminLoginView(containerId, currentUser, onAdminLoginSuccess) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const isWorkerLoggedIn = currentUser && currentUser.role === 'WORKER';

  container.innerHTML = `
    <div class="bg-white rounded-3xl border border-slate-200 shadow-xl p-7 sm:p-8 space-y-6">
      <div class="text-center space-y-2">
        <div class="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-slate-900 to-indigo-700 flex items-center justify-center text-white font-black text-2xl shadow-md">
          🔐
        </div>
        <h1 class="text-xl font-black text-slate-900">Đăng Nhập Quản Trị Jobzz</h1>
        <p class="text-xs text-slate-500">
          Khu vực nội bộ dành riêng cho Quản trị viên (ADMIN). Không hỗ trợ tự đăng ký tài khoản quản trị.
        </p>
      </div>

      ${
        isWorkerLoggedIn
          ? `
        <div class="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
          <div class="font-bold">⚠️ Bạn đang đăng nhập bằng tài khoản Người làm (WORKER)</div>
          <p>Tài khoản <span class="font-mono font-semibold">${escapeHtml(currentUser.email || currentUser.phone || currentUser.full_name)}</span> không có quyền truy cập trang Quản trị. Vui lòng đăng nhập bằng tài khoản ADMIN bên dưới.</p>
        </div>
      `
          : ''
      }

      <form id="admin-login-form" class="space-y-4">
        <div id="admin-login-error" class="hidden p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700"></div>

        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Email Quản trị viên <span class="text-rose-500">*</span></label>
          <input type="email" id="admin-login-identifier" required placeholder="admin@jobzz.local" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
        </div>

        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Mật khẩu Quản trị <span class="text-rose-500">*</span></label>
          <input type="password" id="admin-login-password" required placeholder="Nhập mật khẩu quản trị" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-hidden transition">
        </div>

        <button type="submit" id="btn-submit-admin-login" class="w-full py-2.5 px-4 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-indigo-700 disabled:opacity-50 transition shadow-md cursor-pointer">
          Xác thực & Vào Admin Dashboard
        </button>
      </form>

      <div class="pt-3 border-t border-slate-100 text-center">
        <a href="/" class="text-xs font-semibold text-indigo-600 hover:text-indigo-800">
          ← Quay lại Trang chủ Tìm Việc Làm
        </a>
      </div>
    </div>
  `;

  const form = container.querySelector('#admin-login-form');
  const errorBox = container.querySelector('#admin-login-error');
  const submitBtn = container.querySelector('#btn-submit-admin-login');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (errorBox) {
      errorBox.classList.add('hidden');
      errorBox.textContent = '';
    }

    const identifier = container.querySelector('#admin-login-identifier')?.value?.trim() || '';
    const password = container.querySelector('#admin-login-password')?.value || '';

    submitBtn.disabled = true;
    submitBtn.textContent = 'Đang xác thực quyền ADMIN...';

    try {
      const res = await ApiClient.loginAdmin(identifier, password);
      setCurrentUser(res.data.user);
      showToast(`Chào mừng Quản trị viên ${res.data.user.full_name}!`, 'success');
      if (typeof onAdminLoginSuccess === 'function') {
        onAdminLoginSuccess(res.data.user);
      }
    } catch (err) {
      const msg = err?.data?.error?.message || err.message || 'Thông tin đăng nhập quản trị không chính xác.';
      if (errorBox) {
        errorBox.textContent = msg;
        errorBox.classList.remove('hidden');
      }
      submitBtn.disabled = false;
      submitBtn.textContent = 'Xác thực & Vào Admin Dashboard';
    }
  });
}
