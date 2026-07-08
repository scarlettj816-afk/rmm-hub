'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, Customer, isAuthed, isAdmin } from '@/lib/api';
import { AppShell } from '@/components/Chrome';

export default function CustomersPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthed()) {
      router.replace('/login');
      return;
    }
    refresh();
  }, [router]);

  async function refresh() {
    try {
      setCustomers(await api.listCustomers());
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function createCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await api.createCustomer(newName.trim());
      setNewName('');
      await refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  return (
    <AppShell>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-console-text">Customers</h1>
      </div>

      {error && <p className="mb-4 text-sm text-console-offline">{error}</p>}

      {isAdmin() && (
        <form onSubmit={createCustomer} className="mb-6 flex gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New customer name"
            className="w-72 rounded border border-console-border bg-console-bg px-3 py-2 text-sm text-console-text outline-none focus:border-console-amber"
          />
          <button
            type="submit"
            disabled={creating}
            className="rounded bg-console-amber px-4 py-2 text-sm font-semibold text-console-bg transition hover:brightness-110 disabled:opacity-50"
          >
            {creating ? 'Adding…' : 'Add Customer'}
          </button>
        </form>
      )}

      <div className="overflow-hidden rounded-lg border border-console-border">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-console-border bg-console-panel text-xs uppercase tracking-wide text-console-textDim">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Devices</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="border-b border-console-border bg-console-bg text-console-text last:border-0">
                <td className="px-4 py-3">{c.name}</td>
                <td className="px-4 py-3 font-mono text-console-textDim">{c.deviceCount}</td>
                <td className="px-4 py-3 text-console-textDim">{new Date(c.createdAt).toLocaleDateString()}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => router.push(`/agents?customerId=${c.id}`)}
                    className="text-xs text-console-amber hover:underline"
                  >
                    Manage Agents →
                  </button>
                </td>
              </tr>
            ))}
            {customers.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-console-textDim">
                  No customers yet. Add your first one above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
