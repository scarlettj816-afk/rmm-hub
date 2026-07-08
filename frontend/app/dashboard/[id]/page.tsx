'use client';
import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, Device, Command, isAuthed, canRunActions } from '@/lib/api';
import { AppShell, StatusDot } from '@/components/Chrome';

export default function DeviceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [device, setDevice] = useState<Device | null>(null);
  const [commands, setCommands] = useState<Command[]>([]);
  const [shell, setShell] = useState<'CMD' | 'POWERSHELL'>('POWERSHELL');
  const [script, setScript] = useState('');
  const [running, setRunning] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [d, c] = await Promise.all([api.getDevice(id), api.listCommands(id)]);
      setDevice(d);
      setCommands(c);
    } catch (err: any) {
      setError(err.message);
    }
  }, [id]);

  useEffect(() => {
    if (!isAuthed()) {
      router.replace('/login');
      return;
    }
    refresh();
    const interval = setInterval(refresh, 5_000);
    return () => clearInterval(interval);
  }, [refresh, router]);

  async function launchScreenConnect() {
    setBusyAction('screenconnect');
    setError(null);
    try {
      const { url } = await api.launchScreenConnect(id);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(null);
    }
  }

  async function runAction(name: string, fn: () => Promise<any>, successMsg?: string) {
    setBusyAction(name);
    setError(null);
    setNotice(null);
    try {
      const result = await fn();
      if (successMsg) setNotice(successMsg);
      await refresh();
      return result;
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(null);
    }
  }

  async function runCommand() {
    if (!script.trim()) return;
    setRunning(true);
    setError(null);
    try {
      await api.runCommand(id, shell, script);
      setScript('');
      await refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  }

  if (!device) {
    return (
      <AppShell>
        <p className="text-console-textDim">{error ?? 'Loading…'}</p>
      </AppShell>
    );
  }

  const canAct = canRunActions();

  return (
    <AppShell>
      {error && <p className="mb-4 text-sm text-console-offline">{error}</p>}
      {notice && <p className="mb-4 text-sm text-console-online">{notice}</p>}

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-lg border border-console-border bg-console-panel p-5">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <StatusDot status={device.status} />
            <h1 className="font-mono text-lg text-console-text">{device.hostname}</h1>
            <span className="text-xs text-console-textDim">{device.customer?.name}</span>
          </div>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm text-console-textDim sm:grid-cols-4">
            <Field label="Logged-in User" value={device.loggedInUser ?? 'None'} />
            <Field label="OS" value={`${device.os ?? '—'} ${device.osVersion ?? ''}`} />
            <Field label="CPU" value={device.cpu ?? '—'} />
            <Field label="CPU Usage" value={pct(device.cpuUsagePct)} />
            <Field label="RAM" value={device.ramTotalMb ? `${(device.ramTotalMb / 1024).toFixed(1)} GB` : '—'} />
            <Field label="RAM Usage" value={pct(device.ramUsagePct)} />
            <Field label="Disk" value={device.diskTotalGb ? `${device.diskTotalGb.toFixed(0)} GB` : '—'} />
            <Field label="Disk Usage" value={pct(device.diskUsagePct)} />
            <Field label="Local IP" value={device.localIp ?? '—'} mono />
            <Field label="Public IP" value={device.publicIp ?? '—'} mono />
            <Field label="Uptime" value={formatUptime(device.uptimeSeconds)} />
            <Field label="Agent Version" value={device.agentVersion ?? '—'} />
            <Field label="Windows Update" value={device.windowsUpdateStatus ?? '—'} />
            <Field
              label="Last Check-in"
              value={device.lastSeenAt ? new Date(device.lastSeenAt).toLocaleString() : 'Never'}
            />
          </dl>
        </div>

        <button
          onClick={launchScreenConnect}
          disabled={busyAction === 'screenconnect'}
          className="whitespace-nowrap rounded bg-console-amber px-4 py-2 text-sm font-semibold text-console-bg transition hover:brightness-110 disabled:opacity-50"
        >
          {busyAction === 'screenconnect' ? 'Launching…' : 'Launch ScreenConnect Session'}
        </button>
      </div>

      {canAct && (
        <div className="mb-6 flex flex-wrap gap-2">
          <ActionButton
            label="Restart"
            busy={busyAction === 'restart'}
            onClick={() => runAction('restart', () => api.restartDevice(id), 'Restart command queued.')}
          />
          <ActionButton
            label="Shutdown"
            busy={busyAction === 'shutdown'}
            onClick={() => runAction('shutdown', () => api.shutdownDevice(id), 'Shutdown command queued.')}
          />
          <ActionButton
            label="Wake-on-LAN"
            busy={busyAction === 'wol'}
            onClick={() =>
              runAction('wol', () => api.wakeOnLan(id), undefined).then((r) => {
                if (r) setNotice(`Wake packet queued via peer device: ${r.queuedOnPeer}`);
              })
            }
          />
          <ActionButton
            label="View Services"
            busy={busyAction === 'services'}
            onClick={() => runAction('services', () => api.viewServices(id), 'Queued — check Remote Terminal output below.')}
          />
          <ActionButton
            label="View Installed Software"
            busy={busyAction === 'software'}
            onClick={() => runAction('software', () => api.viewSoftware(id), 'Queued — check Remote Terminal output below.')}
          />
        </div>
      )}

      <div className="rounded-lg border border-console-border bg-console-panel">
        <div className="flex items-center justify-between border-b border-console-border px-5 py-3">
          <h2 className="text-sm font-semibold text-console-text">Remote Terminal</h2>
          {canAct && (
            <div className="flex overflow-hidden rounded border border-console-border text-xs">
              <button
                onClick={() => setShell('POWERSHELL')}
                className={`px-3 py-1 ${shell === 'POWERSHELL' ? 'bg-console-amber text-console-bg' : 'text-console-textDim'}`}
              >
                PowerShell
              </button>
              <button
                onClick={() => setShell('CMD')}
                className={`px-3 py-1 ${shell === 'CMD' ? 'bg-console-amber text-console-bg' : 'text-console-textDim'}`}
              >
                CMD
              </button>
            </div>
          )}
        </div>

        <div className="p-5">
          {canAct && (
            <div className="mb-3 flex gap-2">
              <input
                value={script}
                onChange={(e) => setScript(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runCommand()}
                placeholder={shell === 'POWERSHELL' ? 'Get-Process | Select -First 5' : 'ipconfig /all'}
                className="flex-1 rounded border border-console-border bg-console-bg px-3 py-2 font-mono text-sm text-console-text outline-none focus:border-console-amber"
              />
              <button
                onClick={runCommand}
                disabled={running || device.status !== 'ONLINE'}
                title={device.status !== 'ONLINE' ? 'Device must be online to receive commands' : undefined}
                className="rounded bg-console-amber px-4 py-2 text-sm font-semibold text-console-bg transition hover:brightness-110 disabled:opacity-50"
              >
                Run
              </button>
            </div>
          )}

          <div className="max-h-96 space-y-3 overflow-y-auto">
            {commands.map((c) => (
              <div key={c.id} className="rounded border border-console-border bg-console-bg p-3 font-mono text-xs">
                <div className="mb-1 flex items-center justify-between text-console-textDim">
                  <span>
                    [{c.shell}] <span className="text-console-text">{c.script}</span>
                  </span>
                  <span
                    className={
                      c.status === 'COMPLETED'
                        ? 'text-console-online'
                        : c.status === 'FAILED' || c.status === 'TIMED_OUT'
                          ? 'text-console-offline'
                          : 'text-console-amber'
                    }
                  >
                    {c.status}
                  </span>
                </div>
                {c.output && <pre className="whitespace-pre-wrap text-console-text">{c.output}</pre>}
              </div>
            ))}
            {commands.length === 0 && (
              <p className="text-center text-sm text-console-textDim">No commands run yet.</p>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide">{label}</dt>
      <dd className={`text-console-text ${mono ? 'font-mono' : ''}`}>{value}</dd>
    </div>
  );
}

function ActionButton({ label, busy, onClick }: { label: string; busy: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className="rounded border border-console-border px-3 py-2 text-sm text-console-text transition hover:border-console-amber disabled:opacity-50"
    >
      {busy ? 'Working…' : label}
    </button>
  );
}

function pct(v: number | null): string {
  return v == null ? '—' : `${v.toFixed(0)}%`;
}

function formatUptime(seconds: number | null): string {
  if (!seconds) return '—';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  return days > 0 ? `${days}d ${hours}h` : `${hours}h`;
}
