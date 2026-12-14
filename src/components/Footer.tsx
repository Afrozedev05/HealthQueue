import { ShieldAlert } from 'lucide-react';
import { MANDATORY_DISCLAIMER } from '../constants/campConfig';

export default function Footer() {
  return (
    <footer className="no-print bg-[#14243A] text-slate-300 mt-auto border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 max-w-3xl">
            <ShieldAlert className="w-4 h-4 text-[#2A9D8F] shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {MANDATORY_DISCLAIMER}
            </p>
          </div>
          <p className="text-xs text-slate-400 whitespace-nowrap shrink-0">
            HealthQueue · Camp Queue System
          </p>
        </div>
      </div>
    </footer>
  );
}
