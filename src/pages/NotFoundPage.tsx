import { Link } from 'react-router-dom';
import { AlertCircle, Home } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-20 text-center">
      <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-xs space-y-4">
        <AlertCircle className="w-12 h-12 text-[#D62839] mx-auto" />
        <h1 className="text-3xl font-extrabold text-[#14243A] tabular-nums">404</h1>
        <p className="text-sm text-slate-600">
          The page you requested does not exist in HealthQueue.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#14243A] text-white text-sm font-semibold hover:bg-[#1e3454]"
        >
          <Home className="w-4 h-4" />
          Back to Home
        </Link>
      </div>
    </div>
  );
}
