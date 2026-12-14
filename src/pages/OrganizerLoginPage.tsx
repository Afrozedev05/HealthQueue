import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, LogIn, AlertCircle, KeyRound } from 'lucide-react';
import { useCamp } from '../context/CampContext';
import { useToast } from '../context/ToastContext';
import { ORGANIZER_DEMO_CREDENTIALS } from '../constants/campConfig';

export default function OrganizerLoginPage() {
  const { organizer, login, loginWithGoogle } = useCamp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (organizer) {
    return <Navigate to="/organizer" replace />;
  }

  const from =
    (location.state as { from?: string } | null)?.from || '/organizer';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      showToast('Signed in to HealthQueue Organizer Portal.', 'success');
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await loginWithGoogle();
      showToast('Signed in with Google.', 'success');
      navigate(from, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoCredentials = () => {
    setEmail(ORGANIZER_DEMO_CREDENTIALS.email);
    setPassword(ORGANIZER_DEMO_CREDENTIALS.password);
    setError('');
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="bg-[#14243A] text-white p-6 text-center">
          <div className="w-11 h-11 rounded-xl bg-[#2A9D8F]/20 text-[#2A9D8F] flex items-center justify-center mx-auto mb-3">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold">Organizer Portal Login</h1>
          <p className="text-xs text-slate-300 mt-1">
            Queue operations &amp; QR check-in access
          </p>
        </div>

        <div className="p-6 space-y-5">
          {/* Demo Credentials Box */}
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                Demo Credentials
              </span>
              <button
                type="button"
                onClick={fillDemoCredentials}
                className="text-xs font-semibold text-[#D62839] hover:underline"
              >
                Fill Credentials
              </button>
            </div>
            <div className="text-xs text-amber-950 font-mono space-y-0.5">
              <p>Email: {ORGANIZER_DEMO_CREDENTIALS.email}</p>
              <p>Password: {ORGANIZER_DEMO_CREDENTIALS.password}</p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-[#D62839] font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="org-email"
                className="block text-sm font-semibold text-[#14243A] mb-1"
              >
                Organizer Email
              </label>
              <input
                id="org-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="organizer@healthqueue.demo"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14243A]"
              />
            </div>

            <div>
              <label
                htmlFor="org-password"
                className="block text-sm font-semibold text-[#14243A] mb-1"
              >
                Password
              </label>
              <input
                id="org-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14243A]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#D62839] hover:bg-[#b91e2d] text-white font-bold text-sm shadow-xs disabled:opacity-50 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>

          <div className="relative flex py-1 items-center">
            <div className="grow border-t border-slate-200" />
            <span className="shrink mx-3 text-[11px] font-semibold text-slate-400">
              OR
            </span>
            <div className="grow border-t border-slate-200" />
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleSignIn}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#14243A] font-semibold text-sm disabled:opacity-50 transition-colors"
          >
            Sign in with Google (Authorized Organizer)
          </button>
        </div>
      </div>
    </div>
  );
}
