'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, isAuthed } from '@/lib/api';
import { AppShell } from '@/components/Chrome';

export default function ReportsPage() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthed()) router.replace('/login');
  }, [router]);

  async function run(name: string, fn: () => Promise<void>) {
    setBusy(name);
    setError(null);
    try {
      await fn();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  const reports = [
    {
      key: 'devices-csv',
      title: 'Hardware Inventory (CSV)',
      description: 'All devices with hardware specs, IPs, and usage percentages.',
      action: () => api.downloadDevicesCsv(),
    },
    {
      key: 'health-pdf',
      title: 'Device Health Report (PDF)',
      description: 'Formatted summary of device status, CPU/RAM/disk usage, and last check-in.',
      action: () => api.downloadHealthPdf(),
    },
    {
      key: 'alerts-csv',
      title: 'Alert History (CSV)',
      description: 'All alerts raised, including resolved ones, for trend analysis.',
      action: () => api.downloadAlertsCsv(),
    },
  ];

  return (
    <AppShell>
      <h1 className="mb-6 text-xl font-semibold text-console-text">Reports</h1>
      {error && <p className="mb-4 text-sm text-console-offline">{error}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {reports.map((r) => (
          <div key={r.key} className="rounded-lg border border-console-border bg-console-panel p-5">
            <h2 className="mb-1 text-sm font-semibold text-console-text">{r.title}</h2>
            <p className="mb-4 text-sm text-console-textDim">{r.description}</p>
            <button
              onClick={() => run(r.key, r.action)}
              disabled={busy === r.key}
              className="rounded border border-console-amber px-3 py-1.5 text-xs font-medium text-console-amber transition hover:bg-console-amber hover:text-console-bg disabled:opacity-50"
            >
              {busy === r.key ? 'Generating…' : 'Download'}
            </button>
          </div>
        ))}
      </div>

      <p className="mt-8 text-sm text-console-textDim">
        A full "Software Inventory" report (per-device installed programs) is available on-demand
        per device via the "View Installed Software" action on each device's detail page - it
        isn't included here as a bulk report yet, since it requires a live query to each device
        rather than data already sitting in the database.
      </p>
    </AppShell>
  );
}
