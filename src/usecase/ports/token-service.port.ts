import { UserRoleType } from '../../domain/value-objects/user-role.vo';

export interface AuthTokenClaims {
  sub: string;
  role: UserRoleType;
  jti: string;
  iat: number;
  exp: number;
}

export interface SignedTokenResult {
  token: string;
  claims: AuthTokenClaims;
}

/**
 * Cổng phát hành và xác minh JWT HS256 (Node.js native crypto)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-001..015
 */
export interface TokenServicePort {
  sign(payload: { sub: string; role: UserRoleType }, ttlSeconds: number): SignedTokenResult;
  verify(token: string): AuthTokenClaims | null;
}
