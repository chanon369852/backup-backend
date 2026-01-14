import axios from 'axios';
import {
  Metric,
  Campaign,
  Integration,
  AuthResponse,
  WebhookEvent,
  OAuthStatus,
  SyncHistory,
  CurrentUser,
  CampaignListResponse,
  DashboardMetricPoint,
  IntegrationNotification,
  type HistoryScope,
  type HistoryListResponse,
  type ManagedUser,
  type UsersListResponse,
} from '../types/api';

const API_BASE = process.env.REACT_APP_API_BASE || 'http://localhost:3001/api/v1';

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
});

const applyAuthResponse = (data: AuthResponse) => {
  if (data.token) {
    localStorage.setItem('token', data.token);
  }

  const resolvedTenantId = data.user?.tenantId;
  if (resolvedTenantId) {
    localStorage.setItem('tenantId', resolvedTenantId);
    localStorage.removeItem('tenantSlug');
  }

  const role = data.user?.role || 'user';
  localStorage.setItem('userRole', role);

  if ((data.user as any)?.id) {
    const checklistKey = `checklist:${(data.user as any).id}`;
    localStorage.setItem('currentChecklistKey', checklistKey);
    localStorage.setItem('currentUserId', (data.user as any).id);
    const savedStatus = localStorage.getItem(checklistKey);
    localStorage.setItem('hasCompletedChecklist', savedStatus === 'true' ? 'true' : 'false');
  }
};

// Add auth token to requests
api.interceptors.request.use((config: any) => {
  const token = localStorage.getItem('token');
  const tenantId = localStorage.getItem('tenantId');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (tenantId) {
    config.headers['X-Tenant-Id'] = tenantId;
  }
  return config;
});

// Auth
export const login = async (email: string, password: string): Promise<AuthResponse> => {
  const tenantId = localStorage.getItem('tenantId') || undefined;
  const tenantSlug = localStorage.getItem('tenantSlug') || undefined;
  const response = await api.post('/auth/login', {
    email,
    password,
    ...(tenantId ? { tenantId } : {}),
    ...(tenantSlug ? { tenantSlug } : {}),
  });
  const data = response.data;
  applyAuthResponse(data);
  return data;
};

export const register = async (
  email: string,
  password: string,
  firstName: string,
  lastName: string,
  tenant?: string,
): Promise<AuthResponse> => {
  const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const trimmedTenant = (tenant || '').trim();
  const payload: any = {
    email,
    password,
    firstName,
    lastName,
  };

  payload.role = 'admin_mess';

  if (trimmedTenant) {
    Object.assign(
      payload,
      uuidLike.test(trimmedTenant) ? { tenantId: trimmedTenant } : { tenantSlug: trimmedTenant },
    );
  }

  const response = await api.post('/auth/register', payload);
  const data = response.data;

  const resolvedTenantId = data.user?.tenantId;
  if (resolvedTenantId) {
    localStorage.setItem('tenantId', resolvedTenantId);
    localStorage.removeItem('tenantSlug');
  } else if (trimmedTenant) {
    localStorage.removeItem('tenantId');
    localStorage.setItem('tenantSlug', trimmedTenant);
  }

  return data;
};

export const verifyEmail = async (token: string): Promise<AuthResponse> => {
  const response = await api.post('/auth/verify-email', { token });
  const data = response.data;
  if (data?.token && data?.user) {
    applyAuthResponse(data);
  }
  return data;
};

export const resendVerificationEmail = async (
  email: string,
): Promise<{ message: string; verificationToken?: string }> => {
  const response = await api.post('/auth/resend-verification', { email });
  return response.data;
};

export const forgotPassword = async (email: string): Promise<any> => {
  const response = await api.post('/auth/forgot-password', { email });
  return response.data;
};

export const resetPassword = async (token: string, newPassword: string): Promise<any> => {
  const response = await api.post('/auth/reset-password', { token, newPassword });
  return response.data;
};

