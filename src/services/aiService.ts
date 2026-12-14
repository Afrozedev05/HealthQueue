/**
 * aiService.ts
 * ---------------------------------------------------------------------------
 * Handles AI calls through the server-side proxy routes (/api/ai/*) with zero
 * client-side API keys and strict zero-PII guarantees:
 * 1. Operational Insights: sends ONLY aggregated numeric metrics to /api/ai/insights.
 *    Falls back to "Rule-based analysis (AI not connected)" when unavailable.
 * 2. Floating Assistant: enforces medical/eligibility refusal immediately, sends
 *    ONLY seeded camp data + optional single non-personal token status to /api/ai/chat.
 *    Falls back to "Basic FAQ mode (AI not connected)" when unavailable.
 * ---------------------------------------------------------------------------
 */

import {
  CAMP_INFO,
  MEDICAL_REFUSAL_MESSAGE,
  STATUS_META,
} from '../constants/campConfig';
import {
  getDonorTrackingView,
  getPublicCampSummary,
  type DonorTrackingView,
  type InsightsMetrics,
  type PublicCampSummary,
} from './dataService';

export interface InsightsResult {
  isAI: boolean;
  label: string;
  suggestions: string[];
}

export interface AssistantResult {
  isAI: boolean;
  modeLabel: string;
  reply: string;
}

const CLIENT_AI_TIMEOUT_MS = 8000;

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = CLIENT_AI_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkAiConnectionStatus(): Promise<boolean> {
  try {
    const res = await fetchWithTimeout('/api/ai/status', {}, 5000);
    if (!res.ok) return false;
    const data = (await res.json()) as { connected?: boolean };
    return Boolean(data.connected);
  } catch {
    return false;
  }
}

// ---------- 1. Organizer Operational Insights ----------

export async function generateOperationalInsights(
  metrics: InsightsMetrics
): Promise<InsightsResult> {
  // Strictly aggregate-only payload (ZERO donor names, mobiles, or tokens)
  const safeAggregate = {
    totalRegistered: Number(metrics.totalRegistered || 0),
    waitingCount: Number(metrics.waitingCount || 0),
    calledCount: Number(metrics.calledCount || 0),
    screeningCount: Number(metrics.screeningCount || 0),
    donationCount: Number(metrics.donationCount || 0),
    completedCount: Number(metrics.completedCount || 0),
    skippedCount: Number(metrics.skippedCount || 0),
    avgProcessingMinutes: Number(metrics.avgProcessingMinutes || 8),
    peakHour: String(metrics.peakHour || 'N/A'),
    bottleneckStage: String(metrics.bottleneckStage || 'None'),
  };

  try {
    const res = await fetchWithTimeout('/api/ai/insights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metrics: safeAggregate }),
    });

    if (res.ok) {
      const data = (await res.json()) as { suggestions?: string[] };
      if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
        return {
          isAI: true,
          label: 'AI-Assisted Insights (Gemini)',
          suggestions: data.suggestions.slice(0, 5),
        };
      }
    }
  } catch {
    // Fall through cleanly to deterministic rule-based analysis
  }

  return {
    isAI: false,
    label: 'Rule-based analysis (AI not connected)',
    suggestions: buildRuleBasedInsights(safeAggregate),
  };
}

