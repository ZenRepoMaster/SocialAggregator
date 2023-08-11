import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import axios from 'axios';
import { ISocialProvider, OAuthConnectResult, OAuthCallbackResult, OAuthTokens, FetchPostsResult } from '../base/social-provider.interface';
import { SocialProvider } from '../../social/entities/social-account.entity';

@Injectable()
export class RedditProvider implements ISocialProvider {
  readonly provider = SocialProvider.REDDIT;
  private readonly logger = new Logger(RedditProvider.name);
  private readonly AUTH_URL = 'https://www.reddit.com/api/v1/authorize';
  private readonly TOKEN_URL = 'https://www.reddit.com/api/v1/access_token';
  private readonly API_URL = 'https://oauth.reddit.com';

  constructor(private readonly configService: ConfigService) {}

  async getOAuthConnectUrl(callbackUrl: string): Promise<OAuthConnectResult> {
    const clientId = this.configService.get('REDDIT_CLIENT_ID');
    const state = crypto.randomBytes(32).toString('hex');

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      state,
      redirect_uri: callbackUrl,
      duration: 'permanent',
      scope: 'read identity history',
    });

    return { authUrl: `${this.AUTH_URL}?${params}`, state };
  }

  async handleOAuthCallback(code: string, _state: string): Promise<OAuthCallbackResult> {
    const clientId = this.configService.get('REDDIT_CLIENT_ID');
    const clientSecret = this.configService.get('REDDIT_CLIENT_SECRET');
    const callbackUrl = this.configService.get('REDDIT_CALLBACK_URL');
    const userAgent = this.configService.get('REDDIT_USER_AGENT', 'SocialAggregator/1.0');

    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenRes = await axios.post(
      this.TOKEN_URL,
      new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: callbackUrl,
      }),
      {
        headers: {
          Authorization: `Basic ${credentials}`,
          'User-Agent': userAgent,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      },
    );

    const { access_token, refresh_token, expires_in } = tokenRes.data;
    const userRes = await axios.get(`${this.API_URL}/api/v1/me`, {
      headers: { Authorization: `Bearer ${access_token}`, 'User-Agent': userAgent },
    });

    const u = userRes.data;
    return {
      tokens: {
        accessToken: access_token,
        refreshToken: refresh_token,
        expiresAt: expires_in ? new Date(Date.now() + expires_in * 1000) : undefined,
      },
      providerAccountId: u.id,
      username: u.name,
      displayName: u.name,
      avatarUrl: u.icon_img?.split('?')[0],
    };
  }

  async refreshToken(refreshToken: string): Promise<OAuthTokens> {
    const clientId = this.configService.get('REDDIT_CLIENT_ID');
    const clientSecret = this.configService.get('REDDIT_CLIENT_SECRET');
    const userAgent = this.configService.get('REDDIT_USER_AGENT', 'SocialAggregator/1.0');
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const res = await axios.post(
      this.TOKEN_URL,
      new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
      {
        headers: {
          Authorization: `Basic ${credentials}`,
          'User-Agent': userAgent,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      },
    );

    return {
      accessToken: res.data.access_token,
      refreshToken: res.data.refresh_token || refreshToken,
      expiresAt: res.data.expires_in ? new Date(Date.now() + res.data.expires_in * 1000) : undefined,
    };
  }

  async fetchPosts(accessToken: string, cursor?: string, limit = 25): Promise<FetchPostsResult> {
    const userAgent = this.configService.get('REDDIT_USER_AGENT', 'SocialAggregator/1.0');
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.append('after', cursor);

    const res = await axios.get(`${this.API_URL}/user/me/submitted?${params}`, {
      headers: { Authorization: `Bearer ${accessToken}`, 'User-Agent': userAgent },
    });

    const { children, after } = res.data.data;

    const posts = children.map(({ data: p }: any) => ({
      provider: SocialProvider.REDDIT,
      externalPostId: p.id,
      author: p.author,
      authorUsername: p.author,
      content: p.selftext || null,
      title: p.title,
      media: p.url && !p.is_self
        ? [{ type: p.url.match(/\.(jpg|jpeg|png|gif)$/i) ? 'image' : 'video', url: p.url }]
        : [],
      publishedAt: new Date(p.created_utc * 1000),
      permalink: `https://reddit.com${p.permalink}`,
      engagement: {
        upvotes: p.ups,
        downvotes: p.downs,
        score: p.score,
        comments: p.num_comments,
      },
      subreddit: p.subreddit,
      rawPayload: p,
    }));

    return { posts, nextCursor: after || undefined, hasMore: !!after };
  }
}
