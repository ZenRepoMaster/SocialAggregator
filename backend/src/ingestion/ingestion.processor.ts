import { Processor, WorkerHost, OnWorkerEvent, InjectQueue } from '@nestjs/bullmq';
import { Logger, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job, Queue } from 'bullmq';
import { SocialAccount, SyncStatus } from '../social/entities/social-account.entity';
import { IngestionJob, JobStatus } from './entities/ingestion-job.entity';
import { PostsService } from '../posts/posts.service';
import { ProviderRegistry } from '../providers/provider.registry';
import { CacheService } from '../cache/cache.service';
import { decrypt } from '../common/utils/encryption.util';
import { ConfigService } from '@nestjs/config';
import { INGESTION_QUEUE, INGESTION_DLQ } from '../queue/queue.module';

export interface IngestionJobData {
  accountId: string;
  isRetry?: boolean;
}

@Injectable()
@Processor(INGESTION_QUEUE, { concurrency: 5 })
export class IngestionProcessor extends WorkerHost {
  private readonly logger = new Logger(IngestionProcessor.name);

  constructor(
    @InjectRepository(SocialAccount)
    private readonly accountRepo: Repository<SocialAccount>,
    @InjectRepository(IngestionJob)
    private readonly jobRepo: Repository<IngestionJob>,
    private readonly postsService: PostsService,
    private readonly providerRegistry: ProviderRegistry,
    private readonly cacheService: CacheService,
    private readonly configService: ConfigService,
    @InjectQueue(INGESTION_DLQ) private readonly dlq: Queue,
  ) {
    super();
  }

  async process(job: Job<IngestionJobData>): Promise<void> {
    const { accountId } = job.data;
    this.logger.log(`Processing ingestion job ${job.id} for account ${accountId}`);

    const lockKey = `ingestion:${accountId}`;
    const acquired = await this.cacheService.acquireLock(lockKey, 120);
    if (!acquired) {
      this.logger.warn(`Skipping duplicate ingestion for account ${accountId}`);
      return;
    }

    const dbJob = await this.jobRepo.save(
      this.jobRepo.create({
        socialAccountId: accountId,
        bullJobId: job.id,
        status: JobStatus.RUNNING,
        startedAt: new Date(),
      }),
    );

    try {
      const account = await this.accountRepo.findOne({ where: { id: accountId } });
      if (!account) throw new Error(`Account ${accountId} not found`);
      if (account.syncStatus === SyncStatus.DISCONNECTED) {
        this.logger.warn(`Account ${accountId} is disconnected, skipping`);
        return;
      }

      await this.accountRepo.update(accountId, { syncStatus: SyncStatus.SYNCING });

      const encKey = this.configService.get('ENCRYPTION_KEY') as string;
      const accessToken = decrypt(account.encryptedAccessToken, encKey);
      const provider = this.providerRegistry.get(account.provider);

      let cursor: string | undefined = account.syncCursor || undefined;
      let totalIngested = 0;
      let hasMore = true;
      const MAX_PAGES = 5;
      let page = 0;

      while (hasMore && page < MAX_PAGES) {
        const result = await provider.fetchPosts(accessToken, cursor, 25);

        const postsWithAccount = result.posts.map((p) => ({
          ...p,
          socialAccountId: accountId,
        }));

        const ingested = await this.postsService.upsertPosts(postsWithAccount as any);
        totalIngested += ingested;
        cursor = result.nextCursor || undefined;
        hasMore = result.hasMore;
        page++;

        if (!hasMore || !cursor) break;
      }

      await this.accountRepo.update(accountId, {
        syncStatus: SyncStatus.IDLE,
        lastSyncedAt: new Date(),
        syncCursor: cursor || account.syncCursor || undefined,
        errorMessage: undefined,
      });

      await this.jobRepo.update(dbJob.id, {
        status: JobStatus.COMPLETED,
        postsIngested: totalIngested,
        completedAt: new Date(),
      });

      await this.postsService.invalidateFeedCache(account.userId);

      this.logger.log(
        `Ingestion completed for account ${accountId}: ${totalIngested} posts`,
      );
    } catch (err) {
      this.logger.error(`Ingestion failed for account ${accountId}: ${err.message}`, err.stack);

      await this.accountRepo.update(accountId, {
        syncStatus: SyncStatus.ERROR,
        errorMessage: err.message,
      });

      await this.jobRepo.update(dbJob.id, {
        status: job.attemptsMade >= (job.opts?.attempts || 5) - 1 ? JobStatus.DEAD : JobStatus.FAILED,
        error: err.message,
        attempts: job.attemptsMade + 1,
      });

      throw err;
    } finally {
      await this.cacheService.releaseLock(lockKey);
    }
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<IngestionJobData>, err: Error) {
    const maxAttempts = job.opts?.attempts || 5;
    if (job.attemptsMade >= maxAttempts) {
      this.logger.error(`Job ${job.id} exhausted retries, moving to DLQ`);
      await this.dlq.add('dead', job.data, { removeOnComplete: false });
    }
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.log(`Job ${job.id} completed`);
  }
}

// Ingestion worker constants
// INGESTION_BATCH_SIZE — posts fetched per API call per provider
// INGESTION_RETRY_ATTEMPTS — max retries before dead-letter queue
