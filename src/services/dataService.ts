/**
 * dataService.ts
 * ---------------------------------------------------------------------------
 * Single data-access layer for HealthQueue backed by Firebase Firestore &
 * Firebase Authentication.
 * - Reads Firebase config from VITE_FIREBASE_* environment variables first,
 *   falling back to firebase-applet-config.json when env vars are unset.
 * - Uses Firestore transactions with proper transactional reads (tx.get) on
 *   document references for registration, Call Next Donor, and status transitions.
 * - Uses real-time onSnapshot listeners scoped per view and splits PII-bearing
 *   /donors/{token} from PII-free /public_tokens/{token} and /camps/{campId}.
 * ---------------------------------------------------------------------------
 */

import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  runTransaction,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import appletFirebaseConfig from '../../firebase-applet-config.json';
import {
  CAMP_INFO,
  ORGANIZER_DEMO_CREDENTIALS,
  VALID_TRANSITIONS,
  type QueueStatus,
} from '../constants/campConfig';

// ---------- Error Handling Types (Standard Enum + FirestoreErrorInfo) ----------

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

// ---------- Domain Types ----------

export interface StatusHistoryEntry {
  from: QueueStatus | null;
  to: QueueStatus;
  timestamp: string;
  note: string;
}

export interface DonorRecord {
  id: string;
  campId: string;
  token: string;
  queueNumber: number;
  queueOrder: number;
  fullName: string;
  mobile: string;
  email: string;
  status: QueueStatus;
  isDemo: boolean;
  registeredAt: string;
  calledAt: string | null;
  screeningAt: string | null;
  donationAt: string | null;
  completedAt: string | null;
  skippedAt: string | null;
  updatedAt: string;
  statusHistory: StatusHistoryEntry[];
}

export interface PublicTokenRecord {
  token: string;
  campId: string;
  queueNumber: number;
  queueOrder: number;
  status: QueueStatus;
  isDemo: boolean;
  registeredAt: string;
  calledAt: string | null;
  screeningAt: string | null;
  donationAt: string | null;
  completedAt: string | null;
  skippedAt: string | null;
  updatedAt: string;
}

export interface WaitingQueueItem {
  token: string;
  queueOrder: number;
}

export interface CampDoc {
  id: string;
  name: string;
  venue: string;
  city: string;
  scheduleText: string;
  contactEmail: string;
  helpDeskNote: string;
  nextQueueNumber: number;
  nextQueueOrder: number;
  currentlyCalledToken: string | null;
  counts: {
    total: number;
    waiting: number;
    called: number;
    screening: number;
    donation: number;
    completed: number;
    skipped: number;
  };
  totalDurationMinutes: number;
  durationSampleCount: number;
  waitingQueue: WaitingQueueItem[];
  hourlyCounts: Record<string, { registered: number; completed: number }>;
  updatedAt: string;
}

export interface OrganizerDonorView extends DonorRecord {
  maskedMobile: string;
  queuePosition: number | null;
  hasCurrentlyCalled?: boolean;
}

export interface ActivityEntry {
  id: string;
  campId: string;
  token: string;
  queueNumber: number | null;
  action: string;
  fromStatus: QueueStatus | null;
  toStatus: QueueStatus | null;
  message: string;
  isDemo: boolean;
  timestamp: string;
}

export interface PublicCampSummary {
  camp: typeof CAMP_INFO;
  counts: CampDoc['counts'];
  avgProcessingMinutes: number;
  hasDemoData: boolean;
}

export interface PublicTokenCardView {
  token: string;
  campId: string;
  campName: string;
  campVenue: string;
  campSchedule: string;
  queueNumber: number;
  status: QueueStatus;
  registeredAt: string;
}

export interface DonorTrackingView {
  token: string;
  campId: string;
  campName: string;
  campVenue: string;
  campSchedule: string;
  queueNumber: number;
  status: QueueStatus;
  queuePosition: number | null;
  estimatedWaitMinutes: number;
  estimatedWaitLabel: string;
  avgProcessingMinutes: number;
  registeredAt: string;
  calledAt: string | null;
  screeningAt: string | null;
  donationAt: string | null;
  completedAt: string | null;
  skippedAt: string | null;
  updatedAt: string;
}

export interface OrganizerSession {
  uid: string;
  email: string;
  emailVerified: boolean;
  loggedInAt: string;
}

export interface InsightsMetrics {
  totalRegistered: number;
  waitingCount: number;
  calledCount: number;
  screeningCount: number;
  donationCount: number;
  completedCount: number;
  skippedCount: number;
  activeCount: number;
  avgProcessingMinutes: number;
  peakHour: string;
  peakHourCount: number;
  bottleneckStage: string;
}

export interface DashboardSnapshot {
  summary: CampDoc['counts'] & { avgProcessingMinutes: number };
  currentlyCalled: OrganizerDonorView | null;
  donors: OrganizerDonorView[];
  activities: ActivityEntry[];
  hourlyData: Array<{ hour: string; registered: number; completed: number }>;
  hasDemoData: boolean;
}

// ---------- Firebase Initialization (VITE_FIREBASE_* with applet config fallback) ----------

const LS_LAST_TOKEN_KEY = 'healthqueue_last_token_v1';
const TOKEN_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function resolveFirebaseConfig() {
  const env =
    ((import.meta as unknown as { env?: Record<string, string | undefined> })
      .env ?? {});

  const hasEnvConfig = Boolean(
    env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID
  );

  if (hasEnvConfig) {
    return {
      apiKey: env.VITE_FIREBASE_API_KEY as string,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || appletFirebaseConfig.authDomain,
      projectId: env.VITE_FIREBASE_PROJECT_ID as string,
      storageBucket:
        env.VITE_FIREBASE_STORAGE_BUCKET || appletFirebaseConfig.storageBucket,
      messagingSenderId:
        env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
        appletFirebaseConfig.messagingSenderId,
      appId: env.VITE_FIREBASE_APP_ID || appletFirebaseConfig.appId,
      firestoreDatabaseId:
        env.VITE_FIREBASE_DATABASE_ID || appletFirebaseConfig.firestoreDatabaseId,
    };
  }

  return appletFirebaseConfig;
}

const resolvedConfig = resolveFirebaseConfig();
const firebaseApp = getApps().length
  ? getApps()[0]
  : initializeApp({
      apiKey: resolvedConfig.apiKey,
      authDomain: resolvedConfig.authDomain,
      projectId: resolvedConfig.projectId,
      storageBucket: resolvedConfig.storageBucket,
      messagingSenderId: resolvedConfig.messagingSenderId,
      appId: resolvedConfig.appId,
    });

export const db: Firestore = resolvedConfig.firestoreDatabaseId
  ? getFirestore(firebaseApp, resolvedConfig.firestoreDatabaseId)
  : getFirestore(firebaseApp);

export const auth: Auth = getAuth(firebaseApp);

// Startup connectivity validation per Firebase SDK guidelines
async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration (client is offline).');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export function getStorageMode(): 'firestore' | 'localStorage' {
  return 'firestore';
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// ---------- Privacy, Formatting & Wait Helpers ----------

