import React, { useEffect, useRef, useState } from 'react';
import { Bot, MessageCircle, Phone, Send, Sparkles, X } from 'lucide-react';
import { getTranslations, type AppLanguage } from '../lib/i18n.ts';

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

interface FloatingAssistWidgetProps {
  language?: AppLanguage;
}

function buildClientFallback(query: string, lang: AppLanguage): string {
  const q = query.toLowerCase();
  if (q.includes('finance') || q.includes('emi') || q.includes('फाइनेंस')) {
    return lang === 'hi'
      ? 'रवि मोबाइल एण्ड इलेक्ट्रॉनिक (पोड़ी कला) में ₹5,000 से अधिक के स्मार्टफोन पर 0% मोबाइल फाइनेंस सुविधा उपलब्ध है। आधार कार्ड, पैन कार्ड और बैंक पासबुक लेकर दुकान पर आएं या 7999697974 पर कॉल करें।'
      : '0% Mobile Finance is available on smartphones above ₹5,000 at Ravi Mobile & Electronic, Pondi Kala. Bring Aadhaar, PAN & Bank Passbook or call 7999697974.';
  }
  if (q.includes('csc') || q.includes('aadhaar') || q.includes('pan')) {
    return lang === 'hi'
      ? 'दुकान पर आधार निकासी (AEPS), पैन कार्ड, आयुष्मान कार्ड, आय/जाति/निवास प्रमाण पत्र, खसरा-खतौनी और फोटो स्टूडियो सेवाएं उपलब्ध हैं।'
      : 'Our CSC & Online Center offers Aadhaar AEPS cash withdrawal, PAN Card, Ayushman Card, MP e-District certificates, Khasra/B1, and Photo Studio services.';
  }
  if (q.includes('return') || q.includes('रिटर्न') || q.includes('policy')) {
    return '2-Day Replacement Policy: Manufacturing defect hone par 48 ghante (2 din) ke andar original box aur bill ke saath replacement milta hai (physical ya water damage shamil nahi hai).';
  }
  return lang === 'hi'
    ? 'नमस्ते! हमारे पास 5G स्मार्टफोन, कीपैड फोन, एक्सेसरीज, फैशन आइटम, पंखा/कूलर और सोलर किट उपलब्ध हैं। हर खरीदारी पर QR कार्ड से 5%–25% छूट मिलती है। अधिक जानकारी के लिए 7999697974 पर संपर्क करें।'
    : 'Namaste! We stock Android & Keypad Mobiles, Accessories, Watch/Chashma/Belt/Purse, Fans/Coolers & Solar Kits with 5%–25% QR Card savings. Store: Main Road, Pondi Kala (Beohari) · 7999697974.';
}

export const FloatingAssistWidget: React.FC<FloatingAssistWidgetProps> = ({
  language = 'en',
}) => {
  const t = getTranslations(language);
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'model',
      text: t.assistant.greeting,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].role === 'model') {
        return [{ role: 'model', text: t.assistant.greeting }];
      }
      return prev;
    });
  }, [t.assistant.greeting]);

  useEffect(() => {
    if (chatOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, chatOpen]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;
    const nextHistory: ChatMessage[] = [
      ...messages,
      { role: 'user', text: trimmed },
    ];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextHistory, language }),
      });
      const data = await res.json();
      const replyText =
        typeof data?.reply === 'string' && data.reply.trim()
          ? data.reply.trim()
          : buildClientFallback(trimmed, language);
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: replyText,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: buildClientFallback(trimmed, language),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {/* Bottom-Left: Ravi AI Assistant Trigger */}
      {!chatOpen && (
        <div className="fixed bottom-20 left-3 sm:left-5 z-30 no-print">
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            aria-label="Open Ravi AI Assistant"
            className="h-11 px-3.5 rounded-full bg-gradient-to-r from-rose-600 to-blue-700 hover:opacity-95 text-white shadow-xl border border-white/20 flex items-center gap-2 text-xs font-bold transition-transform active:scale-95"
          >
            <Bot className="w-4 h-4 shrink-0 text-[#FACC15]" />
            <span>{t.assistant.buttonLabel}</span>
          </button>
        </div>
      )}

      {/* Bottom-Right: Direct Call & WhatsApp Action Stack */}
      <div className="fixed bottom-20 right-3 sm:right-5 z-30 flex flex-col items-end gap-2.5 no-print">
        <a
          href="tel:7999697974"
          aria-label="Call Ravi Mobile & Electronic 7999697974"
          title="Call Store: 7999697974"
          className="w-11 h-11 rounded-full bg-blue-700 hover:bg-blue-800 text-white shadow-lg flex items-center justify-center transition-transform active:scale-95"
        >
          <Phone className="w-5 h-5" />
        </a>

        <a
          href="https://wa.me/917999697974"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp Ravi Mobile & Electronic 7999697974"
          title="WhatsApp: 7999697974"
          className="w-11 h-11 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg flex items-center justify-center transition-transform active:scale-95"
        >
          <MessageCircle className="w-5 h-5" />
        </a>
      </div>

      {/* Interactive Ravi AI Assistant Chat Drawer (Bottom-Left) */}
      {chatOpen && (
        <div
          className="fixed bottom-20 left-3 sm:left-5 z-40 w-[calc(100vw-24px)] max-w-sm h-[460px] max-h-[72vh] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden no-print"
          role="dialog"
          aria-label="Ravi AI Assistant Chat"
        >
          <div className="px-4 py-3 bg-gradient-to-r from-rose-600 to-blue-700 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-yellow-300" />
              </div>
              <div>
                <div className="text-sm font-bold leading-tight">
                  {t.assistant.buttonLabel}
                </div>
                <div className="text-[10px] text-white/85">
                  {t.assistant.headerSub}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              aria-label="Close AI Assistant"
              className="p-1.5 rounded-xl hover:bg-white/15"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50 dark:bg-slate-900/60"
          >
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-blue-700 text-white rounded-br-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="px-3.5 py-2 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                  Typing...
                </div>
              </div>
            )}
          </div>

          {/* Quick Question Chips */}
          <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {t.assistant.quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => void sendMessage(qp)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
              >
                {qp}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.assistant.inputPlaceholder}
              className="flex-1 h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="w-9 h-9 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white flex items-center justify-center shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};

