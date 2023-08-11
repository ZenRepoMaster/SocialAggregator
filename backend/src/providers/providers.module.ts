import { Module } from '@nestjs/common';
import { TwitterProvider } from './twitter/twitter.provider';
import { RedditProvider } from './reddit/reddit.provider';
import { LinkedInProvider } from './linkedin/linkedin.provider';
import { ProviderRegistry } from './provider.registry';

@Module({
  providers: [TwitterProvider, RedditProvider, LinkedInProvider, ProviderRegistry],
  exports: [ProviderRegistry],
})
export class ProvidersModule {}
