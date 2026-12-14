import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  SkipForward,
  RotateCcw,
  Search,
  Database,
  Trash2,
  Activity,
  QrCode,
  BarChart3,
  Eye,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  callNextDonor,
  clearAllCampRegistrations,
  loadDemoData,
  resetDemoData,
  simulateNextDonorProgress,
  subscribeOrganizerDashboard,
  transitionDonorStatus,
  type DashboardSnapshot,
} from '../services/dataService';
import {
  QUEUE_STATUSES,
  STATUS_META,
  VALID_TRANSITIONS,
  type QueueStatus,
} from '../constants/campConfig';
import { StatusBadge, DemoBadge } from '../components/StatusBadge';
import DonorDetailDrawer from '../components/DonorDetailDrawer';
import { useCamp } from '../context/CampContext';
import { useToast } from '../context/ToastContext';

function formatShortTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function OrganizerDashboardPage() {
  const { organizer, refreshSummary, logout } = useCamp();
  const { showToast } = useToast();

  const [data, setData] = useState<DashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | QueueStatus>('all');
  const [selectedDonorId, setSelectedDonorId] = useState<string | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showClearAllModal, setShowClearAllModal] = useState(false);

  // Real-time Firestore onSnapshot listener (replaces 5s polling)
  useEffect(() => {
    if (!organizer) return;
    setLoading(true);
    setDashboardError('');

    const unsubscribe = subscribeOrganizerDashboard(
      (snapshot) => {
        setData(snapshot);
        setDashboardError('');
        setLoading(false);
      },
      (err) => {
        console.error('Dashboard subscription error:', err);
        setDashboardError(
          'Your signed-in account does not have organizer permissions in Firestore rules. Sign in with the seeded organizer account or an authorized organizer email.'
        );
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [organizer]);

  const syncAll = async () => {
    await refreshSummary();
  };

  const handleCallNext = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const called = await callNextDonor();
      showToast(`Called Token ${called.token} (${called.fullName}).`, 'success');
      await syncAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not call next donor.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleTransition = async (donorId: string, targetStatus: QueueStatus) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const updated = await transitionDonorStatus(donorId, targetStatus);
      showToast(
        `Token ${updated.token} moved to ${STATUS_META[targetStatus].label}.`,
        'success'
      );
      await syncAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Status update failed.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleLoadDemo = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const res = await loadDemoData();
      if (res.alreadyLoaded) {
        showToast('Demo data is already loaded.', 'info');
      } else {
        showToast(`Loaded ${res.added} fictional demo donors.`, 'success');
      }
      await syncAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to load demo data.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmResetDemo = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const res = await resetDemoData();
      setShowResetModal(false);
      showToast(
        `Removed ${res.removed} demo record(s). Real donor records kept safe.`,
        'info'
      );
      await syncAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to reset demo data.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmClearAll = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const res = await clearAllCampRegistrations();
      setShowClearAllModal(false);
      setSelectedDonorId(null);
      showToast(
        `Cleared all camp data (${res.removedDonors} donor record(s) removed and counters reset).`,
        'info'
      );
      await syncAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to clear camp registrations.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleSimulateNext = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const updated = await simulateNextDonorProgress();
      showToast(
        `Simulated progress: ${updated.token} → ${STATUS_META[updated.status].label}.`,
        'success'
      );
      await syncAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No active or waiting donors left.',
        'info'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const filteredDonors = useMemo(() => {
    if (!data?.donors) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.donors.filter((d) => {
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.token.toLowerCase().includes(q) ||
        d.fullName.toLowerCase().includes(q) ||
        d.mobile.includes(q) ||
        d.maskedMobile.toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery, statusFilter]);

  const selectedDonor = useMemo(() => {
    if (!selectedDonorId || !data?.donors) return null;
    return data.donors.find((d) => d.id === selectedDonorId) || null;
  }, [data, selectedDonorId]);

  const donutData = useMemo(() => {
    if (!data?.summary) return [];
    return QUEUE_STATUSES.map((st) => ({
      name: STATUS_META[st].label,
      value: data.summary[st] || 0,
      color: STATUS_META[st].chartColor,
    })).filter((item) => item.value > 0);
  }, [data]);

  if (dashboardError) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14">
        <div className="bg-white rounded-2xl border border-red-200 p-6 text-center space-y-4 shadow-xs">
          <AlertTriangle className="w-10 h-10 text-[#D62839] mx-auto" />
          <h1 className="text-lg font-bold text-[#14243A]">
            Organizer Access Denied
          </h1>
          <p className="text-sm text-slate-600">{dashboardError}</p>
          <button
            type="button"
            onClick={() => void logout()}
            className="px-5 py-2.5 rounded-xl bg-[#14243A] text-white text-sm font-semibold hover:bg-[#1e3454]"
          >
            Sign Out &amp; Switch Account
          </button>
        </div>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="h-10 w-64 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="h-20 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  const { summary, currentlyCalled, activities, hourlyData, hasDemoData } = data;

  const summaryCards = [
    { label: 'Total', value: summary.total, tone: 'bg-white border-slate-200 text-[#14243A]' },
    { label: 'Waiting', value: summary.waiting, tone: 'bg-amber-50 border-amber-200 text-amber-800' },
    { label: 'Called', value: summary.called, tone: 'bg-red-50 border-red-200 text-[#D62839]' },
    { label: 'Screening', value: summary.screening, tone: 'bg-blue-50 border-blue-200 text-blue-800' },
    { label: 'Donation', value: summary.donation, tone: 'bg-purple-50 border-purple-200 text-purple-800' },
    { label: 'Completed', value: summary.completed, tone: 'bg-teal-50 border-teal-200 text-[#2A9D8F]' },
    { label: 'Skipped', value: summary.skipped, tone: 'bg-slate-100 border-slate-200 text-slate-700' },
    {
      label: 'Avg Process',
      value: `${summary.avgProcessingMinutes}m`,
      tone: 'bg-white border-slate-200 text-[#14243A]',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#14243A]">
            Organizer Queue Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Live queue monitoring, desk check-in controls, and exhibition demo tools (auto-refresh 5s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/organizer/scan"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#14243A] text-white text-xs font-semibold hover:bg-[#1e3454] whitespace-nowrap"
          >
            <QrCode className="w-4 h-4 text-[#2A9D8F]" />
            QR Check-in
          </Link>
          <Link
            to="/organizer/insights"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-[#14243A] text-xs font-semibold hover:bg-slate-50 whitespace-nowrap"
          >
            <BarChart3 className="w-4 h-4 text-[#D62839]" />
            Camp Insights
          </Link>
          <button
            type="button"
            onClick={syncAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-[#14243A] text-xs font-semibold hover:bg-slate-50 whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 tabular-nums">
        {summaryCards.map((c) => (
          <div
            key={c.label}
            className={`rounded-xl p-3.5 border shadow-xs ${c.tone}`}
          >
            <p className="text-xs font-semibold opacity-80">{c.label}</p>
            <p className="text-2xl font-extrabold mt-1">{c.value}</p>
          </div>
        ))}
      </div>

      {/* Desk Call Control + Demo Controls */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#14243A]">
                Desk Call Control
              </h2>
              <p className="text-xs text-slate-500">
                Only one donor can be called at a time.
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction || Boolean(currentlyCalled) || summary.waiting === 0}
              onClick={handleCallNext}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#D62839] hover:bg-[#b91e2d] text-white font-bold text-sm shadow-xs disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Call Next Donor
            </button>
          </div>

          {currentlyCalled ? (
            <div className="p-4 rounded-xl bg-red-50/70 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-[#D62839]">
                  Currently Called
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xl font-extrabold font-mono text-[#14243A]">
                    {currentlyCalled.token}
                  </span>
                  <span className="text-sm font-semibold text-slate-800">
                    · {currentlyCalled.fullName}
                  </span>
                  {currentlyCalled.isDemo && <DemoBadge />}
                </div>
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  Queue #{currentlyCalled.queueNumber} · {currentlyCalled.maskedMobile}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleTransition(currentlyCalled.id, 'screening')}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                >
                  Start Screening
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleTransition(currentlyCalled.id, 'skipped')}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-600 hover:bg-slate-700 text-white text-xs font-semibold transition-colors"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Skip
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleTransition(currentlyCalled.id, 'waiting')}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Send Back
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#F5F7FA] border border-dashed border-slate-300 text-sm text-slate-600">
              No donor is currently called.{' '}
              {summary.waiting > 0
                ? `${summary.waiting} donor(s) waiting—click "Call Next Donor" when ready.`
                : 'Waiting queue is currently empty.'}
            </div>
          )}
        </div>

        {/* Demo Controls */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#14243A]">
                Demo Controls
              </h2>
              <p className="text-xs text-slate-500">
                Populate 25 fictional DEMO donors or advance live progress.
              </p>
            </div>
            {hasDemoData && <DemoBadge />}
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busyAction}
              onClick={handleLoadDemo}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#14243A] hover:bg-[#1e3454] text-white text-xs font-semibold disabled:opacity-50 transition-colors"
            >
              <Database className="w-4 h-4 text-[#2A9D8F]" />
              Load Demo Data
            </button>

            <button
              type="button"
              disabled={busyAction || !hasDemoData}
              onClick={() => setShowResetModal(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#D62839] text-xs font-semibold disabled:opacity-40 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Reset Demo Data
            </button>

            <button
              type="button"
              disabled={busyAction || summary.total === 0}
              onClick={handleSimulateNext}
              className="sm:col-span-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2A9D8F] hover:bg-[#238579] text-white text-xs font-semibold disabled:opacity-40 transition-colors"
            >
              <Activity className="w-4 h-4" />
              Simulate Next Donor Progress
            </button>

            <button
              type="button"
              disabled={
                busyAction || (summary.total === 0 && activities.length === 0)
              }
              onClick={() => setShowClearAllModal(true)}
              className="sm:col-span-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#D62839]/40 bg-white hover:bg-red-50 text-[#D62839] text-xs font-semibold disabled:opacity-40 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Clear ALL registrations (test reset)
            </button>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-base font-bold text-[#14243A] mb-3">
            Status Distribution
          </h2>
          {donutData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              No donors yet. Load Demo Data or register a donor.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                  >
                    {donutData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-base font-bold text-[#14243A] mb-3">
            Hourly Registrations vs Completed
          </h2>
          {summary.total === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              Hourly chart appears once donors register.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="hour" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="registered"
                    name="Registered"
                    fill="#14243A"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="completed"
                    name="Completed"
                    fill="#2A9D8F"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Live Queue Table + Activity Feed */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#14243A] tabular-nums">
              Live Queue ({filteredDonors.length})
            </h2>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search token, name, mobile..."
                  aria-label="Search queue"
                  className="pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#14243A] w-full sm:w-52"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | QueueStatus)
                }
                aria-label="Filter by status"
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-medium text-[#14243A] bg-white focus:outline-none focus:ring-2 focus:ring-[#14243A]"
              >
                <option value="all">All Statuses</option>
                {QUEUE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F7FA] text-xs font-bold text-slate-500 border-b border-slate-200">
                  <th className="py-3 px-4">Queue #</th>
                  <th className="py-3 px-4">Token</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Mobile</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs tabular-nums">
                {filteredDonors.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No matching donor records found.
                    </td>
                  </tr>
                ) : (
                  filteredDonors.map((d) => {
                    const allowed = VALID_TRANSITIONS[d.status] || [];
                    return (
                      <tr key={d.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-bold text-[#14243A]">
                          #{d.queueNumber}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-[#D62839]">
                          {d.token}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 font-semibold text-[#14243A]">
                            <span>{d.fullName}</span>
                            {d.isDemo && <DemoBadge />}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {d.maskedMobile}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={d.status} />
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {formatShortTime(d.updatedAt || d.registeredAt)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {allowed.includes('called') && (
                              <button
                                type="button"
                                disabled={busyAction || Boolean(currentlyCalled)}
                                onClick={() => handleTransition(d.id, 'called')}
                                className="px-2 py-1 rounded-md bg-[#D62839] text-white font-semibold disabled:opacity-35"
                              >
                                Call
                              </button>
                            )}
                            {allowed.includes('screening') && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => handleTransition(d.id, 'screening')}
                                className="px-2 py-1 rounded-md bg-blue-600 text-white font-semibold"
                              >
                                Screen
                              </button>
                            )}
                            {allowed.includes('donation') && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => handleTransition(d.id, 'donation')}
                                className="px-2 py-1 rounded-md bg-purple-600 text-white font-semibold"
                              >
                                Donate
                              </button>
                            )}
                            {allowed.includes('completed') && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => handleTransition(d.id, 'completed')}
                                className="px-2 py-1 rounded-md bg-[#2A9D8F] text-white font-semibold"
                              >
                                Complete
                              </button>
                            )}
                            {allowed.includes('waiting') && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => handleTransition(d.id, 'waiting')}
                                className="px-2 py-1 rounded-md bg-amber-500 text-white font-semibold"
                              >
                                {d.status === 'skipped' ? 'Re-queue' : 'Send Back'}
                              </button>
                            )}
                            {allowed.includes('skipped') && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => handleTransition(d.id, 'skipped')}
                                className="px-2 py-1 rounded-md bg-slate-500 text-white font-semibold"
                              >
                                Skip
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedDonorId(d.id)}
                              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100"
                              title="View Donor Details"
                              aria-label={`View details for ${d.token}`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col max-h-[560px]">
          <h2 className="text-base font-bold text-[#14243A] mb-3 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#2A9D8F]" />
            Recent Activity
          </h2>

          {activities.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
              Queue activity will appear here.
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto pr-1">
              {activities.map((act) => (
                <div
                  key={act.id}
                  className="p-3 rounded-xl bg-[#F5F7FA] border border-slate-200 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#14243A]">
                      {act.token}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {formatShortTime(act.timestamp)}
                    </span>
                  </div>
                  <p className="text-slate-700">{act.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Donor Detail Drawer */}
      <DonorDetailDrawer
        donor={selectedDonor}
        onClose={() => setSelectedDonorId(null)}
        onTransition={handleTransition}
        hasCalledDonor={Boolean(currentlyCalled)}
        isBusy={busyAction}
      />

      {/* Confirm Reset Demo Data Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center gap-3 text-[#D62839]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-lg font-bold text-[#14243A]">
                Reset Demo Data?
              </h3>
            </div>
            <p className="text-sm text-slate-600">
              This will delete only records marked as <strong>DEMO</strong>. Any real
              registrations created manually remain intact.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleConfirmResetDemo}
                className="px-4 py-2 rounded-xl bg-[#D62839] hover:bg-[#b91e2d] text-white text-sm font-semibold"
              >
                Delete Demo Records
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Clear ALL Registrations Modal */}
      {showClearAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center gap-3 text-[#D62839]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-lg font-bold text-[#14243A]">
                Clear ALL Registrations?
              </h3>
            </div>
            <p className="text-sm text-slate-600">
              This test reset permanently deletes <strong>every</strong> donor
              registration (real and DEMO), public token, mobile lock, and activity
              log for this camp, and resets all counters, queue numbers, and the
              currently-called token to zero.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setShowClearAllModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleConfirmClearAll}
                className="px-4 py-2 rounded-xl bg-[#D62839] hover:bg-[#b91e2d] text-white text-sm font-semibold disabled:opacity-50"
              >
                {busyAction ? 'Clearing...' : 'Clear All Registrations'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
