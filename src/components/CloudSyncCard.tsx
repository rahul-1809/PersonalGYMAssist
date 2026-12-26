import { useEffect, useState } from 'react';
import { Cloud, Github, LogOut, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { syncWithCloud } from '../lib/cloudSync';

interface CloudSyncCardProps {
  onDataChanged: () => Promise<void>;
}

export function CloudSyncCard({ onDataChanged }: CloudSyncCardProps) {
  const [userLabel, setUserLabel] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [showEmailForm, setShowEmailForm] = useState<boolean>(false);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [status, setStatus] = useState<string>('');

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      const u = data.user;
      setUserLabel(u?.email ?? (u?.user_metadata?.user_name as string | undefined) ?? null);
      setUserId(u?.id ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      setUserLabel(u?.email ?? (u?.user_metadata?.user_name as string | undefined) ?? null);
      setUserId(u?.id ?? null);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  if (!supabase) {
    return null;
  }

  async function runSync(id: string) {
    if (!supabase) return;
    setBusy(true);
    setStatus('Syncing with Supabase...');
    try {
      await syncWithCloud(supabase, id);
      await onDataChanged();
      setStatus(`Synced at ${new Date().toLocaleTimeString()}.`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGitHubSignIn() {
    if (!supabase) return;
    setBusy(true);
    setStatus('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      setBusy(false);
      setStatus(error.message);
    }
  }

  async function handleEmailSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setStatus('');
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (error) {
      setStatus(error.message);
      return;
    }
    if (data.user) {
      await runSync(data.user.id);
    }
  }

  async function handleSignUp() {
    if (!supabase) return;
    if (!email.trim() || password.length < 6) {
      setStatus('Enter your email and a password (6+ chars).');
      return;
    }
    setBusy(true);
    setStatus('');
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (error) {
      setStatus(error.message);
      return;
    }
    if (data.session?.user) {
      await runSync(data.session.user.id);
    } else {
      setStatus('Account created! Check your email to confirm, then sign in.');
    }
  }

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setStatus('Signed out. Local data remains on this device.');
  }

  return (
    <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Cloud className="h-4 w-4 text-sky-400" />
          <h2 className="font-heading text-base font-bold uppercase tracking-wide text-stone-300">
            Cloud Sync
          </h2>
        </div>
        {userId && (
          <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
            Auto-sync on
          </span>
        )}
      </div>

      {userLabel && userId ? (
        <div className="space-y-3">
          <p className="text-xs text-stone-300">
            Signed in as <span className="font-semibold text-stone-100">{userLabel}</span>. Changes sync automatically in the background.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => runSync(userId)}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-400 px-3 text-xs font-bold text-stone-950 hover:bg-sky-300 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
              Sync now
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-stone-700 bg-stone-950 px-3 text-xs font-semibold text-stone-200 hover:bg-stone-800"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5 text-xs">
          <p className="text-stone-400">
            Sign in once to auto-sync your data across phone and laptop. API keys always stay local.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={handleGitHubSignIn}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-stone-100 px-4 text-sm font-bold text-stone-950 transition hover:bg-white disabled:opacity-60"
          >
            <Github className="h-4 w-4" />
            Continue with GitHub
          </button>

          <button
            type="button"
            onClick={() => setShowEmailForm((v) => !v)}
            className="w-full py-1 text-center text-[11px] font-medium text-stone-400 hover:text-stone-200"
          >
            {showEmailForm ? 'Hide email login' : 'Or use email & password'}
          </button>

          {showEmailForm && (
            <form onSubmit={handleEmailSignIn} className="space-y-2 pt-1">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (6+ chars)"
                className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] flex-1 rounded-lg bg-sky-400 px-3 text-xs font-bold text-stone-950 hover:bg-sky-300 disabled:opacity-60"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSignUp}
                  className="min-h-[44px] flex-1 rounded-lg border border-stone-700 bg-stone-950 px-3 text-xs font-semibold text-stone-100 hover:bg-stone-800 disabled:opacity-60"
                >
                  Create account
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {status && <p className="text-xs text-sky-300">{status}</p>}
    </section>
  );
}
