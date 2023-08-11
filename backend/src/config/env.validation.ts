import * as Joi from 'joi';

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'staging', 'production', 'test').default('development'),
  PORT: Joi.number().default(3000),

  POSTGRES_HOST: Joi.string().default('localhost'),
  POSTGRES_PORT: Joi.number().default(5432),
  POSTGRES_USER: Joi.string().required(),
  POSTGRES_PASSWORD: Joi.string().required(),
  POSTGRES_DB: Joi.string().required(),

  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().default(6379),
  REDIS_PASSWORD: Joi.string().optional().allow(''),

  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default('7d'),

  ENCRYPTION_KEY: Joi.string().length(64).required(),

  FRONTEND_URL: Joi.string().default('http://localhost:5173'),
  API_URL: Joi.string().default('http://localhost:3000'),

  TWITTER_CLIENT_ID: Joi.string().optional().allow(''),
  TWITTER_CLIENT_SECRET: Joi.string().optional().allow(''),
  TWITTER_CALLBACK_URL: Joi.string().optional().allow(''),

  REDDIT_CLIENT_ID: Joi.string().optional().allow(''),
  REDDIT_CLIENT_SECRET: Joi.string().optional().allow(''),
  REDDIT_CALLBACK_URL: Joi.string().optional().allow(''),
  REDDIT_USER_AGENT: Joi.string().optional().allow(''),

  LINKEDIN_CLIENT_ID: Joi.string().optional().allow(''),
  LINKEDIN_CLIENT_SECRET: Joi.string().optional().allow(''),
  LINKEDIN_CALLBACK_URL: Joi.string().optional().allow(''),

  THROTTLE_TTL: Joi.number().default(60),
  THROTTLE_LIMIT: Joi.number().default(100),
  LOG_LEVEL: Joi.string().default('info'),
});
