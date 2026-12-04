import { PrismaClient } from '@prisma/client';
import { UserAccount } from '../../domain/entities/user-account.entity';
import { UserRole } from '../../domain/value-objects/user-role.vo';
import { AccountStatus } from '../../domain/value-objects/account-status.vo';
import { UserRepositoryPort } from '../../usecase/ports/user-repository.port';
import { getPrismaClient } from '../database/prisma-client';
import { AuthIdentifierExistsError } from '../../shared/errors/auth-errors';

interface UserRow {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  password_hash: string;
  role: string;
  status: string;
  created_at: Date;
  updated_at: Date;
}

/**
 * Repository lưu trữ UserAccount trên PostgreSQL qua Prisma ORM
 * @ears .sdd/features/user-auth/SPEC.md#5-mo-hinh-du-lieu-technology-neutral-data-model
 */
export class PrismaUserRepository implements UserRepositoryPort {
  constructor(private readonly prisma: PrismaClient = getPrismaClient()) {}

  private toDomain(row: UserRow): UserAccount {
    return UserAccount.reconstitute({
      id: row.id,
      email: row.email,
      phone: row.phone,
      fullName: row.full_name,
      passwordHash: row.password_hash,
      role: UserRole.create(row.role),
      status: AccountStatus.create(row.status),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  public async findById(id: string): Promise<UserAccount | null> {
    const row = await (this.prisma as any).user.findUnique({ where: { id } });
    return row ? this.toDomain(row) : null;
  }

  public async findByEmail(email: string): Promise<UserAccount | null> {
    const row = await (this.prisma as any).user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    return row ? this.toDomain(row) : null;
  }

  public async findByPhone(phone: string): Promise<UserAccount | null> {
    const row = await (this.prisma as any).user.findUnique({
      where: { phone: phone.trim() },
    });
    return row ? this.toDomain(row) : null;
  }

  public async findByIdentifier(identifier: string): Promise<UserAccount | null> {
    return identifier.includes('@')
      ? this.findByEmail(identifier)
      : this.findByPhone(identifier);
  }

  public async save(user: UserAccount): Promise<void> {
    try {
      await (this.prisma as any).user.upsert({
        where: { id: user.id },
        create: {
          id: user.id,
          email: user.email,
          phone: user.phone,
          full_name: user.fullName,
          password_hash: user.getPasswordHash(),
          role: user.role.getValue(),
          status: user.getStatus().getValue(),
          created_at: user.createdAt,
          updated_at: user.getUpdatedAt(),
        },
        update: {
          email: user.email,
          phone: user.phone,
          full_name: user.fullName,
          password_hash: user.getPasswordHash(),
          status: user.getStatus().getValue(),
          updated_at: user.getUpdatedAt(),
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new AuthIdentifierExistsError();
      }
      throw err;
    }
  }

  public async upsertAdmin(user: UserAccount): Promise<UserAccount> {
    const existing = user.email ? await this.findByEmail(user.email) : null;
    if (existing) {
      const updated = UserAccount.createAdmin({
        id: existing.id,
        email: user.email!,
        fullName: user.fullName,
        passwordHash: user.getPasswordHash(),
        now: existing.createdAt,
      });
      await this.save(updated);
      return updated;
    }
    await this.save(user);
    return user;
  }
}
