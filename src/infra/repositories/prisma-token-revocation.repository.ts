import { PrismaClient } from '@prisma/client';
import { TokenRevocationPort } from '../../usecase/ports/token-revocation.port';
import { getPrismaClient } from '../database/prisma-client';

/**
 * Kho thu hồi JWT trên PostgreSQL qua Prisma ORM
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-014
 * @ears .sdd/features/user-auth/SPEC.md#INV-AUTH-05
 */
export class PrismaTokenRevocationRepository implements TokenRevocationPort {
  constructor(private readonly prisma: PrismaClient = getPrismaClient()) {}

  public async revoke(jti: string, expiresAt: Date): Promise<void> {
    await (this.prisma as any).revokedToken.upsert({
      where: { jti },
      create: {
        jti,
        expires_at: expiresAt,
      },
      update: {
        expires_at: expiresAt,
      },
    });
  }

  public async isRevoked(jti: string): Promise<boolean> {
    const row = await (this.prisma as any).revokedToken.findUnique({ where: { jti } });
    if (!row) return false;
    return new Date(row.expires_at).getTime() > Date.now();
  }
}
