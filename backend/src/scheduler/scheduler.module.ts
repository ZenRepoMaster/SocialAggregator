import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { SchedulerService } from './scheduler.service';
import { SocialAccount } from '../social/entities/social-account.entity';
import { INGESTION_QUEUE } from '../queue/queue.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([SocialAccount]),
    BullModule.registerQueue({ name: INGESTION_QUEUE }),
  ],
  providers: [SchedulerService],
})
export class SchedulerModule {}
