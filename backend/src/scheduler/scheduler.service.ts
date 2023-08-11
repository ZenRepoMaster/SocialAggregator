import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { SocialAccount, SyncStatus } from '../social/entities/social-account.entity';
import { INGESTION_QUEUE } from '../queue/queue.module';

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);
  private readonly SYNC_INTERVAL_MINUTES = 60;

  constructor(
    @InjectRepository(SocialAccount)
    private readonly accountRepo: Repository<SocialAccount>,
    @InjectQueue(INGESTION_QUEUE) private readonly ingestionQueue: Queue,
  ) {}

  @Cron(CronExpression.EVERY_30_MINUTES)
  async scheduleSyncJobs() {
    this.logger.log('Scheduler running: checking accounts for sync');

    const cutoff = new Date(Date.now() - this.SYNC_INTERVAL_MINUTES * 60 * 1000);

    const accounts = await this.accountRepo.find({
      where: [
        { syncStatus: SyncStatus.IDLE, lastSyncedAt: LessThan(cutoff) },
        { syncStatus: SyncStatus.PENDING },
      ],
      select: ['id', 'provider', 'userId'],
    });

    this.logger.log(`Scheduling sync for ${accounts.length} accounts`);

    for (const account of accounts) {
      const existingJobs = await this.ingestionQueue.getJobs(['waiting', 'active', 'delayed']);
      const alreadyQueued = existingJobs.some((j) => j.data?.accountId === account.id);

      if (!alreadyQueued) {
        await this.ingestionQueue.add(
          'ingest',
          { accountId: account.id },
          {
            jobId: `scheduled:${account.id}:${Date.now()}`,
            attempts: 5,
            backoff: { type: 'exponential', delay: 2000 },
          },
        );
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupStalledJobs() {
    this.logger.log('Cleaning stalled accounts in SYNCING state');
    const stalledCutoff = new Date(Date.now() - 2 * 60 * 60 * 1000);

    await this.accountRepo
      .createQueryBuilder()
      .update()
      .set({ syncStatus: SyncStatus.ERROR, errorMessage: 'Sync timed out' })
      .where('syncStatus = :status AND updatedAt < :cutoff', {
        status: SyncStatus.SYNCING,
        cutoff: stalledCutoff,
      })
      .execute();
  }
}
