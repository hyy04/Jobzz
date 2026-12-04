import crypto from 'crypto';
import { UserRoleType } from '../../domain/value-objects/user-role.vo';
import {
  AuthTokenClaims,
  SignedTokenResult,
  TokenServicePort,
} from '../../usecase/ports/token-service.port';

/**
 * Adapter ký và xác minh JWT chuẩn RFC 7519 bằng Node.js built-in HMAC-SHA256 (0 dependency mới)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-001..015
 * @ears .sdd/features/user-auth/SPEC.md#NFR-SEC-01
 */
export class HmacJwtTokenAdapter implements TokenServicePort {
  private readonly headerEncoded: string;

  constructor(private readonly secret: string) {
    this.headerEncoded = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
      'base64url'
    );
  }

  private signInput(signingInput: string): Buffer {
    return crypto.createHmac('sha256', this.secret).update(signingInput).digest();
  }

  public sign(payload: { sub: string; role: UserRoleType }, ttlSeconds: number): SignedTokenResult {
    const nowSec = Math.floor(Date.now() / 1000);
    const claims: AuthTokenClaims = {
      sub: payload.sub,
      role: payload.role,
      jti: crypto.randomUUID(),
      iat: nowSec,
      exp: nowSec + ttlSeconds,
    };

    const payloadEncoded = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const signingInput = `${this.headerEncoded}.${payloadEncoded}`;
    const sigEncoded = this.signInput(signingInput).toString('base64url');

    return {
      token: `${signingInput}.${sigEncoded}`,
      claims,
    };
  }

  public verify(token: string): AuthTokenClaims | null {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerPart, payloadPart, sigPart] = parts;
    try {
      const header = JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf-8')) as {
        alg?: string;
        typ?: string;
      };
      if (header.alg !== 'HS256' || header.typ !== 'JWT') {
        return null;
      }

      const expectedSig = this.signInput(`${headerPart}.${payloadPart}`);
      const providedSig = Buffer.from(sigPart, 'base64url');
      if (expectedSig.length !== providedSig.length) {
        return null;
      }
      if (!crypto.timingSafeEqual(expectedSig, providedSig)) {
        return null;
      }

      const claims = JSON.parse(
        Buffer.from(payloadPart, 'base64url').toString('utf-8')
      ) as Partial<AuthTokenClaims>;

      if (
        !claims.sub ||
        (claims.role !== 'WORKER' && claims.role !== 'ADMIN') ||
        !claims.jti ||
        typeof claims.exp !== 'number' ||
        typeof claims.iat !== 'number'
      ) {
        return null;
      }

      const nowSec = Math.floor(Date.now() / 1000);
      if (claims.exp <= nowSec) {
        return null;
      }

      return claims as AuthTokenClaims;
    } catch {
      return null;
    }
  }
}
