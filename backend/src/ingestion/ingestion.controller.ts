import { Controller, Post, Get, Param, UseGuards, NotFoundException, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SocialService } from '../social/social.service';
import { SocialAccount } from '../social/entities/social-account.entity';
import { IngestionJob } from './entities/ingestion-job.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../auth/entities/user.entity';

@ApiTags('sync')
@Controller('sync')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class IngestionController {
  constructor(
    private readonly socialService: SocialService,
    @InjectRepository(SocialAccount) private readonly accountRepo: Repository<SocialAccount>,
    @InjectRepository(IngestionJob) private readonly jobRepo: Repository<IngestionJob>,
  ) {}

  @Post(':accountId')
  @ApiOperation({ summary: 'Trigger manual sync for an account' })
  async triggerSync(@Param('accountId') accountId: string, @CurrentUser() user: User) {
    const account = await this.accountRepo.findOne({ where: { id: accountId } });
    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== user.id) throw new ForbiddenException();

    const jobId = await this.socialService.triggerIngestion(accountId);
    return { jobId, accountId, message: 'Ingestion queued' };
  }

  @Get(':accountId/status')
  @ApiOperation({ summary: 'Get sync status for an account' })
  async getSyncStatus(@Param('accountId') accountId: string, @CurrentUser() user: User) {
    const account = await this.accountRepo.findOne({
      where: { id: accountId },
      select: ['id', 'userId', 'syncStatus', 'lastSyncedAt', 'errorMessage'],
    });
    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== user.id) throw new ForbiddenException();

    const recentJobs = await this.jobRepo.find({
      where: { socialAccountId: accountId },
      order: { createdAt: 'DESC' },
      take: 5,
    });

    return { account, recentJobs };
  }
}
