import { Link } from 'react-router-dom';
import {
  MapPin,
  Calendar,
  Clock,
  Mail,
  Users,
  UserPlus,
  Search,
  RefreshCw,
  Info,
} from 'lucide-react';
import { useCamp } from '../context/CampContext';
import { CAMP_INFO } from '../constants/campConfig';

export default function CampInfoPage() {
  const { campSummary, loadingSummary, refreshSummary } = useCamp();
  const counts = campSummary?.counts ?? {
    total: 0,
    waiting: 0,
    called: 0,
    screening: 0,
    donation: 0,
    completed: 0,
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="bg-[#14243A] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#2A9D8F]">
              Scheduled Blood Donation Camp
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold mt-1">
              {CAMP_INFO.name}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => refreshSummary()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold self-start sm:self-auto transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh Counts
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {/* Venue & Timings */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-[#F5F7FA] border border-slate-200 flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[#D62839] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-slate-500">Venue</p>
                <p className="font-bold text-[#14243A] mt-0.5">{CAMP_INFO.venue}</p>
                <p className="text-sm text-slate-600">{CAMP_INFO.city}</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F5F7FA] border border-slate-200 flex items-start gap-3">
              <Calendar className="w-5 h-5 text-[#14243A] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-slate-500">Date &amp; Hours</p>
                <p className="font-bold text-[#14243A] mt-0.5">{CAMP_INFO.dateLabel}</p>
                <p className="text-sm text-slate-600">{CAMP_INFO.timeLabel}</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F5F7FA] border border-slate-200 flex items-start gap-3">
              <Mail className="w-5 h-5 text-[#2A9D8F] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-slate-500">Organizer Desk</p>
                <p className="font-semibold text-[#14243A] mt-0.5">{CAMP_INFO.contactEmail}</p>
                <p className="text-xs text-slate-500 mt-0.5">{CAMP_INFO.helpDeskNote}</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F5F7FA] border border-slate-200 flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  Average Turnaround Pace
                </p>
                <p className="font-bold text-[#14243A] mt-0.5 tabular-nums">
                  ~{campSummary?.avgProcessingMinutes ?? 8} minutes per donor
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Approximate estimate; may change.
                </p>
              </div>
            </div>
          </div>

          {/* Live Camp Counts */}
          <div>
            <h2 className="text-sm font-bold text-[#14243A] mb-3 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#2A9D8F]" />
              Live Queue Counts (auto-refreshes every 5s)
            </h2>
            {loadingSummary ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-20 rounded-xl bg-slate-100 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                <div className="p-4 rounded-xl bg-[#F5F7FA] border border-slate-200 text-center">
                  <p className="text-xs text-slate-500 font-medium">Registered</p>
                  <p className="text-2xl font-bold text-[#14243A] mt-1">
                    {counts.total}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-center">
                  <p className="text-xs text-amber-800 font-medium">Waiting</p>
                  <p className="text-2xl font-bold text-amber-700 mt-1">
                    {counts.waiting}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-center">
                  <p className="text-xs text-blue-800 font-medium">Active Now</p>
                  <p className="text-2xl font-bold text-blue-700 mt-1">
                    {counts.called + counts.screening + counts.donation}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-center">
                  <p className="text-xs text-teal-800 font-medium">Completed</p>
                  <p className="text-2xl font-bold text-[#2A9D8F] mt-1">
                    {counts.completed}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3 text-sm text-slate-700">
            <Info className="w-5 h-5 text-[#14243A] shrink-0 mt-0.5" />
            <p>
              Online registration provides a queue token and QR check-in pass only.
              Medical screening and eligibility are decided solely by qualified
              healthcare professionals at the camp.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#D62839] hover:bg-[#b91e2d] text-white font-semibold text-sm transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              Register for Camp
            </Link>
            <Link
              to="/track"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-300 text-[#14243A] hover:bg-slate-50 font-semibold text-sm transition-colors"
            >
              <Search className="w-4 h-4 text-[#2A9D8F]" />
              Track Existing Token
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
