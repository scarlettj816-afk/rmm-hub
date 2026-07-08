'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { clearSession, isAdmin } from '@/lib/api';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/customers', label: 'Customers' },
  { href: '/agents', label: 'Agents' },
  { href: '/alerts', label: 'Alerts' },
  { href: '/deployments', label: 'Deployments' },
  { href: '/reports', label: 'Reports' },
];

const ADMIN_NAV_ITEMS = [
  { href: '/settings', label: 'Settings' },
  { href: '/audit', label: 'Audit Log' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState('');

  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    router.push(`/dashboard?q=${encodeURIComponent(query.trim())}`);
  }

  const items = isAdmin() ? [...NAV_ITEMS, ...ADMIN_NAV_ITEMS] : NAV_ITEMS;

  return (
    <div className="flex min-h-screen">
      <aside className="w-56 shrink-0 border-r border-console-border bg-console-panel">
        <div className="flex items-center gap-2 border-b border-console-border px-5 py-4">
          <span className="h-2 w-2 rounded-full bg-console-amber" />
          <span className="font-mono text-xs tracking-widest text-console-textDim">
            RMM CONSOLE
          </span>
        </div>
        <nav className="flex flex-col gap-1 p-3">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded px-3 py-2 text-sm transition ${
                pathname?.startsWith(item.href)
                  ? 'bg-console-amber text-console-bg font-medium'
                  : 'text-console-textDim hover:bg-console-bg hover:text-console-text'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>

      <div className="flex-1">
        <div className="flex items-center justify-between border-b border-console-border px-6 py-3">
          <form onSubmit={onSearch} className="w-80">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search devices, IPs, customers..."
              className="w-full rounded border border-console-border bg-console-bg px-3 py-1.5 text-sm text-console-text outline-none focus:border-console-amber"
            />
          </form>
          <button
            onClick={() => {
              clearSession();
              router.push('/login');
            }}
            className="text-xs text-console-textDim hover:text-console-text"
          >
            Sign out
          </button>
        </div>
        <div className="mx-auto max-w-7xl px-6 py-8">{children}</div>
      </div>
    </div>
  );
}

export function StatusDot({ status }: { status: string }) {
  const color =
    status === 'ONLINE'
      ? 'bg-console-online'
      : status === 'OFFLINE'
        ? 'bg-console-offline'
        : 'bg-console-textDim';
  return <span className={`inline-block h-2 w-2 rounded-full ${color}`} />;
}

export function SeverityBadge({ severity }: { severity: string }) {
  const styles =
    severity === 'CRITICAL'
      ? 'bg-console-offline/20 text-console-offline'
      : 'bg-console-amber/20 text-console-amber';
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${styles}`}>{severity}</span>;
}