export const getCurrentUser = async (): Promise<CurrentUser> => {
  const response = await api.get('/auth/me');
  return response.data.user;
};

export const getUserById = async (id: string): Promise<CurrentUser> => {
  const response = await api.get(`/users/${id}`);
  return response.data.user;
};

export const updateUser = async (
  id: string,
  payload: Partial<Pick<CurrentUser, 'firstName' | 'lastName' | 'email' | 'phone' | 'avatarUrl'>> & {
    password?: string;
    role?: string;
    isActive?: boolean;
  },
): Promise<CurrentUser> => {
  const response = await api.put(`/users/${id}`, payload);
  return response.data.user;
};

export const listUsers = async (filters?: {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
  isActive?: boolean;
}): Promise<UsersListResponse> => {
  const response = await api.get('/users', { params: filters });
  return response.data;
};

export const createUser = async (payload: {
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
  role?: string;
}): Promise<ManagedUser> => {
  const response = await api.post('/users', payload);
  return response.data.user;
};

export const deleteUser = async (id: string): Promise<void> => {
  await api.delete(`/users/${id}`);
};

export const setUserActive = async (id: string, isActive: boolean): Promise<ManagedUser> => {
  const response = await api.put(`/users/${id}`, { isActive });
  return response.data.user;
};

// Integrations
export const getIntegrations = async (): Promise<Integration[]> => {
  const response = await api.get('/integrations');
  return response.data.integrations;
};

export const getIntegrationNotifications = async (status?: 'open' | 'resolved'): Promise<IntegrationNotification[]> => {
  const response = await api.get('/integrations/notifications', {
    params: status ? { status } : undefined,
  });
  return response.data.notifications;
};

export const getIntegration = async (id: string): Promise<Integration> => {
  const response = await api.get(`/integrations/${id}`);
  return response.data.integration;
};

export const createIntegration = async (integration: Partial<Integration>): Promise<Integration> => {
  const response = await api.post('/integrations', integration);
  return response.data.integration;
};

export const updateIntegration = async (id: string, integration: Partial<Integration>): Promise<Integration> => {
  const response = await api.put(`/integrations/${id}`, integration);
  return response.data.integration;
};

export const deleteIntegration = async (id: string): Promise<void> => {
  await api.delete(`/integrations/${id}`);
};

export const syncIntegration = async (id: string): Promise<any> => {
  const response = await api.post(`/integrations/${id}/sync`);
  return response.data;
};

export const testIntegration = async (id: string): Promise<any> => {
  const response = await api.post(`/integrations/${id}/test`);
  return response.data;
};

// OAuth
export const startOAuth = async (id: string, redirectUri: string): Promise<any> => {
  const response = await api.post(`/integrations/${id}/oauth/start`, { redirectUri });
  return response.data;
};

export const handleOAuthCallback = async (id: string, code: string, state: string): Promise<any> => {
  const response = await api.get(`/integrations/${id}/oauth/callback?code=${code}&state=${state}`);
  return response.data;
};

export const refreshOAuthToken = async (id: string): Promise<any> => {
  const response = await api.post(`/integrations/${id}/oauth/refresh`);
  return response.data;
};

export const getOAuthStatus = async (id: string): Promise<OAuthStatus> => {
  const response = await api.get(`/integrations/${id}/oauth/status`);
  return response.data;
};

export const revokeOAuthAccess = async (id: string): Promise<any> => {
  const response = await api.post(`/integrations/${id}/oauth/revoke`);
  return response.data;
};

// Data
export const getFacebookData = async (type: string, dateFrom?: string, dateTo?: string): Promise<any> => {
  const params = new URLSearchParams({ type });
  if (dateFrom) params.append('dateFrom', dateFrom);
  if (dateTo) params.append('dateTo', dateTo);
  const response = await api.get(`/data/facebook?${params}`);
  return response.data.data;
};

