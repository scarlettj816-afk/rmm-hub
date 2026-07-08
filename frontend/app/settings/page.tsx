'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, isAuthed, isAdmin } from '@/lib/api';
import { AppShell } from '@/components/Chrome';

export default function SettingsPage() {
  const router = useRouter();
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [hasApiKey, setHasApiKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isAuthed()) {
      router.replace('/login');
      return;
    }
    if (!isAdmin()) {
      router.replace('/dashboard');
      return;
    }
    api.getScreenConnectSettings().then((s) => {
      setBaseUrl(s.baseUrl ?? '');
      setHasApiKey(s.hasApiKey);
    }).catch((err) => setError(err.message));
  }, [router]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const result = await api.updateScreenConnectSettings(baseUrl.trim(), apiKey.trim() || undefined);
      setHasApiKey(result.hasApiKey);
      setApiKey('');
      setSaved(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <h1 className="mb-6 text-xl font-semibold text-console-text">Settings</h1>

      <div className="max-w-lg rounded-lg border border-console-border bg-console-panel p-6">
        <h2 className="mb-1 text-sm font-semibold text-console-text">ScreenConnect Integration</h2>
        <p className="mb-4 text-sm text-console-textDim">
          Your ScreenConnect (ConnectWise Control) instance URL. Stored encrypted at rest.
        </p>

        <form onSubmit={save}>
          <label className="mb-1 block text-xs font-medium text-console-textDim">
            ScreenConnect URL <span className="text-console-offline">*</span>
          </label>
          <input
            required
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://yourcompany.screenconnect.com"
            className="mb-4 w-full rounded border border-console-border bg-console-bg px-3 py-2 text-sm text-console-text outline-none focus:border-console-amber"
          />

          <label className="mb-1 block text-xs font-medium text-console-textDim">
            API Key (optional — enables live session confirmation)
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={hasApiKey ? '••••••••  (set — leave blank to keep it)' : 'Admin > Security > API Keys'}
            className="mb-4 w-full rounded border border-console-border bg-console-bg px-3 py-2 text-sm text-console-text outline-none focus:border-console-amber"
          />

          {error && <p className="mb-4 text-sm text-console-offline">{error}</p>}
          {saved && <p className="mb-4 text-sm text-console-online">Saved.</p>}

          <button
            type="submit"
            disabled={saving}
            className="rounded bg-console-amber px-4 py-2 text-sm font-semibold text-console-bg transition hover:brightness-110 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </form>
      </div>
    </AppShell>
  );
}
