import { StoragePort } from '../../usecase/ports/storage.port';
import { StorageMode, StorageRuntimeConfig } from '../config/runtime-config';
import { LocalStorageAdapter } from './local-storage.adapter';
import { FetchLike, SupabaseStorageAdapter } from './supabase-storage.adapter';

export interface StorageFactoryResult {
  storagePort: StoragePort;
  mode: StorageMode;
}

export interface StorageFactoryOptions {
  isProduction?: boolean;
  warn?: (message: string) => void;
  fetchFn?: FetchLike;
  localUploadDir?: string;
}

/**
 * Factory tự động chọn SupabaseStorageAdapter (Cloud) hoặc fallback LocalStorageAdapter (Local)
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-001
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-005
 */
export function createStoragePort(
  config: StorageRuntimeConfig,
  options: StorageFactoryOptions = {}
): StorageFactoryResult {
  if (config.mode === 'supabase' && config.supabase) {
    return {
      storagePort: new SupabaseStorageAdapter(config.supabase, options.fetchFn),
      mode: 'supabase',
    };
  }

  if (options.isProduction) {
    const warn = options.warn || console.warn;
    warn(
      '⚠️  [Storage] Đang chạy NODE_ENV=production với LocalStorageAdapter. Trên PaaS dùng ổ đĩa tạm (ephemeral disk), ảnh bằng chứng sẽ bị mất khi redeploy — hãy cấu hình SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY và SUPABASE_STORAGE_BUCKET.'
    );
  }

  return {
    storagePort: new LocalStorageAdapter(
      options.localUploadDir ? { uploadDir: options.localUploadDir } : undefined
    ),
    mode: 'local',
  };
}
