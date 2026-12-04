import { describe, expect, it, vi } from 'vitest';
import {
  loadProxyConfig,
  loadStorageConfig,
} from '../../../src/infra/config/runtime-config';
import { SupabaseStorageAdapter } from '../../../src/infra/storage/supabase-storage.adapter';
import { createStoragePort } from '../../../src/infra/storage/storage-factory';
import { LocalStorageAdapter } from '../../../src/infra/storage/local-storage.adapter';
import {
  RuntimeConfigError,
  StorageConfigError,
  StorageUploadError,
} from '../../../src/shared/errors/storage-errors';
import {
  FileTooLargeError,
  InvalidFileTypeError,
} from '../../../src/shared/errors/claim-errors';

describe('T001-PROD: Runtime Config, SupabaseStorageAdapter & Storage Factory', () => {
  describe('loadStorageConfig (REQ-PROD-001, 005, 006)', () => {
    it('trả chế độ local khi không khai báo biến Supabase nào', () => {
      const cfg = loadStorageConfig({ NODE_ENV: 'development' });
      expect(cfg.mode).toBe('local');
      expect(cfg.supabase).toBeNull();
    });

    it('trả chế độ supabase và bỏ dấu / thừa khi khai báo đầy đủ 3 biến hợp lệ', () => {
      const cfg = loadStorageConfig({
        NODE_ENV: 'production',
        SUPABASE_URL: 'https://demo-project.supabase.co///',
        SUPABASE_SERVICE_ROLE_KEY: 'super-secret-service-role-key-test',
        SUPABASE_STORAGE_BUCKET: 'jobzz-proofs',
      });
      expect(cfg.mode).toBe('supabase');
      expect(cfg.supabase?.url).toBe('https://demo-project.supabase.co');
      expect(cfg.supabase?.bucket).toBe('jobzz-proofs');
      expect(cfg.supabase?.timeoutMs).toBe(15_000);
    });

    it('fail-fast StorageConfigError khi cấu hình nửa vời và không lộ giá trị secret', () => {
      const secret = 'my-ultra-secret-role-key-999';
      expect(() =>
        loadStorageConfig({
          NODE_ENV: 'production',
          SUPABASE_URL: 'https://demo-project.supabase.co',
          SUPABASE_SERVICE_ROLE_KEY: secret,
        })
      ).toThrowError(StorageConfigError);

      try {
        loadStorageConfig({
          NODE_ENV: 'production',
          SUPABASE_SERVICE_ROLE_KEY: secret,
        });
      } catch (err: any) {
        expect(err).toBeInstanceOf(StorageConfigError);
        expect(err.message).toContain('SUPABASE_URL');
        expect(err.message).toContain('SUPABASE_STORAGE_BUCKET');
        expect(err.message).not.toContain(secret);
      }
    });

    it('fail-fast khi REQUIRE_CLOUD_STORAGE=true nhưng chưa cấu hình Supabase', () => {
      expect(() =>
        loadStorageConfig({
          NODE_ENV: 'production',
          REQUIRE_CLOUD_STORAGE: 'true',
        })
      ).toThrowError(StorageConfigError);
    });

    it('từ chối SUPABASE_URL không dùng HTTPS trên production và tên bucket không hợp lệ', () => {
      expect(() =>
        loadStorageConfig({
          NODE_ENV: 'production',
          SUPABASE_URL: 'http://demo-project.supabase.co',
          SUPABASE_SERVICE_ROLE_KEY: 'key',
          SUPABASE_STORAGE_BUCKET: 'proofs',
        })
      ).toThrowError(StorageConfigError);

      expect(() =>
        loadStorageConfig({
          NODE_ENV: 'production',
          SUPABASE_URL: 'https://demo-project.supabase.co',
          SUPABASE_SERVICE_ROLE_KEY: 'key',
          SUPABASE_STORAGE_BUCKET: '../escape-bucket',
        })
      ).toThrowError(StorageConfigError);
    });
  });

  describe('loadProxyConfig (REQ-PROD-007, 008, 009)', () => {
    it('tự động bật trustProxy=true ở production và false ở development/test', () => {
      expect(loadProxyConfig({ NODE_ENV: 'production' }).trustProxy).toBe(true);
      expect(loadProxyConfig({ NODE_ENV: 'development' }).trustProxy).toBe(false);
      expect(loadProxyConfig({ NODE_ENV: 'test' }).trustProxy).toBe(false);
    });

    it('hỗ trợ ghi đè TRUST_PROXY=true, false hoặc số hop 1..10 và fail-fast khi sai', () => {
      expect(loadProxyConfig({ NODE_ENV: 'development', TRUST_PROXY: 'true' }).trustProxy).toBe(true);
      expect(loadProxyConfig({ NODE_ENV: 'production', TRUST_PROXY: 'false' }).trustProxy).toBe(false);
      expect(loadProxyConfig({ NODE_ENV: 'production', TRUST_PROXY: '2' }).trustProxy).toBe(2);
      expect(() => loadProxyConfig({ TRUST_PROXY: 'invalid' })).toThrowError(RuntimeConfigError);
      expect(() => loadProxyConfig({ TRUST_PROXY: '0' })).toThrowError(RuntimeConfigError);
      expect(() => loadProxyConfig({ TRUST_PROXY: '11' })).toThrowError(RuntimeConfigError);
    });
  });

  describe('SupabaseStorageAdapter (REQ-PROD-002, 003, 004, NFR-SEC-01)', () => {
    const testSecret = 'sb_secret_service_role_key_do_not_leak';
    const baseConfig = {
      url: 'https://demo-project.supabase.co',
      serviceRoleKey: testSecret,
      bucket: 'proofs',
      timeoutMs: 15_000,
    };

    it('upload ảnh hợp lệ qua built-in fetch và trả Public URL đúng chuẩn', async () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ Key: 'ok' }), { status: 200 }));
      const adapter = new SupabaseStorageAdapter(baseConfig, fetchMock);
      const buf = Buffer.from('fake-png-binary');

      const result = await adapter.saveFile(buf, 'image/png', 'screenshot.png');

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = fetchMock.mock.calls[0];
      expect(calledUrl).toMatch(
        /^https:\/\/demo-project\.supabase\.co\/storage\/v1\/object\/proofs\/proofs\/proof-[0-9a-f-]+\.png$/
      );
      expect(calledInit.method).toBe('POST');
      expect(calledInit.headers).toMatchObject({
        Authorization: `Bearer ${testSecret}`,
        apikey: testSecret,
        'Content-Type': 'image/png',
        'x-upsert': 'false',
      });
      expect(result.fileUrl).toMatch(
        /^https:\/\/demo-project\.supabase\.co\/storage\/v1\/object\/public\/proofs\/proofs\/proof-[0-9a-f-]+\.png$/
      );
      expect(result.fileSize).toBe(buf.length);
      expect(result.mimeType).toBe('image/png');
    });

    it('chặn MIME không hợp lệ và tệp > 5MB trước khi gọi mạng', async () => {
      const fetchMock = vi.fn();
      const adapter = new SupabaseStorageAdapter(baseConfig, fetchMock);

      await expect(adapter.saveFile(Buffer.from('x'), 'application/pdf')).rejects.toThrowError(
        InvalidFileTypeError
      );
      await expect(
        adapter.saveFile(Buffer.alloc(5 * 1024 * 1024 + 1), 'image/png')
      ).rejects.toThrowError(FileTooLargeError);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('ném StorageUploadError (502) an toàn khi Supabase lỗi hoặc mất mạng và tuyệt đối không lộ secret key', async () => {
      const fetchError500 = vi
        .fn()
        .mockResolvedValue(new Response(`Forbidden with key ${testSecret}`, { status: 403 }));
      const adapter500 = new SupabaseStorageAdapter(baseConfig, fetchError500);

      try {
        await adapter500.saveFile(Buffer.from('img'), 'image/jpeg');
        expect.fail('Phải ném StorageUploadError');
      } catch (err: any) {
        expect(err).toBeInstanceOf(StorageUploadError);
        expect(err.statusCode).toBe(502);
        expect(err.errorCode).toBe('STORAGE_UPLOAD_FAILED');
        expect(err.message).not.toContain(testSecret);
      }

      const fetchNetworkErr = vi.fn().mockRejectedValue(new Error(`ECONNREFUSED ${testSecret}`));
      const adapterNet = new SupabaseStorageAdapter(baseConfig, fetchNetworkErr);
      try {
        await adapterNet.saveFile(Buffer.from('img'), 'image/webp');
        expect.fail('Phải ném StorageUploadError');
      } catch (err: any) {
        expect(err).toBeInstanceOf(StorageUploadError);
        expect(err.message).not.toContain(testSecret);
      }
    });
  });

  describe('createStoragePort factory', () => {
    it('chọn SupabaseStorageAdapter khi mode=supabase và fallback LocalStorageAdapter có cảnh báo khi production thiếu env', () => {
      const supa = createStoragePort(
        loadStorageConfig({
          SUPABASE_URL: 'https://demo.supabase.co',
          SUPABASE_SERVICE_ROLE_KEY: 'key',
          SUPABASE_STORAGE_BUCKET: 'proofs',
        })
      );
      expect(supa.mode).toBe('supabase');
      expect(supa.storagePort).toBeInstanceOf(SupabaseStorageAdapter);

      const warnSpy = vi.fn();
      const localProd = createStoragePort(loadStorageConfig({ NODE_ENV: 'production' }), {
        isProduction: true,
        warn: warnSpy,
      });
      expect(localProd.mode).toBe('local');
      expect(localProd.storagePort).toBeInstanceOf(LocalStorageAdapter);
      expect(warnSpy).toHaveBeenCalledTimes(1);
    });
  });
});
