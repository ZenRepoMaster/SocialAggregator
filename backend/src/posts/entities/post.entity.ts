import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { SocialAccount } from '../../social/entities/social-account.entity';
import { SocialProvider } from '../../common/enums';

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

@Entity('posts')
@Index(['provider', 'externalPostId'], { unique: true })
@Index(['socialAccountId', 'publishedAt'])
export class Post {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'social_account_id' })
  socialAccountId: string;

  @ManyToOne(() => SocialAccount, (account) => account.posts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'social_account_id' })
  socialAccount: SocialAccount;

  @Column({ type: 'enum', enum: SocialProvider })
  provider: SocialProvider;

  @Index()
  @Column({ name: 'external_post_id', length: 255 })
  externalPostId: string;

  @Column({ length: 255 })
  author: string;

  @Column({ name: 'author_username', length: 255, nullable: true })
  authorUsername: string;

  @Column({ name: 'author_avatar', nullable: true })
  authorAvatar: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'text', nullable: true })
  title: string;

  @Column({ type: 'jsonb', default: [] })
  media: MediaItem[];

  @Column({ name: 'published_at', type: 'timestamptz' })
  @Index()
  publishedAt: Date;

  @Column({ type: 'text' })
  permalink: string;

  @Column({ type: 'jsonb', default: {} })
  engagement: EngagementMetrics;

  @Column({ name: 'raw_payload', type: 'jsonb', select: false })
  rawPayload: Record<string, any>;

  @Column({ name: 'subreddit', length: 255, nullable: true })
  subreddit: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
