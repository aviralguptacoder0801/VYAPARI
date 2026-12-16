import React, { useState } from 'react';
import { BookOpen, Crown, HelpCircle, Sparkles, X } from 'lucide-react';
import type { AppLanguage } from '../utils/i18n';
import { LANGUAGE_OPTIONS } from '../utils/i18n';
import { getTrialPopupContent } from '../utils/guideContent';
import vyapariLogo from '../assets/images/vyapari_app_logo_1796923685693.jpg';

interface Props {
  open: boolean;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  onDismiss: (dontShowAgain: boolean) => void;
  onOpenGuide: (dontShowAgain: boolean) => void;
}

export const TrialWelcomeModal: React.FC<Props> = ({
  open,
  language,
  onChangeLanguage,
  onDismiss,
  onOpenGuide,
}) => {
  const [dontShowAgain, setDontShowAgain] = useState(false);

  if (!open) return null;

  const copy = getTrialPopupContent(language);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trial-welcome-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden my-auto">
        {/* Top Accent Banner */}
        <div className="bg-slate-900 dark:bg-slate-950 border-b border-transparent dark:border-slate-800 text-white px-6 py-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <img
              src={vyapariLogo}
              alt="Vyapari Logo"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover border border-slate-700 shrink-0"
            />
            <div className="space-y-1.5 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-300 bg-teal-950/70 border border-teal-700/60 rounded px-2 py-0.5">
                <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{copy.badge}</span>
              </div>
              <h2
                id="trial-welcome-title"
                className="text-lg font-semibold tracking-tight text-white leading-snug"
              >
                {copy.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(dontShowAgain)}
            aria-label="Close welcome notice"
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{copy.subtitle}</p>

          {/* Premium Free Trial Callout */}
          <div className="bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-lg p-4 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0 mt-0.5">
              <Crown className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-teal-950 dark:text-teal-200">{copy.trialHighlightTitle}</h3>
              <p className="text-xs text-teal-900/90 dark:text-teal-200/80 mt-1 leading-relaxed">
                {copy.trialHighlightBody}
              </p>
            </div>
          </div>

          {/* App Guide Icon Pointer */}
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-4 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
              <HelpCircle className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">{copy.guideCalloutTitle}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                {copy.guideCalloutBody}
              </p>
            </div>
          </div>

          {/* Quick Language Switcher inside modal */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => onChangeLanguage(opt.code)}
                className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                  language === opt.code
                    ? 'bg-slate-900 dark:bg-teal-600 text-white border-slate-900 dark:border-teal-500'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {opt.nativeLabel}
              </button>
            ))}
          </div>

          {/* Don't Show Again Checkbox + Action Buttons */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label
              htmlFor="trial-dont-show-again"
              className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none"
            >
              <input
                id="trial-dont-show-again"
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-teal-600 cursor-pointer"
              />
              <span>{copy.dontShowAgain}</span>
            </label>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => onOpenGuide(dontShowAgain)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-md hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                {copy.openGuideBtn}
              </button>
              <button
                type="button"
                onClick={() => onDismiss(dontShowAgain)}
                className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap"
              >
                {copy.continueBtn}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
