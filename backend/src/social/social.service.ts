import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { SocialAccount, SocialProvider, SyncStatus } from './entities/social-account.entity';
import { ProviderRegistry } from '../providers/provider.registry';
import { encrypt, decrypt } from '../common/utils/encryption.util';
import { INGESTION_QUEUE } from '../queue/queue.module';

@Injectable()
export class SocialService {
  private readonly logger = new Logger(SocialService.name);

  constructor(
    @InjectRepository(SocialAccount)
    private readonly accountRepo: Repository<SocialAccount>,
    private readonly providerRegistry: ProviderRegistry,
    private readonly configService: ConfigService,
    @InjectQueue(INGESTION_QUEUE) private readonly ingestionQueue: Queue,
  ) {}

  private get encryptionKey(): string {
    return this.configService.get('ENCRYPTION_KEY') as string;
  }

  async initiateConnect(userId: string, providerName: string) {
    const provider = this.resolveProvider(providerName);
    const p = this.providerRegistry.get(provider);
    const callbackUrl = this.configService.get(`${providerName.toUpperCase()}_CALLBACK_URL`);
    const { authUrl, state, codeVerifier } = await p.getOAuthConnectUrl(callbackUrl);

    await this.accountRepo.save(
      this.accountRepo.create({
        userId,
        provider,
        providerAccountId: `pending:${state}`,
        encryptedAccessToken: '',
        oauthState: state,
        codeVerifier: codeVerifier || undefined,
        syncStatus: SyncStatus.PENDING,
      }),
    );

    return { authUrl, state };
  }

  async handleCallback(providerName: string, code: string, state: string) {
    const provider = this.resolveProvider(providerName);
    const pending = await this.accountRepo.findOne({
      where: { oauthState: state, provider },
    });

    if (!pending) throw new BadRequestException('Invalid or expired OAuth state');

    const p = this.providerRegistry.get(provider);

    try {
      const result = await p.handleOAuthCallback(code, state, pending.codeVerifier);

      const existing = await this.accountRepo.findOne({
        where: { provider, providerAccountId: result.providerAccountId },
      });

      if (existing && existing.id !== pending.id) {
        await this.accountRepo.remove(pending);
        await this.accountRepo.update(existing.id, {
          encryptedAccessToken: encrypt(result.tokens.accessToken, this.encryptionKey),
          encryptedRefreshToken: result.tokens.refreshToken
            ? encrypt(result.tokens.refreshToken, this.encryptionKey)
            : undefined,
          tokenExpiresAt: result.tokens.expiresAt || undefined,
          syncStatus: SyncStatus.PENDING,
          oauthState: undefined,
          codeVerifier: undefined,
        });
        await this.triggerIngestion(existing.id);
        return existing;
      }

      await this.accountRepo.update(pending.id, {
        providerAccountId: result.providerAccountId,
        username: result.username,
        displayName: result.displayName,
        avatarUrl: result.avatarUrl || undefined,
        encryptedAccessToken: encrypt(result.tokens.accessToken, this.encryptionKey),
        encryptedRefreshToken: result.tokens.refreshToken
          ? encrypt(result.tokens.refreshToken, this.encryptionKey)
          : undefined,
        tokenExpiresAt: result.tokens.expiresAt || undefined,
        syncStatus: SyncStatus.PENDING,
        oauthState: undefined,
        codeVerifier: undefined,
      });

      await this.triggerIngestion(pending.id);
      return this.accountRepo.findOne({ where: { id: pending.id } });
    } catch (err) {
      this.logger.error(`OAuth callback failed for ${providerName}: ${err.message}`);
      await this.accountRepo.update(pending.id, {
        syncStatus: SyncStatus.ERROR,
        errorMessage: err.message,
        oauthState: undefined,
      });
      throw err;
    }
  }

  async getAccounts(userId: string): Promise<SocialAccount[]> {
    return this.accountRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      select: [
        'id', 'provider', 'username', 'displayName', 'avatarUrl',
        'syncStatus', 'lastSyncedAt', 'createdAt', 'errorMessage',
      ],
    });
  }

  async deleteAccount(userId: string, accountId: string): Promise<void> {
    const account = await this.accountRepo.findOne({
      where: { id: accountId },
    });
    if (!account) throw new NotFoundException('Account not found');
    if (account.userId !== userId) throw new ForbiddenException();
    await this.accountRepo.remove(account);
  }

  async getDecryptedTokens(accountId: string): Promise<{ accessToken: string; refreshToken?: string }> {
    const account = await this.accountRepo.findOne({ where: { id: accountId } });
    if (!account) throw new NotFoundException('Account not found');

    return {
      accessToken: decrypt(account.encryptedAccessToken, this.encryptionKey),
      refreshToken: account.encryptedRefreshToken
        ? decrypt(account.encryptedRefreshToken, this.encryptionKey)
        : undefined,
    };
  }

  async triggerIngestion(accountId: string): Promise<string> {
    const job = await this.ingestionQueue.add(
      'ingest',
      { accountId },
      {
        jobId: `ingest:${accountId}:${Date.now()}`,
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );
    this.logger.log(`Queued ingestion job ${job.id} for account ${accountId}`);
    return job.id as string;
  }

  private resolveProvider(name: string): SocialProvider {
    const map: Record<string, SocialProvider> = {
      twitter: SocialProvider.TWITTER,
      reddit: SocialProvider.REDDIT,
      linkedin: SocialProvider.LINKEDIN,
    };
    const p = map[name.toLowerCase()];
    if (!p) throw new BadRequestException(`Unsupported provider: ${name}`);
    return p;
  }
}
