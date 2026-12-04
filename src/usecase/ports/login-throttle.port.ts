/**
 * Cổng giới hạn số lần đăng nhập sai (Anti-Brute-Force: tối đa 5 lần / 15 phút)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-008
 */
export interface LoginThrottlePort {
  isBlocked(key: string): Promise<boolean>;
  recordFailure(key: string): Promise<void>;
  reset(key: string): Promise<void>;
}
