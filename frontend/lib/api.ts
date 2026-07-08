const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage.getItem('rmm_token');
}

export function setSession(token: string, user: CurrentUser) {
  window.sessionStorage.setItem('rmm_token', token);
  window.sessionStorage.setItem('rmm_user', JSON.stringify(user));
}

export function clearSession() {
  window.sessionStorage.removeItem('rmm_token');
  window.sessionStorage.removeItem('rmm_user');
}

export function isAuthed(): boolean {
  return !!getToken();
}

export function currentUser(): CurrentUser | null {
  if (typeof window === 'undefined') return null;
  const raw = window.sessionStorage.getItem('rmm_user');
  return raw ? JSON.parse(raw) : null;
}

export function isAdmin(): boolean {
  return currentUser()?.role === 'ADMIN';
}

export function canRunActions(): boolean {
  const role = currentUser()?.role;
  return role === 'ADMIN' || role === 'TECHNICIAN';
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });

  if (res.status === 401) {
    clearSession();
    if (typeof window !== 'undefined') window.location.href = '/login';
    throw new Error('Session expired');
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? `Request failed (${res.status})`);
  }

  if (res.headers.get('content-length') === '0') return undefined as T;
  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) return res.json();
  return (await res.text()) as unknown as T;
}

async function downloadBlob(path: string, filename: string) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? 'Download failed');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---- Types ----

export interface CurrentUser {
  id: string;
  email: string;
  role: 'ADMIN' | 'TECHNICIAN' | 'READONLY';
  organizationId: string;
}

export interface Customer {
  id: string;
  name: string;
  createdAt: string;
  deviceCount: number;
}

export interface AgentToken {
  id: string;
  token: string;
  label: string | null;
  revoked: boolean;
  createdAt: string;
}

export interface Device {
  id: string;
  hostname: string;
  customerId: string;
  customer?: { id: string; name: string };
  os: string | null;
  osVersion: string | null;
  loggedInUser: string | null;
  cpu: string | null;
  cpuUsagePct: number | null;
  ramTotalMb: number | null;
  ramUsagePct: number | null;
  diskTotalGb: number | null;
  diskUsagePct: number | null;
  localIp: string | null;
  publicIp: string | null;
  macAddress: string | null;
  agentVersion: string | null;
  uptimeSeconds: number | null;
  windowsUpdateStatus: string | null;
  status: 'ONLINE' | 'OFFLINE' | 'UNKNOWN';
  lastSeenAt: string | null;
}

export interface Command {
  id: string;
  shell: 'CMD' | 'POWERSHELL';
  script: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'TIMED_OUT';
  output: string | null;
  exitCode: number | null;
  createdAt: string;
  completedAt: string | null;
}

export interface Alert {
  id: string;
  type: 'CPU' | 'RAM' | 'DISK' | 'OFFLINE';
  severity: 'WARNING' | 'CRITICAL';
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  message: string;
  createdAt: string;
  device: { id: string; hostname: string };
}

export interface AuditLogEntry {
  id: string;
  action: string;
  target: string | null;
  metadata: string | null;
  createdAt: string;
  user: { email: string } | null;
}

