import axios from 'axios';
import type { User, SocialAccount, Post, PaginatedResult, FeedQuery, SearchQuery } from '../types';

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      window.location.href = '/login';
    }
    return Promise.reject(err);
  },
);

export const authApi = {
  register: (email: string, password: string) =>
    api.post<{ user: User; token: string }>('/auth/register', { email, password }),
  login: (email: string, password: string) =>
    api.post<{ user: User; token: string }>('/auth/login', { email, password }),
  logout: () => api.post('/auth/logout'),
  me: () => api.get<User>('/auth/me'),
};

export const socialApi = {
  getAccounts: () => api.get<SocialAccount[]>('/social/accounts'),
  connectUrl: (provider: string) => `/api/social/${provider}/connect`,
  deleteAccount: (id: string) => api.delete(`/social/accounts/${id}`),
};

export const postsApi = {
  getFeed: (query: FeedQuery = {}) =>
    api.get<PaginatedResult<Post>>('/posts', { params: query }),
  search: (query: SearchQuery) =>
    api.get<PaginatedResult<Post>>('/posts/search', { params: query }),
};

export const syncApi = {
  triggerSync: (accountId: string) => api.post(`/sync/${accountId}`),
  getStatus: (accountId: string) => api.get(`/sync/${accountId}/status`),
};
