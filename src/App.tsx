import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { CampProvider } from './context/CampContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import FloatingAssistant from './components/FloatingAssistant';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';

import LandingPage from './pages/LandingPage';
import CampInfoPage from './pages/CampInfoPage';
import RegisterPage from './pages/RegisterPage';
import TokenCardPage from './pages/TokenCardPage';
import TrackPage from './pages/TrackPage';
import OrganizerLoginPage from './pages/OrganizerLoginPage';
import OrganizerDashboardPage from './pages/OrganizerDashboardPage';
import QrScanPage from './pages/QrScanPage';
import InsightsPage from './pages/InsightsPage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <CampProvider>
            <div className="min-h-screen flex flex-col bg-[#F5F7FA] text-[#14243A]">
              <Navbar />
              <main className="flex-1">
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/camp" element={<CampInfoPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/token" element={<TokenCardPage />} />
                  <Route path="/token/:token" element={<TokenCardPage />} />
                  <Route path="/track" element={<TrackPage />} />
                  <Route path="/organizer/login" element={<OrganizerLoginPage />} />

                  {/* Protected Organizer Routes */}
                  <Route
                    path="/organizer"
                    element={
                      <ProtectedRoute>
                        <OrganizerDashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/organizer/scan"
                    element={
                      <ProtectedRoute>
                        <QrScanPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/organizer/insights"
                    element={
                      <ProtectedRoute>
                        <InsightsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </main>
              <Footer />
              <FloatingAssistant />
            </div>
          </CampProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
