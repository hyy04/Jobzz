import { TaskClaimRepositoryPort } from './ports/task-claim-repository.port';
import { TaskRepositoryPort } from './ports/task-repository.port';

export interface ListWorkerClaimsInput {
  workerId: string;
  status?: string;
}

export interface WorkerClaimItemDto {
  claim_id: string;
  task_id: string;
  task_title: string;
  task_category: string;
  reward_coins: number;
  execution_time_minutes: number;
  status: string;
  claimed_at: string;
  expires_at: string;
  remaining_seconds: number;
  submitted_at: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  proofs_count: number;
}

export interface WorkerClaimsSummaryDto {
  total: number;
  in_progress: number;
  submitted: number;
  approved: number;
  rejected: number;
  canceled_or_expired: number;
}

export interface ListWorkerClaimsOutput {
  items: WorkerClaimItemDto[];
  summary: WorkerClaimsSummaryDto;
}

/**
 * Use case: Người làm (Worker) xem danh sách các công việc đã nhận theo trạng thái
 * @ears .sdd/features/browse-and-claim-task/SPEC.md#REQ-BCT-016
 * @ears .sdd/features/submit-task-proof/SPEC.md#REQ-STP-015
 */
export class ListWorkerClaimsUseCase {
  constructor(
    private readonly claimRepository: TaskClaimRepositoryPort,
    private readonly taskRepository: TaskRepositoryPort
  ) {}

  /**
   * @ears .sdd/features/browse-and-claim-task/SPEC.md#REQ-BCT-016
   */
  public async execute(input: ListWorkerClaimsInput): Promise<ListWorkerClaimsOutput> {
    const now = new Date();
    const allClaims = await this.claimRepository.findByWorkerId(input.workerId);

    const summary: WorkerClaimsSummaryDto = {
      total: allClaims.length,
      in_progress: 0,
      submitted: 0,
      approved: 0,
      rejected: 0,
      canceled_or_expired: 0,
    };

    const enriched: WorkerClaimItemDto[] = [];
    for (const claim of allClaims) {
      let effectiveStatus: string = claim.status.getValue();
      if (effectiveStatus === 'IN_PROGRESS' && claim.isExpired(now)) {
        effectiveStatus = 'EXPIRED';
      }

      if (effectiveStatus === 'IN_PROGRESS') summary.in_progress += 1;
      else if (effectiveStatus === 'SUBMITTED') summary.submitted += 1;
      else if (effectiveStatus === 'APPROVED') summary.approved += 1;
      else if (effectiveStatus === 'REJECTED') summary.rejected += 1;
      else summary.canceled_or_expired += 1;

      const requestedStatus = input.status?.toUpperCase();
      const matchesFilter =
        !requestedStatus ||
        requestedStatus === 'ALL' ||
        (requestedStatus === 'CANCELED_OR_EXPIRED'
          ? effectiveStatus === 'CANCELED' || effectiveStatus === 'EXPIRED'
          : effectiveStatus === requestedStatus);

      if (!matchesFilter) continue;

      const task = await this.taskRepository.findById(claim.taskId);
      enriched.push({
        claim_id: claim.id,
        task_id: claim.taskId,
        task_title: task ? task.getTitle() : 'Nhiệm vụ không còn tồn tại',
        task_category: task ? task.getCategory() : 'OTHER',
        reward_coins: task ? task.getRewardCoins().getValue() : 0,
        execution_time_minutes: task ? task.getExecutionTimeMinutes() : 0,
        status: effectiveStatus,
        claimed_at: claim.claimedAt.toISOString(),
        expires_at: claim.expiresAt.toISOString(),
        remaining_seconds: effectiveStatus === 'IN_PROGRESS' ? claim.getRemainingSeconds(now) : 0,
        submitted_at: claim.submittedAt ? claim.submittedAt.toISOString() : null,
        reviewed_at: claim.reviewedAt ? claim.reviewedAt.toISOString() : null,
        rejection_reason: claim.rejectionReason,
        proofs_count: claim.getSubmittedProofs().length,
      });
    }

    return { items: enriched, summary };
  }
}
