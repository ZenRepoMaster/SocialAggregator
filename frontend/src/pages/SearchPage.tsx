import React, { useState, useCallback } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useInView } from 'react-intersection-observer';
import { Search, X, AlertCircle } from 'lucide-react';
import { postsApi } from '../services/api';
import { PostCard, PostCardSkeleton } from '../components/feed/PostCard';
import { FeedFilters } from '../components/feed/FeedFilters';
import { Spinner } from '../components/ui/Spinner';
import type { Provider, SearchQuery } from '../types';
import { useDebounce } from '../hooks/useDebounce';

export default function SearchPage() {
  const [inputValue, setInputValue] = useState('');
  const [provider, setProvider] = useState<Provider | undefined>();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const q = useDebounce(inputValue, 400);
  const { ref: loadMoreRef, inView } = useInView({ threshold: 0.1 });

  const searchQuery: SearchQuery = { limit: 20 };
  if (q) searchQuery.q = q;
  if (provider) searchQuery.provider = provider;
  if (from) searchQuery.from = from;
  if (to) searchQuery.to = to;

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    isFetching,
  } = useInfiniteQuery({
    queryKey: ['search', searchQuery],
    queryFn: ({ pageParam }) =>
      postsApi.search({ ...searchQuery, cursor: pageParam as string | undefined }).then((r) => r.data),
    getNextPageParam: (last) => last.hasMore ? last.nextCursor : undefined,
    initialPageParam: undefined as string | undefined,
    enabled: !!q,
  });

  React.useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage) fetchNextPage();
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
        <Search className="w-6 h-6 text-brand-400" />
        <h1 className="text-2xl font-bold text-slate-100">Search Posts</h1>
      </div>

      <div className="relative mb-6">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="Search your posts…"
          className="input pl-12 pr-12 py-3.5 text-base"
          autoFocus
        />
        {inputValue && (
          <button
            onClick={() => setInputValue('')}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-6 items-start">
        <div className="space-y-3 min-w-0">
          {!q && (
            <div className="card p-12 text-center">
              <Search className="w-12 h-12 text-slate-700 mx-auto mb-3" />
              <p className="text-slate-300 font-medium">Search your social content</p>
              <p className="text-slate-500 text-sm mt-1">Type something to search across all your connected accounts</p>
            </div>
          )}

          {q && isLoading && Array.from({ length: 4 }).map((_, i) => <PostCardSkeleton key={i} />)}

          {isError && (
            <div className="card p-8 text-center">
              <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
              <p className="text-slate-300 font-medium">Search failed</p>
            </div>
          )}

          {q && !isLoading && !isError && allPosts.length === 0 && (
            <div className="card p-10 text-center">
              <p className="text-slate-300 font-medium">No results for "{q}"</p>
              <p className="text-slate-500 text-sm mt-1">Try different keywords or adjust filters</p>
            </div>
          )}

          {allPosts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}

          <div ref={loadMoreRef} className="flex justify-center py-4">
            {isFetchingNextPage && <Spinner />}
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
