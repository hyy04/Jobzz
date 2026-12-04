import crypto from 'crypto';
import { PasswordHasherPort } from '../../usecase/ports/password-hasher.port';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;

/**
 * Adapter băm mật khẩu dùng Node.js built-in crypto.scrypt + timingSafeEqual (0 third-party dependency)
 * @ears .sdd/features/user-auth/SPEC.md#NFR-SEC-01
 * @ears .sdd/features/user-auth/SPEC.md#NFR-PERF-01
 */
export class ScryptPasswordHasherAdapter implements PasswordHasherPort {
  private readonly dummyHash: string;

  constructor() {
    const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
    const derived = crypto
      .scryptSync('jobzz-dummy-timing-guard', salt, KEY_LENGTH, {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
      })
      .toString('hex');
    this.dummyHash = `scrypt$${salt}$${derived}`;
  }

  private deriveKey(plainPassword: string, saltHex: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      crypto.scrypt(
        plainPassword,
        saltHex,
        KEY_LENGTH,
        { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
        (err, derivedKey) => {
          if (err) return reject(err);
          resolve(derivedKey);
        }
      );
    });
  }

  public async hash(plainPassword: string): Promise<string> {
    const saltHex = crypto.randomBytes(SALT_BYTES).toString('hex');
    const derived = await this.deriveKey(plainPassword, saltHex);
    return `scrypt$${saltHex}$${derived.toString('hex')}`;
  }

  public async verify(plainPassword: string, storedHash: string): Promise<boolean> {
    const parts = (storedHash || '').split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      return false;
    }

    const [, saltHex, expectedHex] = parts;
    if (!saltHex || !expectedHex) {
      return false;
    }

    const derived = await this.deriveKey(plainPassword, saltHex);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expectedBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(derived, expectedBuf);
  }

  public getDummyHash(): string {
    return this.dummyHash;
  }
}
