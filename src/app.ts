import Fastify, { FastifyInstance } from 'fastify';
import { globalErrorHandler } from './interface/http/error-handler';
import { TaskController } from './interface/http/controllers/task.controller';
import { PublicTaskController } from './interface/http/controllers/public-task.controller';
import { TaskClaimController } from './interface/http/controllers/task-claim.controller';
import { ProofUploadController } from './interface/http/controllers/proof-upload.controller';
import { TaskSubmissionController } from './interface/http/controllers/task-submission.controller';
import { AdminSubmissionController } from './interface/http/controllers/admin-submission.controller';
import { WorkerWalletController } from './interface/http/controllers/worker-wallet.controller';
import { AdminWithdrawalController } from './interface/http/controllers/admin-withdrawal.controller';
import { AuthController } from './interface/http/controllers/auth.controller';
import { registerTaskRoutes } from './interface/http/routes/task.routes';
import { registerPublicTaskRoutes } from './interface/http/routes/public-task.routes';
import { registerClaimRoutes } from './interface/http/routes/claim.routes';
import { registerUploadRoutes } from './interface/http/routes/upload.routes';
import { registerSubmissionRoutes } from './interface/http/routes/submission.routes';
import { registerAdminSubmissionRoutes } from './interface/http/routes/admin-submission.routes';
import { registerWorkerWalletRoutes } from './interface/http/routes/worker-wallet.routes';
import { registerAdminWithdrawalRoutes } from './interface/http/routes/admin-withdrawal.routes';
import { registerAuthRoutes } from './interface/http/routes/auth.routes';
import { registerWebRoutes } from './interface/http/routes/web.routes';
import { registerHealthRoute } from './interface/http/routes/health.routes';
import { registerAuthGuardDependencies } from './interface/http/guards/auth.guard';
import { CreateFreelanceTaskUseCase } from './usecase/create-freelance-task.usecase';
import { UpdateFreelanceTaskUseCase } from './usecase/update-freelance-task.usecase';
import { ChangeTaskStatusUseCase } from './usecase/change-task-status.usecase';
import { GetFreelanceTaskDetailsUseCase } from './usecase/get-freelance-task-details.usecase';
import { ListFreelanceTasksUseCase } from './usecase/list-freelance-tasks.usecase';
import { BrowsePublicTasksUseCase } from './usecase/browse-public-tasks.usecase';
import { GetPublicTaskDetailsUseCase } from './usecase/get-public-task-details.usecase';
import { ClaimTaskSlotUseCase } from './usecase/claim-task-slot.usecase';
import { CancelTaskClaimUseCase } from './usecase/cancel-task-claim.usecase';
import { ListWorkerClaimsUseCase } from './usecase/list-worker-claims.usecase';
import { UploadProofImageUseCase } from './usecase/upload-proof-image.usecase';
import { SubmitTaskProofUseCase } from './usecase/submit-task-proof.usecase';
import { GetClaimDetailsUseCase } from './usecase/get-claim-details.usecase';
import { ListSubmittedClaimsUseCase } from './usecase/list-submitted-claims.usecase';
import { GetSubmissionDetailsUseCase } from './usecase/get-submission-details.usecase';
import { ApproveTaskSubmissionUseCase } from './usecase/approve-task-submission.usecase';
import { RejectTaskSubmissionUseCase } from './usecase/reject-task-submission.usecase';
import { GetWorkerWalletUseCase } from './usecase/get-worker-wallet.usecase';
import { CreateWithdrawalRequestUseCase } from './usecase/create-withdrawal-request.usecase';
import { ListWorkerWithdrawalsUseCase } from './usecase/list-worker-withdrawals.usecase';
import { ListAdminWithdrawalsUseCase } from './usecase/list-admin-withdrawals.usecase';
import { ProcessWithdrawalPayoutUseCase } from './usecase/process-withdrawal-payout.usecase';
import { RejectWithdrawalPayoutUseCase } from './usecase/reject-withdrawal-payout.usecase';
import { RegisterWorkerUseCase } from './usecase/register-worker.usecase';
import { LoginWorkerUseCase } from './usecase/login-worker.usecase';
import { LoginAdminUseCase } from './usecase/login-admin.usecase';
import { GetCurrentUserUseCase } from './usecase/get-current-user.usecase';
import { LogoutUserUseCase } from './usecase/logout-user.usecase';
import { BootstrapAdminUseCase } from './usecase/bootstrap-admin.usecase';
import { TaskRepositoryPort } from './usecase/ports/task-repository.port';
import { TaskProgressPort } from './usecase/ports/task-progress.port';
import { TaskClaimRepositoryPort } from './usecase/ports/task-claim-repository.port';
import { TaskAuditLogPort } from './usecase/ports/task-audit-log.port';
import { StoragePort } from './usecase/ports/storage.port';
import { WalletPort } from './usecase/ports/wallet.port';
import { WithdrawalRequestRepositoryPort } from './usecase/ports/withdrawal-request-repository.port';
import { UserRepositoryPort } from './usecase/ports/user-repository.port';
import { PasswordHasherPort } from './usecase/ports/password-hasher.port';
import { TokenServicePort } from './usecase/ports/token-service.port';
import { TokenRevocationPort } from './usecase/ports/token-revocation.port';
import { LoginThrottlePort } from './usecase/ports/login-throttle.port';
import { PrismaTaskRepository } from './infra/repositories/prisma-task.repository';
import { PrismaTaskClaimRepository } from './infra/repositories/prisma-task-claim.repository';
import { PrismaTaskAuditLogRepository } from './infra/repositories/prisma-audit-log.repository';
import { PrismaWalletRepository } from './infra/repositories/prisma-wallet.repository';
import { PrismaWithdrawalRequestRepository } from './infra/repositories/prisma-withdrawal-request.repository';
import { PrismaUserRepository } from './infra/repositories/prisma-user.repository';
import { PrismaTokenRevocationRepository } from './infra/repositories/prisma-token-revocation.repository';
import { InMemoryTaskRepository } from './infra/repositories/in-memory-task.repository';
import { InMemoryTaskClaimRepository } from './infra/repositories/in-memory-task-claim.repository';
import { InMemoryTaskAuditLogRepository } from './infra/repositories/in-memory-audit-log.repository';
import { InMemoryWalletRepository } from './infra/repositories/in-memory-wallet.repository';
import { InMemoryWithdrawalRequestRepository } from './infra/repositories/in-memory-withdrawal-request.repository';
import { InMemoryUserRepository } from './infra/repositories/in-memory-user.repository';
import { LiveTaskProgressAdapter } from './infra/adapters/live-task-progress.adapter';
import { ScryptPasswordHasherAdapter } from './infra/security/scrypt-password-hasher.adapter';
import { HmacJwtTokenAdapter } from './infra/security/hmac-jwt-token.adapter';
import { InMemoryLoginThrottleAdapter } from './infra/security/in-memory-login-throttle.adapter';
import { InMemoryTokenRevocationAdapter } from './infra/security/in-memory-token-revocation.adapter';
import { AuthRuntimeConfig, loadAuthConfig } from './infra/config/auth-config';
import { loadProxyConfig, loadStorageConfig, StorageMode } from './infra/config/runtime-config';
import { createStoragePort } from './infra/storage/storage-factory';
import { checkDatabaseHealth, DbHealthChecker } from './infra/database/db-health.adapter';

