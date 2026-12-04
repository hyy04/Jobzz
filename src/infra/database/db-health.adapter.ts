import { getPrismaClient } from './prisma-client';

export interface DatabaseHealthStatus {
  mode: 'postgresql' | 'in-memory';
  status: 'connected' | 'disconnected' | 'in-memory';
  latency_ms: number;
}

export type DbPingFn = () => Promise<unknown>;
export type DbHealthChecker = () => Promise<DatabaseHealthStatus>;

const DEFAULT_DB_HEALTH_TIMEOUT_MS = 3_000;

/**
 * Kiểm tra trạng thái kết nối cơ sở dữ liệu thực tế với timeout cứng an toàn (không lộ DATABASE_URL)
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-010
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-011
 */
export async function checkDatabaseHealth(
  usePrisma: boolean,
  pingFn?: DbPingFn,
  timeoutMs = DEFAULT_DB_HEALTH_TIMEOUT_MS
): Promise<DatabaseHealthStatus> {
  if (!usePrisma) {
    return {
      mode: 'in-memory',
      status: 'in-memory',
      latency_ms: 0,
    };
  }

  const start = Date.now();
  const runPing = pingFn || (() => getPrismaClient().$queryRaw`SELECT 1`);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('DB_HEALTH_TIMEOUT')), timeoutMs);
  });

  try {
    await Promise.race([runPing(), timeoutPromise]);
    return {
      mode: 'postgresql',
      status: 'connected',
      latency_ms: Math.max(0, Date.now() - start),
    };
  } catch {
    // Không bao giờ ném hoặc trả thông tin kết nối DB hay stack trace (SEC-01)
    return {
      mode: 'postgresql',
      status: 'disconnected',
      latency_ms: Math.max(0, Date.now() - start),
    };
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
