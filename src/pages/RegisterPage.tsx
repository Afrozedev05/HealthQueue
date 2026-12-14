import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UserPlus,
  AlertCircle,
  CheckCircle2,
  QrCode,
  ArrowRight,
} from 'lucide-react';
import { registerDonor, type DonorRecord } from '../services/dataService';
import { useCamp } from '../context/CampContext';
import { useToast } from '../context/ToastContext';
import { CAMP_INFO } from '../constants/campConfig';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { refreshSummary } = useCamp();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [isAdult, setIsAdult] = useState(false);
  const [hasConsent, setHasConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [duplicateDonor, setDuplicateDonor] = useState<Pick<
    DonorRecord,
    'token' | 'queueNumber'
  > | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setError('');
    setDuplicateDonor(null);

    if (fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(mobile.trim())) {
      setError('Mobile number must be 10 digits starting with 6, 7, 8, or 9.');
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address or leave it blank.');
      return;
    }
    if (!isAdult) {
      setError('You must confirm that you are 18 years or older.');
      return;
    }
    if (!hasConsent) {
      setError('Please accept the operational queue consent checkbox.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await registerDonor({
        fullName,
        mobile,
        email,
        isAdult,
        hasConsent,
      });

      await refreshSummary();

      if (result.duplicate) {
        setDuplicateDonor(result.donor);
        showToast(
          `Mobile already registered. Showing your existing token ${result.donor.token}.`,
          'info'
        );
      } else {
        showToast(`Registered! Token ${result.donor.token} generated.`, 'success');
        navigate(`/token/${result.donor.token}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-10">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="bg-[#14243A] text-white p-6">
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-5 h-5 text-[#D62839]" />
            <h1 className="text-xl sm:text-2xl font-bold">Camp Registration</h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            {CAMP_INFO.name} · {CAMP_INFO.scheduleText}
          </p>
        </div>

        <div className="p-6 space-y-5">
          {/* Duplicate Mobile Notice */}
          {duplicateDonor && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-bold text-amber-900 text-sm">
                    Mobile Number Already Registered
                  </h2>
                  <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                    This mobile number is already registered for this camp with token{' '}
                    <span className="font-mono font-bold">{duplicateDonor.token}</span>{' '}
                    (Queue #{duplicateDonor.queueNumber}).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`/token/${duplicateDonor.token}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14243A] text-white text-xs font-semibold hover:bg-[#1e3454]"
                >
                  <QrCode className="w-4 h-4" />
                  Open Token Card
                </Link>
                <Link
                  to={`/track?token=${duplicateDonor.token}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-100"
                >
                  Track Status
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-[#D62839]">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="reg-fullname"
                className="block text-sm font-semibold text-[#14243A] mb-1"
              >
                Full Name <span className="text-[#D62839]">*</span>
              </label>
              <input
                id="reg-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Rahul Kulkarni"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14243A]"
              />
            </div>

            <div>
              <label
                htmlFor="reg-mobile"
                className="block text-sm font-semibold text-[#14243A] mb-1"
              >
                Mobile Number (10 digits, starting 6–9){' '}
                <span className="text-[#D62839]">*</span>
              </label>
              <input
                id="reg-mobile"
                type="tel"
                required
                maxLength={10}
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g., 9876543210"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#14243A]"
              />
              <p className="text-xs text-slate-500 mt-1">
                Used only to prevent duplicate registrations for this camp (masked in organizer tables).
              </p>
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-sm font-semibold text-[#14243A] mb-1"
              >
                Email Address <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="reg-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g., rahul@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14243A]"
              />
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-200">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAdult}
                  onChange={(e) => setIsAdult(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#D62839] rounded"
                />
                <span className="text-sm text-slate-700">
                  I am <strong>18+</strong> years of age.{' '}
                  <span className="text-[#D62839]">*</span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasConsent}
                  onChange={(e) => setHasConsent(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#D62839] rounded"
                />
                <span className="text-sm text-slate-700">
                  I consent to queue registration for {CAMP_INFO.venue} and understand
                  that medical screening and eligibility are decided only by qualified
                  healthcare professionals. <span className="text-[#D62839]">*</span>
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-6 rounded-xl bg-[#D62839] hover:bg-[#b91e2d] text-white font-bold text-sm shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? 'Generating Token...' : 'Register & Get Token'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
