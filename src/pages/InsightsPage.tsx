import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  TrendingUp,
  Clock,
  Users,
  AlertCircle,
  Sparkles,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  getInsightsMetrics,
  type InsightsMetrics,
} from '../services/dataService';
import {
  generateOperationalInsights,
  type InsightsResult,
} from '../services/aiService';

export default function InsightsPage() {
  const [metrics, setMetrics] = useState<InsightsMetrics | null>(null);
  const [analysis, setAnalysis] = useState<InsightsResult | null>(null);
  const [loading, setLoading] = useState(true);

  const loadInsights = useCallback(async () => {
    setLoading(true);
    try {
      const agg = await getInsightsMetrics();
      const insightRes = await generateOperationalInsights(agg);
      setMetrics(agg);
      setAnalysis(insightRes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            to="/organizer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#14243A] mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-[#14243A]">
            Operational Camp Insights
          </h1>
        </div>
        <button
          type="button"
          onClick={loadInsights}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-[#14243A] hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Recalculate
        </button>
      </div>

      {loading || !metrics ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse"
              />
            ))}
          </div>
          <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        </div>
      ) : (
        <>
          {/* Aggregate Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 tabular-nums">
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#14243A]" />
                Total Donors
              </p>
              <p className="text-2xl font-extrabold text-[#14243A] mt-2">
                {metrics.totalRegistered}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {metrics.completedCount} completed
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#2A9D8F]" />
                Avg Turnaround
              </p>
              <p className="text-2xl font-extrabold text-[#2A9D8F] mt-2">
                {metrics.avgProcessingMinutes} mins
              </p>
              <p className="text-xs text-slate-500 mt-1">Called to Completed</p>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-[#D62839]" />
                Peak Hour
              </p>
              <p className="text-2xl font-extrabold text-[#14243A] mt-2">
                {metrics.peakHour}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {metrics.peakHourCount} registrations
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                Bottleneck Stage
              </p>
              <p className="text-lg font-extrabold text-[#14243A] mt-2">
                {metrics.bottleneckStage}
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs col-span-2 lg:col-span-1">
              <p className="text-xs font-semibold text-slate-500">Queue Length</p>
              <p className="text-2xl font-extrabold text-amber-600 mt-2">
                {metrics.waitingCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                +{metrics.activeCount} active in desks
              </p>
            </div>
          </div>

          {/* Operational Recommendations */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-4 bg-[#14243A] text-white flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#2A9D8F]" />
                <h2 className="font-bold text-base">
                  Operational Recommendations
                </h2>
              </div>
              <span
                className={`px-3 py-1 rounded-md text-xs font-semibold border ${
                  analysis?.isAI
                    ? 'bg-teal-500/20 text-teal-200 border-teal-400/40'
                    : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                }`}
              >
                {analysis?.label}
              </span>
            </div>

            <div className="p-6 space-y-3">
              {(analysis?.suggestions || []).map((tip, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-[#F5F7FA] border border-slate-200 flex items-start gap-3 text-sm text-[#14243A]"
                >
                  <span className="w-6 h-6 rounded-full bg-[#14243A] text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <p className="leading-relaxed">{tip}</p>
                </div>
              ))}

              <div className="pt-2 flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="w-4 h-4 text-[#2A9D8F] shrink-0" />
                <span>
                  Privacy Guarantee: Only aggregate numeric counts are analyzed—no donor
                  names, mobile numbers, or tokens are transmitted.
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