export function maskMobile(mobile: string): string {
  const clean = String(mobile || '').replace(/\D/g, '');
  if (clean.length < 4) return 'XXXXXX';
  return `${'X'.repeat(Math.max(0, clean.length - 4))}${clean.slice(-4)}`;
}

export function normalizeTokenInput(input: string): string {
  const cleaned = String(input || '').trim().toUpperCase();
  if (!cleaned) return '';

  if (cleaned.includes('TOKEN=')) {
    const match = cleaned.match(/TOKEN=([A-Z0-9-]+)/i);
    if (match && match[1]) return match[1].toUpperCase();
  }
  if (/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/.test(cleaned)) {
    return `HQ-${cleaned}`;
  }
  return cleaned;
}

function generateCandidateToken(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += TOKEN_ALPHABET[Math.floor(Math.random() * TOKEN_ALPHABET.length)];
  }
  return `HQ-${code}`;
}

function createEmptyCampDoc(): CampDoc {
  return {
    id: CAMP_INFO.id,
    name: CAMP_INFO.name,
    venue: CAMP_INFO.venue,
    city: CAMP_INFO.city,
    scheduleText: CAMP_INFO.scheduleText,
    contactEmail: CAMP_INFO.contactEmail,
    helpDeskNote: CAMP_INFO.helpDeskNote,
    nextQueueNumber: 0,
    nextQueueOrder: 0,
    currentlyCalledToken: null,
    counts: {
      total: 0,
      waiting: 0,
      called: 0,
      screening: 0,
      donation: 0,
      completed: 0,
      skipped: 0,
    },
    totalDurationMinutes: 0,
    durationSampleCount: 0,
    waitingQueue: [],
    hourlyCounts: {},
    updatedAt: new Date().toISOString(),
  };
}

function getAvgMinutesFromCamp(camp: CampDoc): number {
  if (camp.durationSampleCount < 3) {
    return 8;
  }
  return Math.max(
    1,
    Math.round(camp.totalDurationMinutes / camp.durationSampleCount)
  );
}

function getQueuePositionFromCamp(
  queueOrder: number,
  status: QueueStatus,
  camp: CampDoc
): number | null {
  if (status !== 'waiting') return null;
  const ahead = (camp.waitingQueue || []).filter(
    (item) => item.queueOrder < queueOrder
  ).length;
  return 1 + ahead;
}

function buildTrackingViewFromDocs(
  pub: PublicTokenRecord,
  camp: CampDoc
): DonorTrackingView {
  const avgMinutes = getAvgMinutesFromCamp(camp);
  const activeCount =
    camp.counts.called + camp.counts.screening + camp.counts.donation;
  const queuePosition = getQueuePositionFromCamp(
    pub.queueOrder,
    pub.status,
    camp
  );

  let estimatedWaitMinutes = 0;
  let estimatedWaitLabel = pub.status === 'called' ? 'Now' : 'N/A';

  if (pub.status === 'waiting' && queuePosition !== null) {
    const peopleAhead = Math.max(0, queuePosition - 1);
    estimatedWaitMinutes = Math.round((peopleAhead + activeCount) * avgMinutes);
    estimatedWaitLabel = `about ${estimatedWaitMinutes} minutes`;
  }

  return {
    token: pub.token,
    campId: pub.campId,
    campName: CAMP_INFO.name,
    campVenue: CAMP_INFO.fullLocation,
    campSchedule: CAMP_INFO.scheduleText,
    queueNumber: pub.queueNumber,
    status: pub.status,
    queuePosition,
    estimatedWaitMinutes,
    estimatedWaitLabel,
    avgProcessingMinutes: avgMinutes,
    registeredAt: pub.registeredAt,
    calledAt: pub.calledAt,
    screeningAt: pub.screeningAt,
    donationAt: pub.donationAt,
    completedAt: pub.completedAt,
    skippedAt: pub.skippedAt,
    updatedAt: pub.updatedAt,
  };
}

function buildHourlyChartData(
  hourlyCounts: Record<string, { registered: number; completed: number }>
) {
  const hours = [9, 10, 11, 12, 13, 14, 15];
  return hours.map((hr) => {
    const label = hr < 12 ? `${hr} AM` : hr === 12 ? '12 PM' : `${hr - 12} PM`;
    const bucket = hourlyCounts[String(hr)] || { registered: 0, completed: 0 };
    return {
      hour: label,
      registered: bucket.registered || 0,
      completed: bucket.completed || 0,
    };
  });
}

/**
 * Ensures /camps/{campId} exists before transactions run.
 */
async function ensureCampInitialized(): Promise<CampDoc> {
  const campRef = doc(db, 'camps', CAMP_INFO.id);
  try {
    const snap = await getDoc(campRef);
    if (snap.exists()) {
      return snap.data() as CampDoc;
    }
    const fresh = createEmptyCampDoc();
    try {
      await setDoc(campRef, fresh);
      return fresh;
    } catch {
      // Another client may have initialized it concurrently
      const retrySnap = await getDoc(campRef);
      if (retrySnap.exists()) {
        return retrySnap.data() as CampDoc;
      }
      throw new Error('Could not initialize camp document.');
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `camps/${CAMP_INFO.id}`);
  }
}

// ---------- Public Subscriptions & Reads ----------

