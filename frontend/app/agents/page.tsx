'use client';
import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, Customer, AgentToken, isAuthed, isAdmin } from '@/lib/api';
import { AppShell } from '@/components/Chrome';

function AgentsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselected = searchParams.get('customerId');

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState<string>(preselected ?? '');
  const [tokens, setTokens] = useState<AgentToken[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [creatingToken, setCreatingToken] = useState(false);

  useEffect(() => {
    if (!isAuthed()) {
      router.replace('/login');
      return;
    }
    api.listCustomers().then((cs) => {
      setCustomers(cs);
      if (!customerId && cs.length > 0) setCustomerId(cs[0].id);
    }).catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  useEffect(() => {
    if (customerId) refreshTokens();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);

  async function refreshTokens() {
    try {
      setTokens(await api.listTokens(customerId));
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function downloadInstaller() {
    setDownloading(true);
    setError(null);
    try {
      await api.downloadInstaller(customerId);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDownloading(false);
    }
  }

  async function createToken() {
    setCreatingToken(true);
    setError(null);
    try {
      await api.createToken(customerId, 'Install token');
      await refreshTokens();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCreatingToken(false);
    }
  }

  async function revokeToken(tokenId: string) {
    setError(null);
    try {
      await api.revokeToken(customerId, tokenId);
      await refreshTokens();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1 className="mb-6 text-xl font-semibold text-console-text">Agents</h1>

      {error && <p className="mb-4 text-sm text-console-offline">{error}</p>}

      <div className="mb-6">
        <label className="mb-1 block text-xs font-medium text-console-textDim">Customer</label>
        <select
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
          className="w-72 rounded border border-console-border bg-console-bg px-3 py-2 text-sm text-console-text outline-none focus:border-console-amber"
        >
          {customers.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {customerId && (
        <>
          <div className="mb-6 rounded-lg border border-console-border bg-console-panel p-5">
            <h2 className="mb-2 text-sm font-semibold text-console-text">Download Installer</h2>
            <p className="mb-4 text-sm text-console-textDim">
              Windows installer, pre-configured with this customer's install token. Run it as
              Administrator on any machine you want to monitor for this customer.
            </p>
            <button
              onClick={downloadInstaller}
              disabled={downloading}
              className="rounded border border-console-amber px-4 py-2 text-sm font-medium text-console-amber transition hover:bg-console-amber hover:text-console-bg disabled:opacity-50"
            >
              {downloading ? 'Preparing…' : 'Download Windows Installer (.exe)'}
            </button>
            <p className="mt-2 text-xs text-console-textDim">
              Need an .msi for enterprise/GPO deployment instead? See agent/README.md for the
              WiX-based build path — same install token mechanism applies.
            </p>
          </div>

          <div className="rounded-lg border border-console-border bg-console-panel p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-console-text">Install Tokens</h2>
              {isAdmin() && (
                <button
                  onClick={createToken}
                  disabled={creatingToken}
                  className="rounded bg-console-amber px-3 py-1.5 text-xs font-semibold text-console-bg transition hover:brightness-110 disabled:opacity-50"
                >
                  {creatingToken ? 'Creating…' : 'Generate New Token'}
                </button>
              )}
            </div>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-console-textDim">
                  <th className="py-2 font-medium">Label</th>
                  <th className="py-2 font-medium">Created</th>
                  <th className="py-2 font-medium">Status</th>
                  <th className="py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((t) => (
                  <tr key={t.id} className="border-t border-console-border text-console-text">
                    <td className="py-2">{t.label}</td>
                    <td className="py-2 text-console-textDim">{new Date(t.createdAt).toLocaleDateString()}</td>
                    <td className="py-2">
                      {t.revoked ? (
                        <span className="text-console-offline">Revoked</span>
                      ) : (
                        <span className="text-console-online">Active</span>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      {!t.revoked && isAdmin() && (
                        <button
                          onClick={() => revokeToken(t.id)}
                          className="text-xs text-console-offline hover:underline"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {tokens.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-console-textDim">
                      No install tokens yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default function AgentsPage() {
  return (
    <AppShell>
      <Suspense fallback={null}>
        <AgentsContent />
      </Suspense>
    </AppShell>
  );
}
