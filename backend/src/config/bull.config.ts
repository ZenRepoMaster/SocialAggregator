import { ConfigService } from '@nestjs/config';

export const bullConfig = (cfg: ConfigService) => ({
  connection: {
    host: cfg.get('REDIS_HOST', 'localhost'),
    port: cfg.get<number>('REDIS_PORT', 6379),
    password: cfg.get('REDIS_PASSWORD'),
    maxRetriesPerRequest: null,
  },
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: { count: 1000, age: 86400 },
    removeOnFail: { count: 5000, age: 604800 },
    timeout: 30000,
  },
});