export const getGoogleAdsData = async (type: string, dateFrom?: string, dateTo?: string): Promise<any> => {
  const params = new URLSearchParams({ type });
  if (dateFrom) params.append('dateFrom', dateFrom);
  if (dateTo) params.append('dateTo', dateTo);
  const response = await api.get(`/data/googleads?${params}`);
  return response.data.data;
};

export const getLINEData = async (type: string, dateFrom?: string, dateTo?: string, userId?: string): Promise<any> => {
  const params = new URLSearchParams({ type });
  if (dateFrom) params.append('dateFrom', dateFrom);
  if (dateTo) params.append('dateTo', dateTo);
  if (userId) params.append('userId', userId);
  const response = await api.get(`/data/line?${params}`);
  return response.data.data;
};

export const getTikTokData = async (type: string, dateFrom?: string, dateTo?: string): Promise<any> => {
  const params = new URLSearchParams({ type });
  if (dateFrom) params.append('dateFrom', dateFrom);
  if (dateTo) params.append('dateTo', dateTo);
  const response = await api.get(`/data/tiktok?${params}`);
  return response.data.data;
};

export const getShopeeData = async (type: string, dateFrom?: string, dateTo?: string): Promise<any> => {
  const params = new URLSearchParams({ type });
  if (dateFrom) params.append('dateFrom', dateFrom);
  if (dateTo) params.append('dateTo', dateTo);
  const response = await api.get(`/data/shopee?${params}`);
  return response.data.data;
};

export const getAllData = async (dateFrom?: string, dateTo?: string): Promise<any> => {
  const params = new URLSearchParams();
  if (dateFrom) params.append('dateFrom', dateFrom);
  if (dateTo) params.append('dateTo', dateTo);
  const response = await api.get(`/data/all?${params}`);
  return response.data.data;
};

// Real metrics/campaign data
export const getDashboardMetrics = async (
  options:
    | { period?: '24h' | '7d' | '30d' | '90d' | '365d'; startDate?: string; endDate?: string }
    | '24h'
    | '7d'
    | '30d'
    | '90d'
    | '365d' = '7d'
): Promise<DashboardMetricPoint[]> => {
  const params =
    typeof options === 'string'
      ? { period: options }
      : {
          period: options.period || '7d',
          ...(options.startDate ? { startDate: options.startDate } : {}),
          ...(options.endDate ? { endDate: options.endDate } : {}),
        };
  const response = await api.get('/metrics/dashboard', { params });
  return response.data.data;
};

export const getMetricsPlatformBreakdown = async (params?: {
  period?: '24h' | '7d' | '30d' | '90d' | '365d';
  startDate?: string;
  endDate?: string;
}): Promise<
  Array<{
    platform: string;
    impressions: number;
    clicks: number;
    conversions: number;
    spend: number;
    revenue: number;
  }>
> => {
  const response = await api.get('/metrics/platform-breakdown', { params });
  return response.data.data;
};

export const getCampaigns = async (params?: { platform?: string; status?: string; page?: number; limit?: number }): Promise<CampaignListResponse> => {
  const response = await api.get('/campaigns', { params });
  const data = response.data as CampaignListResponse;

  const campaigns = Array.isArray(data?.campaigns)
    ? data.campaigns.map((campaign: any) => ({
        ...campaign,
        integrationId: typeof campaign?.integrationId === 'string' ? campaign.integrationId : String(campaign?.integrationId ?? ''),
        externalId: typeof campaign?.externalId === 'string' ? campaign.externalId : String(campaign?.externalId ?? ''),
      }))
    : [];

  return {
    ...data,
    campaigns,
  };
};

export const getCampaignPerformance = async (campaignId: string) => {
  const response = await api.get(`/campaigns/${campaignId}/performance`);
  return response.data.performance;
};

export const getCampaignMetrics = async (campaignId: string, range?: { startDate?: string; endDate?: string }): Promise<Metric[]> => {
  const response = await api.get(`/campaigns/${campaignId}/metrics`, { params: range });
  return response.data.metrics;
};

