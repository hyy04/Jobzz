import { UserAccount } from '../../domain/entities/user-account.entity';

/**
 * Cổng lưu trữ tài khoản người dùng (Worker & Admin)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-001..012
 */
export interface UserRepositoryPort {
  findById(id: string): Promise<UserAccount | null>;
  findByEmail(email: string): Promise<UserAccount | null>;
  findByPhone(phone: string): Promise<UserAccount | null>;
  findByIdentifier(identifier: string): Promise<UserAccount | null>;
  save(user: UserAccount): Promise<void>;
  upsertAdmin(user: UserAccount): Promise<UserAccount>;
}