function buildRuleBasedInsights(safeAggregate: {
  totalRegistered: number;
  waitingCount: number;
  calledCount: number;
  screeningCount: number;
  donationCount: number;
  completedCount: number;
  skippedCount: number;
  avgProcessingMinutes: number;
  peakHour: string;
  bottleneckStage: string;
}): string[] {
  const suggestions: string[] = [];

  if (safeAggregate.totalRegistered === 0) {
    suggestions.push(
      'No registrations yet. Load Demo Data or share the registration QR at the auditorium entrance to begin tracking.'
    );
    suggestions.push(
      'Keep the QR Check-in scanner open at the front desk so arriving donors can be checked in promptly.'
    );
    suggestions.push(
      'Ensure only one donor remains in the Called stage at a time to prevent check-in desk crowding.'
    );
    return suggestions;
  }

  if (safeAggregate.waitingCount >= 6) {
    suggestions.push(
      `Waiting queue currently has ${safeAggregate.waitingCount} donors. Call the next waiting donor as soon as a screening desk becomes free.`
    );
  } else {
    suggestions.push(
      `Waiting queue is manageable (${safeAggregate.waitingCount} waiting). Maintain steady desk pacing around ${safeAggregate.avgProcessingMinutes} minutes per donor.`
    );
  }

  if (safeAggregate.calledCount === 0 && safeAggregate.waitingCount > 0) {
    suggestions.push(
      'No donor is currently called while donors are waiting. Click "Call Next Donor" on the dashboard to keep queue flow moving.'
    );
  }

  if (safeAggregate.skippedCount >= 2) {
    suggestions.push(
      `${safeAggregate.skippedCount} donors are currently skipped. Announce skipped tokens periodically and use Re-queue when they return to the desk.`
    );
  }

  if (safeAggregate.screeningCount >= 2 || safeAggregate.donationCount >= 3) {
    suggestions.push(
      `Current bottleneck appears at "${safeAggregate.bottleneckStage}". Coordinate smooth handoffs between screening desks and donation chairs.`
    );
  }

  if (safeAggregate.peakHour !== 'N/A') {
    suggestions.push(
      `Peak arrival hour so far is ${safeAggregate.peakHour}. Allocate extra registration volunteers around that time window.`
    );
  }

  return suggestions.slice(0, 5);
}

// ---------- 2. Floating Multilingual Assistant ----------

type SupportedLang = 'en' | 'hi' | 'kn' | 'ta';

function detectLanguage(text: string): SupportedLang {
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';

  const lower = text.toLowerCase();
  if (/\b(kaise|kahan|kab|kya|mera|madad|namaste)\b/.test(lower)) return 'hi';
  if (/\b(yelli|hegide|hege|namaskara|eshtu)\b/.test(lower)) return 'kn';
  if (/\b(eppadi|enge|eppo|vanakkam|nandri|enathu)\b/.test(lower)) return 'ta';
  return 'en';
}

function isMedicalOrEligibilityQuestion(text: string): boolean {
  const medicalKeywords = [
    'eligible',
    'eligibility',
    'medical',
    'advice',
    'diagnos',
    'doctor',
    'fever',
    'cold',
    'cough',
    'sick',
    'ill',
    'medicine',
    'medication',
    'tablet',
    'antibiotic',
    'diabetes',
    'sugar',
    'blood pressure',
    'bp ',
    'hemoglobin',
    'hb ',
    'weight',
    'pregnant',
    'period',
    'tattoo',
    'alcohol',
    'smoke',
    'vaccine',
    'covid',
    'disease',
    'anemia',
    'dizzy',
    'pain',
    'can i donate',
    'allowed to donate',
    'safe to donate',
    'fit to donate',
    'बुखार',
    'दवा',
    'पात्र',
    'योग्य',
    'बीमार',
    'डॉक्टर',
    'ಜ್ವರ',
    'ಔಷಧ',
    'ಅರ್ಹ',
    'ವೈದ್ಯ',
    'காய்ச்சல்',
    'மருந்து',
    'தகுதி',
    'மருத்துவர்',
  ];

  const lower = text.toLowerCase();
  return medicalKeywords.some((kw) => lower.includes(kw));
}

const LOCALIZED_REFUSAL_EXTRA: Record<Exclude<SupportedLang, 'en'>, string> = {
  hi: 'मैं चिकित्सा सलाह नहीं दे सकता या पात्रता तय नहीं कर सकता। कृपया शिविर में मौजूद चिकित्सा स्टाफ से बात करें।',
  kn: 'ನಾನು ವೈದ್ಯಕೀಯ ಸಲಹೆ ನೀಡಲು ಅಥವಾ ಅರ್ಹತೆಯನ್ನು ನಿರ್ಧರಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಶಿಬಿರದಲ್ಲಿರುವ ವೈದ್ಯಕೀಯ ಸಿಬ್ಬಂದಿಯೊಂದಿಗೆ ಮಾತನಾಡಿ.',
  ta: 'நான் மருத்துவ ஆலோசனை வழங்கவோ தகுதியை தீர்மானிக்கவோ முடியாது. தயவுசெய்து முகாமில் உள்ள மருத்துவ பணியாளர்களிடம் பேசவும்.',
};

