import React from 'react';
import { BookOpen, CheckCircle2, Globe, X } from 'lucide-react';
import type { AppLanguage } from '../utils/i18n';
import { LANGUAGE_OPTIONS } from '../utils/i18n';
import { getGuideContent } from '../utils/guideContent';

interface Props {
  open: boolean;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  onClose: () => void;
}

export const AppGuideModal: React.FC<Props> = ({
  open,
  language,
  onChangeLanguage,
  onClose,
}) => {
  if (!open) return null;

  const guide = getGuideContent(language);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-guide-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 dark:bg-slate-950 border-b border-transparent dark:border-slate-800 text-white flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0 mt-0.5">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="app-guide-modal-title" className="text-base font-semibold text-white">
                {guide.title}
              </h2>
              <p className="text-xs text-slate-300 dark:text-slate-400 mt-0.5">{guide.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={guide.closeLabel}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Multilingual Switcher Strip */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Globe className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            <span>{guide.languageSwitchHint}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Guide language">
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => onChangeLanguage(opt.code)}
                aria-pressed={language === opt.code}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                  language === opt.code
                    ? 'bg-slate-900 dark:bg-teal-600 text-white border-slate-900 dark:border-teal-500'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {opt.nativeLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Guide Sections */}
        <div className="p-6 overflow-y-auto space-y-4">
          {guide.sections.map((section) => (
            <section
              key={section.id}
              className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg p-4 space-y-2.5"
            >
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{section.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">{section.summary}</p>
              </div>
              <ul className="space-y-1.5 pt-1">
                {section.steps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors"
          >
            {guide.closeLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
