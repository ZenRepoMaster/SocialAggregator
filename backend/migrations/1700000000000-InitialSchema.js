"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InitialSchema1700000000000 = void 0;
class InitialSchema1700000000000 {
    constructor() {
        this.name = 'InitialSchema1700000000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
      CREATE EXTENSION IF NOT EXISTS "pg_trgm";

      CREATE TABLE "users" (
        "id"            UUID NOT NULL DEFAULT uuid_generate_v4(),
        "email"         VARCHAR(255) NOT NULL,
        "password_hash" VARCHAR NOT NULL,
        "created_at"    TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at"    TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_users_email" UNIQUE ("email"),
        CONSTRAINT "PK_users" PRIMARY KEY ("id")
      );

      CREATE TYPE "social_provider_enum" AS ENUM ('twitter', 'reddit', 'linkedin');
      CREATE TYPE "sync_status_enum" AS ENUM ('pending', 'syncing', 'idle', 'error', 'disconnected');

      CREATE TABLE "social_accounts" (
        "id"                       UUID NOT NULL DEFAULT uuid_generate_v4(),
        "user_id"                  UUID NOT NULL,
        "provider"                 "social_provider_enum" NOT NULL,
        "provider_account_id"      VARCHAR(255) NOT NULL,
        "username"                 VARCHAR(255),
        "display_name"             VARCHAR(255),
        "avatar_url"               TEXT,
        "encrypted_access_token"   TEXT NOT NULL,
        "encrypted_refresh_token"  TEXT,
        "token_expires_at"         TIMESTAMPTZ,
        "sync_cursor"              TEXT,
        "sync_status"              "sync_status_enum" NOT NULL DEFAULT 'pending',
        "last_synced_at"           TIMESTAMPTZ,
        "error_message"            TEXT,
        "oauth_state"              VARCHAR(255),
        "code_verifier"            VARCHAR(255),
        "created_at"               TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at"               TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_social_accounts_provider_account" UNIQUE ("provider", "provider_account_id"),
        CONSTRAINT "PK_social_accounts" PRIMARY KEY ("id"),
        CONSTRAINT "FK_social_accounts_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      );

      CREATE TYPE "post_provider_enum" AS ENUM ('twitter', 'reddit', 'linkedin');

      CREATE TABLE "posts" (
        "id"               UUID NOT NULL DEFAULT uuid_generate_v4(),
        "social_account_id" UUID NOT NULL,
        "provider"         "post_provider_enum" NOT NULL,
        "external_post_id" VARCHAR(255) NOT NULL,
        "author"           VARCHAR(255) NOT NULL,
        "author_username"  VARCHAR(255),
        "author_avatar"    TEXT,
        "content"          TEXT,
        "title"            TEXT,
        "media"            JSONB NOT NULL DEFAULT '[]',
        "published_at"     TIMESTAMPTZ NOT NULL,
        "permalink"        TEXT NOT NULL,
        "engagement"       JSONB NOT NULL DEFAULT '{}',
        "raw_payload"      JSONB NOT NULL DEFAULT '{}',
        "subreddit"        VARCHAR(255),
        "created_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_posts_provider_external_id" UNIQUE ("provider", "external_post_id"),
        CONSTRAINT "PK_posts" PRIMARY KEY ("id"),
        CONSTRAINT "FK_posts_social_account" FOREIGN KEY ("social_account_id") REFERENCES "social_accounts"("id") ON DELETE CASCADE
      );

      CREATE INDEX "IDX_posts_published_at" ON "posts" ("published_at" DESC);
      CREATE INDEX "IDX_posts_account_published" ON "posts" ("social_account_id", "published_at" DESC);
      CREATE INDEX "IDX_posts_content_fts" ON "posts" USING gin(to_tsvector('english', coalesce(content, '') || ' ' || coalesce(title, '')));

      CREATE TYPE "job_status_enum" AS ENUM ('queued', 'running', 'completed', 'failed', 'dead');

      CREATE TABLE "ingestion_jobs" (
        "id"               UUID NOT NULL DEFAULT uuid_generate_v4(),
        "social_account_id" UUID NOT NULL,
        "bull_job_id"      VARCHAR(255),
        "status"           "job_status_enum" NOT NULL DEFAULT 'queued',
        "attempts"         INTEGER NOT NULL DEFAULT 0,
        "max_attempts"     INTEGER NOT NULL DEFAULT 5,
        "error"            TEXT,
        "posts_ingested"   INTEGER NOT NULL DEFAULT 0,
        "started_at"       TIMESTAMPTZ,
        "completed_at"     TIMESTAMPTZ,
        "created_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ingestion_jobs" PRIMARY KEY ("id"),
        CONSTRAINT "FK_ingestion_jobs_social_account" FOREIGN KEY ("social_account_id") REFERENCES "social_accounts"("id") ON DELETE CASCADE
      );

      CREATE INDEX "IDX_ingestion_jobs_account_status" ON "ingestion_jobs" ("social_account_id", "status");
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      DROP TABLE IF EXISTS "ingestion_jobs";
      DROP TABLE IF EXISTS "posts";
      DROP TABLE IF EXISTS "social_accounts";
      DROP TABLE IF EXISTS "users";
      DROP TYPE IF EXISTS "job_status_enum";
      DROP TYPE IF EXISTS "post_provider_enum";
      DROP TYPE IF EXISTS "sync_status_enum";
      DROP TYPE IF EXISTS "social_provider_enum";
    `);
    }
}
exports.InitialSchema1700000000000 = InitialSchema1700000000000;
//# sourceMappingURL=1700000000000-InitialSchema.js.map