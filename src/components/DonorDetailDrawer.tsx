import { X, Clock, User, Phone, Mail, CheckCircle2 } from 'lucide-react';
import { StatusBadge, DemoBadge } from './StatusBadge';
import { VALID_TRANSITIONS, type QueueStatus } from '../constants/campConfig';
import type { OrganizerDonorView } from '../services/dataService';

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function DonorDetailDrawer({
  donor,
  onClose,
  onTransition,
  hasCalledDonor,
  isBusy,
}: {
  donor: OrganizerDonorView | null;
  onClose: () => void;
  onTransition: (donorId: string, targetStatus: QueueStatus) => Promise<void>;
  hasCalledDonor: boolean;
  isBusy: boolean;
}) {
  if (!donor) return null;

  const allowed = VALID_TRANSITIONS[donor.status] || [];

  const candidateButtons: Array<{
    target: QueueStatus;
    label: string;
    disabled?: boolean;
    style: string;
  }> = [
    {
      target: 'called',
      label: 'Call Donor',
      disabled: hasCalledDonor && donor.status !== 'called',
      style: 'bg-[#D62839] text-white hover:bg-[#b91e2d]',
    },
    {
      target: 'screening',
      label: 'Start Screening',
      style: 'bg-blue-600 text-white hover:bg-blue-700',
    },
    {
      target: 'donation',
      label: 'Start Donation',
      style: 'bg-purple-600 text-white hover:bg-purple-700',
    },
    {
      target: 'completed',
      label: 'Mark Completed',
      style: 'bg-[#2A9D8F] text-white hover:bg-[#238579]',
    },
    {
      target: 'waiting',
      label: donor.status === 'skipped' ? 'Re-queue (Back)' : 'Send Back to Waiting',
      style: 'bg-amber-500 text-white hover:bg-amber-600',
    },
    {
      target: 'skipped',
      label: 'Skip Donor',
      style: 'bg-slate-600 text-white hover:bg-slate-700',
    },
  ];

  const actionButtons = candidateButtons.filter((btn) =>
    allowed.includes(btn.target)
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col overflow-hidden border-l border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 bg-[#14243A] text-white flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold font-mono tracking-wide">
                {donor.token}
              </span>
              {donor.isDemo && <DemoBadge />}
            </div>
            <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
              Queue #{donor.queueNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
            aria-label="Close donor drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          <div className="flex items-center justify-between">
            <StatusBadge status={donor.status} size="lg" />
            {donor.queuePosition !== null && (
              <span className="text-xs font-semibold text-slate-600 tabular-nums">
                Queue Position #{donor.queuePosition}
              </span>
            )}
          </div>

          <div className="bg-[#F5F7FA] rounded-xl p-4 space-y-2.5 border border-slate-200">
            <div className="flex items-center gap-2.5 text-sm">
              <User className="w-4 h-4 text-slate-500" />
              <span className="font-semibold text-[#14243A]">{donor.fullName}</span>
            </div>
            <div className="flex items-center gap-2.5 text-sm text-slate-700 font-mono tabular-nums">
              <Phone className="w-4 h-4 text-slate-500" />
              <span>{donor.maskedMobile} (masked)</span>
            </div>
            {donor.email && (
              <div className="flex items-center gap-2.5 text-sm text-slate-700">
                <Mail className="w-4 h-4 text-slate-500" />
                <span>{donor.email}</span>
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-bold text-slate-500 mb-2.5">
              Valid Queue Actions
            </h3>
            {actionButtons.length === 0 ? (
              <p className="text-sm text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200">
                Completed is the final stage. No further transitions are allowed.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {actionButtons.map((btn) => (
                  <button
                    key={btn.target}
                    type="button"
                    disabled={isBusy || btn.disabled}
                    onClick={() => onTransition(donor.id, btn.target)}
                    title={
                      btn.disabled ? 'Another donor is currently called' : btn.label
                    }
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${btn.style}`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-bold text-slate-500 mb-2.5">
              Stage Timestamps
            </h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Registered</span>
                <span className="font-semibold text-[#14243A]">
                  {formatTime(donor.registeredAt)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Called</span>
                <span className="font-semibold text-[#14243A]">
                  {formatTime(donor.calledAt)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Screening</span>
                <span className="font-semibold text-[#14243A]">
                  {formatTime(donor.screeningAt)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Donation</span>
                <span className="font-semibold text-[#14243A]">
                  {formatTime(donor.donationAt)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Completed</span>
                <span className="font-semibold text-[#2A9D8F]">
                  {formatTime(donor.completedAt)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Skipped</span>
                <span className="font-semibold text-slate-700">
                  {formatTime(donor.skippedAt)}
                </span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold text-slate-500 mb-2.5">
              Status History
            </h3>
            <div className="space-y-2">
              {(donor.statusHistory || []).map((entry, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2.5 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#2A9D8F] shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="font-semibold text-[#14243A] capitalize">
                      {entry.from ? `${entry.from} → ${entry.to}` : entry.to}
                    </div>
                    {entry.note && <p className="text-slate-500">{entry.note}</p>}
                  </div>
                  <span className="text-slate-400 flex items-center gap-1 shrink-0 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {formatTime(entry.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
