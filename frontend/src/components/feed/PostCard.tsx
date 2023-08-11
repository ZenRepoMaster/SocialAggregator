import React, { useState } from 'react';
import {
  Heart,
  MessageCircle,
  Repeat2,
  Eye,
  ExternalLink,
  ArrowUp,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { formatRelativeTime, formatNumber, cn } from '../../utils';
import { ProviderIcon } from '../ui/ProviderIcon';
import type { Post } from '../../types';

interface PostCardProps {
  post: Post;
}

function MetricBadge({ icon, value, className }: { icon: React.ReactNode; value?: number; className?: string }) {
  if (value === undefined || value === null) return null;
  return (
    <span className={cn('flex items-center gap-1 text-xs text-slate-500', className)}>
      {icon}
      {formatNumber(value)}
    </span>
  );
}

function ProviderBadge({ provider }: { provider: Post['provider'] }) {
  const labels: Record<string, string> = { twitter: 'X', reddit: 'Reddit', linkedin: 'LinkedIn' };
  const styles: Record<string, string> = {
    twitter: 'bg-[#1da1f2]/10 text-[#1da1f2] ring-[#1da1f2]/20',
    reddit: 'bg-orange-500/10 text-orange-400 ring-orange-500/20',
    linkedin: 'bg-blue-600/10 text-blue-400 ring-blue-600/20',
  };

  return (
    <span className={cn('inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ring-1', styles[provider])}>
      <ProviderIcon provider={provider} size={10} />
      {labels[provider]}
    </span>
  );
}

export function PostCard({ post }: PostCardProps) {
  const [expanded, setExpanded] = useState(false);
  const maxLength = 280;
  const isLong = (post.content?.length || 0) > maxLength;

  return (
    <article className="card-hover p-5 group animate-fade-in">
      <div className="flex items-start gap-3">
        {post.authorAvatar ? (
          <img
            src={post.authorAvatar}
            alt={post.author}
            className="w-10 h-10 rounded-full flex-shrink-0 ring-2 ring-slate-800"
            loading="lazy"
          />
        ) : (
          <div className="w-10 h-10 rounded-full flex-shrink-0 bg-gradient-to-br from-brand-400 to-purple-400 flex items-center justify-center text-sm font-semibold text-white">
            {post.author?.[0]?.toUpperCase() || '?'}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-slate-100 text-sm">{post.author}</span>
                {post.authorUsername && (
                  <span className="text-slate-500 text-xs">@{post.authorUsername}</span>
                )}
                <ProviderBadge provider={post.provider} />
                {post.subreddit && (
                  <span className="text-xs text-slate-500">r/{post.subreddit}</span>
                )}
              </div>
              <time className="text-xs text-slate-600" dateTime={post.publishedAt}>
                {formatRelativeTime(post.publishedAt)}
              </time>
            </div>
            <a
              href={post.permalink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-shrink-0 text-slate-600 hover:text-brand-400 transition-colors opacity-0 group-hover:opacity-100"
              aria-label="Open original post"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          {post.title && (
            <p className="font-semibold text-slate-100 text-sm mb-1.5 leading-snug">{post.title}</p>
          )}

          {post.content && (
            <div className="mb-3">
              <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap break-words">
                {isLong && !expanded ? post.content.slice(0, maxLength) + '…' : post.content}
              </p>
              {isLong && (
                <button
                  onClick={() => setExpanded(!expanded)}
                  className="flex items-center gap-1 text-xs text-brand-400 hover:text-brand-300 mt-1 transition-colors"
                >
                  {expanded ? (
                    <><ChevronUp className="w-3 h-3" />Show less</>
                  ) : (
                    <><ChevronDown className="w-3 h-3" />Show more</>
                  )}
                </button>
              )}
            </div>
          )}

          {post.media?.length > 0 && (
            <div className={cn('mb-3 grid gap-1.5 rounded-xl overflow-hidden', post.media.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
              {post.media.slice(0, 4).map((m, i) => (
                <div key={i} className="relative aspect-video bg-slate-800 overflow-hidden">
                  {m.type === 'image' || m.type === 'gif' ? (
                    <img
                      src={m.url}
                      alt={m.altText || ''}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <video
                      src={m.url}
                      poster={m.thumbnailUrl}
                      controls
                      className="w-full h-full object-cover"
                      preload="metadata"
                    />
                  )}
                  {post.media.length > 4 && i === 3 && (
                    <div className="absolute inset-0 bg-slate-950/75 flex items-center justify-center">
                      <span className="text-white font-semibold text-lg">+{post.media.length - 4}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-4">
            <MetricBadge icon={<Heart className="w-3 h-3" />} value={post.engagement?.likes} />
            <MetricBadge icon={<Repeat2 className="w-3 h-3" />} value={post.engagement?.reposts} />
            <MetricBadge icon={<MessageCircle className="w-3 h-3" />} value={post.engagement?.comments} />
            <MetricBadge icon={<Eye className="w-3 h-3" />} value={post.engagement?.views} />
            <MetricBadge icon={<ArrowUp className="w-3 h-3" />} value={post.engagement?.score} />
          </div>
        </div>
      </div>
    </article>
  );
}

export function PostCardSkeleton() {
  return (
    <div className="card p-5 space-y-3">
      <div className="flex items-start gap-3">
        <div className="skeleton w-10 h-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <div className="skeleton h-4 w-40 rounded" />
          <div className="skeleton h-3 w-24 rounded" />
        </div>
      </div>
      <div className="space-y-2">
        <div className="skeleton h-3 w-full rounded" />
        <div className="skeleton h-3 w-4/5 rounded" />
        <div className="skeleton h-3 w-3/5 rounded" />
      </div>
      <div className="flex gap-4">
        <div className="skeleton h-3 w-12 rounded" />
        <div className="skeleton h-3 w-12 rounded" />
        <div className="skeleton h-3 w-12 rounded" />
      </div>
    </div>
  );
}