export async function askAssistant(userMessage: string): Promise<AssistantResult> {
  const trimmed = String(userMessage || '').trim();
  if (!trimmed) {
    return {
      isAI: false,
      modeLabel: 'Basic FAQ mode (AI not connected)',
      reply:
        'Please ask a question about registration, tokens, queue status, or camp location and timings.',
    };
  }

  const lang = detectLanguage(trimmed);

  // Strict medical/eligibility refusal before any API call
  if (isMedicalOrEligibilityQuestion(trimmed)) {
    const localized =
      lang !== 'en' ? `\n\n${LOCALIZED_REFUSAL_EXTRA[lang]}` : '';
    const aiAvailable = await checkAiConnectionStatus();
    return {
      isAI: aiAvailable,
      modeLabel: aiAvailable
        ? 'AI Assistant (Gemini)'
        : 'Basic FAQ mode (AI not connected)',
      reply: `${MEDICAL_REFUSAL_MESSAGE}${localized}`,
    };
  }

  // Optional single-token lookup (strictly non-personal fields only)
  const tokenMatch = trimmed
    .toUpperCase()
    .match(/\bHQ-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}\b/);
  let tokenSummary: DonorTrackingView | null = null;
  if (tokenMatch) {
    tokenSummary = await getDonorTrackingView(tokenMatch[0]);
  }

  const campSummary = await getPublicCampSummary();

  // Try server-side Gemini endpoint (with 8s timeout)
  try {
    const res = await fetchWithTimeout('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: trimmed,
        campData: {
          name: CAMP_INFO.name,
          location: CAMP_INFO.fullLocation,
          schedule: CAMP_INFO.scheduleText,
          contactEmail: CAMP_INFO.contactEmail,
          helpDesk: CAMP_INFO.helpDeskNote,
          liveCounts: campSummary.counts,
        },
        tokenStatus: tokenSummary
          ? {
              token: tokenSummary.token,
              status: tokenSummary.status,
              queuePosition: tokenSummary.queuePosition,
              estimatedWaitLabel: tokenSummary.estimatedWaitLabel,
            }
          : null,
        requestedTokenNotFound: Boolean(tokenMatch && !tokenSummary),
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as { reply?: string };
      if (data.reply) {
        return {
          isAI: true,
          modeLabel: 'AI Assistant (Gemini)',
          reply: data.reply,
        };
      }
    }
  } catch {
    // Fall back cleanly to Basic FAQ mode
  }

  return {
    isAI: false,
    modeLabel: 'Basic FAQ mode (AI not connected)',
    reply: buildRuleBasedFaqReply(
      trimmed,
      lang,
      tokenMatch,
      tokenSummary,
      campSummary
    ),
  };
}

