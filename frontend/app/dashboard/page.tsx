'use client';
import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, Device, DashboardSummary, isAuthed } from '@/lib/api';
import { AppShell, StatusDot, SeverityBadge } from '@/components/Chrome';

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const q = searchParams.get('q') ?? '';

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthed()) {
      router.replace('/login');
      return;
    }
    refresh();
    const interval = setInterval(refresh, 15_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  async function refresh() {
    try {
      const [s, d] = await Promise.all([
        api.dashboardSummary(),
        q ? api.searchDevices(q) : api.listDevices(),
      ]);
      setSummary(s);
      setDevices(d);
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div>
      {error && <p className="mb-4 text-sm text-console-offline">{error}</p>}

      {summary && (
        <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatCard label="Total Devices" value={summary.totalDevices} />
          <StatCard label="Online" value={summary.onlineDevices} accent="online" />
          <StatCard label="Offline" value={summary.offlineDevices} accent="offline" />
          <StatCard label="Customers" value={summary.customerCount} />
        </div>
      )}

      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-console-border bg-console-panel p-5">
          <h2 className="mb-3 text-sm font-semibold text-console-text">Recent Alerts</h2>
          <div className="space-y-2">
            {summary?.recentAlerts.length ? (
              summary.recentAlerts.map((a) => (
                <div key={a.id} className="flex items-center justify-between text-sm">
                  <span className="text-console-textDim">
                    <span className="text-console-text">{a.device.hostname}</span> — {a.message}
                  </span>
                  <SeverityBadge severity={a.severity} />
                </div>
              ))
            ) : (
              <p className="text-sm text-console-textDim">No open alerts.</p>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-console-border bg-console-panel p-5">
          <h2 className="mb-3 text-sm font-semibold text-console-text">Technician Activity</h2>
          <div className="space-y-2">
            {summary?.recentActivity.length ? (
              summary.recentActivity.map((a) => (
                <div key={a.id} className="text-sm text-console-textDim">
                  <span className="text-console-text">{a.user?.email ?? 'system'}</span>{' '}
                  {a.action.replace(/_/g, ' ').replace(/\./g, ' → ')}
                  <span className="ml-2 font-mono text-xs">
                    {new Date(a.createdAt).toLocaleTimeString()}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-sm text-console-textDim">No recent activity.</p>
            )}
          </div>
        </div>
      </div>

      <h2 className="mb-3 text-lg font-semibold text-console-text">
        {q ? `Search results for "${q}"` : 'Devices'}
      </h2>
      <div className="overflow-hidden rounded-lg border border-console-border">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-console-border bg-console-panel text-xs uppercase tracking-wide text-console-textDim">
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Hostname</th>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">OS</th>
              <th className="px-4 py-3 font-medium">Local IP</th>
              <th className="px-4 py-3 font-medium">Last Seen</th>
            </tr>
          </thead>
          <tbody>
            {devices.map((d) => (
              <tr
                key={d.id}
                onClick={() => router.push(`/dashboard/${d.id}`)}
                className="cursor-pointer border-b border-console-border bg-console-bg text-console-text last:border-0 hover:bg-console-panel"
              >
                <td className="px-4 py-3"><StatusDot status={d.status} /></td>
                <td className="px-4 py-3 font-mono">{d.hostname}</td>
                <td className="px-4 py-3 text-console-textDim">{d.customer?.name ?? '—'}</td>
                <td className="px-4 py-3 text-console-textDim">
                  {d.os ?? '—'} {d.osVersion ?? ''}
                </td>
                <td className="px-4 py-3 font-mono text-console-textDim">{d.localIp ?? '—'}</td>
                <td className="px-4 py-3 text-console-textDim">
                  {d.lastSeenAt ? new Date(d.lastSeenAt).toLocaleString() : 'Never'}
                </td>
              </tr>
            ))}
            {devices.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-console-textDim">
                  No devices found. Go to Agents to download an installer for a customer.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: number; accent?: 'online' | 'offline' }) {
  const color = accent === 'online' ? 'text-console-online' : accent === 'offline' ? 'text-console-offline' : 'text-console-text';
  return (
    <div className="rounded-lg border border-console-border bg-console-panel p-4">
      <p className="text-xs uppercase tracking-wide text-console-textDim">{label}</p>
      <p className={`mt-1 font-mono text-2xl ${color}`}>{value}</p>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <AppShell>
      <Suspense fallback={null}>
        <DashboardContent />
      </Suspense>
    </AppShell>
  );
}
