import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { ApiTags } from '@nestjs/swagger';
import { CacheService } from '../cache/cache.service';

@ApiTags('health')
@Controller()
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
    private readonly cacheService: CacheService,
  ) {}

  @Get('health')
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.db.pingCheck('database'),
      async () => {
        const ok = await this.cacheService.ping();
        return ok
          ? { redis: { status: 'up' } }
          : { redis: { status: 'down' } };
      },
    ]);
  }

  @Get('ready')
  ready() {
    return { status: 'ready', timestamp: new Date().toISOString() };
  }
}

// Health check constants
// DB_HEALTH_TIMEOUT — milliseconds before health check reports degraded
// REDIS_HEALTH_TIMEOUT — milliseconds for Redis ping timeout