export function subscribePublicCampSummary(
  onUpdate: (summary: PublicCampSummary) => void,
  onError?: (err: Error) => void
): () => void {
  const campRef = doc(db, 'camps', CAMP_INFO.id);
  void ensureCampInitialized().catch(() => {});

  return onSnapshot(
    campRef,
    (snap) => {
      const camp = snap.exists()
        ? (snap.data() as CampDoc)
        : createEmptyCampDoc();
      onUpdate({
        camp: CAMP_INFO,
        counts: camp.counts,
        avgProcessingMinutes: getAvgMinutesFromCamp(camp),
        hasDemoData: false,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `camps/${CAMP_INFO.id}`);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function getPublicCampSummary(): Promise<PublicCampSummary> {
  const camp = await ensureCampInitialized();
  return {
    camp: CAMP_INFO,
    counts: camp.counts,
    avgProcessingMinutes: getAvgMinutesFromCamp(camp),
    hasDemoData: false,
  };
}

/**
 * Public single-document read from /public_tokens/{token} (zero PII).
 */
export async function getPublicTokenCard(
  tokenInput: string
): Promise<PublicTokenCardView | null> {
  const token = normalizeTokenInput(tokenInput);
  if (!token) return null;

  const path = `public_tokens/${token}`;
  try {
    const snap = await getDoc(doc(db, 'public_tokens', token));
    if (!snap.exists()) return null;
    const pub = snap.data() as PublicTokenRecord;
    return {
      token: pub.token,
      campId: pub.campId,
      campName: CAMP_INFO.name,
      campVenue: CAMP_INFO.fullLocation,
      campSchedule: CAMP_INFO.scheduleText,
      queueNumber: pub.queueNumber,
      status: pub.status,
      registeredAt: pub.registeredAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Real-time listener for public /track page.
 * Reads ONLY the single /public_tokens/{token} doc + /camps/{campId} summary doc.
 * Zero PII (no names, no mobile numbers, no emails) and zero collection queries.
 */
export function subscribeDonorTrackingView(
  tokenInput: string,
  onUpdate: (view: DonorTrackingView | null) => void,
  onError?: (err: Error) => void
): () => void {
  const token = normalizeTokenInput(tokenInput);
  if (!token) {
    onUpdate(null);
    return () => {};
  }

  let latestPub: PublicTokenRecord | null | undefined = undefined;
  let latestCamp: CampDoc | undefined = undefined;

  const emitIfReady = () => {
    if (latestPub === undefined) return;
    if (latestPub === null) {
      onUpdate(null);
      return;
    }
    const camp = latestCamp ?? createEmptyCampDoc();
    onUpdate(buildTrackingViewFromDocs(latestPub, camp));
  };

  const unsubPub = onSnapshot(
    doc(db, 'public_tokens', token),
    (snap) => {
      latestPub = snap.exists() ? (snap.data() as PublicTokenRecord) : null;
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.GET,
          `public_tokens/${token}`
        );
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );

  const unsubCamp = onSnapshot(
    doc(db, 'camps', CAMP_INFO.id),
    (snap) => {
      latestCamp = snap.exists()
        ? (snap.data() as CampDoc)
        : createEmptyCampDoc();
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.GET,
          `camps/${CAMP_INFO.id}`
        );
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );

  return () => {
    unsubPub();
    unsubCamp();
  };
}

/**
 * One-time tracking lookup (used by the Assistant when a user shares a token).
 * Reads ONLY /public_tokens/{token} and /camps/{campId}.
 */
export async function getDonorTrackingView(
  tokenInput: string
): Promise<DonorTrackingView | null> {
  const token = normalizeTokenInput(tokenInput);
  if (!token) return null;

  try {
    const [pubSnap, campSnap] = await Promise.all([
      getDoc(doc(db, 'public_tokens', token)),
      getDoc(doc(db, 'camps', CAMP_INFO.id)),
    ]);

    if (!pubSnap.exists()) return null;
    const pub = pubSnap.data() as PublicTokenRecord;
    const camp = campSnap.exists()
      ? (campSnap.data() as CampDoc)
      : createEmptyCampDoc();

    return buildTrackingViewFromDocs(pub, camp);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `public_tokens/${token}`);
  }
}

// ---------- Public Registration (Atomic Firestore Transaction) ----------

export async function registerDonor(params: {
  fullName: string;
  mobile: string;
  email?: string;
  isAdult: boolean;
  hasConsent: boolean;
}): Promise<{
  duplicate: boolean;
  donor: Pick<DonorRecord, 'token' | 'queueNumber'>;
}> {
  const cleanName = String(params.fullName || '').trim();
  const cleanMobile = String(params.mobile || '').trim();
  const cleanEmail = String(params.email || '').trim();

  if (cleanName.length < 2) {
    throw new Error('Please enter your full name.');
  }
  if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
    throw new Error(
      'Mobile number must be 10 digits starting with 6, 7, 8, or 9.'
    );
  }
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address or leave it blank.');
  }
  if (!params.isAdult) {
    throw new Error('You must confirm that you are 18 years or older.');
  }
  if (!params.hasConsent) {
    throw new Error('Please accept the operational queue consent checkbox.');
  }

  await ensureCampInitialized();

  const campRef = doc(db, 'camps', CAMP_INFO.id);
  const lockId = `${CAMP_INFO.id}_${cleanMobile}`;
  const lockRef = doc(db, 'mobile_locks', lockId);

  try {
    const txResult = await runTransaction(db, async (tx) => {
      const [campSnap, lockSnap] = await Promise.all([
        tx.get(campRef),
        tx.get(lockRef),
      ]);

      if (lockSnap.exists()) {
        const existingLock = lockSnap.data() as {
          token: string;
          queueNumber: number;
        };
        return {
          duplicate: true,
          donor: {
            token: existingLock.token,
            queueNumber: existingLock.queueNumber,
          },
        };
      }

      const camp = campSnap.exists()
        ? (campSnap.data() as CampDoc)
        : createEmptyCampDoc();

      // Pick a guaranteed unused token via transactional tx.get on /public_tokens/{token}
      let chosenToken = '';
      for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = generateCandidateToken();
        const pubCheck = await tx.get(doc(db, 'public_tokens', candidate));
        if (!pubCheck.exists()) {
          chosenToken = candidate;
          break;
        }
      }
      if (!chosenToken) {
        throw new Error('Could not allocate a unique token. Please retry.');
      }

      const now = new Date().toISOString();
      const nextQueueNumber = camp.nextQueueNumber + 1;
      const nextQueueOrder = camp.nextQueueOrder + 1;
      const hrKey = String(new Date(now).getHours());
      const prevHour = camp.hourlyCounts[hrKey] || {
        registered: 0,
        completed: 0,
      };

      const newDonor: DonorRecord = {
        id: chosenToken,
        campId: CAMP_INFO.id,
        token: chosenToken,
        queueNumber: nextQueueNumber,
        queueOrder: nextQueueOrder,
        fullName: cleanName,
        mobile: cleanMobile,
        email: cleanEmail,
        status: 'waiting',
        isDemo: false,
        registeredAt: now,
        calledAt: null,
        screeningAt: null,
        donationAt: null,
        completedAt: null,
        skippedAt: null,
        updatedAt: now,
        statusHistory: [
          {
            from: null,
            to: 'waiting',
            timestamp: now,
            note: 'Registered online',
          },
        ],
      };

      const newPublicToken: PublicTokenRecord = {
        token: chosenToken,
        campId: CAMP_INFO.id,
        queueNumber: nextQueueNumber,
        queueOrder: nextQueueOrder,
        status: 'waiting',
        isDemo: false,
        registeredAt: now,
        calledAt: null,
        screeningAt: null,
        donationAt: null,
        completedAt: null,
        skippedAt: null,
        updatedAt: now,
      };

      const actId = `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const activity: ActivityEntry = {
        id: actId,
        campId: CAMP_INFO.id,
        token: chosenToken,
        queueNumber: nextQueueNumber,
        action: 'registered',
        fromStatus: null,
        toStatus: 'waiting',
        message: `Token ${chosenToken} (#${nextQueueNumber}) registered and joined waiting queue.`,
        isDemo: false,
        timestamp: now,
      };

      tx.set(doc(db, 'donors', chosenToken), newDonor);
      tx.set(doc(db, 'public_tokens', chosenToken), newPublicToken);
      tx.set(lockRef, {
        campId: CAMP_INFO.id,
        token: chosenToken,
        queueNumber: nextQueueNumber,
        isDemo: false,
        createdAt: now,
      });
      tx.set(doc(db, 'activities', actId), activity);
      tx.update(campRef, {
        nextQueueNumber,
        nextQueueOrder,
        counts: {
          ...camp.counts,
          total: camp.counts.total + 1,
          waiting: camp.counts.waiting + 1,
        },
        waitingQueue: [
          ...(camp.waitingQueue || []),
          { token: chosenToken, queueOrder: nextQueueOrder },
        ],
        hourlyCounts: {
          ...camp.hourlyCounts,
          [hrKey]: {
            registered: prevHour.registered + 1,
            completed: prevHour.completed,
          },
        },
        updatedAt: now,
      });

      return {
        duplicate: false,
        donor: {
          token: chosenToken,
          queueNumber: nextQueueNumber,
        },
      };
    });

    saveLastToken(txResult.donor.token);
    return txResult;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Please') ||
        error.message.includes('Mobile') ||
        error.message.includes('Could not allocate'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'donors');
  }
}

// ---------- Remember Last Token ----------

export function saveLastToken(token: string): void {
  try {
    if (token) {
      localStorage.setItem(LS_LAST_TOKEN_KEY, normalizeTokenInput(token));
    }
  } catch {
    // Ignore storage errors
  }
}

export function getLastToken(): string {
  try {
    return localStorage.getItem(LS_LAST_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

// ---------- Firebase Authentication (Organizer Login & Route Protection) ----------

function mapAuthUserToSession(user: User | null): OrganizerSession | null {
  if (!user || !user.email) return null;
  return {
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified,
    loggedInAt: user.metadata.lastSignInTime || new Date().toISOString(),
  };
}

export function subscribeOrganizerAuth(
  callback: (session: OrganizerSession | null, ready: boolean) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    callback(mapAuthUserToSession(user), true);
  });
}

export async function loginOrganizer(
  email: string,
  password: string
): Promise<OrganizerSession> {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Please enter both organizer email and password.');
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const session = mapAuthUserToSession(cred.user);
    if (!session) throw new Error('Authentication failed.');
    return session;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';

    // Auto-seed the single demo organizer account on first sign-in if Email/Password is enabled
    if (
      (code === 'auth/user-not-found' || code === 'auth/invalid-credential') &&
      cleanEmail === ORGANIZER_DEMO_CREDENTIALS.email.toLowerCase() &&
      password === ORGANIZER_DEMO_CREDENTIALS.password
    ) {
      try {
        const created = await createUserWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );
        const session = mapAuthUserToSession(created.user);
        if (!session) throw new Error('Could not create organizer session.');
        return session;
      } catch (createErr: unknown) {
        const createCode = (createErr as { code?: string })?.code || '';
        if (createCode === 'auth/operation-not-allowed') {
          throw new Error(
            'Email/Password sign-in is disabled in Firebase Authentication. Enable Email/Password in Firebase Console -> Authentication -> Sign-in method, or use Google Sign-In below.'
          );
        }
        throw new Error('Invalid organizer email or password.');
      }
    }

    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Email/Password sign-in is disabled in Firebase Authentication. Enable Email/Password in Firebase Console -> Authentication -> Sign-in method, or use Google Sign-In below.'
      );
    }

    throw new Error('Invalid organizer email or password.');
  }
}

