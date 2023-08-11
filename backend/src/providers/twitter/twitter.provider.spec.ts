import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { TwitterProvider } from './twitter.provider';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('TwitterProvider', () => {
  let provider: TwitterProvider;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TwitterProvider,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => {
              const cfg: Record<string, string> = {
                TWITTER_CLIENT_ID: 'client-id',
                TWITTER_CLIENT_SECRET: 'client-secret',
                TWITTER_CALLBACK_URL: 'http://localhost:3000/social/twitter/callback',
              };
              return cfg[key];
            },
          },
        },
      ],
    }).compile();

    provider = module.get<TwitterProvider>(TwitterProvider);
  });

  it('should generate OAuth connect URL with PKCE', async () => {
    const result = await provider.getOAuthConnectUrl('http://localhost:3000/social/twitter/callback');
    expect(result.authUrl).toContain('twitter.com');
    expect(result.state).toHaveLength(64);
    expect(result.codeVerifier).toBeDefined();
  });

  it('should normalize tweet to post format', async () => {
    const mockTokenResponse = {
      data: { access_token: 'at', refresh_token: 'rt', expires_in: 7200 },
    };
    const mockUserResponse = {
      data: { data: { id: 'u1', username: 'testuser', name: 'Test User', profile_image_url: '' } },
    };

    mockedAxios.post = jest.fn().mockResolvedValue(mockTokenResponse);
    mockedAxios.get = jest.fn().mockResolvedValue(mockUserResponse);

    const result = await provider.handleOAuthCallback('code', 'state', 'verifier');
    expect(result.providerAccountId).toBe('u1');
    expect(result.username).toBe('testuser');
  });

  it('should map tweet fields to Post schema', async () => {
    const mockTimeline = {
      data: {
        data: [
          {
            id: 'tweet1',
            text: 'Hello world',
            author_id: 'u1',
            created_at: '2024-01-01T00:00:00Z',
            public_metrics: { like_count: 5, retweet_count: 2, reply_count: 1, impression_count: 100 },
          },
        ],
        includes: { users: [{ id: 'u1', username: 'test', name: 'Test', profile_image_url: '' }] },
        meta: { next_token: null },
      },
    };

    mockedAxios.get = jest.fn().mockResolvedValue(mockTimeline);
    const result = await provider.fetchPosts('access-token');

    expect(result.posts).toHaveLength(1);
    expect(result.posts[0].externalPostId).toBe('tweet1');
    expect(result.posts[0].engagement?.likes).toBe(5);
    expect(result.posts[0].permalink).toContain('twitter.com/test/status/tweet1');
  });
});
