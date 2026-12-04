import { initNavbar } from './components/navbar.js';
import { openAuthModal } from './components/auth-modal.js';
import { WorkerMarketplace } from './components/worker-marketplace.js';
import { WorkerMyClaimsTab } from './components/worker-my-claims-tab.js';
import { WorkerWalletTab } from './components/worker-wallet-tab.js';
import { showToast } from './components/toast-modal.js';
import {
  isWorker,
  isAdmin,
  onAuthChange,
  onSessionExpired,
  refreshCurrentUser,
} from './auth-state.js';

let marketplace = null;
let myClaimsTab = null;
let walletTab = null;
let currentTab = 'worker';

/**
 * Chuyển đổi giữa tab Tìm Việc Làm, Việc Đã Nhận và Ví & Rút Tiền
 */
export function switchTab(tab) {
  if (tab === 'wallet' || tab === 'my-claims') {
    if (!isWorker()) {
      if (isAdmin()) {
        showToast('Tài khoản Quản trị viên không sử dụng mục dành cho Worker. Vui lòng vào /admin.', 'warning');
        return;
      }
      const msg =
        tab === 'wallet'
          ? 'Vui lòng đăng nhập hoặc đăng ký tài khoản Worker để truy cập Ví & Rút Tiền.'
          : 'Vui lòng đăng nhập hoặc đăng ký tài khoản Worker để xem danh sách Việc Đã Nhận.';
      openAuthModal('login', () => switchTab(tab), msg);
      return;
    }
  }

  currentTab = tab === 'wallet' || tab === 'my-claims' ? tab : 'worker';
  const workerView = document.getElementById('view-worker');
  const myClaimsView = document.getElementById('view-my-claims');
  const walletView = document.getElementById('view-wallet');
  const tabWorkerBtn = document.getElementById('nav-tab-worker');
  const tabMyClaimsBtn = document.getElementById('nav-tab-my-claims');
  const tabWalletBtn = document.getElementById('nav-tab-wallet');

  [tabWorkerBtn, tabMyClaimsBtn, tabWalletBtn].forEach((btn) => {
    btn?.classList.remove('bg-white', 'text-brand-600', 'shadow-2xs');
    btn?.classList.add('text-slate-600');
  });
  [workerView, myClaimsView, walletView].forEach((v) => v?.classList.add('hidden'));

  if (currentTab === 'wallet') {
    window.location.hash = '#wallet';
    walletView?.classList.remove('hidden');
    tabWalletBtn?.classList.add('bg-white', 'text-brand-600', 'shadow-2xs');
    tabWalletBtn?.classList.remove('text-slate-600');
    walletTab?.loadData();
  } else if (currentTab === 'my-claims') {
    window.location.hash = '#my-claims';
    myClaimsView?.classList.remove('hidden');
    tabMyClaimsBtn?.classList.add('bg-white', 'text-brand-600', 'shadow-2xs');
    tabMyClaimsBtn?.classList.remove('text-slate-600');
    myClaimsTab?.loadData();
  } else {
    window.location.hash = '#worker';
    workerView?.classList.remove('hidden');
    tabWorkerBtn?.classList.add('bg-white', 'text-brand-600', 'shadow-2xs');
    tabWorkerBtn?.classList.remove('text-slate-600');
    marketplace?.loadTasks();
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  await refreshCurrentUser();

  initNavbar(() => {
    if (currentTab === 'wallet' || currentTab === 'my-claims') {
      switchTab('worker');
    } else {
      marketplace?.loadTasks();
    }
  });

  marketplace = new WorkerMarketplace('worker-marketplace-container');
  marketplace.init();

  myClaimsTab = new WorkerMyClaimsTab('worker-my-claims-container');
  walletTab = new WorkerWalletTab('worker-wallet-container');

  document.getElementById('nav-tab-worker')?.addEventListener('click', () => switchTab('worker'));
  document.getElementById('nav-tab-my-claims')?.addEventListener('click', () => switchTab('my-claims'));
  document.getElementById('nav-tab-wallet')?.addEventListener('click', () => switchTab('wallet'));

  window.addEventListener('hashchange', () => {
    if (window.location.hash === '#wallet') switchTab('wallet');
    else if (window.location.hash === '#my-claims') switchTab('my-claims');
    else switchTab('worker');
  });

  onAuthChange((user) => {
    if (!user && (currentTab === 'wallet' || currentTab === 'my-claims')) {
      switchTab('worker');
    } else if (user && currentTab === 'worker') {
      marketplace?.loadTasks();
    }
  });

  onSessionExpired(() => {
    showToast('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!', 'warning');
    openAuthModal('login');
  });

  document.getElementById('btn-refresh-all')?.addEventListener('click', async () => {
    showToast('Đang làm mới dữ liệu...', 'info', 1500);
    if (currentTab === 'wallet') await walletTab.loadData();
    else if (currentTab === 'my-claims') await myClaimsTab.loadData();
    else await marketplace.loadTasks();
  });

  if (window.location.hash === '#wallet' && isWorker()) {
    switchTab('wallet');
  } else if (window.location.hash === '#my-claims' && isWorker()) {
    switchTab('my-claims');
  } else {
    switchTab('worker');
  }
});
