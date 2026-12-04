import { buildApp } from './app';
import { loadAuthConfig, loadLocalEnvFile } from './infra/config/auth-config';
import { loadProxyConfig, loadStorageConfig } from './infra/config/runtime-config';
import { createStoragePort } from './infra/storage/storage-factory';
import { InMemoryTaskClaimRepository } from './infra/repositories/in-memory-task-claim.repository';
import { InMemoryWalletRepository } from './infra/repositories/in-memory-wallet.repository';
import { InMemoryWithdrawalRequestRepository } from './infra/repositories/in-memory-withdrawal-request.repository';
import { maskEmail } from './shared/utils/pii-masker';

// Nạp biến môi trường cục bộ từ .env (nếu có) trước khi đọc cấu hình (0 dependency)
loadLocalEnvFile();

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';

async function startServer() {
  const authConfig = loadAuthConfig();
  const proxyConfig = loadProxyConfig();
  const storageConfig = loadStorageConfig();
  const storage = createStoragePort(storageConfig, { isProduction: authConfig.isProduction });
  const usePrisma = Boolean(process.env.DATABASE_URL);
  const claimRepo = usePrisma ? undefined : new InMemoryTaskClaimRepository(false);

  let walletRepo: InMemoryWalletRepository | undefined;
  let withdrawalRepo: InMemoryWithdrawalRequestRepository | undefined;

  if (!usePrisma) {
    walletRepo = new InMemoryWalletRepository();
    withdrawalRepo = new InMemoryWithdrawalRequestRepository(walletRepo);
    walletRepo.setLockedBalanceProvider((wId) => withdrawalRepo!.getLockedBalance(wId));
  }

  const app = buildApp({
    taskClaimRepository: claimRepo,
    walletPort: walletRepo,
    withdrawalRequestRepository: withdrawalRepo,
    storagePort: storage.storagePort,
    storageMode: storage.mode,
    trustProxy: proxyConfig.trustProxy,
    authConfig,
  });
  const dbMode = usePrisma ? 'PostgreSQL (Prisma)' : 'In-Memory (Local Mode)';
  const storageLabel = storage.mode === 'supabase' ? 'Supabase Storage (Cloud)' : 'Local Disk (public/uploads)';

  try {
    await app.listen({ port: PORT, host: HOST });
    console.log(`\n======================================================`);
    console.log(`🚀 Jobzz Bounty Platform Server running!`);
    console.log(`📡 Worker Marketplace: http://localhost:${PORT}/`);
    console.log(`👑 Admin Portal:       http://localhost:${PORT}/admin`);
    console.log(`💾 Database Mode:      ${dbMode}`);
    console.log(`☁️  Storage Mode:       ${storageLabel}`);
    console.log(`🛡️  Trust Proxy:        ${String(proxyConfig.trustProxy)}`);
    if (authConfig.adminBootstrap) {
      console.log(`🔐 Admin Bootstrapped: ${maskEmail(authConfig.adminBootstrap.email)}`);
    } else {
      console.log(`⚠️  Chưa cấu hình ADMIN_EMAIL/ADMIN_PASSWORD trong .env (xem .env.example để bật đăng nhập Admin).`);
    }
    console.log(`❤️  Health Check:       http://localhost:${PORT}/health`);
    console.log(`======================================================\n`);
  } catch (err) {
    console.error('Lỗi khởi động server:', err);
    process.exit(1);
  }
}

startServer();
