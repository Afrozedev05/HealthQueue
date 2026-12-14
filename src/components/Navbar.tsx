import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { HeartPulse, Menu, X } from 'lucide-react';
import { useCamp } from '../context/CampContext';
import { useToast } from '../context/ToastContext';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { organizer, logout } = useCamp();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      setOpen(false);
      showToast('Logged out of Organizer Portal.', 'info');
      navigate('/');
    } catch {
      showToast('Could not log out. Please try again.', 'error');
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
      isActive
        ? 'text-[#14243A] border-[#D62839]'
        : 'text-slate-600 border-transparent hover:text-[#14243A]'
    }`;

  return (
    <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <Link
            to="/"
            className="flex items-center gap-2.5 text-[#14243A] whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-[#D62839] flex items-center justify-center text-white">
              <HeartPulse className="w-4 h-4" />
            </span>
            <span className="font-display font-bold text-lg tracking-tight">
              HealthQueue
            </span>
          </Link>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6">
            <NavLink to="/camp" className={navLinkClass}>
              Camp Info
            </NavLink>
            <NavLink to="/register" className={navLinkClass}>
              Register
            </NavLink>
            <NavLink to="/track" className={navLinkClass}>
              Track Token
            </NavLink>
            {organizer && (
              <>
                <NavLink to="/organizer" end className={navLinkClass}>
                  Dashboard
                </NavLink>
                <NavLink to="/organizer/scan" className={navLinkClass}>
                  QR Check-in
                </NavLink>
                <NavLink to="/organizer/insights" className={navLinkClass}>
                  Insights
                </NavLink>
              </>
            )}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="hidden md:flex items-center shrink-0">
            {organizer ? (
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[#14243A] hover:bg-[#1e3454] transition-colors whitespace-nowrap shrink-0"
              >
                Logout
              </button>
            ) : (
              <Link
                to="/organizer/login"
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[#14243A] hover:bg-[#1e3454] transition-colors whitespace-nowrap shrink-0"
              >
                Organizer Login
              </Link>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Toggle navigation menu"
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {open && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2">
          <NavLink
            to="/camp"
            onClick={() => setOpen(false)}
            className="block px-3 py-2.5 rounded-lg text-sm font-medium text-[#14243A] hover:bg-slate-100"
          >
            Camp Info
          </NavLink>
          <NavLink
            to="/register"
            onClick={() => setOpen(false)}
            className="block px-3 py-2.5 rounded-lg text-sm font-medium text-[#14243A] hover:bg-slate-100"
          >
            Register
          </NavLink>
          <NavLink
            to="/track"
            onClick={() => setOpen(false)}
            className="block px-3 py-2.5 rounded-lg text-sm font-medium text-[#14243A] hover:bg-slate-100"
          >
            Track Token
          </NavLink>

          {organizer ? (
            <div className="pt-2 border-t border-slate-200 space-y-1.5">
              <NavLink
                to="/organizer"
                end
                onClick={() => setOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-[#14243A] hover:bg-slate-100"
              >
                Dashboard
              </NavLink>
              <NavLink
                to="/organizer/scan"
                onClick={() => setOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-[#14243A] hover:bg-slate-100"
              >
                QR Check-in
              </NavLink>
              <NavLink
                to="/organizer/insights"
                onClick={() => setOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-[#14243A] hover:bg-slate-100"
              >
                Insights
              </NavLink>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#D62839] hover:bg-red-50"
              >
                Logout
              </button>
            </div>
          ) : (
            <Link
              to="/organizer/login"
              onClick={() => setOpen(false)}
              className="block px-3 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#14243A] text-center"
            >
              Organizer Login
            </Link>
          )}
        </div>
      )}
    </header>
  );
}
