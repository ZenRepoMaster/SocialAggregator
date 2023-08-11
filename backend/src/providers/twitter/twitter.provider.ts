import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import axios from 'axios';
import { ISocialProvider, OAuthConnectResult, OAuthCallbackResult, OAuthTokens, FetchPostsResult } from '../base/social-provider.interface';
import { SocialProvider } from '../../social/entities/social-account.entity';

@Injectable()
export class TwitterProvider implements ISocialProvider {
  readonly provider = SocialProvider.TWITTER;
  private readonly logger = new Logger(TwitterProvider.name);
  private readonly BASE_URL = 'https://api.twitter.com';
  private readonly AUTH_URL = 'https://twitter.com/i/oauth2/authorize';

  constructor(private readonly configService: ConfigService) {}

  async getOAuthConnectUrl(callbackUrl: string): Promise<OAuthConnectResult> {
    const clientId = this.configService.get('TWITTER_CLIENT_ID');
    const codeVerifier = crypto.randomBytes(64).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');
    const state = crypto.randomBytes(32).toString('hex');

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: callbackUrl,
      scope: 'tweet.read users.read offline.access',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    return { authUrl: `${this.AUTH_URL}?${params}`, state, codeVerifier };
  }

  async handleOAuthCallback(
    code: string,
    _state: string,
    codeVerifier: string,
  ): Promise<OAuthCallbackResult> {
    const clientId = this.configService.get('TWITTER_CLIENT_ID');
    const clientSecret = this.configService.get('TWITTER_CLIENT_SECRET');
    const callbackUrl = this.configService.get('TWITTER_CALLBACK_URL');

    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const tokenRes = await axios.post(
      `${this.BASE_URL}/2/oauth2/token`,
      new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        redirect_uri: callbackUrl,
        code_verifier: codeVerifier,
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${credentials}`,
        },
      },
    );

    const { access_token, refresh_token, expires_in } = tokenRes.data;
    const userRes = await axios.get(`${this.BASE_URL}/2/users/me?user.fields=profile_image_url,name`, {
      headers: { Authorization: `Bearer ${access_token}` },
    });

    const user = userRes.data.data;
    return {
      tokens: {
        accessToken: access_token,
        refreshToken: refresh_token,
        expiresAt: expires_in ? new Date(Date.now() + expires_in * 1000) : undefined,
      },
      providerAccountId: user.id,
      username: user.username,
      displayName: user.name,
      avatarUrl: user.profile_image_url,
    };
  }

  async refreshToken(refreshToken: string): Promise<OAuthTokens> {
    const clientId = this.configService.get('TWITTER_CLIENT_ID');
    const clientSecret = this.configService.get('TWITTER_CLIENT_SECRET');
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const res = await axios.post(
      `${this.BASE_URL}/2/oauth2/token`,
      new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${credentials}`,
        },
      },
    );

    return {
      accessToken: res.data.access_token,
      refreshToken: res.data.refresh_token,
      expiresAt: res.data.expires_in
        ? new Date(Date.now() + res.data.expires_in * 1000)
        : undefined,
    };
  }

  async fetchPosts(accessToken: string, cursor?: string, limit = 10): Promise<FetchPostsResult> {
    const params = new URLSearchParams({
      max_results: String(Math.min(limit, 100)),
      'tweet.fields': 'created_at,public_metrics,attachments,author_id',
      'expansions': 'author_id,attachments.media_keys',
      'media.fields': 'url,type,width,height,preview_image_url',
      'user.fields': 'profile_image_url,username,name',
    });

    if (cursor) params.append('pagination_token', cursor);

    const res = await axios.get(
      `${this.BASE_URL}/2/users/me/timelines/reverse_chronological?${params}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );

    const { data: tweets = [], includes = {}, meta } = res.data;
    const users = new Map((includes.users || []).map((u: any) => [u.id, u]));
    const mediaMap = new Map((includes.media || []).map((m: any) => [m.media_key, m]));

    const posts = tweets.map((tweet: any) => {
      const author: any = users.get(tweet.author_id) || {};
      const media = (tweet.attachments?.media_keys || [])
        .map((key: string) => mediaMap.get(key))
        .filter(Boolean)
        .map((m: any) => ({
          type: m.type === 'photo' ? 'image' : m.type,
          url: m.url || m.preview_image_url,
          thumbnailUrl: m.preview_image_url,
          width: m.width,
          height: m.height,
        }));

      return {
        provider: SocialProvider.TWITTER,
        externalPostId: tweet.id,
        author: author.name || 'Unknown',
        authorUsername: author.username,
        authorAvatar: author.profile_image_url,
        content: tweet.text,
        media,
        publishedAt: new Date(tweet.created_at),
        permalink: `https://twitter.com/${author.username}/status/${tweet.id}`,
        engagement: {
          likes: tweet.public_metrics?.like_count || 0,
          reposts: tweet.public_metrics?.retweet_count || 0,
          comments: tweet.public_metrics?.reply_count || 0,
          views: tweet.public_metrics?.impression_count || 0,
        },
        rawPayload: tweet,
      };
    });

    return {
      posts,
      nextCursor: meta?.next_token,
      hasMore: !!meta?.next_token,
    };
  }
}
