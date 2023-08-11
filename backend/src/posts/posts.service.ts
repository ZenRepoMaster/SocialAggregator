import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, LessThan } from 'typeorm';
import { Post } from './entities/post.entity';
import { SocialAccount } from '../social/entities/social-account.entity';
import { CacheService } from '../cache/cache.service';
import { FeedQueryDto, SearchQueryDto } from './dto/feed-query.dto';

export interface PaginatedResult<T> {
  data: T[];
  nextCursor: string | null;
  hasMore: boolean;
  total?: number;
}

@Injectable()
export class PostsService {
  private readonly logger = new Logger(PostsService.name);
  private readonly FEED_CACHE_TTL = 60;
  private readonly SEARCH_CACHE_TTL = 120;

  constructor(
    @InjectRepository(Post) private readonly postRepo: Repository<Post>,
    @InjectRepository(SocialAccount) private readonly accountRepo: Repository<SocialAccount>,
    private readonly cacheService: CacheService,
  ) {}

  async getFeed(userId: string, query: FeedQueryDto): Promise<PaginatedResult<Post>> {
    const limit = query.limit ?? 20;
    const cacheKey = `feed:${userId}:${JSON.stringify(query)}`;
    const cached = await this.cacheService.get<PaginatedResult<Post>>(cacheKey);
    if (cached) return cached;

    const userAccountIds = await this.getUserAccountIds(userId, query.accountId);
    if (!userAccountIds.length) {
      return { data: [], nextCursor: null, hasMore: false };
    }

    const qb = this.postRepo
      .createQueryBuilder('post')
      .where('post.socialAccountId IN (:...accountIds)', { accountIds: userAccountIds })
      .orderBy('post.publishedAt', 'DESC')
      .limit(limit + 1);

    if (query.provider) qb.andWhere('post.provider = :provider', { provider: query.provider });
    if (query.from) qb.andWhere('post.publishedAt >= :from', { from: new Date(query.from) });
    if (query.to) qb.andWhere('post.publishedAt <= :to', { to: new Date(query.to) });
    if (query.cursor) {
      const cursorPost = await this.postRepo.findOne({ where: { id: query.cursor } });
      if (cursorPost) {
        qb.andWhere('post.publishedAt < :cursorDate', { cursorDate: cursorPost.publishedAt });
      }
    }

    const posts = await qb.getMany();
    const hasMore = posts.length > limit;
    const data = hasMore ? posts.slice(0, limit) : posts;

    const result: PaginatedResult<Post> = {
      data,
      nextCursor: hasMore ? data[data.length - 1].id : null,
      hasMore,
    };

    await this.cacheService.set(cacheKey, result, this.FEED_CACHE_TTL);
    return result;
  }

  async searchPosts(userId: string, query: SearchQueryDto): Promise<PaginatedResult<Post>> {
    const searchLimit = query.limit ?? 20;
    const cacheKey = `search:${userId}:${JSON.stringify(query)}`;
    const cached = await this.cacheService.get<PaginatedResult<Post>>(cacheKey);
    if (cached) return cached;

    const userAccountIds = await this.getUserAccountIds(userId, query.accountId);
    if (!userAccountIds.length) {
      return { data: [], nextCursor: null, hasMore: false };
    }

    const qb = this.postRepo
      .createQueryBuilder('post')
      .where('post.socialAccountId IN (:...accountIds)', { accountIds: userAccountIds })
      .orderBy('post.publishedAt', 'DESC')
      .limit(searchLimit + 1);

    if (query.q) {
      qb.andWhere(
        '(to_tsvector(\'english\', coalesce(post.content, \'\') || \' \' || coalesce(post.title, \'\')) @@ plainto_tsquery(\'english\', :q) OR post.author ILIKE :authorQ)',
        { q: query.q, authorQ: `%${query.q}%` },
      );
    }

    if (query.provider) qb.andWhere('post.provider = :provider', { provider: query.provider });
    if (query.from) qb.andWhere('post.publishedAt >= :from', { from: new Date(query.from) });
    if (query.to) qb.andWhere('post.publishedAt <= :to', { to: new Date(query.to) });
    if (query.cursor) {
      const cursorPost = await this.postRepo.findOne({ where: { id: query.cursor } });
      if (cursorPost) {
        qb.andWhere('post.publishedAt < :cursorDate', { cursorDate: cursorPost.publishedAt });
      }
    }

    const posts = await qb.getMany();
    const hasMore = posts.length > searchLimit;
    const data = hasMore ? posts.slice(0, searchLimit) : posts;

    const result: PaginatedResult<Post> = { data, nextCursor: hasMore ? data[data.length - 1].id : null, hasMore };
    await this.cacheService.set(cacheKey, result, this.SEARCH_CACHE_TTL);
    return result;
  }

  async upsertPosts(posts: Partial<Post>[]): Promise<number> {
    if (!posts.length) return 0;

    const result = await this.postRepo
      .createQueryBuilder()
      .insert()
      .into(Post)
      .values(posts as Post[])
      .orUpdate(
        ['author', 'authorUsername', 'authorAvatar', 'content', 'title', 'media', 'engagement', 'permalink', 'updatedAt'],
        ['provider', 'externalPostId'],
      )
      .execute();

    return result.identifiers.length;
  }

  async invalidateFeedCache(userId: string): Promise<void> {
    await this.cacheService.delPattern(`feed:${userId}:*`);
    await this.cacheService.delPattern(`search:${userId}:*`);
  }

  private async getUserAccountIds(userId: string, accountId?: string): Promise<string[]> {
    const accounts = await this.accountRepo.find({
      where: accountId ? { id: accountId, userId } : { userId },
      select: ['id'],
    });
    return accounts.map((a) => a.id);
  }
}
