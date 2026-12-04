import {
  RuntimeConfigError,
  StorageConfigError,
} from '../../shared/errors/storage-errors';

export type StorageMode = 'supabase' | 'local';

export interface SupabaseStorageConfig {
  url: string;
  serviceRoleKey: string;
  bucket: string;
  timeoutMs: number;
}

export interface StorageRuntimeConfig {
  mode: StorageMode;
  requireCloudStorage: boolean;
  supabase: SupabaseStorageConfig | null;
}

export interface ProxyRuntimeConfig {
  trustProxy: boolean | number;
}

const DEFAULT_UPLOAD_TIMEOUT_MS = 15_000;
const BUCKET_NAME_PATTERN = /^[a-zA-Z0-9._-]{1,63}$/;

function validateSupabaseUrl(rawUrl: string, isProduction: boolean): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new StorageConfigError('Biến môi trường SUPABASE_URL không đúng định dạng URL hợp lệ.');
  }

  const isLocalHttp =
    !isProduction &&
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new StorageConfigError(
      'Biến môi trường SUPABASE_URL bắt buộc phải sử dụng giao thức HTTPS.'
    );
  }

  return rawUrl.replace(/\/+$/, '');
}

function validateBucketName(bucket: string): string {
  if (!BUCKET_NAME_PATTERN.test(bucket) || bucket.includes('..')) {
    throw new StorageConfigError(
      'Biến môi trường SUPABASE_STORAGE_BUCKET chỉ được chứa chữ cái, chữ số và ký tự . _ - (1-63 ký tự).'
    );
  }
  return bucket;
}

/**
 * Đọc và kiểm định cấu hình Cloud Storage từ biến môi trường (fail-fast khi cấu hình nửa vời)
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-001
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-005
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-006
 */
export function loadStorageConfig(env: NodeJS.ProcessEnv = process.env): StorageRuntimeConfig {
  const isProduction = env.NODE_ENV === 'production';
  const requireCloudStorage = (env.REQUIRE_CLOUD_STORAGE || '').trim().toLowerCase() === 'true';

  const rawUrl = (env.SUPABASE_URL || '').trim();
  const serviceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const rawBucket = (env.SUPABASE_STORAGE_BUCKET || '').trim();

  const providedCount = [rawUrl, serviceRoleKey, rawBucket].filter(Boolean).length;

  if (providedCount > 0 && providedCount < 3) {
    const missing: string[] = [];
    if (!rawUrl) missing.push('SUPABASE_URL');
    if (!serviceRoleKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
    if (!rawBucket) missing.push('SUPABASE_STORAGE_BUCKET');
    throw new StorageConfigError(
      `Cấu hình Supabase Storage bị thiếu một phần (${missing.join(', ')}). Vui lòng khai báo đủ cả 3 biến hoặc xóa toàn bộ để dùng LocalStorageAdapter.`
    );
  }

  if (providedCount === 0) {
    if (requireCloudStorage) {
      throw new StorageConfigError(
        'REQUIRE_CLOUD_STORAGE=true yêu cầu khai báo đầy đủ SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY và SUPABASE_STORAGE_BUCKET.'
      );
    }
    return { mode: 'local', requireCloudStorage: false, supabase: null };
  }

  return {
    mode: 'supabase',
    requireCloudStorage,
    supabase: {
      url: validateSupabaseUrl(rawUrl, isProduction),
      serviceRoleKey,
      bucket: validateBucketName(rawBucket),
      timeoutMs: DEFAULT_UPLOAD_TIMEOUT_MS,
    },
  };
}

/**
 * Đọc và kiểm định cấu hình tin cậy Reverse Proxy (trustProxy) cho Fastify
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-007
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-008
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-009
 */
export function loadProxyConfig(env: NodeJS.ProcessEnv = process.env): ProxyRuntimeConfig {
  const raw = (env.TRUST_PROXY || '').trim().toLowerCase();
  if (!raw) {
    return { trustProxy: env.NODE_ENV === 'production' };
  }
  if (raw === 'true') {
    return { trustProxy: true };
  }
  if (raw === 'false') {
    return { trustProxy: false };
  }
  if (/^\d+$/.test(raw)) {
    const hops = Number.parseInt(raw, 10);
    if (hops >= 1 && hops <= 10) {
      return { trustProxy: hops };
    }
  }
  throw new RuntimeConfigError(
    'Biến môi trường TRUST_PROXY không hợp lệ (chỉ chấp nhận true, false hoặc số nguyên hop từ 1 đến 10).'
  );
}