export interface BuildAppOptions {
  taskRepository?: TaskRepositoryPort;
  taskClaimRepository?: TaskClaimRepositoryPort;
  taskProgressPort?: TaskProgressPort;
  taskAuditLogPort?: TaskAuditLogPort;
  storagePort?: StoragePort;
  storageMode?: StorageMode;
  walletPort?: WalletPort;
  withdrawalRequestRepository?: WithdrawalRequestRepositoryPort;
  userRepository?: UserRepositoryPort;
  passwordHasher?: PasswordHasherPort;
  tokenService?: TokenServicePort;
  tokenRevocation?: TokenRevocationPort;
  loginThrottle?: LoginThrottlePort;
  authConfig?: AuthRuntimeConfig;
  trustProxy?: boolean | number;
  checkDbHealth?: DbHealthChecker;
  env?: NodeJS.ProcessEnv;
  publicDir?: string;
}

function registerContentParsers(app: FastifyInstance): void {
  app.addContentTypeParser(
    ['image/png', 'image/jpeg', 'image/webp', 'application/octet-stream'],
    { parseAs: 'buffer' },
    (_req, body, done) => done(null, body)
  );
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body: string, done) => {
    if (!body || body.trim() === '') return done(null, {});
    try {
      done(null, JSON.parse(body));
    } catch (err: any) {
      err.statusCode = 400;
      done(err, undefined);
    }
  });
}

/**
 * Khởi tạo Fastify Application Server với Clean Architecture DI, Real Auth & Production Controls
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-001
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-007
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-010
 */
