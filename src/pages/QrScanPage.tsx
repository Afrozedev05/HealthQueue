import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  Keyboard,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Search,
} from 'lucide-react';
import {
  getDonorByTokenForOrganizer,
  normalizeTokenInput,
  transitionDonorStatus,
  type OrganizerDonorView,
} from '../services/dataService';
import {
  STATUS_META,
  VALID_TRANSITIONS,
  type QueueStatus,
} from '../constants/campConfig';
import { StatusBadge, DemoBadge } from '../components/StatusBadge';
import { useCamp } from '../context/CampContext';
import { useToast } from '../context/ToastContext';

export default function QrScanPage() {
  const { refreshSummary } = useCamp();
  const { showToast } = useToast();

  const [manualToken, setManualToken] = useState('');
  const [donor, setDonor] = useState<OrganizerDonorView | null>(null);
  const [scanError, setScanError] = useState('');
  const [cameraStatus, setCameraStatus] = useState<
    'initializing' | 'active' | 'unavailable'
  >('initializing');
  const [busy, setBusy] = useState(false);

  const lastScannedRef = useRef({ text: '', at: 0 });
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const lookupToken = useCallback(async (rawInput: string) => {
    const normalized = normalizeTokenInput(rawInput);
    if (!normalized) return;

    setScanError('');
    const found = await getDonorByTokenForOrganizer(normalized);
    if (!found) {
      setDonor(null);
      setScanError(`Token "${normalized}" was not found in this camp.`);
      return;
    }
    setDonor(found);
    setManualToken(found.token);
  }, []);

  useEffect(() => {
    let mounted = true;
    const regionId = 'hq-qr-reader-region';

    async function startScanner() {
      try {
        const html5QrCode = new Html5Qrcode(regionId);
        scannerRef.current = html5QrCode;

        await html5QrCode.start(
          { facingMode: 'environment' },
          { fps: 8, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            const now = Date.now();
            if (
              lastScannedRef.current.text === decodedText &&
              now - lastScannedRef.current.at < 2500
            ) {
              return;
            }
            lastScannedRef.current = { text: decodedText, at: now };
            if (mounted) {
              await lookupToken(decodedText);
              showToast('QR code scanned.', 'success');
            }
          },
          () => {
            // Ignore per-frame decode misses
          }
        );

        if (mounted) {
          setCameraStatus('active');
        }
      } catch {
        if (mounted) {
          setCameraStatus('unavailable');
        }
      }
    }

    startScanner();

    return () => {
      mounted = false;
      const instance = scannerRef.current;
      if (instance) {
        instance
          .stop()
          .then(() => instance.clear())
          .catch(() => {});
      }
    };
  }, [lookupToken, showToast]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    lookupToken(manualToken);
  };

  const handleAction = async (targetStatus: QueueStatus) => {
    if (!donor || busy) return;
    setBusy(true);
    try {
      await transitionDonorStatus(
        donor.id,
        targetStatus,
        'Checked in via QR desk'
      );
      showToast(
        `Token ${donor.token} updated to ${STATUS_META[targetStatus].label}.`,
        'success'
      );
      await Promise.all([lookupToken(donor.token), refreshSummary()]);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Check-in action failed.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const allowed = donor ? VALID_TRANSITIONS[donor.status] || [] : [];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <Link
          to="/organizer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#14243A] mb-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Dashboard
        </Link>
        <h1 className="text-2xl font-bold text-[#14243A]">QR Check-In Desk</h1>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Camera + Manual Token Fallback */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#14243A] flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#D62839]" />
              Camera QR Scanner
            </h2>
            <span className="text-xs font-medium text-slate-500">
              {cameraStatus === 'active'
                ? 'Camera Active'
                : cameraStatus === 'initializing'
                ? 'Starting camera...'
                : 'Manual Fallback Ready'}
            </span>
          </div>

          <div
            id="hq-qr-reader-region"
            className="w-full rounded-xl overflow-hidden bg-slate-900 min-h-[220px]"
          />

          {cameraStatus === 'unavailable' && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Camera permission was denied or no camera is detected. Use the manual
              token entry below to check in donors.
            </div>
          )}

          <form
            onSubmit={handleManualSubmit}
            className="pt-2 border-t border-slate-200 space-y-2"
          >
            <label
              htmlFor="manual-scan-token"
              className="text-xs font-bold text-slate-600 flex items-center gap-1.5"
            >
              <Keyboard className="w-3.5 h-3.5" />
              Manual Token Entry Fallback
            </label>
            <div className="flex gap-2">
              <input
                id="manual-scan-token"
                type="text"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value.toUpperCase())}
                placeholder="HQ-A7K2"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-[#14243A]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#14243A] text-white text-xs font-semibold hover:bg-[#1e3454] whitespace-nowrap"
              >
                <Search className="w-4 h-4" />
                Lookup
              </button>
            </div>
          </form>
        </div>

        {/* Scanned Donor Status & Check-in Action */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          {scanError && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-[#D62839]">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{scanError}</span>
            </div>
          )}

          {!donor && !scanError && (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 text-slate-400 space-y-2">
              <CheckCircle2 className="w-10 h-10 text-slate-300" />
              <p className="text-sm font-medium text-slate-600">
                Scan a donor QR pass or enter a token
              </p>
              <p className="text-xs max-w-xs">
                Donor status and valid check-in actions will appear here immediately.
              </p>
            </div>
          )}

          {donor && (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-extrabold font-mono text-[#D62839]">
                      {donor.token}
                    </span>
                    {donor.isDemo && <DemoBadge />}
                  </div>
                  <p className="text-base font-bold text-[#14243A] mt-1">
                    {donor.fullName}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Queue #{donor.queueNumber} · {donor.maskedMobile}
                  </p>
                </div>
                <StatusBadge status={donor.status} size="lg" />
              </div>

              <div className="p-4 rounded-xl bg-[#F5F7FA] border border-slate-200 text-xs text-slate-700">
                {STATUS_META[donor.status].friendlyMessage}
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-bold text-slate-500">
                  Desk Check-In Actions
                </p>

                {allowed.length === 0 ? (
                  <p className="text-sm text-[#2A9D8F] font-semibold">
                    This visit is already marked Completed.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {allowed.includes('called') && (
                      <button
                        type="button"
                        disabled={busy || Boolean(donor.hasCurrentlyCalled)}
                        onClick={() => handleAction('called')}
                        className="px-4 py-2.5 rounded-xl bg-[#D62839] hover:bg-[#b91e2d] text-white text-xs font-bold disabled:opacity-40"
                      >
                        Call to Desk
                      </button>
                    )}
                    {allowed.includes('screening') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction('screening')}
                        className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                      >
                        Check-In &amp; Start Screening
                      </button>
                    )}
                    {allowed.includes('donation') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction('donation')}
                        className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold"
                      >
                        Move to Donation
                      </button>
                    )}
                    {allowed.includes('completed') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction('completed')}
                        className="px-4 py-2.5 rounded-xl bg-[#2A9D8F] hover:bg-[#238579] text-white text-xs font-bold"
                      >
                        Mark Completed
                      </button>
                    )}
                    {allowed.includes('waiting') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction('waiting')}
                        className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                      >
                        {donor.status === 'skipped'
                          ? 'Re-queue to Back'
                          : 'Send Back to Waiting'}
                      </button>
                    )}
                    {allowed.includes('skipped') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction('skipped')}
                        className="px-4 py-2.5 rounded-xl bg-slate-600 hover:bg-slate-700 text-white text-xs font-bold"
                      >
                        Skip
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
