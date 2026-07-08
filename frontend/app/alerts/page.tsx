'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, Alert, isAuthed, canRunActions } from '@/lib/api';
import { AppShell, SeverityBadge } from '@/components/Chrome';

export default function AlertsPage() {
  const router = useRouter();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [filter, setFilter] = useState<string>('');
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
  }, [filter]);

  async function refresh() {
    try {
      setAlerts(await api.listAlerts(filter || undefined));
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function acknowledge(id: string) {
    try {
      await api.acknowledgeAlert(id);
      await refresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function resolve(id: string) {
    try {
      await api.resolveAlert(id);
      await refresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <AppShell>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-console-text">Alerts</h1>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded border border-console-border bg-console-bg px-3 py-2 text-sm text-console-text"
        >
          <option value="">All</option>
          <option value="OPEN">Open</option>
          <option value="ACKNOWLEDGED">Acknowledged</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </div>

      {error && <p className="mb-4 text-sm text-console-offline">{error}</p>}

      <div className="overflow-hidden rounded-lg border border-console-border">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-console-border bg-console-panel text-xs uppercase tracking-wide text-console-textDim">
              <th className="px-4 py-3 font-medium">Device</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Severity</th>
              <th className="px-4 py-3 font-medium">Message</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {alerts.map((a) => (
              <tr key={a.id} className="border-b border-console-border bg-console-bg text-console-text last:border-0">
                <td className="px-4 py-3 font-mono">{a.device.hostname}</td>
                <td className="px-4 py-3 text-console-textDim">{a.type}</td>
                <td className="px-4 py-3"><SeverityBadge severity={a.severity} /></td>
                <td className="px-4 py-3 text-console-textDim">{a.message}</td>
                <td className="px-4 py-3 text-console-textDim">{a.status}</td>
                <td className="px-4 py-3 text-console-textDim">{new Date(a.createdAt).toLocaleString()}</td>
                <td className="px-4 py-3 text-right">
                  {canRunActions() && a.status !== 'RESOLVED' && (
                    <div className="flex justify-end gap-3">
                      {a.status === 'OPEN' && (
                        <button onClick={() => acknowledge(a.id)} className="text-xs text-console-amber hover:underline">
                          Acknowledge
                        </button>
                      )}
                      <button onClick={() => resolve(a.id)} className="text-xs text-console-online hover:underline">
                        Resolve
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {alerts.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-console-textDim">
                  No alerts.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
