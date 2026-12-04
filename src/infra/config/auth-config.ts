import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { AuthConfigError } from '../../shared/errors/auth-errors';

export interface AdminBootstrapConfig {
  email: string;
  password: string;
  fullName: string;
}

export interface AuthRuntimeConfig {
  authSecret: string;
  isProduction: boolean;
  cookieSecure: boolean;
  adminBootstrap: AdminBootstrapConfig | null;
}

/**
 * Env loader nhẹ (0 third-party dependency) nạp file .env cục bộ nếu tồn tại
 * Không bao giờ ghi đè biến môi trường đã được hệ thống đặt sẵn.
 */
export function loadLocalEnvFile(envFilePath = path.resolve(process.cwd(), '.env')): void {
  if (!fs.existsSync(envFilePath)) return;
  const content = fs.readFileSync(envFilePath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

/**
 * Đọc và kiểm định cấu hình bảo mật từ biến môi trường (fail-fast trên production)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-009
 * @ears .sdd/features/user-auth/SPEC.md#NFR-SEC-01
 */
export function loadAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthRuntimeConfig {
  const isProduction = env.NODE_ENV === 'production';
  const rawSecret = (env.AUTH_SECRET || '').trim();

  if (isProduction && rawSecret.length < 32) {
    throw new AuthConfigError(
      'Biến môi trường AUTH_SECRET tối thiểu 32 ký tự là bắt buộc trong môi trường production.'
    );
  }

  const authSecret =
    rawSecret.length >= 32
      ? rawSecret
      : rawSecret.length > 0
      ? rawSecret.padEnd(32, '0')
      : crypto.randomBytes(32).toString('hex');

  const adminEmail = (env.ADMIN_EMAIL || '').trim();
  const adminPassword = (env.ADMIN_PASSWORD || '').trim();
  const adminFullName = (env.ADMIN_FULL_NAME || 'Quản Trị Viên Jobzz').trim();

  if (isProduction && (!adminEmail || adminPassword.length < 8)) {
    throw new AuthConfigError(
      'Biến môi trường ADMIN_EMAIL và ADMIN_PASSWORD (tối thiểu 8 ký tự) là bắt buộc trong môi trường production.'
    );
  }

  const adminBootstrap: AdminBootstrapConfig | null =
    adminEmail && adminPassword.length >= 8
      ? { email: adminEmail, password: adminPassword, fullName: adminFullName }
      : null;

  return {
    authSecret,
    isProduction,
    cookieSecure: isProduction || env.AUTH_COOKIE_SECURE === 'true',
    adminBootstrap,
  };
}
