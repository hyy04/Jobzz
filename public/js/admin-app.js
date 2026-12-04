import { initTaskForm } from './components/task-form.js';
import { initTaskTable, updateTaskTable } from './components/task-table.js';
import { renderDashboardStats } from './components/dashboard-stats.js';
import { AdminSubmissionsTab } from './components/admin-submissions-tab.js';
import { AdminPayoutsTab } from './components/admin-payouts-tab.js';
import { renderAdminLoginView } from './components/admin-login-view.js';
import { ApiClient } from './api.js';
import { showToast } from './components/toast-modal.js';
import { escapeHtml } from './utils/html-escaper.js';
import {
  getCurrentUser,
  isAdmin,
  onSessionExpired,
  performLogout,
  refreshCurrentUser,
} from './auth-state.js';

let submissionsTab = null;
let payoutsTab = null;
let workspaceInitialized = false;
let currentTab = 'admin';

async function loadAdminTasks() {
  try {
    const res = await ApiClient.getTasks();
    const tasks = res.data || [];
    renderDashboardStats(tasks);
    updateTaskTable(tasks);
  } catch (err) {
    showToast(err.message || 'Không thể tải danh sách nhiệm vụ quản trị.', 'error');
  }
}

export function switchAdminTab(tab) {
  currentTab = tab;
  const adminView = document.getElementById('view-admin');
  const submissionsView = document.getElementById('view-submissions');
  const payoutsView = document.getElementById('view-payouts');

  const tabAdminBtn = document.getElementById('nav-tab-admin');
  const tabSubmissionsBtn = document.getElementById('nav-tab-submissions');
  const tabPayoutsBtn = document.getElementById('nav-tab-payouts');

  [tabAdminBtn, tabSubmissionsBtn, tabPayoutsBtn].forEach((btn) => {
    btn?.classList.remove('bg-white', 'text-brand-600', 'shadow-2xs');
    btn?.classList.add('text-slate-600');
  });
  [adminView, submissionsView, payoutsView].forEach((v) => v?.classList.add('hidden'));

  if (tab === 'submissions') {
    window.location.hash = '#submissions';
    submissionsView?.classList.remove('hidden');
    tabSubmissionsBtn?.classList.add('bg-white', 'text-brand-600', 'shadow-2xs');
    tabSubmissionsBtn?.classList.remove('text-slate-600');
    submissionsTab?.loadSubmissions();
  } else if (tab === 'payouts') {
    window.location.hash = '#payouts';
    payoutsView?.classList.remove('hidden');
    tabPayoutsBtn?.classList.add('bg-white', 'text-brand-600', 'shadow-2xs');
    tabPayoutsBtn?.classList.remove('text-slate-600');
    payoutsTab?.loadWithdrawals();
  } else {
    window.location.hash = '#admin';
    adminView?.classList.remove('hidden');
    tabAdminBtn?.classList.add('bg-white', 'text-brand-600', 'shadow-2xs');
    tabAdminBtn?.classList.remove('text-slate-600');
    loadAdminTasks();
  }
}

function showAdminGate() {
  document.getElementById('admin-workspace')?.classList.add('hidden');
  document.getElementById('admin-auth-gate')?.classList.remove('hidden');
  renderAdminLoginView('admin-login-container', getCurrentUser(), () => {
    showAdminWorkspace();
  });
}

function showAdminWorkspace() {
  const user = getCurrentUser();
  document.getElementById('admin-auth-gate')?.classList.add('hidden');
  document.getElementById('admin-workspace')?.classList.remove('hidden');

  const badge = document.getElementById('admin-user-badge');
  if (badge && user) {
    badge.innerHTML = `<span>👑</span><span>${escapeHtml(user.full_name || user.email)}</span>`;
  }

  if (!workspaceInitialized) {
    workspaceInitialized = true;
    submissionsTab = new AdminSubmissionsTab('admin-submissions-container');
    submissionsTab.init();
    payoutsTab = new AdminPayoutsTab('admin-payouts-container');
    payoutsTab.init();

    initTaskTable(async () => loadAdminTasks());
    initTaskForm(async () => {
      await loadAdminTasks();
      document.getElementById('task-search-input')?.scrollIntoView({ behavior: 'smooth' });
    });

    document.getElementById('nav-tab-admin')?.addEventListener('click', () => switchAdminTab('admin'));
    document.getElementById('nav-tab-submissions')?.addEventListener('click', () => switchAdminTab('submissions'));
    document.getElementById('nav-tab-payouts')?.addEventListener('click', () => switchAdminTab('payouts'));

    document.getElementById('btn-refresh-all')?.addEventListener('click', async () => {
      showToast('Đang làm mới dữ liệu quản trị...', 'info', 1500);
      if (currentTab === 'submissions') await submissionsTab.loadSubmissions();
      else if (currentTab === 'payouts') await payoutsTab.loadWithdrawals();
      else await loadAdminTasks();
    });

    document.getElementById('btn-admin-logout')?.addEventListener('click', async () => {
      await performLogout();
      showToast('Đã đăng xuất khỏi cổng Quản trị.', 'info');
      showAdminGate();
    });

    window.addEventListener('hashchange', () => {
      if (!isAdmin()) return;
      if (window.location.hash === '#submissions') switchAdminTab('submissions');
      else if (window.location.hash === '#payouts') switchAdminTab('payouts');
      else switchAdminTab('admin');
    });
  }

  const hash = window.location.hash;
  if (hash === '#submissions') switchAdminTab('submissions');
  else if (hash === '#payouts') switchAdminTab('payouts');
  else switchAdminTab('admin');
}

document.addEventListener('DOMContentLoaded', async () => {
  onSessionExpired(() => {
    showToast('Phiên Quản trị viên đã hết hạn. Vui lòng đăng nhập lại!', 'warning');
    showAdminGate();
  });

  await refreshCurrentUser();
  if (isAdmin()) {
    showAdminWorkspace();
  } else {
    showAdminGate();
  }
});
