import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { getQueueToken } from '@nestjs/bullmq';
import { IngestionProcessor } from './ingestion.processor';
import { SocialAccount, SyncStatus, SocialProvider } from '../social/entities/social-account.entity';
import { IngestionJob } from './entities/ingestion-job.entity';
import { PostsService } from '../posts/posts.service';
import { ProviderRegistry } from '../providers/provider.registry';
import { CacheService } from '../cache/cache.service';
import { INGESTION_DLQ } from '../queue/queue.module';
import { encrypt } from '../common/utils/encryption.util';

const TEST_KEY = '0'.repeat(64);

const mockAccount = {
  id: 'account-1',
  userId: 'user-1',
  provider: SocialProvider.TWITTER,
  providerAccountId: '12345',
  username: 'testuser',
  displayName: 'Test User',
  avatarUrl: null,
  encryptedAccessToken: encrypt('test-token', TEST_KEY),
  encryptedRefreshToken: null,
  tokenExpiresAt: null,
  syncCursor: null,
  syncStatus: SyncStatus.IDLE,
  lastSyncedAt: null,
  errorMessage: null,
  oauthState: null,
  codeVerifier: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  posts: [],
  ingestionJobs: [],
  user: null as any,
} as unknown as SocialAccount;

describe('IngestionProcessor', () => {
  let processor: IngestionProcessor;
  let mockAccountRepo: any;
  let mockJobRepo: any;
  let mockPostsService: any;
  let mockRegistry: any;
  let mockCache: any;
  let mockDlq: any;

  beforeEach(async () => {
    mockAccountRepo = {
      findOne: jest.fn().mockResolvedValue(mockAccount),
      update: jest.fn(),
    };
    mockJobRepo = {
      create: jest.fn().mockReturnValue({ id: 'job-1' }),
      save: jest.fn().mockReturnValue({ id: 'job-1' }),
      update: jest.fn(),
    };
    mockPostsService = {
      upsertPosts: jest.fn().mockResolvedValue(5),
      invalidateFeedCache: jest.fn(),
    };
    mockRegistry = {
      get: jest.fn().mockReturnValue({
        fetchPosts: jest.fn().mockResolvedValue({
          posts: [{ externalPostId: 'p1', content: 'test' }],
          nextCursor: null,
          hasMore: false,
        }),
      }),
    };
    mockCache = {
      acquireLock: jest.fn().mockResolvedValue(true),
      releaseLock: jest.fn(),
    };
    mockDlq = { add: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        IngestionProcessor,
        { provide: getRepositoryToken(SocialAccount), useValue: mockAccountRepo },
        { provide: getRepositoryToken(IngestionJob), useValue: mockJobRepo },
        { provide: PostsService, useValue: mockPostsService },
        { provide: ProviderRegistry, useValue: mockRegistry },
        { provide: CacheService, useValue: mockCache },
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue(TEST_KEY) } },
        { provide: getQueueToken(INGESTION_DLQ), useValue: mockDlq },
      ],
    }).compile();

    processor = module.get<IngestionProcessor>(IngestionProcessor);
  });

  it('should process ingestion job successfully', async () => {
    const mockJob = {
      id: 'job-1',
      data: { accountId: 'account-1' },
      attemptsMade: 0,
      opts: { attempts: 5 },
    } as any;

    await processor.process(mockJob);

    expect(mockAccountRepo.update).toHaveBeenCalledWith(
      'account-1',
      expect.objectContaining({ syncStatus: SyncStatus.SYNCING }),
    );
    expect(mockPostsService.upsertPosts).toHaveBeenCalled();
    expect(mockAccountRepo.update).toHaveBeenCalledWith(
      'account-1',
      expect.objectContaining({ syncStatus: SyncStatus.IDLE }),
    );
    expect(mockPostsService.invalidateFeedCache).toHaveBeenCalledWith('user-1');
  });

  it('should skip if lock already held (duplicate job)', async () => {
    mockCache.acquireLock.mockResolvedValue(false);
    const mockJob = {
      id: 'job-2',
      data: { accountId: 'account-1' },
      attemptsMade: 0,
      opts: { attempts: 5 },
    } as any;

    await processor.process(mockJob);
    expect(mockPostsService.upsertPosts).not.toHaveBeenCalled();
  });

  it('should set ERROR status on provider failure', async () => {
    mockRegistry.get.mockReturnValue({
      fetchPosts: jest.fn().mockRejectedValue(new Error('API rate limited')),
    });

    const mockJob = {
      id: 'job-3',
      data: { accountId: 'account-1' },
      attemptsMade: 0,
      opts: { attempts: 5 },
    } as any;

    await expect(processor.process(mockJob)).rejects.toThrow('API rate limited');
    expect(mockAccountRepo.update).toHaveBeenCalledWith(
      'account-1',
      expect.objectContaining({ syncStatus: SyncStatus.ERROR }),
    );
  });
});