export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const env = options.env || process.env;
  const authConfig = options.authConfig || loadAuthConfig(env);
  const trustProxy = options.trustProxy !== undefined ? options.trustProxy : loadProxyConfig(env).trustProxy;
  const app = Fastify({ logger: false, trustProxy });

  registerContentParsers(app);
  app.setErrorHandler(globalErrorHandler);

  const usePrisma = Boolean(env.DATABASE_URL);
  const taskRepo = options.taskRepository || (usePrisma ? new PrismaTaskRepository() : new InMemoryTaskRepository(true));
  const claimRepo = options.taskClaimRepository || (usePrisma ? new PrismaTaskClaimRepository() : new InMemoryTaskClaimRepository());
  const progressPort = options.taskProgressPort || new LiveTaskProgressAdapter(claimRepo);
  const auditLogPort = options.taskAuditLogPort || (usePrisma ? new PrismaTaskAuditLogRepository() : new InMemoryTaskAuditLogRepository());
  const resolvedStorage = options.storagePort
    ? { storagePort: options.storagePort, mode: options.storageMode || ('local' as StorageMode) }
    : createStoragePort(loadStorageConfig(env), { isProduction: authConfig.isProduction });
  const walletPort = options.walletPort || (usePrisma ? new PrismaWalletRepository() : new InMemoryWalletRepository());
  const withdrawalRepo = options.withdrawalRequestRepository || (usePrisma ? new PrismaWithdrawalRequestRepository() : new InMemoryWithdrawalRequestRepository(walletPort));

  if (walletPort instanceof InMemoryWalletRepository && withdrawalRepo instanceof InMemoryWithdrawalRequestRepository) {
    walletPort.setLockedBalanceProvider((wId) => withdrawalRepo.getLockedBalance(wId));
  }

  registerHealthRoute(app, {
    environment: env.NODE_ENV || 'development',
    storageMode: resolvedStorage.mode,
    checkDbHealth: options.checkDbHealth || (() => checkDatabaseHealth(usePrisma)),
  });

  const userRepo = options.userRepository || (usePrisma ? new PrismaUserRepository() : new InMemoryUserRepository());
  const passwordHasher = options.passwordHasher || new ScryptPasswordHasherAdapter();
  const tokenService = options.tokenService || new HmacJwtTokenAdapter(authConfig.authSecret);
  const tokenRevocation = options.tokenRevocation || (usePrisma ? new PrismaTokenRevocationRepository() : new InMemoryTokenRevocationAdapter());
  const loginThrottle = options.loginThrottle || new InMemoryLoginThrottleAdapter();

  registerAuthGuardDependencies(app, { tokenService, tokenRevocation, userRepository: userRepo });
  if (authConfig.adminBootstrap) {
    const adminCfg = authConfig.adminBootstrap;
    const bootstrapAdmin = new BootstrapAdminUseCase(userRepo, passwordHasher);
    app.addHook('onReady', async () => { await bootstrapAdmin.execute(adminCfg); });
  }

  registerAuthRoutes(app, new AuthController(
    new RegisterWorkerUseCase(userRepo, passwordHasher, tokenService),
    new LoginWorkerUseCase(userRepo, passwordHasher, tokenService, loginThrottle),
    new LoginAdminUseCase(userRepo, passwordHasher, tokenService, tokenRevocation, loginThrottle),
    new GetCurrentUserUseCase(userRepo),
    new LogoutUserUseCase(tokenService, tokenRevocation),
    authConfig.cookieSecure
  ));
  registerTaskRoutes(app, new TaskController(
    new CreateFreelanceTaskUseCase(taskRepo, auditLogPort),
    new UpdateFreelanceTaskUseCase(taskRepo, progressPort, auditLogPort),
    new ChangeTaskStatusUseCase(taskRepo, auditLogPort),
    new GetFreelanceTaskDetailsUseCase(taskRepo, progressPort),
    new ListFreelanceTasksUseCase(taskRepo)
  ));
  registerPublicTaskRoutes(app, new PublicTaskController(new BrowsePublicTasksUseCase(taskRepo, progressPort), new GetPublicTaskDetailsUseCase(taskRepo, progressPort)));
  registerClaimRoutes(app, new TaskClaimController(new ClaimTaskSlotUseCase(taskRepo, claimRepo), new CancelTaskClaimUseCase(claimRepo), claimRepo, new ListWorkerClaimsUseCase(claimRepo, taskRepo)));
  registerUploadRoutes(app, new ProofUploadController(new UploadProofImageUseCase(resolvedStorage.storagePort)));
  registerSubmissionRoutes(app, new TaskSubmissionController(new SubmitTaskProofUseCase(claimRepo, taskRepo), new GetClaimDetailsUseCase(claimRepo, taskRepo)));
  registerAdminSubmissionRoutes(app, new AdminSubmissionController(new ListSubmittedClaimsUseCase(claimRepo, taskRepo), new GetSubmissionDetailsUseCase(claimRepo, taskRepo), new ApproveTaskSubmissionUseCase(claimRepo, taskRepo, walletPort), new RejectTaskSubmissionUseCase(claimRepo)));
  registerWorkerWalletRoutes(app, new WorkerWalletController(new GetWorkerWalletUseCase(walletPort, withdrawalRepo), new CreateWithdrawalRequestUseCase(walletPort, withdrawalRepo), new ListWorkerWithdrawalsUseCase(withdrawalRepo)));
  registerAdminWithdrawalRoutes(app, new AdminWithdrawalController(new ListAdminWithdrawalsUseCase(withdrawalRepo), new ProcessWithdrawalPayoutUseCase(withdrawalRepo), new RejectWithdrawalPayoutUseCase(withdrawalRepo)));
  registerWebRoutes(app, options.publicDir);

  return app;
}
