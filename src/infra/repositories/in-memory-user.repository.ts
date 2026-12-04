import { UserAccount } from '../../domain/entities/user-account.entity';
import { UserRepositoryPort } from '../../usecase/ports/user-repository.port';
import { AuthIdentifierExistsError } from '../../shared/errors/auth-errors';

/**
 * Repository lưu trữ tài khoản người dùng trong RAM với chỉ mục duy nhất cho email & phone
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-001..012
 * @ears .sdd/features/user-auth/SPEC.md#NFR-REL-01
 */
export class InMemoryUserRepository implements UserRepositoryPort {
  private readonly byId = new Map<string, UserAccount>();
  private readonly emailIndex = new Map<string, string>();
  private readonly phoneIndex = new Map<string, string>();

  public async findById(id: string): Promise<UserAccount | null> {
    return this.byId.get(id) || null;
  }

  public async findByEmail(email: string): Promise<UserAccount | null> {
    const normalized = email.trim().toLowerCase();
    const id = this.emailIndex.get(normalized);
    return id ? this.byId.get(id) || null : null;
  }

  public async findByPhone(phone: string): Promise<UserAccount | null> {
    const id = this.phoneIndex.get(phone.trim());
    return id ? this.byId.get(id) || null : null;
  }

  public async findByIdentifier(identifier: string): Promise<UserAccount | null> {
    if (identifier.includes('@')) {
      return this.findByEmail(identifier);
    }
    return this.findByPhone(identifier);
  }

  public async save(user: UserAccount): Promise<void> {
    if (user.email) {
      const existingId = this.emailIndex.get(user.email);
      if (existingId && existingId !== user.id) {
        throw new AuthIdentifierExistsError();
      }
    }
    if (user.phone) {
      const existingId = this.phoneIndex.get(user.phone);
      if (existingId && existingId !== user.id) {
        throw new AuthIdentifierExistsError();
      }
    }

    this.byId.set(user.id, user);
    if (user.email) this.emailIndex.set(user.email, user.id);
    if (user.phone) this.phoneIndex.set(user.phone, user.id);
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
