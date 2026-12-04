import { ApiClient, setUnauthorizedHandler } from './api.js';

/**
 * Quản lý trạng thái phiên đăng nhập thật từ /api/v1/auth/me (không dùng localStorage giả lập vai trò)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-019..024
 */
let currentUser = null;
const authListeners = new Set();
const unauthorizedListeners = new Set();

export function getCurrentUser() {
  return currentUser;
}

export function getCurrentRole() {
  return currentUser ? currentUser.role : 'GUEST';
}

export function isAuthenticated() {
  return Boolean(currentUser);
}

export function isWorker() {
  return currentUser?.role === 'WORKER';
}

export function isAdmin() {
  return currentUser?.role === 'ADMIN';
}

export function setCurrentUser(user) {
  currentUser = user || null;
  authListeners.forEach((fn) => fn(currentUser));
}

export function onAuthChange(callback) {
  authListeners.add(callback);
  return () => authListeners.delete(callback);
}

export function onSessionExpired(callback) {
  unauthorizedListeners.add(callback);
  return () => unauthorizedListeners.delete(callback);
}

export async function refreshCurrentUser() {
  try {
    const res = await ApiClient.getMe();
    setCurrentUser(res?.data?.user || null);
    return currentUser;
  } catch {
    setCurrentUser(null);
    return null;
  }
}

export async function performLogout() {
  try {
    await ApiClient.logout();
  } catch {
    // Idempotent logout
  }
  setCurrentUser(null);
}

setUnauthorizedHandler(() => {
  if (currentUser !== null) {
    setCurrentUser(null);
  }
  unauthorizedListeners.forEach((fn) => fn());
});
