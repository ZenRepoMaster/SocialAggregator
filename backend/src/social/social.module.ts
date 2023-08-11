import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { SocialController } from './social.controller';
import { SocialService } from './social.service';
import { SocialAccount } from './entities/social-account.entity';
import { ProvidersModule } from '../providers/providers.module';
import { INGESTION_QUEUE } from '../queue/queue.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([SocialAccount]),
    ProvidersModule,
    BullModule.registerQueue({ name: INGESTION_QUEUE }),
  ],
  controllers: [SocialController],
  providers: [SocialService],
  exports: [SocialService],
})
export class SocialModule {}
