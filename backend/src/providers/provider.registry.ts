import { Injectable, NotFoundException } from '@nestjs/common';
import { TwitterProvider } from './twitter/twitter.provider';
import { RedditProvider } from './reddit/reddit.provider';
import { LinkedInProvider } from './linkedin/linkedin.provider';
import { ISocialProvider } from './base/social-provider.interface';
import { SocialProvider } from '../social/entities/social-account.entity';

@Injectable()
export class ProviderRegistry {
  private readonly registry = new Map<SocialProvider, ISocialProvider>();

  constructor(
    twitter: TwitterProvider,
    reddit: RedditProvider,
    linkedin: LinkedInProvider,
  ) {
    this.registry.set(SocialProvider.TWITTER, twitter);
    this.registry.set(SocialProvider.REDDIT, reddit);
    this.registry.set(SocialProvider.LINKEDIN, linkedin);
  }

  get(provider: SocialProvider): ISocialProvider {
    const p = this.registry.get(provider);
    if (!p) throw new NotFoundException(`Provider not found: ${provider}`);
    return p;
  }

  getAll(): ISocialProvider[] {
    return Array.from(this.registry.values());
  }

  getSupportedProviders(): SocialProvider[] {
    return Array.from(this.registry.keys());
  }
}
