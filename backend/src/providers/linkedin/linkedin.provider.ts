import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import axios from 'axios';
import { ISocialProvider, OAuthConnectResult, OAuthCallbackResult, OAuthTokens, FetchPostsResult } from '../base/social-provider.interface';
import { SocialProvider } from '../../social/entities/social-account.entity';

@Injectable()
export class LinkedInProvider implements ISocialProvider {
  readonly provider = SocialProvider.LINKEDIN;
  private readonly logger = new Logger(LinkedInProvider.name);
  private readonly AUTH_URL = 'https://www.linkedin.com/oauth/v2/authorization';
  private readonly TOKEN_URL = 'https://www.linkedin.com/oauth/v2/accessToken';
  private readonly API_URL = 'https://api.linkedin.com/v2';

  constructor(private readonly configService: ConfigService) {}

  async getOAuthConnectUrl(callbackUrl: string): Promise<OAuthConnectResult> {
    const clientId = this.configService.get('LINKEDIN_CLIENT_ID');
    const state = crypto.randomBytes(32).toString('hex');

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: callbackUrl,
      state,
      scope: 'r_liteprofile r_emailaddress w_member_social',
    });

    return { authUrl: `${this.AUTH_URL}?${params}`, state };
  }

  async handleOAuthCallback(code: string, _state: string): Promise<OAuthCallbackResult> {
    const clientId = this.configService.get('LINKEDIN_CLIENT_ID');
    const clientSecret = this.configService.get('LINKEDIN_CLIENT_SECRET');
    const callbackUrl = this.configService.get('LINKEDIN_CALLBACK_URL');

    const tokenRes = await axios.post(
      this.TOKEN_URL,
      new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: callbackUrl,
        client_id: clientId,
        client_secret: clientSecret,
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
    );

    const { access_token, expires_in } = tokenRes.data;

    const profileRes = await axios.get(
      `${this.API_URL}/me?projection=(id,localizedFirstName,localizedLastName,profilePicture(displayImage~:playableStreams))`,
      { headers: { Authorization: `Bearer ${access_token}` } },
    );

    const p = profileRes.data;
    const displayName = `${p.localizedFirstName} ${p.localizedLastName}`;
    const avatarElements = p.profilePicture?.['displayImage~']?.elements;
    const avatarUrl = avatarElements?.[avatarElements.length - 1]?.identifiers?.[0]?.identifier;

    return {
      tokens: {
        accessToken: access_token,
        expiresAt: expires_in ? new Date(Date.now() + expires_in * 1000) : undefined,
      },
      providerAccountId: p.id,
      username: displayName.toLowerCase().replace(/\s+/g, '.'),
      displayName,
      avatarUrl,
    };
  }

  async refreshToken(_refreshToken: string): Promise<OAuthTokens> {
    throw new Error('LinkedIn does not support token refresh — user must re-authenticate');
  }

  async fetchPosts(accessToken: string, cursor?: string, limit = 20): Promise<FetchPostsResult> {
    const profileRes = await axios.get(`${this.API_URL}/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const authorUrn = `urn:li:person:${profileRes.data.id}`;

    const params = new URLSearchParams({
      q: 'authors',
      authors: `List(${authorUrn})`,
      count: String(limit),
    });
    if (cursor) params.append('start', cursor);

    const postsRes = await axios.get(`${this.API_URL}/ugcPosts?${params}`, {
      headers: { Authorization: `Bearer ${accessToken}`, 'X-Restli-Protocol-Version': '2.0.0' },
    });

    const { elements = [], paging } = postsRes.data;

    const posts = elements.map((post: any) => {
      const content = post.specificContent?.['com.linkedin.ugc.ShareContent'];
      const media = (content?.media || []).map((m: any) => ({
        type: 'image',
        url: m.originalUrl || m.thumbnails?.[0]?.url,
      })).filter((m: any) => m.url);

      return {
        provider: SocialProvider.LINKEDIN,
        externalPostId: post.id,
        author: authorUrn,
        content: content?.shareCommentary?.text || '',
        title: content?.shareMediaCategory,
        media,
        publishedAt: new Date(post.firstPublishedAt),
        permalink: `https://www.linkedin.com/feed/update/${post.id}`,
        engagement: {
          likes: post.socialDetail?.likes?.paging?.total || 0,
          comments: post.socialDetail?.comments?.paging?.total || 0,
        },
        rawPayload: post,
      };
    });

    const nextStart = paging?.start + paging?.count;
    const hasMore = nextStart < paging?.total;

    return {
      posts,
      nextCursor: hasMore ? String(nextStart) : undefined,
      hasMore,
    };
  }
}
