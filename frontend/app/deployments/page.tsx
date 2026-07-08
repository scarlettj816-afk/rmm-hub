'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, UploadedFile, Device, Deployment, isAuthed, canRunActions } from '@/lib/api';
import { AppShell } from '@/components/Chrome';

export default function DeploymentsPage() {
  const router = useRouter();
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [selectedFile, setSelectedFile] = useState('');
  const [selectedDevices, setSelectedDevices] = useState<string[]>([]);
  const [installArgs, setInstallArgs] = useState('');
  const [uploading, setUploading] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthed()) {
      router.replace('/login');
      return;
    }
    refresh();
    const interval = setInterval(refresh, 10_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh() {
    try {
      const [f, d, dep] = await Promise.all([api.listFiles(), api.listDevices(), api.listDeployments()]);
      setFiles(f);
      setDevices(d);
      setDeployments(dep);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded = await api.uploadFile(file);
      setSelectedFile(uploaded.id);
      await refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function toggleDevice(id: string) {
    setSelectedDevices((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));
  }

  async function deploy() {
    if (!selectedFile || selectedDevices.length === 0) return;
    setDeploying(true);
    setError(null);
    try {
      await api.createDeployment(selectedFile, selectedDevices, installArgs || undefined);
      setSelectedDevices([]);
      await refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDeploying(false);
    }
  }

  const canDeploy = canRunActions();

  return (
    <AppShell>
      <h1 className="mb-6 text-xl font-semibold text-console-text">Software Deployment</h1>
      {error && <p className="mb-4 text-sm text-console-offline">{error}</p>}

      {canDeploy && (
        <div className="mb-8 rounded-lg border border-console-border bg-console-panel p-5">
          <h2 className="mb-3 text-sm font-semibold text-console-text">New Deployment</h2>

          <label className="mb-1 block text-xs font-medium text-console-textDim">Installer (.exe or .msi)</label>
          <div className="mb-4 flex items-center gap-3">
            <select
              value={selectedFile}
              onChange={(e) => setSelectedFile(e.target.value)}
              className="flex-1 rounded border border-console-border bg-console-bg px-3 py-2 text-sm text-console-text"
            >
              <option value="">Select an uploaded file…</option>
              {files.map((f) => (
                <option key={f.id} value={f.id}>{f.filename} ({(f.sizeBytes / 1024 / 1024).toFixed(1)} MB)</option>
              ))}
            </select>
            <label className="cursor-pointer rounded border border-console-border px-3 py-2 text-sm text-console-textDim hover:border-console-amber">
              {uploading ? 'Uploading…' : 'Upload New'}
              <input type="file" onChange={onUpload} className="hidden" disabled={uploading} />
            </label>
          </div>

          <label className="mb-1 block text-xs font-medium text-console-textDim">
            Install arguments (optional — defaults to silent install)
          </label>
          <input
            value={installArgs}
            onChange={(e) => setInstallArgs(e.target.value)}
            placeholder="/S or /quiet /norestart"
            className="mb-4 w-full rounded border border-console-border bg-console-bg px-3 py-2 text-sm text-console-text outline-none focus:border-console-amber"
          />

          <label className="mb-1 block text-xs font-medium text-console-textDim">Target devices</label>
          <div className="mb-4 max-h-40 overflow-y-auto rounded border border-console-border p-2">
            {devices.map((d) => (
              <label key={d.id} className="flex items-center gap-2 py-1 text-sm text-console-text">
                <input
                  type="checkbox"
                  checked={selectedDevices.includes(d.id)}
                  onChange={() => toggleDevice(d.id)}
                />
                {d.hostname} <span className="text-xs text-console-textDim">({d.customer?.name})</span>
              </label>
            ))}
            {devices.length === 0 && <p className="text-sm text-console-textDim">No devices yet.</p>}
          </div>

          <button
            onClick={deploy}
            disabled={deploying || !selectedFile || selectedDevices.length === 0}
            className="rounded bg-console-amber px-4 py-2 text-sm font-semibold text-console-bg transition hover:brightness-110 disabled:opacity-50"
          >
            {deploying ? 'Deploying…' : `Deploy to ${selectedDevices.length} device(s)`}
          </button>
        </div>
      )}

      <h2 className="mb-3 text-sm font-semibold text-console-text">Deployment History</h2>
      <div className="space-y-4">
        {deployments.map((d) => (
          <div key={d.id} className="rounded-lg border border-console-border bg-console-panel p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-sm text-console-text">{d.filename}</span>
              <StatusPill status={d.status} />
            </div>
            <p className="mb-2 text-xs text-console-textDim">{new Date(d.createdAt).toLocaleString()}</p>
            <table className="w-full text-left text-xs">
              <tbody>
                {d.targets.map((t) => (
                  <tr key={t.deviceId} className="border-t border-console-border">
                    <td className="py-1 font-mono text-console-text">{t.hostname}</td>
                    <td className="py-1 text-console-textDim">{t.status}</td>
                    <td className="py-1 text-console-textDim">{t.exitCode ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {deployments.length === 0 && <p className="text-sm text-console-textDim">No deployments yet.</p>}
      </div>
    </AppShell>
  );
}

function StatusPill({ status }: { status: string }) {
  const color =
    status === 'COMPLETED' ? 'text-console-online' : status === 'FAILED' ? 'text-console-offline' : 'text-console-amber';
  return <span className={`text-xs font-medium ${color}`}>{status}</span>;
}
