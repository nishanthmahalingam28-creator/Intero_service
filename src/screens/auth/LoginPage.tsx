import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield, Moon, Sun, AlertCircle, ArrowRight, UserCog, Wrench, User, KeyRound } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { toast } from '@/components/ui/Feedback';
import { homePathForRole } from '@/contexts/AuthContext';
import { resetPassword } from '@/services/authService';
import logo from '@/assets/intero-logo.png';

type Tab = 'staff' | 'customer';

export default function LoginPage() {
  const { profile, signIn, loading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [tab, setTab] = useState<Tab>('staff');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotSending, setForgotSending] = useState(false);

  useEffect(() => {
    if (!loading && profile) {
      navigate(homePathForRole(profile.role), { replace: true });
    }
  }, [profile, loading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const p = await signIn(username.trim(), password);
      toast(`Welcome back, ${p.name.split(' ')[0]}!`, 'success');
      navigate(homePathForRole(p.role), { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (which: 'super' | 'admin' | 'engineer' | 'customer') => {
    const map = {
      super: { username: 'superadmin', password: 'Admin@123' },
      admin: { username: 'admin', password: 'Admin@123' },
      engineer: { username: 'engineer', password: 'Engineer@123' },
      customer: { username: 'acme', password: 'Customer@123' },
    };
    setUsername(map[which].username);
    setPassword(map[which].password);
    setTab(which === 'customer' ? 'customer' : 'staff');
    setError(null);
  };

  const seedDemo = async () => {
    setSeeding(true);
    setError(null);
    try {
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/seed-demo`;
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
        },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Seed failed (${res.status})`);
      fillDemo('super');
      setTab('staff');
      toast('Demo accounts ready. Use the prefilled credentials.', 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSeeding(false);
    }
  };

  const handleForgot = async () => {
    if (!forgotUsername.trim()) return;
    setForgotSending(true);
    try {
      await resetPassword(forgotUsername.trim());
      toast('Password reset link sent to your email.', 'success');
      setForgotOpen(false);
      setForgotUsername('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setForgotSending(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 h-96 w-96 rounded-full bg-teal-500/10 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl" />
      </div>

      <button onClick={toggleTheme} className="absolute right-4 top-4 z-10 rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Toggle theme">
        {theme === 'light' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
      </button>

      <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex flex-col items-center text-center">
            <div className="mb-4 flex justify-center">
              <img
                src={logo}
                alt="Intero Pactec Logo"
                className="h-20 w-auto object-contain"
              />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Intero Pactec Pvt. Ltd</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Service Management System</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
            {/* Tabs */}
            <div className="mb-5 flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                onClick={() => setTab('staff')}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors ${tab === 'staff' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}
              >
                <UserCog className="h-4 w-4" /> Staff
              </button>
              <button
                onClick={() => setTab('customer')}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors ${tab === 'customer' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}
              >
                <User className="h-4 w-4" /> Customer
              </button>
            </div>

            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{tab === 'staff' ? 'Staff sign in' : 'Customer sign in'}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{tab === 'staff' ? 'Enter your staff credentials.' : 'Access your products and service tickets.'}</p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <Field label="Username" required>
                <Input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. admin, engineer, acme" autoComplete="username" required />
              </Field>
              <Field label="Password" required>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" required />
              </Field>

              {error && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center justify-between">
                {/* <button type="button" onClick={() => { setForgotOpen(true); setError(null); }} className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-teal-600 dark:text-slate-400">
                  <KeyRound className="h-3.5 w-3.5" /> Forgot password?
                </button> */}
                {tab === 'customer' && (
                  <Link to="/register" className="text-xs font-medium text-teal-600 hover:text-teal-700 dark:text-teal-400">Create account</Link>
                )}
              </div>

              <Button type="submit" size="lg" fullWidth loading={submitting} rightIcon={<ArrowRight className="h-4 w-4" />}>Sign in</Button>
            </form>

            {/* <div className="mt-6 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Demo accounts</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => fillDemo('super')} leftIcon={<Shield className="h-3.5 w-3.5" />}>Super Admin</Button>
                <Button variant="outline" size="sm" onClick={() => fillDemo('admin')} leftIcon={<UserCog className="h-3.5 w-3.5" />}>Admin</Button>
                <Button variant="outline" size="sm" onClick={() => fillDemo('engineer')} leftIcon={<Wrench className="h-3.5 w-3.5" />}>Engineer</Button>
                <Button variant="outline" size="sm" onClick={() => fillDemo('customer')} leftIcon={<User className="h-3.5 w-3.5" />}>Customer</Button>
              </div>
              <Button variant="ghost" size="sm" onClick={seedDemo} loading={seeding} className="mt-2">Seed demo data</Button>
            </div> */}
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">Intero Service Management</p>
        </div>
      </div>

      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setForgotOpen(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Reset password</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Enter your username and we'll send you a reset link.</p>
            <div className="mt-4 space-y-4">
              <Field label="Username" required>
                <Input type="text" value={forgotUsername} onChange={(e) => setForgotUsername(e.target.value)} placeholder="your username" />
              </Field>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setForgotOpen(false)}>Cancel</Button>
                <Button onClick={handleForgot} loading={forgotSending}>Send reset link</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
