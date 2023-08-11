import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { IngestionProcessor } from './ingestion.processor';
import { IngestionController } from './ingestion.controller';
import { IngestionJob } from './entities/ingestion-job.entity';
import { SocialAccount } from '../social/entities/social-account.entity';
import { PostsModule } from '../posts/posts.module';
import { ProvidersModule } from '../providers/providers.module';
import { SocialModule } from '../social/social.module';
import { INGESTION_QUEUE, INGESTION_DLQ } from '../queue/queue.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([IngestionJob, SocialAccount]),
    BullModule.registerQueue({ name: INGESTION_QUEUE }, { name: INGESTION_DLQ }),
    PostsModule,
    ProvidersModule,
    SocialModule,
  ],
  controllers: [IngestionController],
  providers: [IngestionProcessor],
  exports: [IngestionProcessor],
})
export class IngestionModule {}
