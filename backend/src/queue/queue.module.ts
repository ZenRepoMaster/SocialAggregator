import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

export const INGESTION_QUEUE = 'ingestion';
export const INGESTION_DLQ = 'ingestion-dlq';

@Module({
  imports: [
    BullModule.registerQueue(
      { name: INGESTION_QUEUE },
      { name: INGESTION_DLQ },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