// Webhook Events
export const getWebhookEvents = async (filters?: {
  platform?: string;
  type?: string;
  limit?: number;
  offset?: number;
}): Promise<{ events: WebhookEvent[]; total: number }> => {
  const response = await api.get('/webhooks/events', { params: filters });
  return response.data;
};

export const replayWebhookEvent = async (id: string): Promise<any> => {
  const response = await api.post(`/webhooks/events/${id}/replay`);
  return response.data;
};

export const deleteWebhookEvent = async (id: string): Promise<void> => {
  await api.delete(`/webhooks/events/${id}`);
};

export const validateWebhookSignature = async (platform: string, payload: any, signature: string): Promise<{ isValid: boolean }> => {
  const response = await api.post('/webhooks/validate', { platform, payload, signature });
  return response.data;
};

// Audit History
export const getHistory = async (
  scope: HistoryScope,
  filters?: {
    startDate?: string;
    endDate?: string;
    userId?: string;
    action?: string;
    entityType?: string;
    limit?: number;
    offset?: number;
  }
): Promise<HistoryListResponse> => {
  const response = await api.get(`/history/${scope}`, { params: filters });
  return response.data;
};

export const exportHistoryCsv = async (filters?: {
  scope?: HistoryScope;
  startDate?: string;
  endDate?: string;
  userId?: string;
  action?: string;
  entityType?: string;
}) => {
  const response = await api.get('/history/export', {
    params: filters,
    responseType: 'blob',
  });
  const blob = new Blob([response.data], { type: 'text/csv' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'history.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

// Sync History
export const getSyncHistory = async (filters?: {
  platform?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<{ histories: SyncHistory[]; total: number }> => {
  const response = await api.get('/integrations/sync-history', { params: filters });
  return response.data;
};

export const syncAllIntegrations = async (providers?: string[]): Promise<any> => {
  const response = await api.post('/integrations/sync-all', {
    ...(providers?.length ? { providers } : {}),
  });
  return response.data;
};

// Platform-specific OAuth URLs
export const getPlatformOAuthUrl = (platform: string, integrationId: string): string => {
  const baseUrl = window.location.origin;
  const redirectUri = `${baseUrl}/oauth/callback`;
  return `${API_BASE}/integrations/${integrationId}/oauth/start?redirectUri=${encodeURIComponent(redirectUri)}`;
};

// Google OAuth Functions
export const initiateGoogleAuth = (tenantId: string, returnUrl: string = '/dashboard'): string => {
  return `${API_BASE}/auth/google?tenantId=${encodeURIComponent(tenantId)}&returnUrl=${encodeURIComponent(returnUrl)}`;
};

export const exchangeGoogleToken = async (code: string, tenantId: string): Promise<any> => {
  const response = await api.post('/auth/google/token', { code, tenantId });
  return response.data;
};

export const refreshGoogleToken = async (refreshToken: string): Promise<any> => {
  const response = await api.post('/auth/google/refresh', { refreshToken });
  return response.data;
};

export const revokeGoogleAccess = async (): Promise<any> => {
  const response = await api.delete('/auth/google/revoke');
  return response.data;
};

export const getGoogleCalendarEvents = async (maxResults: number = 10): Promise<any> => {
  const response = await api.get(`/auth/google/calendar?maxResults=${maxResults}`);
  return response.data;
};

export const getGoogleDriveFiles = async (maxResults: number = 10): Promise<any> => {
  const response = await api.get(`/auth/google/drive?maxResults=${maxResults}`);
  return response.data;
};

export default api;

// Mock data (seed) helpers
export const generateMockData = async (
  providers?: string[],
  lookbackDays?: number
): Promise<any> => {
  const response = await api.post('/mock/generate', {
    providers,
    lookbackDays,
  });
  return response.data;
};

// SEO
export const getSeoOverview = async (params?: { dateFrom?: string; dateTo?: string; limit?: number }): Promise<any> => {
  const response = await api.get('/seo/overview', { params });
  return response.data.data;
};
