import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Rss, Link2, Search, TrendingUp, ArrowRight, Zap,
  Heart, MessageCircle, Eye, BarChart3,
} from 'lucide-react';
import { socialApi, postsApi } from '../services/api';
import { useAuthStore } from '../store/auth.store';
import { ProviderIcon } from '../components/ui/ProviderIcon';
import { PostCard } from '../components/feed/PostCard';
import { formatNumber, getProviderLabel } from '../utils';
import type { Provider } from '../types';

function StatCard({ icon, label, value, sub, color }: { icon: React.ReactNode; label: string; value: string | number; sub?: string; color: string }) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</p>
          <p className="text-2xl font-bold text-slate-100 mt-1">{value}</p>
          {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

const QUICK_LINKS = [
  { to: '/feed', icon: Rss, label: 'View Feed', description: 'See all your posts', color: 'from-brand-500 to-purple-500' },
  { to: '/search', icon: Search, label: 'Search', description: 'Find specific content', color: 'from-emerald-500 to-teal-500' },
  { to: '/accounts', icon: Link2, label: 'Accounts', description: 'Manage connections', color: 'from-orange-500 to-amber-500' },
];

export default function DashboardPage() {
  const { user } = useAuthStore();

  const { data: accounts } = useQuery({
    queryKey: ['accounts'],
    queryFn: () => socialApi.getAccounts().then((r) => r.data),
  });

  const { data: recentFeed } = useQuery({
    queryKey: ['feed-preview'],
    queryFn: () => postsApi.getFeed({ limit: 5 }).then((r) => r.data),
  });

  const totalPosts = recentFeed?.data?.length || 0;
  const providerCounts = accounts?.reduce((acc, a) => {
    acc[a.provider] = (acc[a.provider] || 0) + 1;
    return acc;
  }, {} as Record<Provider, number>) || {};

  const totalEngagement = recentFeed?.data?.reduce((sum, p) => {
    const e = p.engagement;
    return sum + (e.likes || 0) + (e.reposts || 0) + (e.comments || 0) + (e.upvotes || 0);
  }, 0) || 0;

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">
            Welcome back, <span className="text-gradient">{user?.email?.split('@')[0]}</span>
          </h1>
          <p className="text-slate-500 text-sm mt-1">Here's what's happening across your accounts</p>
        </div>
        <div className="hidden sm:flex items-center gap-2 px-4 py-2 card text-sm text-slate-400">
          <Zap className="w-4 h-4 text-brand-400" />
          Real-time sync active
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={<Link2 className="w-5 h-5 text-brand-400" />}
          label="Connected"
          value={accounts?.length || 0}
          sub="accounts"
          color="bg-brand-500/10"
        />
        <StatCard
          icon={<Rss className="w-5 h-5 text-purple-400" />}
          label="Recent Posts"
          value={totalPosts}
          sub="last sync"
          color="bg-purple-500/10"
        />
        <StatCard
          icon={<Heart className="w-5 h-5 text-rose-400" />}
          label="Total Engagement"
          value={formatNumber(totalEngagement)}
          sub="across posts"
          color="bg-rose-500/10"
        />
        <StatCard
          icon={<BarChart3 className="w-5 h-5 text-emerald-400" />}
          label="Platforms"
          value={Object.keys(providerCounts).length}
          sub="active"
          color="bg-emerald-500/10"
        />
      </div>

      {accounts && accounts.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-200 text-sm">Connected Accounts</h2>
            <Link to="/accounts" className="text-xs text-brand-400 hover:text-brand-300 flex items-center gap-1">
              Manage <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {accounts.map((a) => (
              <div key={a.id} className="flex items-center gap-2 px-3 py-2 card rounded-xl text-sm">
                <ProviderIcon provider={a.provider} size={14} />
                <span className="text-slate-300 text-xs font-medium">{a.displayName || a.username}</span>
                <span className={`w-1.5 h-1.5 rounded-full ${a.syncStatus === 'idle' ? 'bg-emerald-400' : a.syncStatus === 'error' ? 'bg-red-400' : 'bg-yellow-400'}`} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3">
        {QUICK_LINKS.map(({ to, icon: Icon, label, description, color }) => (
          <Link
            key={to}
            to={to}
            className="card-hover p-4 group"
          >
            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center mb-3 group-hover:scale-110 transition-transform shadow-lg`}>
              <Icon className="w-5 h-5 text-white" />
            </div>
            <p className="font-semibold text-slate-100 text-sm">{label}</p>
            <p className="text-xs text-slate-500 mt-0.5">{description}</p>
          </Link>
        ))}
      </div>

      {recentFeed?.data && recentFeed.data.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-200 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-brand-400" />
              Recent Posts
            </h2>
            <Link to="/feed" className="text-xs text-brand-400 hover:text-brand-300 flex items-center gap-1">
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="space-y-3">
            {recentFeed.data.slice(0, 3).map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        </div>
      )}

      {(!accounts || accounts.length === 0) && (
        <div className="card p-10 text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-500 to-purple-500 flex items-center justify-center mx-auto mb-4 shadow-xl shadow-brand-500/25">
            <Zap className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-xl font-bold text-slate-100 mb-2">Get started</h2>
          <p className="text-slate-500 text-sm mb-6 max-w-sm mx-auto">
            Connect your social media accounts to start aggregating your content in one unified feed.
          </p>
          <Link to="/accounts" className="btn-primary">
            <Link2 className="w-4 h-4" />
            Connect your first account
          </Link>
        </div>
      )}
    </div>
  );
}
