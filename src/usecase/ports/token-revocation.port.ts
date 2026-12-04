/**
 * Cổng thu hồi phiên đăng nhập theo jti cho đến khi token hết hạn
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-014
 * @ears .sdd/features/user-auth/SPEC.md#INV-AUTH-05
 */
export interface TokenRevocationPort {
  revoke(jti: string, expiresAt: Date): Promise<void>;
  isRevoked(jti: string): Promise<boolean>;
}
