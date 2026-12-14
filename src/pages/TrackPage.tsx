import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  MapPin,
  QrCode,
} from 'lucide-react';
import {
  getDonorTrackingView,
  getLastToken,
  normalizeTokenInput,
  saveLastToken,
  subscribeDonorTrackingView,
  type DonorTrackingView,
} from '../services/dataService';
import { STATUS_META, STEPPER_STAGES } from '../constants/campConfig';
import { StatusBadge } from '../components/StatusBadge';

export default function TrackPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || getLastToken() || '';

  const [query, setQuery] = useState(initialToken);
  const [activeToken, setActiveToken] = useState(
    normalizeTokenInput(initialToken)
  );
  const [tracking, setTracking] = useState<DonorTrackingView | null>(null);
  const [loading, setLoading] = useState(Boolean(initialToken));
  const [notFound, setNotFound] = useState(false);

  const fetchStatus = useCallback(async (tokenToLoad: string) => {
    const normalized = normalizeTokenInput(tokenToLoad);
    if (!normalized) {
      setTracking(null);
      setNotFound(false);
      setLoading(false);
      return;
    }

    try {
      const result = await getDonorTrackingView(normalized);
      if (!result) {
        setTracking(null);
        setNotFound(true);
      } else {
        setTracking(result);
        setNotFound(false);
        saveLastToken(result.token);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Real-time single-document listener (public_tokens/{token} + camps/hq-camp-2026)
  useEffect(() => {
    if (!activeToken) {
      setTracking(null);
      setNotFound(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = subscribeDonorTrackingView(
      activeToken,
      (result) => {
        if (!result) {
          setTracking(null);
          setNotFound(true);
        } else {
          setTracking(result);
          setNotFound(false);
          saveLastToken(result.token);
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [activeToken]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeTokenInput(query);
    if (!normalized) return;
    setQuery(normalized);
    setActiveToken(normalized);
    setSearchParams({ token: normalized });
  };

  const currentStageIdx = tracking
    ? STEPPER_STAGES.indexOf(tracking.status)
    : -1;

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      {/* Lookup Form */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14243A]">
            Track Your Queue Token
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Enter your token (for example,{' '}
            <span className="font-mono font-semibold">HQ-A7K2</span>) to check live
            status. Auto-refreshes every 5 seconds.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value.toUpperCase())}
            placeholder="Enter token (e.g., HQ-A7K2)"
            aria-label="Queue token"
            className="flex-1 px-4 py-3 rounded-xl border border-slate-300 font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-[#14243A]"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#D62839] hover:bg-[#b91e2d] text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-4 h-4" />
            Track Status
          </button>
        </form>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="bg-white rounded-2xl p-8 border border-slate-200 space-y-4 animate-pulse">
          <div className="h-8 w-40 bg-slate-200 rounded" />
          <div className="h-24 bg-slate-100 rounded-xl" />
        </div>
      )}

      {/* Token Not Found State */}
      {!loading && notFound && (
        <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-3 shadow-xs">
          <AlertCircle className="w-11 h-11 text-[#D62839] mx-auto" />
          <h2 className="text-lg font-bold text-[#14243A]">Token Not Found</h2>
          <p className="text-sm text-slate-600">
            No record matched{' '}
            <span className="font-mono font-semibold">{activeToken}</span> for this
            camp. Please check the token code or register if you haven&apos;t yet.
          </p>
          <div className="pt-2">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14243A] text-white text-sm font-semibold"
            >
              Register Now
            </Link>
          </div>
        </div>
      )}

      {/* Privacy-Strict Tracking View (shows ONLY this token's status) */}
      {!loading && tracking && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="bg-[#14243A] text-white p-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-3">
                <span className="text-2xl sm:text-3xl font-extrabold font-mono tracking-wider">
                  {tracking.token}
                </span>
                <StatusBadge status={tracking.status} size="lg" />
              </div>
              <p className="text-xs text-slate-300 mt-1.5 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#2A9D8F]" />
                {tracking.campName} · {tracking.campVenue}
              </p>
            </div>
            <button
              type="button"
              onClick={() => fetchStatus(tracking.token)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>

          <div className="p-6 space-y-6">
            {/* Queue Position & Estimated Wait */}
            <div className="grid sm:grid-cols-2 gap-4 tabular-nums">
              <div className="p-4 rounded-xl bg-[#F5F7FA] border border-slate-200">
                <p className="text-xs font-semibold text-slate-500">
                  Queue Position
                </p>
                <p className="text-2xl font-extrabold text-[#14243A] mt-1">
                  {tracking.status === 'waiting'
                    ? `#${tracking.queuePosition}`
                    : tracking.status === 'called'
                    ? 'Called Now'
                    : STATUS_META[tracking.status].label}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Assigned Queue #{tracking.queueNumber}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#F5F7FA] border border-slate-200">
                <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#D62839]" />
                  Estimated Wait
                </p>
                <p className="text-2xl font-extrabold text-[#14243A] mt-1">
                  {tracking.status === 'waiting'
                    ? tracking.estimatedWaitLabel
                    : tracking.status === 'called'
                    ? 'Proceed to desk'
                    : tracking.status === 'completed'
                    ? 'Completed'
                    : 'In Progress'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Approximate estimate; may change.
                </p>
              </div>
            </div>

            {/* Friendly Message */}
            <div
              className={`p-4 rounded-xl border text-sm font-medium ${
                tracking.status === 'called'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : tracking.status === 'completed'
                  ? 'bg-teal-50 border-teal-200 text-teal-900'
                  : 'bg-slate-50 border-slate-200 text-[#14243A]'
              }`}
            >
              {STATUS_META[tracking.status].friendlyMessage}
            </div>

            {/* 5-Stage Progress Stepper */}
            <div>
              <h2 className="text-xs font-bold text-slate-500 mb-4">
                Status Progress
              </h2>

              {tracking.status === 'skipped' ? (
                <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 text-sm text-slate-700">
                  Your token is currently marked <strong>Skipped</strong>. Please visit
                  the organizer check-in desk to re-join the back of the queue.
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-2">
                  {STEPPER_STAGES.map((stage, idx) => {
                    const reached = currentStageIdx >= idx;
                    const isCurrent = currentStageIdx === idx;
                    return (
                      <div key={stage} className="text-center space-y-2">
                        <div
                          className={`w-full h-1.5 rounded-full ${
                            reached ? 'bg-[#2A9D8F]' : 'bg-slate-200'
                          }`}
                        />
                        <div
                          className={`mx-auto w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border tabular-nums ${
                            isCurrent
                              ? 'bg-[#D62839] text-white border-[#D62839] ring-4 ring-red-100'
                              : reached
                              ? 'bg-[#2A9D8F] text-white border-[#2A9D8F]'
                              : 'bg-white text-slate-400 border-slate-300'
                          }`}
                        >
                          {reached && !isCurrent ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            idx + 1
                          )}
                        </div>
                        <p
                          className={`text-[11px] sm:text-xs font-semibold ${
                            isCurrent
                              ? 'text-[#D62839]'
                              : reached
                              ? 'text-[#14243A]'
                              : 'text-slate-400'
                          }`}
                        >
                          {STATUS_META[stage].label}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <Link
                to={`/token/${tracking.token}`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14243A] hover:text-[#D62839]"
              >
                <QrCode className="w-4 h-4" />
                Open Token QR Card
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
