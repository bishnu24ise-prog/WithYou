'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Input } from '@/components/ui/input';
import {
  ArrowUp,
  Scale,
  Triangle,
  Check,
  Fingerprint,
  Scale as ScaleIcon,
  Volume2,
  VolumeX,
  Radio,
  ShieldAlert,
  Sparkles,
  ExternalLink,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Languages,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSafeClerk } from '@/lib/auth-context';
import { Skeleton } from '@/components/ui/skeleton';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import VoiceInput from '@/components/VoiceInput';
import { useVoiceAgent } from '@/hooks/useVoiceAgent';
import { useTranslations, useLocale } from 'next-intl';

const ChatSchema = z.object({
  message: z.string().min(1, 'Message cannot be empty'),
});

type ChatFormValues = z.infer<typeof ChatSchema>;

interface CitedSource {
  title: string;
  url: string;
  domain: string;
  snippet?: string;
}

interface ChatMessage {
  text: string;
  isUser: boolean;
  isEmergency?: boolean;
  sources?: CitedSource[];
  pagesRead?: number;
}

export default function LawBotPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);
  const [handsFree, setHandsFree] = useState<boolean>(false);
  const [speakingMessageIndex, setSpeakingMessageIndex] = useState<number | null>(null);
  const [expandedSources, setExpandedSources] = useState<Record<number, boolean>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { user } = useSafeClerk();
  const t = useTranslations('lawbot');
  const locale = useLocale();

  // Active voice & statutory response language (Supports Kannada, Hindi, English, Tamil, Telugu, etc.)
  const [selectedLanguage, setSelectedLanguage] = useState<string>(
    locale.startsWith('kn') ? 'kn-IN' : locale.startsWith('hi') ? 'hi-IN' : 'kn-IN'
  );

  const SUPPORTED_LANGUAGES = [
    { code: 'kn-IN', label: 'ಕನ್ನಡ (Kannada)', short: 'ಕನ್ನಡ' },
    { code: 'hi-IN', label: 'हिन्दी (Hindi)', short: 'हिन्दी' },
    { code: 'en-IN', label: 'English', short: 'English' },
    { code: 'ta-IN', label: 'தமிழ் (Tamil)', short: 'தமிழ்' },
    { code: 'te-IN', label: 'తెలుగు (Telugu)', short: 'తెలుగు' },
    { code: 'bn-IN', label: 'বাংলা (Bengali)', short: 'বাংলা' },
    { code: 'mr-IN', label: 'मराठी (Marathi)', short: 'मराठी' },
    { code: 'gu-IN', label: 'ગુજરાતી (Gujarati)', short: 'ગુજરાતી' },
  ];

  const { speak, stopAudio, startListening } = useVoiceAgent({
    language: selectedLanguage,
  });

  const form = useForm<ChatFormValues>({
    resolver: zodResolver(ChatSchema),
    defaultValues: { message: '' },
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  const promptSuggestions = [
    { text: t('sugg1'), icon: <Scale className="text-rani" size={16} /> },
    { text: t('sugg2'), icon: <Triangle className="text-saffron" size={16} /> },
    { text: t('sugg3'), icon: <Check className="text-jade" size={16} /> },
    { text: t('sugg4'), icon: <Fingerprint className="text-peacock" size={16} /> },
  ];

  const toggleSources = (index: number) => {
    setExpandedSources((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const onSubmit = async (data: ChatFormValues) => {
    if (!data.message || !data.message.trim()) return;
    const userText = data.message;
    setMessages((prev) => [...prev, { text: userText, isUser: true }]);
    form.reset({ message: '' });
    setIsThinking(true);
    stopAudio();

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          userInput: userText,
          language: selectedLanguage,
          voice_enabled: handsFree,
        }),
      });

      if (!response.ok) {
        throw new Error(`Server returned ${response.status}`);
      }

      const result = await response.json();
      const replyText =
        result?.reply ||
        result?.answer ||
        result?.error ||
        t('defaultLegalReply');
      const isEmerg = !!result?.is_emergency;
      const sources: CitedSource[] = result?.sources || [];
      const pagesRead = result?.pagesRead || sources.length;

      const newMsgIndex = messages.length + 1;
      setMessages((prev) => [
        ...prev,
        {
          text: replyText,
          isUser: false,
          isEmergency: isEmerg,
          sources,
          pagesRead,
        },
      ]);

      // Automatically open sources for user visibility
      if (sources.length > 0) {
        setExpandedSources((prev) => ({ ...prev, [newMsgIndex]: true }));
      }

      if (handsFree) {
        setSpeakingMessageIndex(newMsgIndex);
        speak(replyText, selectedLanguage, () => {
          setSpeakingMessageIndex(null);
          // Re-open mic for hands-free loop
          startListening();
        });
      }
    } catch (err: any) {
      console.warn('Lawbot request notice:', err);
      const fallback =
        selectedLanguage.startsWith('kn')
          ? 'ಕೌಟುಂಬಿಕ ಹಿಂಸಾಚಾರದಿಂದ ಮಹಿಳೆಯರ ರಕ್ಷಣೆ ಕಾಯ್ದೆ (PWDVA) 2005 ರ ಅಡಿಯಲ್ಲಿ, ನೀವು ತುರ್ತು ರಕ್ಷಣಾ ಆದೇಶಗಳು, ವಾಸಸ್ಥಳದ ಹಕ್ಕುಗಳು ಮತ್ತು ಉಚಿತ ಕಾನೂನು ನೆರವನ್ನು ಪಡೆಯಲು ಅರ್ಹರಾಗಿದ್ದೀರಿ. ತುರ್ತು ಸಹಾಯಕ್ಕಾಗಿ ತಕ್ಷಣವೇ ಮಹಿಳಾ ಸಹಾಯವಾಣಿ 1091 ಅಥವಾ ರಾಷ್ಟ್ರೀಯ ತುರ್ತು ಸಂಖ್ಯೆ 112 ಗೆ ಕರೆ ಮಾಡಿ.'
          : selectedLanguage.startsWith('hi')
          ? 'घरेलू हिंसा से महिलाओं का संरक्षण अधिनियम (PWDVA) 2005 के तहत आपको सुरक्षा आदेश, निवास अधिकार और मुफ्त कानूनी सहायता पाने का पूरा अधिकार है। आपातकाल में तुरंत 1091 या 112 डायल करें।'
          : t('defaultLegalReply') || 'Under the Protection of Women from Domestic Violence Act (PWDVA) 2005, you have the right to seek emergency protection orders, residence orders, and immediate assistance. For immediate emergency help in India, please contact the Women Helpline at 1091 or National Emergency at 112.';
      setMessages((prev) => [...prev, { text: fallback, isUser: false }]);
      if (handsFree) {
        speak(fallback, selectedLanguage);
      }
    } finally {
      setIsThinking(false);
    }
  };

  const handlePromptClick = (promptText: string) => {
    form.setValue('message', promptText, { shouldValidate: true });
    form.handleSubmit(onSubmit)();
  };

  const toggleSpeakMessage = (index: number, text: string) => {
    if (speakingMessageIndex === index) {
      stopAudio();
      setSpeakingMessageIndex(null);
    } else {
      setSpeakingMessageIndex(index);
      speak(text, selectedLanguage, () => {
        setSpeakingMessageIndex(null);
      });
    }
  };

  if (!mounted) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-2 text-slate-500 font-medium">
        <ScaleIcon className="w-8 h-8 animate-pulse text-peacock" />
        <span>{t('thinking')}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4.5rem)] lg:h-[calc(100vh-4.5rem)] max-w-5xl mx-auto w-full p-2.5 sm:p-4">
      {/* Top Controls Bar */}
      <div className="flex items-center justify-between py-2 border-b border-slate-200 dark:border-slate-800 mb-2 gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600 shrink-0">
            <ScaleIcon className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                {t('title')}
              </h1>
              {/* Gnani AI Voice Live Badge */}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 shadow-xs">
                <Volume2 className="w-3 h-3 text-purple-600 animate-pulse" />
                <span>Gnani AI Voice</span>
              </span>
              {/* Sarvam 105B Indic AI Live Badge */}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/70 dark:to-orange-950/70 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 shadow-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                <span>Sarvam 105B Indic Engine</span>
              </span>
              {/* TinyFish Agent Live Badge */}
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                <Sparkles className="w-3 h-3 text-blue-500 animate-pulse" />
                {t('tinyfishAgentBadge')}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 hidden sm:block">{t('subtitle')}</p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* Language Selector Dropdown */}
          <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1 text-xs shadow-xs">
            <Languages className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <select
              value={selectedLanguage}
              onChange={(e) => {
                setSelectedLanguage(e.target.value);
                stopAudio();
              }}
              className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer pr-1"
              title="Select Voice & Legal Response Language"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code} className="dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          {/* Hands-free mode toggle */}
          <button
            onClick={() => {
              const next = !handsFree;
              setHandsFree(next);
              if (!next) stopAudio();
            }}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              handsFree
                ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
            title="Hands-free spoken conversation mode"
          >
            <Radio className={`w-3.5 h-3.5 ${handsFree ? 'animate-pulse' : ''}`} />
            <span>{t('handsFree')}</span>
          </button>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1 py-2 scrollbar-thin">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center text-blue-600 mb-3 shadow-inner">
              <ScaleIcon className="w-8 h-8" />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 mb-2">
              {t('title')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-lg mb-2">
              {t('subtitle')}
            </p>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 mb-6">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t('groundedBadge')}</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-2xl px-1">
              {promptSuggestions.map((prompt, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => handlePromptClick(prompt.text)}
                  className="flex items-center gap-1.5 sm:gap-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-full px-3 py-1.5 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 transition shadow-xs text-left"
                >
                  {prompt.icon}
                  <span className="line-clamp-1">{prompt.text}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, index) => (
            <div
              key={index}
              className={`flex flex-col ${msg.isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[95%] sm:max-w-[85%] rounded-2xl px-3.5 sm:px-5 py-3 sm:py-4 text-xs sm:text-sm shadow-xs ${
                  msg.isUser
                    ? 'bg-blue-600 text-white rounded-br-xs'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-xs'
                }`}
              >
                {/* Emergency Highlight Banner */}
                {msg.isEmergency && (
                  <div className="mb-3 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-center gap-2 text-xs font-bold">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{t('emergencyBanner')}</span>
                  </div>
                )}

                {/* Markdown Rendered Content */}
                <div className="prose dark:prose-invert text-sm max-w-none leading-relaxed space-y-2">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                </div>

                {/* TinyFish Cited Official Sources */}
                {!msg.isUser && msg.sources && msg.sources.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => toggleSources(index)}
                      className="flex items-center justify-between w-full text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-800 transition py-1"
                    >
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{t('verifiedSourcesCount', { count: msg.sources.length })}</span>
                      </span>
                      {expandedSources[index] ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {expandedSources[index] && (
                      <div className="mt-2 space-y-2">
                        {msg.sources.map((src, sIdx) => (
                          <div
                            key={sIdx}
                            className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 font-bold text-slate-800 dark:text-slate-200 truncate">
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                                  {src.domain}
                                </span>
                                {src.title}
                              </span>
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 hover:text-blue-700 dark:text-blue-400 shrink-0 p-1"
                                title="Open official portal"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                            {src.snippet && (
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                                {src.snippet}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Spoken playback button on bot replies */}
                {!msg.isUser && (
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <button
                      onClick={() => toggleSpeakMessage(index, msg.text)}
                      className={`text-xs flex items-center gap-1 font-semibold transition-colors ${
                        speakingMessageIndex === index
                          ? 'text-rose-600 animate-pulse'
                          : 'text-slate-500 hover:text-blue-600'
                      }`}
                    >
                      {speakingMessageIndex === index ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5" />
                          <span>{t('stopListening')}</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{t('listen')}</span>
                        </>
                      )}
                    </button>
                    <span className="text-[10px] text-slate-400">⚡ Spoken Voice via Gnani AI Timbre v2.5 • {t('groundedLawTag')}</span>
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {isThinking && (
          <div className="flex flex-col gap-1.5 p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-900/40 max-w-md animate-in fade-in duration-200">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-300">
              <Sparkles className="w-3.5 h-3.5 animate-spin text-blue-600" />
              <span>{t('agentActive')}</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <Skeleton className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
              <span>{t('agentSearching')}</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Language Switcher Pills */}
      <div className="flex items-center gap-1.5 pt-1.5 pb-1 overflow-x-auto scrollbar-none text-[11px] border-t border-slate-200/80 dark:border-slate-800">
        <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 text-[10px] font-semibold shrink-0">
          <Languages className="w-3 h-3 text-blue-500" />
          <span>Voice & Reply:</span>
        </span>
        {SUPPORTED_LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            onClick={() => {
              setSelectedLanguage(lang.code);
              stopAudio();
            }}
            className={`px-2.5 py-0.5 rounded-full font-medium transition-all shrink-0 text-[11px] ${
              selectedLanguage === lang.code
                ? 'bg-blue-600 text-white shadow-xs font-bold ring-1 ring-blue-400'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {lang.short}
          </button>
        ))}
      </div>

      {/* Input Form with Integrated Voice Dictation */}
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex items-center gap-2 pt-1 pb-1"
      >
        <div className="relative flex-1 flex items-center bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 focus-within:ring-2 focus-within:ring-blue-500 shadow-sm">
          <Input
            {...form.register('message')}
            placeholder={
              selectedLanguage.startsWith('kn')
                ? 'ನಿಮ್ಮ ಕಾನೂನು ಹಕ್ಕುಗಳು ಅಥವಾ ಕೌಟುಂಬಿಕ ಹಿಂಸಾಚಾರದ ಬಗ್ಗೆ ಪ್ರಶ್ನೆ ಕೇಳಿ...'
                : selectedLanguage.startsWith('hi')
                ? 'अपने कानूनी अधिकारों या सुरक्षा के बारे में पूछें...'
                : t('inputPlaceholder')
            }
            className="border-none bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-sm px-1 placeholder:text-slate-400"
            autoComplete="off"
          />
          <VoiceInput
            buttonSize="sm"
            language={selectedLanguage}
            showWarning={true}
            onTranscript={(txt) => {
              // Replace the field value entirely with the final transcript — never append
              form.setValue('message', txt, { shouldValidate: true });
            }}
          />
        </div>

        <Button
          type="submit"
          disabled={isThinking}
          className="rounded-2xl bg-blue-600 hover:bg-blue-700 text-white w-11 h-11 p-0 shrink-0 shadow-md"
        >
          <ArrowUp className="w-5 h-5" />
        </Button>
      </form>
    </div>
  );
}
