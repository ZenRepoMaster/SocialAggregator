import { SocialProvider } from '../../social/entities/social-account.entity';
import { Post } from '../../posts/entities/post.entity';

export interface OAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
  scope?: string;
}

export interface OAuthConnectResult {
  authUrl: string;
  state: string;
  codeVerifier?: string;
}

export interface OAuthCallbackResult {
  tokens: OAuthTokens;
  providerAccountId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
}

export interface FetchPostsResult {
  posts: Partial<Post>[];
  nextCursor?: string;
  hasMore: boolean;
}

export interface ISocialProvider {
  readonly provider: SocialProvider;

  getOAuthConnectUrl(callbackUrl: string): Promise<OAuthConnectResult>;

  handleOAuthCallback(
    code: string,
    state: string,
    codeVerifier?: string,
  ): Promise<OAuthCallbackResult>;

  refreshToken(refreshToken: string): Promise<OAuthTokens>;

  fetchPosts(
    accessToken: string,
    cursor?: string,
    limit?: number,
  ): Promise<FetchPostsResult>;

  isRateLimited?(): boolean;
}
