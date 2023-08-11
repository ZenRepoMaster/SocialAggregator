import React, { useState, useCallback } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useInView } from 'react-intersection-observer';
import { Rss, AlertCircle, Inbox } from 'lucide-react';
import { postsApi } from '../services/api';
import { PostCard, PostCardSkeleton } from '../components/feed/PostCard';
import { FeedFilters } from '../components/feed/FeedFilters';
import { Spinner } from '../components/ui/Spinner';
import type { Provider, FeedQuery } from '../types';

export default function FeedPage() {
  const [provider, setProvider] = useState<Provider | undefined>();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { ref: loadMoreRef, inView } = useInView({ threshold: 0.1 });

  const query: FeedQuery = { limit: 20 };
  if (provider) query.provider = provider;
  if (from) query.from = from;
  if (to) query.to = to;

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    refetch,
  } = useInfiniteQuery({
    queryKey: ['feed', query],
    queryFn: ({ pageParam }) =>
      postsApi.getFeed({ ...query, cursor: pageParam as string | undefined }).then((r) => r.data),
    getNextPageParam: (lastPage) => lastPage.hasMore ? lastPage.nextCursor : undefined,
    initialPageParam: undefined as string | undefined,
  });

  React.useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [inView, hasNextPage, isFetchingNextPage]);

  const allPosts = data?.pages.flatMap((p) => p.data) || [];
  const hasFilters = !!provider || !!from || !!to;

  const resetFilters = useCallback(() => {
    setProvider(undefined);
    setFrom('');
    setTo('');
  }, []);

  return (
    <div className="max-w-5xl mx-auto p-6">
      <div className="flex items-center gap-2 mb-6">
        <Rss className="w-6 h-6 text-brand-400" />
        <h1 className="text-2xl font-bold text-slate-100">Unified Feed</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-6 items-start">
        <div className="space-y-3 min-w-0">
          {isLoading && (
            <>
              {Array.from({ length: 5 }).map((_, i) => (
                <PostCardSkeleton key={i} />
              ))}
            </>
          )}

          {isError && (
            <div className="card p-8 text-center">
              <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
              <p className="text-slate-300 font-medium">Failed to load feed</p>
              <p className="text-slate-500 text-sm mt-1">Check your connection and try again</p>
              <button onClick={() => refetch()} className="btn-secondary mt-4">
                Retry
              </button>
            </div>
          )}

          {!isLoading && !isError && allPosts.length === 0 && (
            <div className="card p-12 text-center">
              <Inbox className="w-12 h-12 text-slate-700 mx-auto mb-3" />
              <p className="text-slate-300 font-medium">No posts yet</p>
              <p className="text-slate-500 text-sm mt-1">
                {hasFilters
                  ? 'Try adjusting your filters'
                  : 'Connect a social account to start seeing posts here'}
              </p>
            </div>
          )}

          {allPosts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}

          <div ref={loadMoreRef} className="flex justify-center py-4">
            {isFetchingNextPage && <Spinner />}
            {!hasNextPage && allPosts.length > 0 && (
              <p className="text-xs text-slate-600">You've reached the end</p>
            )}
          </div>
        </div>

        <div className="sticky top-6">
          <FeedFilters
            selectedProvider={provider}
            onProviderChange={setProvider}
            from={from}
            to={to}
            onFromChange={setFrom}
            onToChange={setTo}
            onReset={resetFilters}
            hasFilters={hasFilters}
          />
        </div>
      </div>
    </div>
  );
}