export async function loginOrganizerWithGoogle(): Promise<OrganizerSession> {
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  const session = mapAuthUserToSession(cred.user);
  if (!session) {
    throw new Error('Google sign-in did not return an organizer account.');
  }
  return session;
}

export async function logoutOrganizer(): Promise<void> {
  await signOut(auth);
}

// ---------- Organizer Real-Time Dashboard & Single-Donor Lookup ----------

export function subscribeOrganizerDashboard(
  onUpdate: (snapshot: DashboardSnapshot) => void,
  onError?: (err: Error) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }

  let latestCamp: CampDoc | null = null;
  let latestDonors: DonorRecord[] | null = null;
  let latestActivities: ActivityEntry[] | null = null;

  const emitIfReady = () => {
    if (!latestCamp || !latestDonors || !latestActivities) return;

    const currentlyCalledRaw =
      latestDonors.find((d) => d.status === 'called') || null;

    const safeQueue: OrganizerDonorView[] = latestDonors.map((d) => ({
      ...d,
      maskedMobile: maskMobile(d.mobile),
      queuePosition: getQueuePositionFromCamp(d.queueOrder, d.status, latestCamp!),
    }));

    onUpdate({
      summary: {
        ...latestCamp.counts,
        avgProcessingMinutes: getAvgMinutesFromCamp(latestCamp),
      },
      currentlyCalled: currentlyCalledRaw
        ? {
            ...currentlyCalledRaw,
            maskedMobile: maskMobile(currentlyCalledRaw.mobile),
            queuePosition: null,
          }
        : null,
      donors: safeQueue,
      activities: latestActivities,
      hourlyData: buildHourlyChartData(latestCamp.hourlyCounts || {}),
      hasDemoData: latestDonors.some((d) => d.isDemo),
    });
  };

  void ensureCampInitialized().catch(() => {});

  const unsubCamp = onSnapshot(
    doc(db, 'camps', CAMP_INFO.id),
    (snap) => {
      latestCamp = snap.exists()
        ? (snap.data() as CampDoc)
        : createEmptyCampDoc();
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `camps/${CAMP_INFO.id}`);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );

  const donorsQuery = query(
    collection(db, 'donors'),
    orderBy('queueOrder', 'asc'),
    limit(250)
  );
  const unsubDonors = onSnapshot(
    donorsQuery,
    (snap) => {
      latestDonors = snap.docs
        .map((d) => d.data() as DonorRecord)
        .filter((d) => d.campId === CAMP_INFO.id);
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'donors');
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );

  const activitiesQuery = query(
    collection(db, 'activities'),
    orderBy('timestamp', 'desc'),
    limit(30)
  );
  const unsubActivities = onSnapshot(
    activitiesQuery,
    (snap) => {
      latestActivities = snap.docs
        .map((d) => d.data() as ActivityEntry)
        .filter((a) => a.campId === CAMP_INFO.id);
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'activities');
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );

  return () => {
    unsubCamp();
    unsubDonors();
    unsubActivities();
  };
}

/**
 * Reads ONLY the single /donors/{token} doc + /camps/{campId} doc for QR Check-in.
 */
export async function getDonorByTokenForOrganizer(
  tokenInput: string
): Promise<OrganizerDonorView | null> {
  const token = normalizeTokenInput(tokenInput);
  if (!token) return null;

  try {
    const [donorSnap, campSnap] = await Promise.all([
      getDoc(doc(db, 'donors', token)),
      getDoc(doc(db, 'camps', CAMP_INFO.id)),
    ]);

    if (!donorSnap.exists()) return null;
    const donor = donorSnap.data() as DonorRecord;
    const camp = campSnap.exists()
      ? (campSnap.data() as CampDoc)
      : createEmptyCampDoc();

    return {
      ...donor,
      maskedMobile: maskMobile(donor.mobile),
      queuePosition: getQueuePositionFromCamp(donor.queueOrder, donor.status, camp),
      hasCurrentlyCalled:
        Boolean(camp.currentlyCalledToken) &&
        camp.currentlyCalledToken !== donor.token,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `donors/${token}`);
  }
}

// ---------- Atomic Queue Transitions (Proper tx.get Reads Only) ----------

