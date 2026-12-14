import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Copy,
  Download,
  Printer,
  Search,
  MapPin,
  Calendar,
  Check,
  AlertCircle,
} from 'lucide-react';
import {
  getLastToken,
  getPublicTokenCard,
  saveLastToken,
  type PublicTokenCardView,
} from '../services/dataService';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../context/ToastContext';

export default function TokenCardPage() {
  const { token: paramToken } = useParams();
  const { showToast } = useToast();
  const qrWrapperRef = useRef<HTMLDivElement | null>(null);

  const [card, setCard] = useState<PublicTokenCardView | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const targetToken = paramToken || getLastToken();

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      if (!targetToken) {
        if (active) {
          setCard(null);
          setLoading(false);
        }
        return;
      }
      const data = await getPublicTokenCard(targetToken);
      if (active) {
        if (data) {
          saveLastToken(data.token);
        }
        setCard(data);
        setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [targetToken]);

  if (loading) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="h-96 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!card) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-4 shadow-xs">
          <AlertCircle className="w-12 h-12 text-[#D62839] mx-auto" />
          <h1 className="text-xl font-bold text-[#14243A]">Token Not Found</h1>
          <p className="text-sm text-slate-600">
            We couldn&apos;t locate that token for this camp. Register now or look up
            an existing token.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              to="/register"
              className="px-4 py-2.5 rounded-xl bg-[#D62839] text-white text-sm font-semibold"
            >
              Register
            </Link>
            <Link
              to="/track"
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-[#14243A] text-sm font-semibold"
            >
              Track Token
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // QR encodes ONLY the tracking link/token — NEVER personal data
  const trackingUrl = `${window.location.origin}/track?token=${card.token}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(card.token);
      setCopied(true);
      showToast(`Token ${card.token} copied.`, 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Unable to copy automatically. Please copy manually.', 'error');
    }
  };

  const handleDownloadPng = () => {
    const svgElement = qrWrapperRef.current?.querySelector('svg');
    if (!svgElement) {
      showToast('QR code not ready yet.', 'error');
      return;
    }

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgElement);
    const svgBlob = new Blob([svgString], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 820;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#14243A';
      ctx.fillRect(0, 0, canvas.width, 140);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HealthQueue Token Pass', canvas.width / 2, 62);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '18px sans-serif';
      ctx.fillText(card.campName, canvas.width / 2, 102);

      ctx.fillStyle = '#D62839';
      ctx.font = 'bold 64px monospace';
      ctx.fillText(card.token, canvas.width / 2, 230);

      ctx.fillStyle = '#14243A';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(`Queue #${card.queueNumber}`, canvas.width / 2, 275);

      const qrSize = 320;
      ctx.drawImage(img, (canvas.width - qrSize) / 2, 315, qrSize, qrSize);

      ctx.fillStyle = '#475569';
      ctx.font = '18px sans-serif';
      ctx.fillText(card.campVenue, canvas.width / 2, 690);
      ctx.fillText(card.campSchedule, canvas.width / 2, 722);

      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#64748B';
      ctx.fillText(
        'QR encodes tracking link only (no personal data).',
        canvas.width / 2,
        772
      );

      URL.revokeObjectURL(url);

      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `${card.token}-HealthQueue-Pass.png`;
      link.href = pngUrl;
      link.click();
      showToast('Token card PNG downloaded.', 'success');
    };
    img.src = url;
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <div className="print-card bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-[#14243A] text-white px-6 py-6 text-center">
          <p className="text-xs font-semibold text-[#2A9D8F]">Camp Queue Pass</p>
          <h1 className="text-lg font-bold mt-1">{card.campName}</h1>
        </div>

        <div className="p-6 sm:p-8 text-center space-y-6">
          <div>
            <p className="text-xs font-semibold text-slate-500">Your Queue Token</p>
            <div className="mt-1 text-4xl sm:text-5xl font-extrabold tracking-widest font-mono text-[#D62839]">
              {card.token}
            </div>
            <div className="mt-3 flex items-center justify-center gap-3">
              <span className="text-xs font-bold text-[#14243A] tabular-nums">
                Queue #{card.queueNumber}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <StatusBadge status={card.status} size="sm" />
            </div>
          </div>

          <div
            ref={qrWrapperRef}
            className="inline-block p-4 bg-white rounded-2xl border border-slate-200"
          >
            <QRCodeSVG
              value={trackingUrl}
              size={200}
              level="M"
              marginSize={1}
            />
          </div>

          <p className="text-xs text-slate-500">
            Scan at the auditorium check-in desk. QR stores only your tracking link—no personal data.
          </p>

          <div className="bg-[#F5F7FA] rounded-xl p-4 text-left space-y-1.5 text-xs sm:text-sm text-slate-700 border border-slate-200">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#D62839] shrink-0" />
              <span>{card.campVenue}</span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#14243A] shrink-0" />
              <span>{card.campSchedule}</span>
            </div>
          </div>

          <div className="no-print grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-[#14243A] hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-4 h-4 text-[#2A9D8F]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              {copied ? 'Copied' : 'Copy Token'}
            </button>

            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-[#14243A] hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Save PNG
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-[#14243A] hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>

            <Link
              to={`/track?token=${card.token}`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#2A9D8F] hover:bg-[#238579] text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              Track Status
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
