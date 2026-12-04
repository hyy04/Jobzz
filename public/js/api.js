const API_TIMEOUT_MS = 8000;
let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

/**
 * Lớp gọi REST API chuẩn hóa dùng HttpOnly Cookie thật (credentials: 'same-origin')
 * Đã loại bỏ hoàn toàn các header giả lập vai trò cũ (REQ-AUTH-019)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-019
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-024
 */
export class ApiClient {
  static async request(endpoint, options = {}) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

    const hasBody = options.body !== undefined && options.body !== null;
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const headers = {
      ...(hasBody && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    };

    try {
      const response = await fetch(endpoint, {
        ...options,
        credentials: 'same-origin',
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const contentType = response.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');
      const data = isJson ? await response.json() : await response.text();

      if (!response.ok) {
        const errorMsg =
          data?.error?.message ||
          data?.message ||
          (typeof data === 'string' && data ? data : `Lỗi HTTP ${response.status}`);
        const error = new Error(errorMsg);
        error.status = response.status;
        error.data = data;

        const isAuthProbe =
          endpoint.startsWith('/api/v1/auth/login') ||
          endpoint.startsWith('/api/v1/auth/admin/login') ||
          endpoint.startsWith('/api/v1/auth/register') ||
          endpoint.startsWith('/api/v1/auth/me');

        if (response.status === 401 && !isAuthProbe && typeof unauthorizedHandler === 'function') {
          unauthorizedHandler(error);
        }

        throw error;
      }

      return data;
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        const timeoutError = new Error('Yêu cầu hết thời gian chờ. Vui lòng thử lại!');
        timeoutError.status = 408;
        throw timeoutError;
      }
      throw err;
    }
  }

  // ===== Auth Endpoints (REQ-AUTH-001..014) =====
  static async registerWorker(payload) {
    return this.request('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static async loginWorker(identifier, password) {
    return this.request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
  }

  static async loginAdmin(identifier, password) {
    return this.request('/api/v1/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
  }

  static async getMe() {
    return this.request('/api/v1/auth/me', { method: 'GET' });
  }

  static async logout() {
    return this.request('/api/v1/auth/logout', { method: 'POST', body: JSON.stringify({}) });
  }

  // ===== Admin Tasks =====
  static async getTasks() {
    return this.request('/api/v1/tasks', { method: 'GET' });
  }

  static async createTask(payload) {
    return this.request('/api/v1/tasks', { method: 'POST', body: JSON.stringify(payload) });
  }

  static async changeTaskStatus(id, action, expectedVersion) {
    return this.request(`/api/v1/tasks/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ action, expected_version: expectedVersion }),
    });
  }

  // ===== Public Tasks & Claims =====
  static async getPublicTasks(params = {}) {
    const query = new URLSearchParams();
    if (params.page) query.set('page', params.page);
    if (params.limit) query.set('limit', params.limit);
    if (params.category) query.set('category', params.category);
    if (params.sort_by) query.set('sort_by', params.sort_by);
    const qs = query.toString();
    return this.request(qs ? `/api/v1/public/tasks?${qs}` : '/api/v1/public/tasks', { method: 'GET' });
  }

  static async getPublicTaskDetails(taskId) {
    return this.request(`/api/v1/public/tasks/${taskId}`, { method: 'GET' });
  }

  static async claimTaskSlot(taskId) {
    return this.request(`/api/v1/tasks/${taskId}/claim`, { method: 'POST', body: JSON.stringify({}) });
  }

  static async cancelTaskClaim(taskId) {
    return this.request(`/api/v1/tasks/${taskId}/claims/cancel`, { method: 'POST', body: JSON.stringify({}) });
  }

  static async getMyClaim(taskId) {
    return this.request(`/api/v1/tasks/${taskId}/my-claim`, { method: 'GET' });
  }

  static async getMyClaims(status = '') {
    const query = new URLSearchParams();
    if (status && status !== 'ALL') query.set('status', status);
    const qs = query.toString();
    return this.request(qs ? `/api/v1/worker/claims?${qs}` : '/api/v1/worker/claims', { method: 'GET' });
  }

  // ===== Proof Upload & Submission =====
  static async uploadProofImage(fileBase64, mimeType, filename) {
    return this.request('/api/v1/uploads/proof-image', {
      method: 'POST',
      body: JSON.stringify({ file: fileBase64, mime_type: mimeType, filename }),
    });
  }

  static async submitTaskProof(claimId, proofs) {
    return this.request(`/api/v1/claims/${claimId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ proofs }),
    });
  }

  static async getClaimDetails(claimId) {
    return this.request(`/api/v1/claims/${claimId}`, { method: 'GET' });
  }

  // ===== Admin Submissions Review =====
  static async getAdminSubmissions(params = {}) {
    const query = new URLSearchParams();
    if (params.page) query.set('page', params.page);
    if (params.limit) query.set('limit', params.limit);
    if (params.task_id) query.set('task_id', params.task_id);
    if (params.status) query.set('status', params.status);
    const qs = query.toString();
    return this.request(qs ? `/api/v1/admin/submissions?${qs}` : '/api/v1/admin/submissions', { method: 'GET' });
  }

  static async getAdminSubmissionDetails(claimId) {
    return this.request(`/api/v1/admin/submissions/${claimId}`, { method: 'GET' });
  }

  static async approveSubmission(claimId) {
    return this.request(`/api/v1/admin/submissions/${claimId}/approve`, { method: 'POST', body: JSON.stringify({}) });
  }

  static async rejectSubmission(claimId, rejectionReason) {
    return this.request(`/api/v1/admin/submissions/${claimId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ rejection_reason: rejectionReason }),
    });
  }

  // ===== Worker Wallet & Withdrawals =====
  static async getWorkerWallet() {
    return this.request('/api/v1/worker/wallet', { method: 'GET' });
  }

  static async createWithdrawal(payload) {
    return this.request('/api/v1/worker/withdrawals', { method: 'POST', body: JSON.stringify(payload) });
  }

  static async getWorkerWithdrawals() {
    return this.request('/api/v1/worker/withdrawals', { method: 'GET' });
  }

  // ===== Admin Payout Hub =====
  static async getAdminWithdrawals(params = {}) {
    const query = new URLSearchParams();
    if (params.page) query.set('page', params.page);
    if (params.limit) query.set('limit', params.limit);
    if (params.status) query.set('status', params.status);
    if (params.worker_id) query.set('worker_id', params.worker_id);
    const qs = query.toString();
    return this.request(qs ? `/api/v1/admin/withdrawals?${qs}` : '/api/v1/admin/withdrawals', { method: 'GET' });
  }

  static async payWithdrawal(id, payload = {}) {
    return this.request(`/api/v1/admin/withdrawals/${id}/pay`, { method: 'POST', body: JSON.stringify(payload) });
  }

  static async rejectWithdrawal(id, reason) {
    return this.request(`/api/v1/admin/withdrawals/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ rejection_reason: reason }),
    });
  }
}
