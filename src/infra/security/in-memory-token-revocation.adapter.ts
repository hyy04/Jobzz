import { TokenRevocationPort } from '../../usecase/ports/token-revocation.port';

/**
 * Kho thu hồi JWT theo jti trong RAM cho đến khi token hết hạn
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-014
 * @ears .sdd/features/user-auth/SPEC.md#INV-AUTH-05
 */
export class InMemoryTokenRevocationAdapter implements TokenRevocationPort {
  private readonly revoked = new Map<string, number>();

  private prune(now: number): void {
    for (const [jti, expMs] of this.revoked.entries()) {
      if (expMs <= now) {
        this.revoked.delete(jti);
      }
    }
  }

  public async revoke(jti: string, expiresAt: Date): Promise<void> {
    const now = Date.now();
    this.prune(now);
    if (expiresAt.getTime() > now) {
      this.revoked.set(jti, expiresAt.getTime());
    }
  }

  public async isRevoked(jti: string): Promise<boolean> {
    const expMs = this.revoked.get(jti);
    if (expMs === undefined) return false;
    if (expMs <= Date.now()) {
      this.revoked.delete(jti);
      return false;
    }
    return true;
  }
}