function applyTransitionInMemory(
  current: DonorRecord,
  targetStatus: QueueStatus,
  camp: CampDoc,
  now: string,
  note: string
): {
  updatedDonor: DonorRecord;
  updatedPublicToken: PublicTokenRecord;
  campPatch: Partial<CampDoc>;
} {
  let nextQueueOrder = camp.nextQueueOrder;
  let newOrderForDonor = current.queueOrder;

  let waitingQueue = [...(camp.waitingQueue || [])];
  if (current.status === 'waiting') {
    waitingQueue = waitingQueue.filter((item) => item.token !== current.token);
  }

  if (targetStatus === 'waiting') {
    // skipped -> waiting MUST go to the back of the queue
    if (current.status === 'skipped') {
      nextQueueOrder += 1;
      newOrderForDonor = nextQueueOrder;
    }
    waitingQueue = waitingQueue.filter((item) => item.token !== current.token);
    waitingQueue.push({ token: current.token, queueOrder: newOrderForDonor });
  }

  let currentlyCalledToken = camp.currentlyCalledToken;
  if (current.status === 'called') {
    currentlyCalledToken = null;
  }
  if (targetStatus === 'called') {
    currentlyCalledToken = current.token;
  }

  const counts = { ...camp.counts };
  counts[current.status] = Math.max(0, counts[current.status] - 1);
  counts[targetStatus] = counts[targetStatus] + 1;

  let totalDurationMinutes = camp.totalDurationMinutes;
  let durationSampleCount = camp.durationSampleCount;
  const hourlyCounts = { ...(camp.hourlyCounts || {}) };

  if (targetStatus === 'completed') {
    if (current.calledAt) {
      const diffMins = Math.max(
        1,
        (new Date(now).getTime() - new Date(current.calledAt).getTime()) / 60000
      );
      totalDurationMinutes += diffMins;
      durationSampleCount += 1;
    }
    const hrKey = String(new Date(now).getHours());
    const prevHour = hourlyCounts[hrKey] || { registered: 0, completed: 0 };
    hourlyCounts[hrKey] = {
      registered: prevHour.registered,
      completed: prevHour.completed + 1,
    };
  }

  const updatedDonor: DonorRecord = {
    ...current,
    status: targetStatus,
    queueOrder: newOrderForDonor,
    updatedAt: now,
    calledAt: targetStatus === 'called' ? now : current.calledAt,
    screeningAt: targetStatus === 'screening' ? now : current.screeningAt,
    donationAt: targetStatus === 'donation' ? now : current.donationAt,
    completedAt: targetStatus === 'completed' ? now : current.completedAt,
    skippedAt: targetStatus === 'skipped' ? now : current.skippedAt,
    statusHistory: [
      ...(current.statusHistory || []),
      {
        from: current.status,
        to: targetStatus,
        timestamp: now,
        note: note || `Moved to ${targetStatus}`,
      },
    ],
  };

  const updatedPublicToken: PublicTokenRecord = {
    token: updatedDonor.token,
    campId: updatedDonor.campId,
    queueNumber: updatedDonor.queueNumber,
    queueOrder: updatedDonor.queueOrder,
    status: updatedDonor.status,
    isDemo: updatedDonor.isDemo,
    registeredAt: updatedDonor.registeredAt,
    calledAt: updatedDonor.calledAt,
    screeningAt: updatedDonor.screeningAt,
    donationAt: updatedDonor.donationAt,
    completedAt: updatedDonor.completedAt,
    skippedAt: updatedDonor.skippedAt,
    updatedAt: updatedDonor.updatedAt,
  };

  return {
    updatedDonor,
    updatedPublicToken,
    campPatch: {
      nextQueueOrder,
      currentlyCalledToken,
      counts,
      waitingQueue,
      totalDurationMinutes,
      durationSampleCount,
      hourlyCounts,
      updatedAt: now,
    },
  };
}

let inFlightAction = false;

/**
 * Transitions a single donor atomically using tx.get(docRef) reads only.
 * Enforces VALID_TRANSITIONS, single "called" lock, and skipped -> back of queue.
 */
