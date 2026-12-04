import { TokenServicePort } from './ports/token-service.port';
import { TokenRevocationPort } from './ports/token-revocation.port';

/**
 * Use case đăng xuất an toàn và thu hồi jti của phiên hiện tại (idempotent)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-014
 * @ears .sdd/features/user-auth/SPEC.md#INV-AUTH-05
 */
export class LogoutUserUseCase {
  constructor(
    private readonly tokenService: TokenServicePort,
    private readonly tokenRevocation: TokenRevocationPort
  ) {}

  /**
   * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-014
   */
  public async execute(rawToken?: string | null): Promise<{ revoked: boolean }> {
    if (!rawToken) {
      return { revoked: false };
    }

    const claims = this.tokenService.verify(rawToken);
    if (!claims) {
      return { revoked: false };
    }

    await this.tokenRevocation.revoke(claims.jti, new Date(claims.exp * 1000));
    return { revoked: true };
  }
}
