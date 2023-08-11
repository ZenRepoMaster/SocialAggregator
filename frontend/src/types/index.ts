export type Provider = 'twitter' | 'reddit' | 'linkedin';

export interface User {
  id: string;
  email: string;
  createdAt: string;
}

export interface SocialAccount {
  id: string;
  provider: Provider;
  username: string;
  displayName: string;
  avatarUrl?: string;
  syncStatus: 'pending' | 'syncing' | 'idle' | 'error' | 'disconnected';
  lastSyncedAt?: string;
  errorMessage?: string;
  createdAt: string;
}

export interface MediaItem {
  type: 'image' | 'video' | 'gif';
  url: string;
  thumbnailUrl?: string;
  altText?: string;
  width?: number;
  height?: number;
}

export interface EngagementMetrics {
  likes?: number;
  reposts?: number;
  comments?: number;
  shares?: number;
  views?: number;
  upvotes?: number;
  downvotes?: number;
  score?: number;
}

export interface Post {
  id: string;
  socialAccountId: string;
  provider: Provider;
  externalPostId: string;
  author: string;
  authorUsername: string;
  authorAvatar?: string;
  content?: string;
  title?: string;
  media: MediaItem[];
  publishedAt: string;
  permalink: string;
  engagement: EngagementMetrics;
  subreddit?: string;
  createdAt: string;
}

export interface PaginatedResult<T> {
  data: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface FeedQuery {
  provider?: Provider;
  accountId?: string;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
}

export interface SearchQuery extends FeedQuery {
  q?: string;
}

export interface ApiError {
  statusCode: number;
  message: string | string[];
  timestamp: string;
  path: string;
}