export async function transitionDonorStatus(
  donorTokenId: string,
  targetStatus: QueueStatus,
  note = ''
): Promise<DonorRecord> {
  if (inFlightAction) {
    throw new Error('Action already in progress. Please wait a moment.');
  }
  inFlightAction = true;

  const campRef = doc(db, 'camps', CAMP_INFO.id);
  const donorRef = doc(db, 'donors', donorTokenId);
  const pubRef = doc(db, 'public_tokens', donorTokenId);

  try {
    const updatedDonor = await runTransaction(db, async (tx) => {
      const [campSnap, donorSnap, pubSnap] = await Promise.all([
        tx.get(campRef),
        tx.get(donorRef),
        tx.get(pubRef),
      ]);

      if (!campSnap.exists() || !donorSnap.exists() || !pubSnap.exists()) {
        throw new Error('Donor or camp record not found.');
      }

      const camp = campSnap.data() as CampDoc;
      const current = donorSnap.data() as DonorRecord;

      const allowed = VALID_TRANSITIONS[current.status] || [];
      if (!allowed.includes(targetStatus)) {
        throw new Error(
          `Invalid transition from "${current.status}" to "${targetStatus}".`
        );
      }

      if (
        targetStatus === 'called' &&
        camp.currentlyCalledToken &&
        camp.currentlyCalledToken !== current.token
      ) {
        throw new Error(
          `Token ${camp.currentlyCalledToken} is currently called. Start screening, skip, or send them back first.`
        );
      }

      const now = new Date().toISOString();
      const { updatedDonor: nextDonor, updatedPublicToken, campPatch } =
        applyTransitionInMemory(current, targetStatus, camp, now, note);

      const actId = `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const activity: ActivityEntry = {
        id: actId,
        campId: CAMP_INFO.id,
        token: nextDonor.token,
        queueNumber: nextDonor.queueNumber,
        action: `status_${targetStatus}`,
        fromStatus: current.status,
        toStatus: targetStatus,
        message: `Token ${nextDonor.token} moved from ${current.status} to ${targetStatus}.`,
        isDemo: Boolean(nextDonor.isDemo),
        timestamp: now,
      };

      tx.update(donorRef, {
        status: nextDonor.status,
        queueOrder: nextDonor.queueOrder,
        calledAt: nextDonor.calledAt,
        screeningAt: nextDonor.screeningAt,
        donationAt: nextDonor.donationAt,
        completedAt: nextDonor.completedAt,
        skippedAt: nextDonor.skippedAt,
        updatedAt: nextDonor.updatedAt,
        statusHistory: nextDonor.statusHistory,
      });

      tx.update(pubRef, {
        status: updatedPublicToken.status,
        queueOrder: updatedPublicToken.queueOrder,
        calledAt: updatedPublicToken.calledAt,
        screeningAt: updatedPublicToken.screeningAt,
        donationAt: updatedPublicToken.donationAt,
        completedAt: updatedPublicToken.completedAt,
        skippedAt: updatedPublicToken.skippedAt,
        updatedAt: updatedPublicToken.updatedAt,
      });

      tx.update(campRef, campPatch);
      tx.set(doc(db, 'activities', actId), activity);

      return nextDonor;
    });

    return updatedDonor;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Invalid transition') ||
        error.message.includes('currently called') ||
        error.message.includes('not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `donors/${donorTokenId}`);
  } finally {
    inFlightAction = false;
  }
}

/**
 * Atomically picks the earliest waiting donor from camp.waitingQueue using
 * tx.get(campRef) + tx.get(donorRef) + tx.get(pubRef).
 * Concurrent clicks by two organizers can NEVER call the same donor twice.
 */
export async function callNextDonor(): Promise<DonorRecord> {
  if (inFlightAction) {
    throw new Error('Call action already in progress. Please wait.');
  }
  inFlightAction = true;

  const campRef = doc(db, 'camps', CAMP_INFO.id);

  try {
    const calledDonor = await runTransaction(db, async (tx) => {
      const campSnap = await tx.get(campRef);
      if (!campSnap.exists()) {
        throw new Error('Camp data not initialized.');
      }

      const camp = campSnap.data() as CampDoc;
      if (camp.currentlyCalledToken) {
        throw new Error(
          `Token ${camp.currentlyCalledToken} is already called. Process them before calling next.`
        );
      }

      const sortedWaiting = [...(camp.waitingQueue || [])].sort(
        (a, b) => a.queueOrder - b.queueOrder
      );
      if (sortedWaiting.length === 0) {
        throw new Error('No donors are currently waiting in the queue.');
      }

      const nextToken = sortedWaiting[0].token;
      const donorRef = doc(db, 'donors', nextToken);
      const pubRef = doc(db, 'public_tokens', nextToken);

      const [donorSnap, pubSnap] = await Promise.all([
        tx.get(donorRef),
        tx.get(pubRef),
      ]);

      if (!donorSnap.exists() || !pubSnap.exists()) {
        throw new Error(`Waiting donor ${nextToken} record not found.`);
      }

      const current = donorSnap.data() as DonorRecord;
      if (current.status !== 'waiting') {
        throw new Error(`Token ${nextToken} is no longer waiting.`);
      }

      const now = new Date().toISOString();
      const { updatedDonor, updatedPublicToken, campPatch } =
        applyTransitionInMemory(
          current,
          'called',
          camp,
          now,
          'Called next in queue'
        );

      const actId = `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const activity: ActivityEntry = {
        id: actId,
        campId: CAMP_INFO.id,
        token: updatedDonor.token,
        queueNumber: updatedDonor.queueNumber,
        action: 'status_called',
        fromStatus: 'waiting',
        toStatus: 'called',
        message: `Token ${updatedDonor.token} moved from waiting to called.`,
        isDemo: Boolean(updatedDonor.isDemo),
        timestamp: now,
      };

      tx.update(donorRef, {
        status: updatedDonor.status,
        queueOrder: updatedDonor.queueOrder,
        calledAt: updatedDonor.calledAt,
        screeningAt: updatedDonor.screeningAt,
        donationAt: updatedDonor.donationAt,
        completedAt: updatedDonor.completedAt,
        skippedAt: updatedDonor.skippedAt,
        updatedAt: updatedDonor.updatedAt,
        statusHistory: updatedDonor.statusHistory,
      });

      tx.update(pubRef, {
        status: updatedPublicToken.status,
        queueOrder: updatedPublicToken.queueOrder,
        calledAt: updatedPublicToken.calledAt,
        screeningAt: updatedPublicToken.screeningAt,
        donationAt: updatedPublicToken.donationAt,
        completedAt: updatedPublicToken.completedAt,
        skippedAt: updatedPublicToken.skippedAt,
        updatedAt: updatedPublicToken.updatedAt,
      });

      tx.update(campRef, campPatch);
      tx.set(doc(db, 'activities', actId), activity);

      return updatedDonor;
    });

    return calledDonor;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already called') ||
        error.message.includes('No donors') ||
        error.message.includes('not initialized') ||
        error.message.includes('no longer waiting'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `camps/${CAMP_INFO.id}`);
  } finally {
    inFlightAction = false;
  }
}

// ---------- Insights Aggregated Metrics (Single-Doc Read, ZERO PII) ----------

export async function getInsightsMetrics(): Promise<InsightsMetrics> {
  const camp = await ensureCampInitialized();

  let peakHour = 'N/A';
  let peakHourCount = 0;
  for (const [hrStr, bucket] of Object.entries(camp.hourlyCounts || {})) {
    const count = bucket.registered || 0;
    if (count > peakHourCount) {
      peakHourCount = count;
      const hr = Number(hrStr);
      peakHour =
        hr < 12 ? `${hr}:00 AM` : hr === 12 ? '12:00 PM' : `${hr - 12}:00 PM`;
    }
  }

  const stageLoads = [
    { stage: 'Waiting Queue', count: camp.counts.waiting },
    { stage: 'Called Desk', count: camp.counts.called },
    { stage: 'Screening Desk', count: camp.counts.screening },
    { stage: 'Donation Chairs', count: camp.counts.donation },
  ].sort((a, b) => b.count - a.count);

  const bottleneckStage =
    camp.counts.total === 0
      ? 'No active load yet'
      : stageLoads[0].count > 0
      ? stageLoads[0].stage
      : 'None (All completed)';

  return {
    totalRegistered: camp.counts.total,
    waitingCount: camp.counts.waiting,
    calledCount: camp.counts.called,
    screeningCount: camp.counts.screening,
    donationCount: camp.counts.donation,
    completedCount: camp.counts.completed,
    skippedCount: camp.counts.skipped,
    activeCount:
      camp.counts.called + camp.counts.screening + camp.counts.donation,
    avgProcessingMinutes: getAvgMinutesFromCamp(camp),
    peakHour,
    peakHourCount,
    bottleneckStage,
  };
}

// ---------- Demo Data Load, Safe Demo Reset & Simulate Progress ----------

const DEMO_NAMES = [
  'Aarav Sharma',
  'Diya Nair',
  'Karthik Rao',
  'Sneha Kulkarni',
  'Rohan Verma',
  'Ananya Iyer',
  'Vikram Gowda',
  'Meera Krishnan',
  'Siddharth Joshi',
  'Pooja Shetty',
  'Arjun Deshmukh',
  'Nandini Hegde',
  'Pranav Menon',
  'Kavya Reddy',
  'Rahul Bhat',
  'Ishita Sen',
  'Varun Kapoor',
  'Divya Murthy',
  'Nikhil Patil',
  'Tanvi Agarwal',
  'Aditya Narayan',
  'Shruti Bansal',
  'Harish Babu',
  'Ritika Das',
  'Manish Tiwari',
];

