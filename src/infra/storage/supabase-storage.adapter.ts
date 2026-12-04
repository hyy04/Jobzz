import crypto from 'crypto';
import path from 'path';
import { SaveFileResult, StoragePort } from '../../usecase/ports/storage.port';
import {
  FileTooLargeError,
  InvalidFileTypeError,
} from '../../shared/errors/claim-errors';
import { StorageUploadError } from '../../shared/errors/storage-errors';
import { SupabaseStorageConfig } from '../config/runtime-config';
import { ALLOWED_MIME_TYPES, MAX_FILE_SIZE_BYTES } from './local-storage.adapter';

export type FetchLike = typeof fetch;

/**
 * Adapter lưu trữ ảnh bằng chứng vĩnh viễn trên Supabase Storage qua Node.js built-in fetch (0 third-party dependency)
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-001
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-002
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-003
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-004
 */
export class SupabaseStorageAdapter implements StoragePort {
  private readonly fetchFn: FetchLike;

  constructor(
    private readonly config: SupabaseStorageConfig,
    fetchFn: FetchLike = globalThis.fetch
  ) {
    this.fetchFn = fetchFn;
  }

  public async saveFile(
    fileBuffer: Buffer,
    mimeType: string,
    originalFilename?: string
  ): Promise<SaveFileResult> {
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      throw new InvalidFileTypeError();
    }

    if (fileBuffer.length > MAX_FILE_SIZE_BYTES) {
      throw new FileTooLargeError();
    }

    const ext = this.getExtensionFromMime(mimeType, originalFilename);
    const fileName = `proof-${crypto.randomUUID()}${ext}`;
    const objectPath = `proofs/${fileName}`;
    const uploadEndpoint = `${this.config.url}/storage/v1/object/${this.config.bucket}/${objectPath}`;

    let response: Response;
    try {
      response = await this.fetchFn(uploadEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.serviceRoleKey}`,
          apikey: this.config.serviceRoleKey,
          'Content-Type': mimeType,
          'x-upsert': 'false',
        },
        body: new Uint8Array(fileBuffer),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch {
      // Tuyệt đối không ném nguyên lỗi gốc hay header để tránh rò rỉ SUPABASE_SERVICE_ROLE_KEY (SEC-01)
      throw new StorageUploadError();
    }

    if (!response.ok) {
      throw new StorageUploadError();
    }

    const fileUrl = `${this.config.url}/storage/v1/object/public/${this.config.bucket}/${objectPath}`;
    return {
      fileUrl,
      fileName,
      fileSize: fileBuffer.length,
      mimeType,
    };
  }

  private getExtensionFromMime(mimeType: string, originalFilename?: string): string {
    if (originalFilename) {
      const ext = path.extname(originalFilename).toLowerCase();
      if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
        return ext === '.jpeg' ? '.jpg' : ext;
      }
    }
    switch (mimeType) {
      case 'image/png':
        return '.png';
      case 'image/jpeg':
        return '.jpg';
      case 'image/webp':
        return '.webp';
      default:
        return '.png';
    }
  }
}
