import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  BookmarkCheck,
  CheckCircle2,
  Compass,
  Globe,
  Loader2,
  Play,
  Search,
} from 'lucide-react';
import type { ResearchReport } from '../types';

interface Props {
  businessContext: string;
  savedReports: ResearchReport[];
  onSaveReport: (report: Omit<ResearchReport, 'id' | 'createdAt'>) => Promise<void>;
}

const PRESET_TOPICS = [
  'Compare FY 2025-26 Indian startup tax incentives (Section 80-IAC, Section 115BAA, and R&D deductions) for B2B SaaS private limited companies.',
  'Benchmark enterprise B2B SaaS SOC2 Type II + ISO 27001 certification costs, timelines, and BFSI procurement requirements in India.',
  'Analyze RBI & FEMA cross-border SaaS export billing rules, LUT GST zero-rating, and FIRC documentation requirements.',
];

export const DeepResearchView: React.FC<Props> = ({
  businessContext,
  savedReports,
  onSaveReport,
}) => {
  const [topic, setTopic] = useState('');
  const [collaborativePlanning, setCollaborativePlanning] = useState(true);
  const [activeInteractionId, setActiveInteractionId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'planning' | 'plan_ready' | 'researching' | 'completed' | 'failed'>('idle');
  const [thoughts, setThoughts] = useState<string[]>([]);
  const [searches, setSearches] = useState<string[]>([]);
  const [outputMarkdown, setOutputMarkdown] = useState('');
  const [planFeedback, setPlanFeedback] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  const pollTimerRef = useRef<number | null>(null);

  const clearPoll = () => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => () => clearPoll(), []);

  const pollStatus = async (interactionId: string, isPlanStep: boolean) => {
    try {
      const res = await fetch(`/api/research/status/${encodeURIComponent(interactionId)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to poll research status.');
      }

      if (Array.isArray(data.thoughts)) setThoughts(data.thoughts);
      if (Array.isArray(data.searches)) setSearches(data.searches);
      if (data.reportMarkdown) setOutputMarkdown(data.reportMarkdown);

      if (data.status === 'completed') {
        clearPoll();
        setPhase(isPlanStep ? 'plan_ready' : 'completed');
        return;
      }
      if (data.status === 'failed') {
        clearPoll();
        setPhase('failed');
        setError(data.error || 'Research run failed.');
        return;
      }

      pollTimerRef.current = window.setTimeout(() => {
        void pollStatus(interactionId, isPlanStep);
      }, 4500);
    } catch (err) {
      clearPoll();
      setPhase('failed');
      setError(err instanceof Error ? err.message : 'Research polling error.');
    }
  };

  const startResearch = async (options: {
    inputPrompt: string;
    isPlanning: boolean;
    prevId?: string;
  }) => {
    clearPoll();
    setError(null);
    setSavedFlag(false);
    setPhase(options.isPlanning ? 'planning' : 'researching');
    if (!options.prevId) {
      setThoughts([]);
      setSearches([]);
      setOutputMarkdown('');
    }

    try {
      const res = await fetch('/api/research/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: options.inputPrompt,
          collaborativePlanning: options.isPlanning,
          previousInteractionId: options.prevId,
          businessContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to launch Deep Research.');
      }

      // Dynamic thread continuation: update activeInteractionId to newly returned ID
      setActiveInteractionId(data.interactionId);
      void pollStatus(data.interactionId, options.isPlanning);
    } catch (err) {
      setPhase('failed');
      setError(err instanceof Error ? err.message : 'Unable to start Deep Research.');
    }
  };

  const handleSaveCurrent = async () => {
    if (!outputMarkdown.trim() || !activeInteractionId) return;
    await onSaveReport({
      topic: topic.trim() || 'Executive Deep Research Brief',
      interactionId: activeInteractionId,
      status: 'completed',
      reportMarkdown: outputMarkdown,
    });
    setSavedFlag(true);
  };

  return (
    <div className="space-y-6">
      {/* Launch Panel */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Autonomous Strategic &amp; Regulatory Deep Research
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Multi-step web research agent producing cited market benchmarks, regulatory analyses, and tax memoranda
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={collaborativePlanning}
              onChange={(e) => setCollaborativePlanning(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600 accent-teal-600"
            />
            Review research plan before executing
          </label>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!topic.trim()) return;
            void startResearch({ inputPrompt: topic.trim(), isPlanning: collaborativePlanning });
          }}
          className="space-y-3"
        >
          <label htmlFor="research-topic" className="sr-only">
            Research topic or regulatory question
          </label>
          <textarea
            id="research-topic"
            rows={2}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter a complex market, competitor, M&A, or Indian tax/regulatory research brief..."
            className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md px-3.5 py-2.5 text-sm focus:outline-none focus:border-slate-900 dark:focus:border-teal-400"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {PRESET_TOPICS.map((preset, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setTopic(preset)}
                  className="text-left text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1 transition-colors max-w-xs truncate"
                >
                  {preset}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={!topic.trim() || phase === 'planning' || phase === 'researching'}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5" />
              {phase === 'planning' || phase === 'researching' ? 'Researching...' : 'Run Deep Research'}
            </button>
          </div>
        </form>

        {error && (
          <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 rounded-md px-4 py-3">
            {error}
          </div>
        )}
      </section>

      {/* Live Proof-of-Work Progress + Plan Approval + Output */}
      {(phase !== 'idle' || outputMarkdown) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Proof of work rail */}
          <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Live Research Trace</h3>
              {(phase === 'planning' || phase === 'researching') && (
                <Loader2 className="w-4 h-4 text-teal-700 dark:text-teal-400 animate-spin" />
              )}
              {phase === 'completed' && <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            </div>

            {searches.length > 0 && (
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5" />
                  Web Queries Executed ({searches.length})
                </div>
                <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                  {searches.map((q, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <Search className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Reasoning Steps</div>
              {thoughts.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {phase === 'planning'
                    ? 'Drafting structured research methodology...'
                    : phase === 'researching'
                    ? 'Synthesizing sources and cross-checking citations...'
                    : 'Trace steps appear here during live research execution.'}
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {thoughts.map((t, i) => (
                    <div key={i} className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded p-2.5">
                      {t}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* Main Report / Plan Approval */}
          <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {phase === 'plan_ready'
                  ? 'Proposed Research Plan — Review & Approve'
                  : 'Executive Research Brief & Citations'}
              </h3>
              {phase === 'completed' && outputMarkdown && (
                <button
                  type="button"
                  onClick={() => void handleSaveCurrent()}
                  disabled={savedFlag}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 disabled:text-emerald-700 dark:disabled:text-emerald-400"
                >
                  <BookmarkCheck className="w-4 h-4" />
                  {savedFlag ? 'Saved to Workspace' : 'Save Brief'}
                </button>
              )}
            </div>

            {outputMarkdown ? (
              <div className="executive-prose text-sm">
                <ReactMarkdown>{outputMarkdown}</ReactMarkdown>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                {phase === 'planning'
                  ? 'Formulating collaborative research plan...'
                  : 'Conducting autonomous multi-step web research...'}
              </div>
            )}

            {phase === 'plan_ready' && activeInteractionId && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <label htmlFor="plan-feedback" className="sr-only">
                    Optional refinements to research plan
                  </label>
                  <input
                    id="plan-feedback"
                    type="text"
                    value={planFeedback}
                    onChange={(e) => setPlanFeedback(e.target.value)}
                    placeholder="Optional refinement (e.g., focus more on FY 2026-27 Indian GST rules)..."
                    className="flex-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs"
                  />
                  {planFeedback.trim() ? (
                    <button
                      type="button"
                      onClick={() => {
                        const fb = planFeedback.trim();
                        setPlanFeedback('');
                        void startResearch({
                          inputPrompt: fb,
                          isPlanning: true,
                          prevId: activeInteractionId,
                        });
                      }}
                      className="px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      Refine Plan
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() =>
                      void startResearch({
                        inputPrompt: 'Plan looks great. Execute full research report with citations.',
                        isPlanning: false,
                        prevId: activeInteractionId,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Approve &amp; Execute
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Saved Reports Archive */}
      {savedReports.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">Saved Research Library</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {savedReports.map((rep) => (
              <div key={rep.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{rep.topic}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{rep.createdAt} · {rep.status}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTopic(rep.topic);
                    setOutputMarkdown(rep.reportMarkdown);
                    setPhase('completed');
                  }}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 whitespace-nowrap"
                >
                  Open Brief
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
