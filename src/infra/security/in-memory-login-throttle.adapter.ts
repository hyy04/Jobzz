import { LoginThrottlePort } from '../../usecase/ports/login-throttle.port';

interface ThrottleRecord {
  count: number;
  windowEndsAt: number;
}

/**
 * Bộ giới hạn thử đăng nhập sai trong RAM (5 lần sai trong cửa sổ 15 phút)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-008
 */
export class InMemoryLoginThrottleAdapter implements LoginThrottlePort {
  private readonly records = new Map<string, ThrottleRecord>();

  constructor(
    private readonly maxAttempts = 5,
    private readonly windowMs = 15 * 60 * 1000
  ) {}

  private pruneIfExpired(key: string, now: number): ThrottleRecord | null {
    const rec = this.records.get(key);
    if (!rec) return null;
    if (rec.windowEndsAt <= now) {
      this.records.delete(key);
      return null;
    }
    return rec;
  }

  public async isBlocked(key: string): Promise<boolean> {
    const rec = this.pruneIfExpired(key, Date.now());
    return rec !== null && rec.count >= this.maxAttempts;
  }

  public async recordFailure(key: string): Promise<void> {
    const now = Date.now();
    const rec = this.pruneIfExpired(key, now);
    if (!rec) {
      this.records.set(key, { count: 1, windowEndsAt: now + this.windowMs });
      return;
    }
    rec.count += 1;
  }

  public async reset(key: string): Promise<void> {
    this.records.delete(key);
  }
}
