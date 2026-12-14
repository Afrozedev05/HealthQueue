import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useCamp } from '../context/CampContext';

export default function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { organizer, authReady } = useCamp();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="h-48 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!organizer) {
    return (
      <Navigate
        to="/organizer/login"
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  return <>{children}</>;
}
