import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { DataSource, DataSourceOptions } from 'typeorm';
import { User } from '../auth/entities/user.entity';
import { SocialAccount } from '../social/entities/social-account.entity';
import { Post } from '../posts/entities/post.entity';
import { IngestionJob } from '../ingestion/entities/ingestion-job.entity';

export const typeOrmConfig = (cfg: ConfigService): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: cfg.get('POSTGRES_HOST', 'localhost'),
  port: cfg.get<number>('POSTGRES_PORT', 5432),
  username: cfg.get('POSTGRES_USER', 'aggregator'),
  password: cfg.get('POSTGRES_PASSWORD', 'aggregator_pass'),
  database: cfg.get('POSTGRES_DB', 'social_aggregator'),
  entities: [User, SocialAccount, Post, IngestionJob],
  migrations: ['dist/migrations/*.js'],
  migrationsRun: true,
  synchronize: cfg.get('NODE_ENV') === 'development',
  logging: cfg.get('NODE_ENV') === 'development' ? ['error', 'warn'] : ['error'],
  ssl:
    cfg.get('NODE_ENV') === 'production'
      ? { rejectUnauthorized: false }
      : false,
  extra: {
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  },
});

export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432'),
  username: process.env.POSTGRES_USER || 'aggregator',
  password: process.env.POSTGRES_PASSWORD || 'aggregator_pass',
  database: process.env.POSTGRES_DB || 'social_aggregator',
  entities: [User, SocialAccount, Post, IngestionJob],
  migrations: ['src/migrations/*.ts'],
};

export const AppDataSource = new DataSource(dataSourceOptions);