function buildRuleBasedFaqReply(
  text: string,
  lang: SupportedLang,
  tokenMatch: RegExpMatchArray | null,
  tokenSummary: DonorTrackingView | null,
  campSummary: PublicCampSummary
): string {
  const lower = text.toLowerCase();

  if (tokenMatch) {
    if (!tokenSummary) {
      if (lang === 'hi') return `टोकन ${tokenMatch[0]} नहीं मिला। कृपया अपना टोकन नंबर जांचें।`;
      if (lang === 'kn') return `ಟೋಕನ್ ${tokenMatch[0]} ಕಂಡುಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಟೋಕನ್ ಪರಿಶೀಲಿಸಿ.`;
      if (lang === 'ta') return `டோக்கன் ${tokenMatch[0]} கிடைக்கவில்லை. உங்கள் டோக்கனை சரிபார்க்கவும்.`;
      return `Token ${tokenMatch[0]} was not found for this camp. Please verify your token or check the Track Token page.`;
    }

    const statusLabel = STATUS_META[tokenSummary.status].label;
    const waitNote =
      tokenSummary.status === 'waiting'
        ? `Queue position: #${tokenSummary.queuePosition}, estimated wait: ${tokenSummary.estimatedWaitLabel} (Approximate estimate; may change).`
        : STATUS_META[tokenSummary.status].friendlyMessage;

    if (lang === 'hi') {
      return `टोकन ${tokenSummary.token} की स्थिति: ${statusLabel}। ${
        tokenSummary.status === 'waiting'
          ? `कतार स्थान: #${tokenSummary.queuePosition}, अनुमानित प्रतीक्षा: ${tokenSummary.estimatedWaitLabel}।`
          : waitNote
      }`;
    }
    if (lang === 'kn') {
      return `ಟೋಕನ್ ${tokenSummary.token} ಸ್ಥಿತಿ: ${statusLabel}. ${
        tokenSummary.status === 'waiting'
          ? `ಸರತಿ ಸ್ಥಾನ: #${tokenSummary.queuePosition}, ಅಂದಾಜು ಕಾಯುವಿಕೆ: ${tokenSummary.estimatedWaitLabel}.`
          : waitNote
      }`;
    }
    if (lang === 'ta') {
      return `டோக்கன் ${tokenSummary.token} நிலை: ${statusLabel}. ${
        tokenSummary.status === 'waiting'
          ? `வரிசை எண்: #${tokenSummary.queuePosition}, கணிக்கப்பட்ட காத்திருப்பு: ${tokenSummary.estimatedWaitLabel}.`
          : waitNote
      }`;
    }
    return `Token ${tokenSummary.token} is currently "${statusLabel}". ${waitNote}`;
  }

  if (
    /(where|location|venue|address|when|time|date|contact|email|camp|auditorium|कहाँ|कब|समय|पता|संपर्क|ಎಲ್ಲಿ|ಯಾವಾಗ|ಸಮಯ|ವಿಳಾಸ|எங்கே|எப்போது|நேரம்|முகவரி)/.test(
      lower
    )
  ) {
    if (lang === 'hi') {
      return `शिविर का नाम: ${CAMP_INFO.name}। स्थान: ${CAMP_INFO.fullLocation}। समय: ${CAMP_INFO.scheduleText}। संपर्क ईमेल: ${CAMP_INFO.contactEmail}।`;
    }
    if (lang === 'kn') {
      return `ಶಿಬಿರ: ${CAMP_INFO.name}. ಸ್ಥಳ: ${CAMP_INFO.fullLocation}. ಸಮಯ: ${CAMP_INFO.scheduleText}. ಸಂಪರ್ಕ ಇಮೇಲ್: ${CAMP_INFO.contactEmail}.`;
    }
    if (lang === 'ta') {
      return `முகாம்: ${CAMP_INFO.name}. இடம்: ${CAMP_INFO.fullLocation}. நேரம்: ${CAMP_INFO.scheduleText}. தொடர்பு மின்னஞ்சல்: ${CAMP_INFO.contactEmail}.`;
    }
    return `${CAMP_INFO.name} is at ${CAMP_INFO.fullLocation}, ${CAMP_INFO.scheduleText}. Contact ${CAMP_INFO.contactEmail} or visit the ${CAMP_INFO.helpDeskNote}.`;
  }

  if (
    /(register|registration|sign up|join|form|mobile|पंजीकरण|रजिस्टर|नाम|ನೋಂದಣಿ|ರಿಜಿಸ್ಟರ್|பதிவு)/.test(
      lower
    )
  ) {
    if (lang === 'hi') {
      return 'पंजीकरण करने के लिए "Register" पेज पर जाएं, अपना पूरा नाम, 10 अंकों का मोबाइल नंबर (6-9 से शुरू), और सहमति चेकबॉक्स भरें। आपको तुरंत HQ-XXXX टोकन और QR कोड मिलेगा।';
    }
    if (lang === 'kn') {
      return 'ನೋಂದಾಯಿಸಲು "Register" ಪುಟಕ್ಕೆ ಹೋಗಿ, ನಿಮ್ಮ ಪೂರ್ಣ ಹೆಸರು, 10 ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ಮತ್ತು ಒಪ್ಪಿಗೆ ಬಾಕ್ಸ್‌ಗಳನ್ನು ಭರ್ತಿ ಮಾಡಿ. ತಕ್ಷಣ HQ-XXXX ಟೋಕನ್ ಮತ್ತು QR ಕೋಡ್ ಸಿಗುತ್ತದೆ.';
    }
    if (lang === 'ta') {
      return 'பதிவு செய்ய "Register" பக்கத்திற்குச் சென்று உங்கள் முழுப் பெயர், 10 இலக்க மொபைல் எண் மற்றும் சம்மதப் பெட்டிகளை பூர்த்தி செய்யவும். உடனே HQ-XXXX டோக்கன் மற்றும் QR குறியீடு கிடைக்கும்.';
    }
    return 'Go to the Register page, enter your full name, a 10-digit mobile number (starting 6–9), optional email, and check the 18+ and consent boxes. You will immediately get a unique HQ-XXXX token and QR pass.';
  }

  if (
    /(track|status|queue|wait|token|qr|position|कतार|टोकन|इंतजार|स्थिति|ಸರತಿ|ಟೋಕನ್|ಸ್ಥಿತಿ|வரிசை|டோக்கன்|நிலை|காத்திருப்பு)/.test(
      lower
    )
  ) {
    const waitingNow = campSummary.counts.waiting;
    if (lang === 'hi') {
      return `अपना टोकन ट्रैक करने के लिए "Track Token" पेज पर HQ-XXXX कोड दर्ज करें या यहीं अपना टोकन भेजें। अभी कतार में ${waitingNow} लोग प्रतीक्षा कर रहे हैं।`;
    }
    if (lang === 'kn') {
      return `ನಿಮ್ಮ ಟೋಕನ್ ಸ್ಥಿತಿಯನ್ನು ನೋಡಲು "Track Token" ಪುಟದಲ್ಲಿ HQ-XXXX ಕೋಡ್ ನಮೂದಿಸಿ ಅಥವಾ ಇಲ್ಲಿ ಕಳುಹಿಸಿ. ಪ್ರಸ್ತುತ ${waitingNow} ಜನರು ಕಾಯುತ್ತಿದ್ದಾರೆ.`;
    }
    if (lang === 'ta') {
      return `உங்கள் டோக்கன் நிலையை அறிய "Track Token" பக்கத்தில் HQ-XXXX குறியீட்டை உள்ளிடவும் அல்லது இங்கே அனுப்பவும். தற்போது ${waitingNow} பேர் வரிசையில் உள்ளனர்.`;
    }
    return `Open Track Token and enter your HQ-XXXX code (or type your token here, e.g., HQ-A7K2) to view live progress and wait estimate. Currently ${waitingNow} donor(s) are waiting.`;
  }

  if (lang === 'hi') {
    return `नमस्ते! मैं HealthQueue असिस्टेंट हूँ। आप पंजीकरण, टोकन/QR ट्रैकिंग (जैसे HQ-A7K2), या ${CAMP_INFO.fullLocation} में शिविर के समय के बारे में पूछ सकते हैं।`;
  }
  if (lang === 'kn') {
    return `ನಮಸ್ಕಾರ! ನಾನು HealthQueue ಸಹಾಯಕ. ನೋಂದಣಿ, ಟೋಕನ್/QR ಟ್ರ್ಯಾಕಿಂಗ್ (ಉದಾ: HQ-A7K2), ಅಥವಾ ${CAMP_INFO.fullLocation} ಶಿಬಿರದ ಸಮಯದ ಬಗ್ಗೆ ಕೇಳಿ.`;
  }
  if (lang === 'ta') {
    return `வணக்கம்! நான் HealthQueue உதவியாளர். பதிவு, டோக்கன்/QR நிலை (எ.கா: HQ-A7K2), அல்லது ${CAMP_INFO.fullLocation} முகாம் நேரத்தை பற்றி கேட்கலாம்.`;
  }
  return `Hello! Ask me about registration, token/QR usage, camp location and timings (${CAMP_INFO.fullLocation}, ${CAMP_INFO.scheduleText}), or share an HQ-XXXX token to check its queue status.`;
}
