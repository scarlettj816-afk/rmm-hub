'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, setSession } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { accessToken, user } = await api.login(email, password);
      setSession(accessToken, user);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message ?? 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-console-amber" />
          <span className="font-mono text-sm tracking-widest text-console-textDim">
            RMM CONSOLE
          </span>
        </div>

        <form
          onSubmit={onSubmit}
          className="rounded-lg border border-console-border bg-console-panel p-6"
        >
          <h1 className="mb-6 text-lg font-semibold text-console-text">
            Sign in
          </h1>

          <label className="mb-1 block text-xs font-medium text-console-textDim">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mb-4 w-full rounded border border-console-border bg-console-bg px-3 py-2 text-sm text-console-text outline-none focus:border-console-amber"
          />

          <label className="mb-1 block text-xs font-medium text-console-textDim">
            Password
          </label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mb-4 w-full rounded border border-console-border bg-console-bg px-3 py-2 text-sm text-console-text outline-none focus:border-console-amber"
          />

          {error && (
            <p className="mb-4 text-sm text-console-offline">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded bg-console-amber py-2 text-sm font-semibold text-console-bg transition hover:brightness-110 disabled:opacity-50"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
