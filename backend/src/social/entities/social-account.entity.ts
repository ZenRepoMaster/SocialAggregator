import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { Post } from '../../posts/entities/post.entity';
import { IngestionJob } from '../../ingestion/entities/ingestion-job.entity';
export { SocialProvider, SyncStatus } from '../../common/enums';
import { SocialProvider, SyncStatus } from '../../common/enums';

@Entity('social_accounts')
@Index(['provider', 'providerAccountId'], { unique: true })
export class SocialAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, (user) => user.socialAccounts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'enum', enum: SocialProvider })
  provider: SocialProvider;

  @Column({ name: 'provider_account_id', length: 255 })
  providerAccountId: string;

  @Column({ name: 'username', length: 255, nullable: true })
  username: string;

  @Column({ name: 'display_name', length: 255, nullable: true })
  displayName: string;

  @Column({ name: 'avatar_url', nullable: true })
  avatarUrl: string;

  @Column({ name: 'encrypted_access_token', type: 'text' })
  encryptedAccessToken: string;

  @Column({ name: 'encrypted_refresh_token', type: 'text', nullable: true })
  encryptedRefreshToken: string;

  @Column({ name: 'token_expires_at', type: 'timestamptz', nullable: true })
  tokenExpiresAt: Date;

  @Column({ name: 'sync_cursor', nullable: true })
  syncCursor: string;

  @Column({
    name: 'sync_status',
    type: 'enum',
    enum: SyncStatus,
    default: SyncStatus.PENDING,
  })
  syncStatus: SyncStatus;

  @Column({ name: 'last_synced_at', type: 'timestamptz', nullable: true })
  lastSyncedAt: Date;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'oauth_state', length: 255, nullable: true })
  oauthState: string;

  @Column({ name: 'code_verifier', length: 255, nullable: true })
  codeVerifier: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => Post, (post) => post.socialAccount)
  posts: Post[];

  @OneToMany(() => IngestionJob, (job) => job.socialAccount)
  ingestionJobs: IngestionJob[];
}
