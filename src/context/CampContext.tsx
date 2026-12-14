import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  getPublicCampSummary,
  getStorageMode,
  loginOrganizer as doLogin,
  loginOrganizerWithGoogle as doLoginWithGoogle,
  logoutOrganizer as doLogout,
  subscribeOrganizerAuth,
  subscribePublicCampSummary,
  type OrganizerSession,
  type PublicCampSummary,
} from '../services/dataService';

interface CampContextValue {
  campSummary: PublicCampSummary | null;
  loadingSummary: boolean;
  refreshSummary: () => Promise<void>;
  organizer: OrganizerSession | null;
  authReady: boolean;
  login: (email: string, password: string) => Promise<OrganizerSession>;
  loginWithGoogle: () => Promise<OrganizerSession>;
  logout: () => Promise<void>;
  lastSyncedAt: string | null;
  storageMode: 'firestore' | 'localStorage';
}

const CampContext = createContext<CampContextValue | null>(null);

export function CampProvider({ children }: { children: React.ReactNode }) {
  const [campSummary, setCampSummary] = useState<PublicCampSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [organizer, setOrganizer] = useState<OrganizerSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const refreshSummary = useCallback(async () => {
    try {
      const data = await getPublicCampSummary();
      setCampSummary(data);
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      console.error('Failed to refresh camp summary:', err);
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  // Subscribe to real-time camp summary via Firestore onSnapshot (replaces 5s polling)
  useEffect(() => {
    const unsubscribe = subscribePublicCampSummary(
      (data) => {
        setCampSummary(data);
        setLastSyncedAt(new Date().toISOString());
        setLoadingSummary(false);
      },
      (err) => {
        console.error('Camp summary listener error:', err);
        setLoadingSummary(false);
      }
    );
    return () => unsubscribe();
  }, []);

  // Subscribe to Firebase Authentication state
  useEffect(() => {
    const unsubscribe = subscribeOrganizerAuth((session, ready) => {
      setOrganizer(session);
      setAuthReady(ready);
    });
    return () => unsubscribe();
  }, []);

  const login = async (
    email: string,
    password: string
  ): Promise<OrganizerSession> => {
    const session = await doLogin(email, password);
    setOrganizer(session);
    return session;
  };

  const loginWithGoogle = async (): Promise<OrganizerSession> => {
    const session = await doLoginWithGoogle();
    setOrganizer(session);
    return session;
  };

  const logout = async (): Promise<void> => {
    await doLogout();
    setOrganizer(null);
  };

  return (
    <CampContext.Provider
      value={{
        campSummary,
        loadingSummary,
        refreshSummary,
        organizer,
        authReady,
        login,
        loginWithGoogle,
        logout,
        lastSyncedAt,
        storageMode: getStorageMode(),
      }}
    >
      {children}
    </CampContext.Provider>
  );
}

export function useCamp(): CampContextValue {
  const ctx = useContext(CampContext);
  if (!ctx) throw new Error('useCamp must be used within CampProvider');
  return ctx;
}
