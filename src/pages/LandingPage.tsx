import { Link } from 'react-router-dom';
import {
  UserPlus,
  Search,
  ShieldCheck,
  QrCode,
  Clock,
  CheckCircle2,
  MapPin,
  Calendar,
  ArrowRight,
  Users,
} from 'lucide-react';
import { useCamp } from '../context/CampContext';
import { CAMP_INFO } from '../constants/campConfig';

const STEPS = [
  {
    step: '01',
    title: 'Register Online',
    desc: 'Enter your full name, 10-digit mobile number, and operational consent in seconds.',
    icon: UserPlus,
  },
  {
    step: '02',
    title: 'Get Token & QR Pass',
    desc: 'Receive a unique HQ-XXXX token and scannable QR card with zero personal data inside.',
    icon: QrCode,
  },
  {
    step: '03',
    title: 'Track Live Queue',
    desc: 'Watch your queue position and approximate waiting time update automatically every 5 seconds.',
    icon: Clock,
  },
  {
    step: '04',
    title: 'Quick Desk Check-In',
    desc: 'Present your QR pass at the auditorium desk when called for fast, orderly check-in.',
    icon: CheckCircle2,
  },
];

export default function LandingPage() {
  const { campSummary, organizer, storageMode } = useCamp();
  const counts = campSummary?.counts ?? { total: 0, waiting: 0, completed: 0 };

  return (
    <div className="space-y-14 pb-16">
      {/* Hero Section */}
      <section className="bg-[#14243A] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <div className="flex items-center gap-2 text-xs font-medium text-amber-200">
                <span className="px-2.5 py-1 rounded border border-amber-400/40 bg-amber-500/15 font-semibold">
                  Demo mode
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-300">
                  Storage: {storageMode === 'firestore' ? 'Firebase Firestore' : 'LocalStorage'}
                </span>
              </div>

              <h1
                className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight max-w-2xl"
                style={{ textWrap: 'balance' }}
              >
                Smart Blood Donation Camp Queue Management
              </h1>

              <p className="text-slate-300 text-base sm:text-lg max-w-xl leading-relaxed">
                HealthQueue organizes camp registration, privacy-safe QR check-in,
                live token tracking, and wait-time estimates so campus donation
                drives run smoothly without desk congestion.
              </p>

              {/* 3 Required CTAs */}
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#D62839] hover:bg-[#b91e2d] text-white font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  Register
                </Link>
                <Link
                  to="/track"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white text-[#14243A] hover:bg-slate-100 font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <Search className="w-4 h-4 text-[#2A9D8F]" />
                  Track Token
                </Link>
                <Link
                  to={organizer ? '/organizer' : '/organizer/login'}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-slate-500 text-white hover:bg-white/10 font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-4 h-4 text-[#2A9D8F]" />
                  {organizer ? 'Organizer Dashboard' : 'Organizer Login'}
                </Link>
              </div>
            </div>

            {/* Active Camp Card */}
            <div className="lg:col-span-5 flex">
              <div className="w-full bg-white text-[#14243A] rounded-2xl p-6 shadow-md border border-slate-200 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#2A9D8F]">
                        Scheduled Camp
                      </p>
                      <h2 className="text-lg font-bold mt-1 leading-snug">
                        {CAMP_INFO.name}
                      </h2>
                    </div>
                    <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-teal-50 text-[#2A9D8F] border border-teal-200 shrink-0">
                      Active
                    </span>
                  </div>

                  <div className="space-y-2.5 text-sm text-slate-600 pt-1">
                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#D62839] shrink-0 mt-0.5" />
                      <span>{CAMP_INFO.fullLocation}</span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Calendar className="w-4 h-4 text-[#14243A] shrink-0 mt-0.5" />
                      <span>
                        {CAMP_INFO.dateLabel} · {CAMP_INFO.timeLabel}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live KPI Strip */}
                <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-200 text-center tabular-nums">
                  <div className="p-3 rounded-xl bg-[#F5F7FA]">
                    <p className="text-xs text-slate-500">Registered</p>
                    <p className="text-2xl font-bold text-[#14243A] mt-0.5">
                      {counts.total}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50">
                    <p className="text-xs text-amber-800">Waiting</p>
                    <p className="text-2xl font-bold text-amber-700 mt-0.5">
                      {counts.waiting}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-teal-50">
                    <p className="text-xs text-teal-800">Completed</p>
                    <p className="text-2xl font-bold text-[#2A9D8F] mt-0.5">
                      {counts.completed}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <Link
                    to="/camp"
                    className="text-sm font-semibold text-[#14243A] hover:text-[#D62839] inline-flex items-center gap-1"
                  >
                    Camp Info
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/register"
                    className="text-sm font-semibold text-[#D62839] hover:underline inline-flex items-center gap-1.5"
                  >
                    <Users className="w-4 h-4" />
                    Join Queue
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Step How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#14243A]">
            How It Works
          </h2>
          <p className="text-slate-600 mt-2 text-sm sm:text-base">
            Four clear operational steps from online token booking to check-in at the venue.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-[#F5F7FA] flex items-center justify-center text-[#D62839]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xl font-bold font-mono tabular-nums text-slate-300">
                    {item.step}
                  </span>
                </div>
                <h3 className="font-bold text-[#14243A] text-base">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
