import { getCurrentUser, onAuthChange, performLogout } from '../auth-state.js';
import { escapeHtml } from '../utils/html-escaper.js';
import { openAuthModal } from './auth-modal.js';
import { showToast } from './toast-modal.js';

/**
 * Thanh điều hướng Worker/Guest — Đã loại bỏ hoàn toàn Dev Role Switcher (REQ-AUTH-019..021)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-019
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-020
 */
export function initNavbar(onLogoutComplete = null) {
  const authSlot = document.getElementById('navbar-auth-controls');
  if (!authSlot) return;

  const renderControls = (user) => {
    if (!user) {
      authSlot.innerHTML = `
        <button id="btn-nav-login" class="px-3.5 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition cursor-pointer shadow-2xs">
          Đăng nhập
        </button>
        <button id="btn-nav-register" class="px-3.5 py-1.5 text-xs font-bold text-white bg-brand-600 hover:bg-brand-700 rounded-xl transition cursor-pointer shadow-xs">
          Đăng ký
        </button>
      `;

      authSlot.querySelector('#btn-nav-login')?.addEventListener('click', () => {
        openAuthModal('login');
      });
      authSlot.querySelector('#btn-nav-register')?.addEventListener('click', () => {
        openAuthModal('register');
      });
      return;
    }

    const safeName = escapeHtml(user.full_name || user.email || user.phone || 'Người dùng');
    const isAdminUser = user.role === 'ADMIN';

    authSlot.innerHTML = `
      <div class="flex items-center space-x-2.5">
        <div class="hidden sm:flex items-center space-x-2 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
          <span class="w-6 h-6 rounded-full bg-brand-600 text-white text-xs font-bold flex items-center justify-center">
            ${safeName.charAt(0).toUpperCase()}
          </span>
          <span class="text-xs font-bold text-slate-800 max-w-36 truncate">${safeName}</span>
          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
            isAdminUser ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'
          }">${escapeHtml(user.role)}</span>
        </div>
        ${
          isAdminUser
            ? `<a href="/admin" class="px-3 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-xl hover:bg-indigo-100 transition">Vào /admin</a>`
            : ''
        }
        <button id="btn-nav-logout" class="px-3 py-1.5 text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 transition cursor-pointer">
          Đăng xuất
        </button>
      </div>
    `;

    authSlot.querySelector('#btn-nav-logout')?.addEventListener('click', async () => {
      await performLogout();
      showToast('Đã đăng xuất an toàn khỏi tài khoản.', 'info');
      if (typeof onLogoutComplete === 'function') {
        onLogoutComplete();
      }
    });
  };

  renderControls(getCurrentUser());
  onAuthChange(renderControls);
}
