import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '../../..');

describe('T003-PROD: Production Packaging, Build Config, Dockerfile & Render Blueprint', () => {
  it('package.json có đủ scripts vận hành an toàn và giữ nguyên 0 dependency mới (REQ-PROD-013)', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf-8'));

    expect(pkg.scripts.postinstall).toBe('prisma generate');
    expect(pkg.scripts.build).toBe('tsc -p tsconfig.build.json');
    expect(pkg.scripts.start).toBe('node dist/src/server.js');
    expect(pkg.scripts['db:generate']).toBe('prisma generate');
    expect(pkg.scripts['db:push']).toBe('prisma db push --skip-generate');
    expect(pkg.scripts['db:migrate:deploy']).toBe('prisma migrate deploy');
    expect(pkg.scripts.typecheck).toBe('tsc --noEmit');
    expect(pkg.scripts.test).toBe('vitest run');

    // Cấm các cờ phá hủy dữ liệu trong script DB (DB-S-01..06)
    const allScripts = Object.values(pkg.scripts).join(' ');
    expect(allScripts).not.toMatch(/--force-reset|--accept-data-loss/i);

    // Giữ đúng 3 runtime dependencies đã phê duyệt
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['@prisma/client', 'fastify', 'zod']);
  });

  it('tsconfig.build.json chỉ biên dịch src/**/* và giữ rootDir ./ để xuất dist/src/server.js', () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'tsconfig.build.json'), 'utf-8'));
    expect(cfg.extends).toBe('./tsconfig.json');
    expect(cfg.compilerOptions.rootDir).toBe('./');
    expect(cfg.compilerOptions.outDir).toBe('./dist');
    expect(cfg.include).toEqual(['src/**/*']);
  });

  it('Dockerfile chuẩn multi-stage node:20-slim, non-root USER node và HEALTHCHECK built-in fetch (REQ-PROD-014)', () => {
    const dockerfile = fs.readFileSync(path.join(ROOT_DIR, 'Dockerfile'), 'utf-8');
    expect(dockerfile).toContain('FROM node:20-slim AS builder');
    expect(dockerfile).toContain('FROM node:20-slim AS runtime');
    expect(dockerfile).toContain('openssl');
    expect(dockerfile).toContain('USER node');
    expect(dockerfile).toContain('HEALTHCHECK');
    expect(dockerfile).toContain("fetch('http://127.0.0.1:'");
    expect(dockerfile).toContain('CMD ["node", "dist/src/server.js"]');
    expect(dockerfile).not.toContain('curl');

    const dockerignore = fs.readFileSync(path.join(ROOT_DIR, '.dockerignore'), 'utf-8');
    expect(dockerignore).toContain('.env');
    expect(dockerignore).toContain('tests');
    expect(dockerignore).toContain('node_modules');
  });

  it('render.yaml cấu hình healthCheckPath /health, TRUST_PROXY, REQUIRE_CLOUD_STORAGE và sync: false cho toàn bộ secret (REQ-PROD-015)', () => {
    const yaml = fs.readFileSync(path.join(ROOT_DIR, 'render.yaml'), 'utf-8');
    expect(yaml).toContain('runtime: docker');
    expect(yaml).toContain('healthCheckPath: /health');
    expect(yaml).toContain('key: NODE_ENV');
    expect(yaml).toContain('key: TRUST_PROXY');
    expect(yaml).toContain('key: REQUIRE_CLOUD_STORAGE');

    const secretKeys = [
      'DATABASE_URL',
      'AUTH_SECRET',
      'ADMIN_EMAIL',
      'ADMIN_PASSWORD',
      'SUPABASE_URL',
      'SUPABASE_SERVICE_ROLE_KEY',
      'SUPABASE_STORAGE_BUCKET',
    ];
    for (const key of secretKeys) {
      const pattern = new RegExp(`key:\\s*${key}\\r?\\n\\s+sync:\\s*false`);
      expect(yaml).toMatch(pattern);
    }
  });
});