export interface UploadedFile {
  id: string;
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export interface DeploymentTarget {
  deviceId: string;
  hostname: string;
  status: string;
  exitCode: number | null;
  output: string | null;
}

export interface Deployment {
  id: string;
  filename: string;
  installArgs: string | null;
  status: string;
  createdAt: string;
  targets: DeploymentTarget[];
}

export interface DashboardSummary {
  totalDevices: number;
  onlineDevices: number;
  offlineDevices: number;
  customerCount: number;
  recentAlerts: Alert[];
  recentActivity: AuditLogEntry[];
}

export const api = {
  login: (email: string, password: string) =>
    request<{ accessToken: string; user: CurrentUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  dashboardSummary: () => request<DashboardSummary>('/dashboard/summary'),

  listCustomers: () => request<Customer[]>('/customers'),
  createCustomer: (name: string) =>
    request<Customer>('/customers', { method: 'POST', body: JSON.stringify({ name }) }),
  listTokens: (customerId: string) => request<AgentToken[]>(`/customers/${customerId}/tokens`),
  createToken: (customerId: string, label?: string) =>
    request<AgentToken>(`/customers/${customerId}/tokens`, {
      method: 'POST',
      body: JSON.stringify({ label }),
    }),
  revokeToken: (customerId: string, tokenId: string) =>
    request<AgentToken>(`/customers/${customerId}/tokens/${tokenId}/revoke`, { method: 'POST' }),
  downloadInstaller: (customerId: string) =>
    downloadBlob(`/installer/windows?customerId=${customerId}`, 'rmm-agent-installer.exe'),

  listDevices: (customerId?: string) =>
    request<Device[]>(`/devices${customerId ? `?customerId=${customerId}` : ''}`),
  searchDevices: (q: string) => request<Device[]>(`/devices/search?q=${encodeURIComponent(q)}`),
  getDevice: (id: string) => request<Device>(`/devices/${id}`),
  launchScreenConnect: (id: string) =>
    request<{ url: string; resolvedLive: boolean }>(`/devices/${id}/screenconnect/launch`, {
      method: 'POST',
    }),
  runCommand: (id: string, shell: 'CMD' | 'POWERSHELL', script: string) =>
    request<Command>(`/devices/${id}/commands`, {
      method: 'POST',
      body: JSON.stringify({ shell, script }),
    }),
  listCommands: (id: string) => request<Command[]>(`/devices/${id}/commands`),
  restartDevice: (id: string) => request<Command>(`/devices/${id}/actions/restart`, { method: 'POST' }),
  shutdownDevice: (id: string) => request<Command>(`/devices/${id}/actions/shutdown`, { method: 'POST' }),
  wakeOnLan: (id: string) =>
    request<{ queuedOnPeer: string; commandId: string }>(`/devices/${id}/actions/wake-on-lan`, {
      method: 'POST',
    }),
  viewServices: (id: string) => request<Command>(`/devices/${id}/actions/view-services`, { method: 'POST' }),
  viewSoftware: (id: string) => request<Command>(`/devices/${id}/actions/view-software`, { method: 'POST' }),

  listAlerts: (status?: string) => request<Alert[]>(`/alerts${status ? `?status=${status}` : ''}`),
  acknowledgeAlert: (id: string) => request<Alert>(`/alerts/${id}/acknowledge`, { method: 'POST' }),
  resolveAlert: (id: string) => request<Alert>(`/alerts/${id}/resolve`, { method: 'POST' }),

  getScreenConnectSettings: () =>
    request<{ baseUrl: string | null; hasApiKey: boolean }>('/settings/screenconnect'),
  updateScreenConnectSettings: (baseUrl: string, apiKey?: string) =>
    request<{ baseUrl: string; hasApiKey: boolean }>('/settings/screenconnect', {
      method: 'POST',
      body: JSON.stringify({ baseUrl, ...(apiKey ? { apiKey } : {}) }),
    }),

  listAuditLog: () => request<AuditLogEntry[]>('/audit-log'),

  listFiles: () => request<UploadedFile[]>('/files'),
  uploadFile: async (file: File): Promise<UploadedFile> => {
    const formData = new FormData();
    formData.append('file', file);
    return request<UploadedFile>('/files', { method: 'POST', body: formData });
  },

  createDeployment: (uploadedFileId: string, deviceIds: string[], installArgs?: string) =>
    request<Deployment>('/deployments', {
      method: 'POST',
      body: JSON.stringify({ uploadedFileId, deviceIds, installArgs }),
    }),
  listDeployments: () => request<Deployment[]>('/deployments'),
  getDeployment: (id: string) => request<Deployment>(`/deployments/${id}`),

  downloadDevicesCsv: () => downloadBlob('/reports/devices.csv', 'devices.csv'),
  downloadAlertsCsv: () => downloadBlob('/reports/alerts.csv', 'alerts.csv'),
  downloadHealthPdf: () => downloadBlob('/reports/devices-health.pdf', 'device-health-report.pdf'),
};
