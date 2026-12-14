import React, { useEffect, useState } from 'react';
import { MessageSquare, X, Send, Sparkles, HelpCircle } from 'lucide-react';
import { askAssistant, checkAiConnectionStatus } from '../services/aiService';

const SUGGESTION_CHIPS = [
  'How do I register?',
  'Where & when is the camp?',
  'How do I track my token?',
  'Am I eligible to donate?',
];

interface ChatMessage {
  sender: 'bot' | 'user';
  text: string;
}

export default function FloatingAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [modeLabel, setModeLabel] = useState('Basic FAQ mode (AI not connected)');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      sender: 'bot',
      text: 'Hello! Ask me about registration, token/QR tracking (share an HQ-XXXX token), or camp location and timings in English, Hindi, Kannada, or Tamil.',
    },
  ]);

  useEffect(() => {
    let active = true;
    checkAiConnectionStatus().then((connected) => {
      if (active && connected) {
        setModeLabel('AI Assistant (Gemini)');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const sendMessage = async (textToSend?: string) => {
    const query = String(textToSend ?? input).trim();
    if (!query || isSending) return;

    setInput('');
    setMessages((prev) => [...prev, { sender: 'user', text: query }]);
    setIsSending(true);

    try {
      const res = await askAssistant(query);
      setModeLabel(res.modeLabel);
      setMessages((prev) => [...prev, { sender: 'bot', text: res.reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: 'Sorry, something went wrong while checking camp information. Please try again.',
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-50">
      {isOpen && (
        <div className="mb-3 w-[calc(100vw-2.5rem)] sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[75vh]">
          {/* Header */}
          <div className="bg-[#14243A] text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#D62839] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div>
                <h2 className="text-sm font-bold leading-tight">
                  HealthQueue Assistant
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-200">
                  <HelpCircle className="w-3 h-3" />
                  {modeLabel}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              aria-label="Close assistant"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Messages */}
          <div className="p-3.5 space-y-3 overflow-y-auto flex-1 bg-[#F5F7FA]">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${
                  m.sender === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm whitespace-pre-line leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-[#14243A] text-white rounded-br-none'
                      : 'bg-white text-[#14243A] border border-slate-200 rounded-bl-none'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {isSending && (
              <div className="text-xs text-slate-500 px-1">
                Checking camp details...
              </div>
            )}
          </div>

          {/* 4 Suggestion Chips */}
          <div className="px-3 py-2 bg-white border-t border-slate-100 flex flex-wrap gap-1.5">
            {SUGGESTION_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={isSending}
                onClick={() => sendMessage(chip)}
                className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#14243A] transition-colors disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask in EN / HI / KN / TA..."
              aria-label="Ask HealthQueue Assistant"
              className="flex-1 text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#14243A]"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              className="p-2.5 rounded-xl bg-[#D62839] text-white hover:bg-[#b91e2d] disabled:opacity-40 transition-colors"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Toggle Button */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="ml-auto flex items-center gap-2 px-4 py-3 rounded-full bg-[#14243A] hover:bg-[#1e3454] text-white shadow-lg border border-slate-700 transition-colors"
        aria-label="Toggle HealthQueue Assistant"
      >
        {isOpen ? (
          <X className="w-5 h-5" />
        ) : (
          <>
            <MessageSquare className="w-5 h-5 text-[#2A9D8F]" />
            <span className="text-sm font-semibold hidden sm:inline">
              Camp Help
            </span>
          </>
        )}
      </button>
    </div>
  );
}
