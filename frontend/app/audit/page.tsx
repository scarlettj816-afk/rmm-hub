'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, AuditLogEntry, isAuthed, isAdmin } from '@/lib/api';
import { AppShell } from '@/components/Chrome';

export default function AuditPage() {
  const router = useRouter();
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthed()) {
      router.replace('/login');
      return;
    }
    if (!isAdmin()) {
      router.replace('/dashboard');
      return;
    }
    api.listAuditLog().then(setEntries).catch((err) => setError(err.message));
  }, [router]);

  return (
    <AppShell>
      <h1 className="mb-6 text-xl font-semibold text-console-text">Audit Log</h1>
      {error && <p className="mb-4 text-sm text-console-offline">{error}</p>}

      <div className="overflow-hidden rounded-lg border border-console-border">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-console-border bg-console-panel text-xs uppercase tracking-wide text-console-textDim">
              <th className="px-4 py-3 font-medium">Time</th>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Target</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-b border-console-border bg-console-bg text-console-text last:border-0">
                <td className="px-4 py-3 font-mono text-xs text-console-textDim">
                  {new Date(e.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3">{e.user?.email ?? 'system'}</td>
                <td className="px-4 py-3 font-mono text-xs">{e.action}</td>
                <td className="px-4 py-3 font-mono text-xs text-console-textDim">{e.target ?? '—'}</td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-console-textDim">
                  No activity recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
