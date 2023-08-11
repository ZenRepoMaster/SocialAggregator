import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { formatDistanceToNow, format } from 'date-fns';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(date: string | Date): string {
  return formatDistanceToNow(new Date(date), { addSuffix: true });
}

export function formatDate(date: string | Date): string {
  return format(new Date(date), 'MMM d, yyyy');
}

export function formatNumber(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

export function getProviderColor(provider: string): string {
  const colors = {
    twitter: '#1da1f2',
    reddit: '#ff4500',
    linkedin: '#0a66c2',
  };
  return colors[provider as keyof typeof colors] || '#888';
}

export function getProviderLabel(provider: string): string {
  const labels = { twitter: 'X / Twitter', reddit: 'Reddit', linkedin: 'LinkedIn' };
  return labels[provider as keyof typeof labels] || provider;
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + '…';
}
