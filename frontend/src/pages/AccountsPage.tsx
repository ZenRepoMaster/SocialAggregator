import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Link2, RefreshCw, Trash2, Plus, CheckCircle2, AlertCircle, Clock, Loader2 } from 'lucide-react';
import { socialApi, syncApi } from '../services/api';
import { useToast } from '../components/ui/Toaster';
import { ProviderIcon } from '../components/ui/ProviderIcon';
import { PageSpinner } from '../components/ui/Spinner';
import { formatRelativeTime, cn } from '../utils';
import type { SocialAccount, Provider } from '../types';

const PROVIDERS: { id: Provider; name: string; description: string }[] = [
  { id: 'twitter', name: 'X / Twitter', description: 'Tweets, threads & media' },
  { id: 'reddit', name: 'Reddit', description: 'Posts from your submissions' },
  { id: 'linkedin', name: 'LinkedIn', description: 'Professional posts & articles' },
];

function StatusBadge({ status }: { status: SocialAccount['syncStatus'] }) {
  const config = {
    idle: { icon: CheckCircle2, label: 'Connected', className: 'text-emerald-400 bg-emerald-400/10' },
    syncing: { icon: Loader2, label: 'Syncing…', className: 'text-brand-400 bg-brand-400/10 animate-pulse-soft' },
    pending: { icon: Clock, label: 'Pending', className: 'text-yellow-400 bg-yellow-400/10' },
    error: { icon: AlertCircle, label: 'Error', className: 'text-red-400 bg-red-400/10' },
    disconnected: { icon: AlertCircle, label: 'Disconnected', className: 'text-slate-500 bg-slate-500/10' },
  };

  const { icon: Icon, label, className } = config[status] || config.error;

  return (
    <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium', className)}>
      <Icon className={cn('w-3 h-3', status === 'syncing' ? 'animate-spin' : '')} />
      {label}
    </span>
  );
}

function ConnectedAccountCard({ account }: { account: SocialAccount }) {
  const queryClient = useQueryClient();
  const { add: toast } = useToast();

  const syncMutation = useMutation({
    mutationFn: () => syncApi.triggerSync(account.id),
    onSuccess: () => {
      toast('Sync started', 'success');
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
    },
    onError: () => toast('Failed to start sync', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => socialApi.deleteAccount(account.id),
    onSuccess: () => {
      toast(`${account.displayName} disconnected`, 'success');
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
    },
    onError: () => toast('Failed to disconnect account', 'error'),
  });

  return (
    <div className="card p-4 flex items-center gap-4">
      <div className="relative flex-shrink-0">
        {account.avatarUrl ? (
          <img src={account.avatarUrl} alt={account.displayName} className="w-12 h-12 rounded-full ring-2 ring-slate-800" />
        ) : (
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-brand-400 to-purple-400 flex items-center justify-center text-white font-semibold">
            {account.displayName?.[0] || '?'}
          </div>
        )}
        <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-slate-950 flex items-center justify-center ring-2 ring-slate-950">
          <ProviderIcon provider={account.provider} size={12} />
        </div>
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="font-semibold text-slate-100 text-sm">{account.displayName}</p>
          <StatusBadge status={account.syncStatus} />
        </div>
        <p className="text-xs text-slate-500">@{account.username}</p>
        {account.lastSyncedAt && (
          <p className="text-xs text-slate-600 mt-0.5">Last synced {formatRelativeTime(account.lastSyncedAt)}</p>
        )}
        {account.errorMessage && account.syncStatus === 'error' && (
          <p className="text-xs text-red-400 mt-0.5 truncate">{account.errorMessage}</p>
        )}
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          onClick={() => syncMutation.mutate()}
          disabled={syncMutation.isPending || account.syncStatus === 'syncing'}
          className="btn-ghost p-2"
          title="Sync now"
        >
          <RefreshCw className={cn('w-4 h-4', syncMutation.isPending ? 'animate-spin' : '')} />
        </button>
        <button
          onClick={() => {
            if (window.confirm('Disconnect this account? Your posts from this account will be removed.')) {
              deleteMutation.mutate();
            }
          }}
          disabled={deleteMutation.isPending}
          className="btn-ghost p-2 text-red-400 hover:text-red-300 hover:bg-red-950/30"
          title="Disconnect"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export default function AccountsPage() {
  const [searchParams] = useSearchParams();
  const { add: toast } = useToast();

  React.useEffect(() => {
    const connected = searchParams.get('connected');
    const error = searchParams.get('error');
    if (connected) toast(`${connected} connected successfully!`, 'success');
    if (error) toast(`Connection failed: ${error}`, 'error');
  }, []);

  const { data: accounts, isLoading } = useQuery({
    queryKey: ['accounts'],
    queryFn: () => socialApi.getAccounts().then((r) => r.data),
    refetchInterval: 10000,
  });

  const connectedProviders = new Set(accounts?.map((a) => a.provider) || []);

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <Link2 className="w-6 h-6 text-brand-400" />
          Connected Accounts
        </h1>
        <p className="text-slate-500 text-sm mt-1">Manage your social media connections</p>
      </div>

      {isLoading ? (
        <PageSpinner />
      ) : accounts && accounts.length > 0 ? (
        <div className="space-y-3">
          {accounts.map((account) => (
            <ConnectedAccountCard key={account.id} account={account} />
          ))}
        </div>
      ) : null}

      <div>
        <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3">Add Account</h2>
        <div className="space-y-2">
          {PROVIDERS.map(({ id, name, description }) => (
            <a
              key={id}
              href={socialApi.connectUrl(id)}
              className={cn(
                'card-hover p-4 flex items-center gap-4 cursor-pointer group block',
                connectedProviders.has(id) ? 'opacity-60' : '',
              )}
            >
              <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center group-hover:scale-110 transition-transform">
                <ProviderIcon provider={id} size={20} />
              </div>
              <div className="flex-1">
                <p className="font-medium text-slate-100 text-sm">{name}</p>
                <p className="text-xs text-slate-500">{description}</p>
              </div>
              <Plus className="w-4 h-4 text-slate-500 group-hover:text-brand-400 transition-colors" />
              {connectedProviders.has(id) && (
                <span className="text-xs text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Connected
                </span>
              )}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