function makeCampTimestamp(hour: number, minute: number): string {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export async function loadDemoData(): Promise<{
  alreadyLoaded: boolean;
  added: number;
}> {
  await ensureCampInitialized();

  try {
    const existingDemoSnap = await getDocs(
      query(collection(db, 'donors'), where('isDemo', '==', true), limit(1))
    );
    if (!existingDemoSnap.empty) {
      return { alreadyLoaded: true, added: 0 };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'donors');
  }

  const campRef = doc(db, 'camps', CAMP_INFO.id);
  const campSnap = await getDoc(campRef);
  const camp = campSnap.exists()
    ? (campSnap.data() as CampDoc)
    : createEmptyCampDoc();

  const usedTokens = new Set<string>();
  let nextQueueNumber = camp.nextQueueNumber;
  let nextQueueOrder = camp.nextQueueOrder;
  const counts = { ...camp.counts };
  const waitingQueue = [...(camp.waitingQueue || [])];
  const hourlyCounts = { ...(camp.hourlyCounts || {}) };
  let totalDurationMinutes = camp.totalDurationMinutes;
  let durationSampleCount = camp.durationSampleCount;
  let currentlyCalledToken = camp.currentlyCalledToken;

  const hasRealCalled = Boolean(camp.currentlyCalledToken);
  const statusPlan: QueueStatus[] = [
    ...Array<QueueStatus>(10).fill('completed'),
    ...Array<QueueStatus>(2).fill('donation'),
    ...Array<QueueStatus>(2).fill('screening'),
    hasRealCalled ? 'waiting' : 'called',
    ...Array<QueueStatus>(8).fill('waiting'),
    ...Array<QueueStatus>(2).fill('skipped'),
  ];

  const durations = [7, 9, 8, 10, 6, 8, 11, 7, 9, 8];
  const batch = writeBatch(db);
  let added = 0;

  for (let i = 0; i < 25; i++) {
    nextQueueNumber += 1;
    nextQueueOrder += 1;

    let token = generateCandidateToken();
    while (usedTokens.has(token)) {
      token = generateCandidateToken();
    }
    usedTokens.add(token);

    const status = statusPlan[i];
    const regHour = 9 + Math.floor((i * 6) / 25);
    const regMin = (i * 17) % 55;
    const regTime = makeCampTimestamp(regHour, regMin);

    let calledAt: string | null = null;
    let screeningAt: string | null = null;
    let donationAt: string | null = null;
    let completedAt: string | null = null;
    let skippedAt: string | null = null;

    const history: StatusHistoryEntry[] = [
      { from: null, to: 'waiting', timestamp: regTime, note: 'Demo registration' },
    ];

    if (['called', 'screening', 'donation', 'completed'].includes(status)) {
      calledAt = new Date(new Date(regTime).getTime() + 4 * 60000).toISOString();
      history.push({ from: 'waiting', to: 'called', timestamp: calledAt, note: 'Called to desk' });
    }
    if (['screening', 'donation', 'completed'].includes(status)) {
      screeningAt = new Date(
        new Date(calledAt as string).getTime() + 2 * 60000
      ).toISOString();
      history.push({ from: 'called', to: 'screening', timestamp: screeningAt, note: 'Screening started' });
    }
    if (['donation', 'completed'].includes(status)) {
      donationAt = new Date(
        new Date(screeningAt as string).getTime() + 3 * 60000
      ).toISOString();
      history.push({ from: 'screening', to: 'donation', timestamp: donationAt, note: 'Donation started' });
    }
    if (status === 'completed') {
      const totalMins = durations[i % durations.length];
      completedAt = new Date(
        new Date(calledAt as string).getTime() + totalMins * 60000
      ).toISOString();
      history.push({ from: 'donation', to: 'completed', timestamp: completedAt, note: 'Visit completed' });
      totalDurationMinutes += totalMins;
      durationSampleCount += 1;
    }
    if (status === 'skipped') {
      skippedAt = new Date(new Date(regTime).getTime() + 6 * 60000).toISOString();
      history.push({ from: 'waiting', to: 'skipped', timestamp: skippedAt, note: 'Skipped when unavailable' });
    }

    const mobile = `98${String(10000000 + i * 31729).slice(0, 8)}`;
    const updatedAt =
      completedAt || donationAt || screeningAt || calledAt || skippedAt || regTime;

    const donor: DonorRecord = {
      id: token,
      campId: CAMP_INFO.id,
      token,
      queueNumber: nextQueueNumber,
      queueOrder: nextQueueOrder,
      fullName: DEMO_NAMES[i] || `Demo Donor ${i + 1}`,
      mobile,
      email: `demo.donor${i + 1}@example.test`,
      status,
      isDemo: true,
      registeredAt: regTime,
      calledAt,
      screeningAt,
      donationAt,
      completedAt,
      skippedAt,
      updatedAt,
      statusHistory: history,
    };

    const pubToken: PublicTokenRecord = {
      token,
      campId: CAMP_INFO.id,
      queueNumber: nextQueueNumber,
      queueOrder: nextQueueOrder,
      status,
      isDemo: true,
      registeredAt: regTime,
      calledAt,
      screeningAt,
      donationAt,
      completedAt,
      skippedAt,
      updatedAt,
    };

    batch.set(doc(db, 'donors', token), donor);
    batch.set(doc(db, 'public_tokens', token), pubToken);
    batch.set(doc(db, 'mobile_locks', `${CAMP_INFO.id}_${mobile}`), {
      campId: CAMP_INFO.id,
      token,
      queueNumber: nextQueueNumber,
      isDemo: true,
      createdAt: regTime,
    });

    counts.total += 1;
    counts[status] += 1;
    if (status === 'waiting') {
      waitingQueue.push({ token, queueOrder: nextQueueOrder });
    }
    if (status === 'called') {
      currentlyCalledToken = token;
    }

    const regHrKey = String(new Date(regTime).getHours());
    const regBucket = hourlyCounts[regHrKey] || { registered: 0, completed: 0 };
    hourlyCounts[regHrKey] = {
      registered: regBucket.registered + 1,
      completed: regBucket.completed,
    };
    if (completedAt) {
      const compHrKey = String(new Date(completedAt).getHours());
      const compBucket = hourlyCounts[compHrKey] || {
        registered: 0,
        completed: 0,
      };
      hourlyCounts[compHrKey] = {
        registered: compBucket.registered,
        completed: compBucket.completed + 1,
      };
    }

    added += 1;
  }

  const now = new Date().toISOString();
  const actId = `act_demo_${Date.now()}`;
  const demoActivity: ActivityEntry = {
    id: actId,
    campId: CAMP_INFO.id,
    token: 'DEMO',
    queueNumber: null,
    action: 'demo_loaded',
    fromStatus: null,
    toStatus: null,
    message: 'Loaded 25 fictional demo donors across all queue stages.',
    isDemo: true,
    timestamp: now,
  };

  batch.set(doc(db, 'activities', actId), demoActivity);
  batch.update(campRef, {
    nextQueueNumber,
    nextQueueOrder,
    currentlyCalledToken,
    counts,
    waitingQueue,
    totalDurationMinutes,
    durationSampleCount,
    hourlyCounts,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'donors');
  }

  return { alreadyLoaded: false, added };
}

/**
 * Deletes ONLY demo records (isDemo === true) and recomputes camp aggregates
 * strictly from remaining real donor records.
 */
export async function resetDemoData(): Promise<{ removed: number }> {
  try {
    const [demoDonorsSnap, realDonorsSnap, demoLocksSnap, demoActsSnap] =
      await Promise.all([
        getDocs(
          query(collection(db, 'donors'), where('isDemo', '==', true), limit(120))
        ),
        getDocs(
          query(collection(db, 'donors'), where('isDemo', '==', false), limit(250))
        ),
        getDocs(
          query(
            collection(db, 'mobile_locks'),
            where('isDemo', '==', true),
            limit(120)
          )
        ),
        getDocs(
          query(
            collection(db, 'activities'),
            where('isDemo', '==', true),
            limit(120)
          )
        ),
      ]);

    const realDonors = realDonorsSnap.docs.map((d) => d.data() as DonorRecord);

    const counts: CampDoc['counts'] = {
      total: realDonors.length,
      waiting: 0,
      called: 0,
      screening: 0,
      donation: 0,
      completed: 0,
      skipped: 0,
    };
    const waitingQueue: WaitingQueueItem[] = [];
    const hourlyCounts: Record<string, { registered: number; completed: number }> =
      {};
    let nextQueueNumber = 0;
    let nextQueueOrder = 0;
    let currentlyCalledToken: string | null = null;
    let totalDurationMinutes = 0;
    let durationSampleCount = 0;

    for (const d of realDonors) {
      counts[d.status] += 1;
      nextQueueNumber = Math.max(nextQueueNumber, d.queueNumber);
      nextQueueOrder = Math.max(nextQueueOrder, d.queueOrder);

      if (d.status === 'waiting') {
        waitingQueue.push({ token: d.token, queueOrder: d.queueOrder });
      }
      if (d.status === 'called') {
        currentlyCalledToken = d.token;
      }
      if (d.status === 'completed' && d.calledAt && d.completedAt) {
        totalDurationMinutes += Math.max(
          1,
          (new Date(d.completedAt).getTime() - new Date(d.calledAt).getTime()) /
            60000
        );
        durationSampleCount += 1;
      }

      const regHrKey = String(new Date(d.registeredAt).getHours());
      const regBucket = hourlyCounts[regHrKey] || { registered: 0, completed: 0 };
      hourlyCounts[regHrKey] = {
        registered: regBucket.registered + 1,
        completed: regBucket.completed,
      };
      if (d.completedAt) {
        const compHrKey = String(new Date(d.completedAt).getHours());
        const compBucket = hourlyCounts[compHrKey] || {
          registered: 0,
          completed: 0,
        };
        hourlyCounts[compHrKey] = {
          registered: compBucket.registered,
          completed: compBucket.completed + 1,
        };
      }
    }

    const batch = writeBatch(db);

    for (const d of demoDonorsSnap.docs) {
      batch.delete(d.ref);
      batch.delete(doc(db, 'public_tokens', d.id));
    }
    for (const lockDoc of demoLocksSnap.docs) {
      batch.delete(lockDoc.ref);
    }
    for (const actDoc of demoActsSnap.docs) {
      batch.delete(actDoc.ref);
    }

    batch.update(doc(db, 'camps', CAMP_INFO.id), {
      nextQueueNumber,
      nextQueueOrder,
      currentlyCalledToken,
      counts,
      waitingQueue,
      totalDurationMinutes,
      durationSampleCount,
      hourlyCounts,
      updatedAt: new Date().toISOString(),
    });

    await batch.commit();
    return { removed: demoDonorsSnap.size };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'donors');
  }
}

