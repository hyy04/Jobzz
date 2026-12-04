/**
 * Cổng băm và xác minh mật khẩu một chiều an toàn (scrypt + timingSafeEqual)
 * @ears .sdd/features/user-auth/SPEC.md#NFR-SEC-01
 */
export interface PasswordHasherPort {
  hash(plainPassword: string): Promise<string>;
  verify(plainPassword: string, storedHash: string): Promise<boolean>;
  getDummyHash(): string;
}
