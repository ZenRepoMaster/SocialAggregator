import React from 'react';
import { Filter, X, Calendar } from 'lucide-react';
import { cn } from '../../utils';
import { ProviderIcon } from '../ui/ProviderIcon';
import type { Provider } from '../../types';

const PROVIDERS: Provider[] = ['twitter', 'reddit', 'linkedin'];
const providerLabels: Record<Provider, string> = { twitter: 'X / Twitter', reddit: 'Reddit', linkedin: 'LinkedIn' };

interface FeedFiltersProps {
  selectedProvider?: Provider;
  onProviderChange: (p: Provider | undefined) => void;
  from?: string;
  to?: string;
  onFromChange: (v: string) => void;
  onToChange: (v: string) => void;
  onReset: () => void;
  hasFilters: boolean;
}

export function FeedFilters({
  selectedProvider,
  onProviderChange,
  from,
  to,
  onFromChange,
  onToChange,
  onReset,
  hasFilters,
}: FeedFiltersProps) {
  return (
    <div className="card p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-300">
          <Filter className="w-4 h-4 text-slate-500" />
          Filters
        </div>
        {hasFilters && (
          <button onClick={onReset} className="flex items-center gap-1 text-xs text-slate-500 hover:text-red-400 transition-colors">
            <X className="w-3 h-3" /> Reset
          </button>
        )}
      </div>

      <div>
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2">Platform</p>
        <div className="flex flex-wrap gap-1.5">
          {PROVIDERS.map((p) => (
            <button
              key={p}
              onClick={() => onProviderChange(selectedProvider === p ? undefined : p)}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border',
                selectedProvider === p
                  ? p === 'twitter' ? 'bg-[#1da1f2]/15 text-[#1da1f2] border-[#1da1f2]/30'
                    : p === 'reddit' ? 'bg-orange-500/15 text-orange-400 border-orange-500/30'
                    : 'bg-blue-600/15 text-blue-400 border-blue-600/30'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:border-slate-600',
              )}
            >
              <ProviderIcon provider={p} size={12} />
              {providerLabels[p]}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Date Range</p>
        <div className="space-y-2">
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
            <input
              type="date"
              value={from || ''}
              onChange={(e) => onFromChange(e.target.value)}
              className="input pl-9 text-xs"
              placeholder="From"
            />
          </div>
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
            <input
              type="date"
              value={to || ''}
              onChange={(e) => onToChange(e.target.value)}
              className="input pl-9 text-xs"
              placeholder="To"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