/**
 * Organizer-only test reset: deletes EVERY donor, public_token, mobile_lock, and
 * activity for the camp in chunked batches, and resets camp counters/queue/lock.
 */
export async function clearAllCampRegistrations(): Promise<{
  removedDonors: number;
}> {
  let removedDonors = 0;

  try {
    const deleteCollectionForCamp = async (
      colName: 'donors' | 'public_tokens' | 'mobile_locks' | 'activities'
    ): Promise<number> => {
      let deletedCount = 0;
      while (true) {
        const snap = await getDocs(
          query(
            collection(db, colName),
            where('campId', '==', CAMP_INFO.id),
            limit(150)
          )
        );
        if (snap.empty) break;

        const batch = writeBatch(db);
        for (const d of snap.docs) {
          batch.delete(d.ref);
          if (colName === 'donors') {
            const donorData = d.data() as DonorRecord;
            batch.delete(doc(db, 'public_tokens', d.id));
            if (donorData.mobile) {
              batch.delete(
                doc(db, 'mobile_locks', `${CAMP_INFO.id}_${donorData.mobile}`)
              );
            }
          }
          deletedCount += 1;
        }
        await batch.commit();
      }
      return deletedCount;
    };

    removedDonors = await deleteCollectionForCamp('donors');
    await Promise.all([
      deleteCollectionForCamp('public_tokens'),
      deleteCollectionForCamp('mobile_locks'),
      deleteCollectionForCamp('activities'),
    ]);

    const campRef = doc(db, 'camps', CAMP_INFO.id);
    const now = new Date().toISOString();
    const campSnap = await getDoc(campRef);

    if (campSnap.exists()) {
      const batch = writeBatch(db);
      batch.update(campRef, {
        nextQueueNumber: 0,
        nextQueueOrder: 0,
        currentlyCalledToken: null,
        counts: {
          total: 0,
          waiting: 0,
          called: 0,
          screening: 0,
          donation: 0,
          completed: 0,
          skipped: 0,
        },
        totalDurationMinutes: 0,
        durationSampleCount: 0,
        waitingQueue: [],
        hourlyCounts: {},
        updatedAt: now,
      });
      await batch.commit();
    } else {
      await setDoc(campRef, createEmptyCampDoc());
    }

    return { removedDonors };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'donors');
  }
}

/**
 * Advances one donor one realistic step forward using minimal scoped queries.
 */
export async function simulateNextDonorProgress(): Promise<DonorRecord> {
  try {
    const inDonation = await getDocs(
      query(
        collection(db, 'donors'),
        where('status', '==', 'donation'),
        limit(25)
      )
    );
    if (!inDonation.empty) {
      const nextDoc = [...inDonation.docs].sort(
        (a, b) =>
          ((a.data() as DonorRecord).queueOrder || 0) -
          ((b.data() as DonorRecord).queueOrder || 0)
      )[0];
      return transitionDonorStatus(
        nextDoc.id,
        'completed',
        'Simulated completion'
      );
    }

    const inScreening = await getDocs(
      query(
        collection(db, 'donors'),
        where('status', '==', 'screening'),
        limit(25)
      )
    );
    if (!inScreening.empty) {
      const nextDoc = [...inScreening.docs].sort(
        (a, b) =>
          ((a.data() as DonorRecord).queueOrder || 0) -
          ((b.data() as DonorRecord).queueOrder || 0)
      )[0];
      return transitionDonorStatus(
        nextDoc.id,
        'donation',
        'Simulated move to donation'
      );
    }

    const campSnap = await getDoc(doc(db, 'camps', CAMP_INFO.id));
    const camp = campSnap.exists() ? (campSnap.data() as CampDoc) : null;
    if (camp?.currentlyCalledToken) {
      return transitionDonorStatus(
        camp.currentlyCalledToken,
        'screening',
        'Simulated screening check-in'
      );
    }

    return callNextDonor();
  } catch (error) {
    if (error instanceof Error && error.message.includes('No donors')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, 'donors');
  }
}
