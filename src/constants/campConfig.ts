/**
 * Seeded camp configuration, queue state machine rules, and visual metadata.
 * Kept in one constants file so all pages share identical camp details and rules.
 */

export type QueueStatus =
  | 'waiting'
  | 'called'
  | 'screening'
  | 'donation'
  | 'completed'
  | 'skipped';

// Helper computes tomorrow's readable date dynamically for the exhibition demo
function getTomorrowDateLabel(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return tomorrow.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const CAMP_INFO = {
  id: 'hq-camp-2026',
  name: 'HealthQueue Community Blood Donation Camp',
  venue: 'AMC Engineering College Auditorium',
  city: 'Bengaluru',
  fullLocation: 'AMC Engineering College Auditorium, Bengaluru',
  dateLabel: `Tomorrow (${getTomorrowDateLabel()})`,
  timeLabel: '9:00 AM to 4:00 PM',
  scheduleText: 'Tomorrow, 9:00 AM – 4:00 PM',
  contactEmail: 'organizer@healthqueue.demo',
  helpDeskNote: 'Registration & Check-in Desk at Auditorium Main Foyer',
} as const;

export const ORGANIZER_DEMO_CREDENTIALS = {
  email: 'organizer@healthqueue.demo',
  password: 'HealthQueue@2026',
} as const;

export const MANDATORY_DISCLAIMER =
  'HealthQueue is an operational tool. Medical screening and eligibility are decided only by qualified healthcare professionals.';

export const MEDICAL_REFUSAL_MESSAGE =
  "I can't give medical advice or decide eligibility. Please speak to the medical staff at the camp.";

export const QUEUE_STATUSES: QueueStatus[] = [
  'waiting',
  'called',
  'screening',
  'donation',
  'completed',
  'skipped',
];

// Enforced queue state machine transitions
export const VALID_TRANSITIONS: Record<QueueStatus, QueueStatus[]> = {
  waiting: ['called', 'skipped'],
  called: ['screening', 'skipped', 'waiting'],
  screening: ['donation', 'skipped'],
  donation: ['completed'],
  skipped: ['waiting'],
  completed: [], // Final state
};

export const STEPPER_STAGES: QueueStatus[] = [
  'waiting',
  'called',
  'screening',
  'donation',
  'completed',
];

export interface StatusMeta {
  label: string;
  badgeClass: string;
  dotClass: string;
  chartColor: string;
  friendlyMessage: string;
}

export const STATUS_META: Record<QueueStatus, StatusMeta> = {
  waiting: {
    label: 'Waiting',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    chartColor: '#F59E0B',
    friendlyMessage:
      'You are in the waiting queue. Please stay near the auditorium foyer and watch your token status.',
  },
  called: {
    label: 'Called',
    badgeClass: 'bg-red-50 text-[#D62839] border-red-200',
    dotClass: 'bg-[#D62839]',
    chartColor: '#D62839',
    friendlyMessage:
      'Your token is being called now! Please proceed to the check-in desk immediately.',
  },
  screening: {
    label: 'Screening',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    dotClass: 'bg-blue-500',
    chartColor: '#3B82F6',
    friendlyMessage:
      'You are currently at the medical screening stage with qualified healthcare staff.',
  },
  donation: {
    label: 'Donation',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    dotClass: 'bg-purple-500',
    chartColor: '#8B5CF6',
    friendlyMessage:
      'Donation is currently in progress. Thank you for participating in the camp.',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'bg-teal-50 text-[#2A9D8F] border-teal-200',
    dotClass: 'bg-[#2A9D8F]',
    chartColor: '#2A9D8F',
    friendlyMessage:
      'Your camp visit is complete! Thank you for taking part in the HealthQueue blood donation camp.',
  },
  skipped: {
    label: 'Skipped',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    dotClass: 'bg-slate-400',
    chartColor: '#64748B',
    friendlyMessage:
      'Your token was skipped because you were unavailable when called. Please visit the check-in desk to re-join the back of the queue.',
  },
};
