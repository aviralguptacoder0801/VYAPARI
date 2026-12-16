import React, { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Layers,
  Palette,
  RotateCcw,
  Sparkles,
  Type as TypeIcon,
} from 'lucide-react';
import { SAMPLE_BOARDROOM_SVG } from '../data/seedData';

interface ParsedLayer {
  index: number;
  id: string;
  name: string;
  visible: boolean;
  primaryFill: string;
}

interface ParsedTextNode {
  index: number;
  text: string;
  layerName: string;
}

function sanitizeSvg(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
}

export const VisualStudioView: React.FC = () => {
  const [prompt, setPrompt] = useState(
    'Executive boardroom slide showing FY 2026-27 revenue growth funnel, tax savings shield under Section 115BAA, and 3-pillar Q1 treasury allocation'
  );
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '4:3' | '1:1'>('16:9');
  const [svgMarkup, setSvgMarkup] = useState<string>(() => sanitizeSvg(SAMPLE_BOARDROOM_SVG));
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [layers, setLayers] = useState<ParsedLayer[]>([]);
  const [textNodes, setTextNodes] = useState<ParsedTextNode[]>([]);
  const svgContainerRef = useRef<HTMLDivElement | null>(null);

  // Parse <g> layers and <text> nodes whenever sanitized SVG changes
  const inspectSvgDom = (markup: string) => {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(markup, 'image/svg+xml');
      const svgEl = doc.querySelector('svg');
      if (!svgEl) return;

      const directGroups = Array.from(svgEl.children).filter(
        (el) => el.tagName.toLowerCase() === 'g'
      );

      const parsedLayers: ParsedLayer[] = directGroups.map((g, idx) => {
        const shape = g.querySelector('rect, path, circle, polygon');
        const fill = shape?.getAttribute('fill') || '#0F766E';
        const validHex = /^#[0-9a-fA-F]{6}$/.test(fill) ? fill : '#0F766E';
        return {
          index: idx,
          id: g.getAttribute('id') || `layer-${idx + 1}`,
          name: g.getAttribute('data-layer-name') || g.getAttribute('id') || `Layer ${idx + 1}`,
          visible: g.getAttribute('display') !== 'none' && g.getAttribute('visibility') !== 'hidden',
          primaryFill: validHex,
        };
      });

      const allTexts = Array.from(svgEl.querySelectorAll('text'));
      const parsedTexts: ParsedTextNode[] = allTexts.map((t, idx) => {
        const parentG = t.closest('g');
        return {
          index: idx,
          text: t.textContent ?? '',
          layerName:
            parentG?.getAttribute('data-layer-name') || parentG?.getAttribute('id') || 'Canvas',
        };
      });

      setLayers(parsedLayers);
      setTextNodes(parsedTexts);
    } catch {
      setLayers([]);
      setTextNodes([]);
    }
  };

  useEffect(() => {
    inspectSvgDom(svgMarkup);
  }, [svgMarkup]);

  const mutateSvgDom = (mutator: (svgEl: SVGSVGElement) => void) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;
    mutator(svgEl);
    const serialized = new XMLSerializer().serializeToString(svgEl);
    setSvgMarkup(sanitizeSvg(serialized));
  };

  const toggleLayerVisibility = (layerIdx: number) => {
    mutateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = groups[layerIdx];
      if (!target) return;
      const isHidden = target.getAttribute('display') === 'none';
      if (isHidden) target.removeAttribute('display');
      else target.setAttribute('display', 'none');
    });
  };

  const moveLayer = (layerIdx: number, direction: -1 | 1) => {
    mutateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const targetIdx = layerIdx + direction;
      if (targetIdx < 0 || targetIdx >= groups.length) return;
      const current = groups[layerIdx];
      const sibling = groups[targetIdx];
      if (direction === -1) {
        svgEl.insertBefore(current, sibling);
      } else {
        svgEl.insertBefore(sibling, current);
      }
    });
  };

  const recolorLayer = (layerIdx: number, color: string) => {
    mutateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = groups[layerIdx];
      if (!target) return;
      const shapes = target.querySelectorAll('rect, path, circle, polygon');
      if (shapes.length > 0) {
        shapes[0].setAttribute('fill', color);
      }
    });
  };

  const updateTextNode = (textIdx: number, nextValue: string) => {
    mutateSvgDom((svgEl) => {
      const allTexts = Array.from(svgEl.querySelectorAll('text'));
      if (allTexts[textIdx]) {
        allTexts[textIdx].textContent = nextValue;
      }
    });
  };

  const handleGenerateLayers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/visuals/generate-layers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), aspectRatio }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Layered graphic generation failed.');
      }
      setSvgMarkup(sanitizeSvg(data.svg));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate layered SVG.');
    } finally {
      setGenerating(false);
    }
  };

  const handleExportSvg = () => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vyapari-boardroom-visual.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const sanitizedCanvasHtml = useMemo(() => sanitizeSvg(svgMarkup), [svgMarkup]);

  return (
    <div className="space-y-6">
      {/* Generator Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Editable Layered Boardroom Visual Studio
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Generate layered vector diagrams with Nano Banana 3, then toggle layers, edit copy live, restyle colors, and export clean .SVG files
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSvgMarkup(sanitizeSvg(SAMPLE_BOARDROOM_SVG))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Load Sample Deck Visual
            </button>
            <button
              type="button"
              onClick={handleExportSvg}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export .SVG
            </button>
          </div>
        </div>

        <form onSubmit={(e) => void handleGenerateLayers(e)} className="flex flex-col sm:flex-row gap-2.5">
          <label htmlFor="visual-prompt" className="sr-only">
            Boardroom layered SVG prompt
          </label>
          <input
            id="visual-prompt"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe an executive chart, tax structure flowchart, or investor slide..."
            className="flex-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md px-3.5 py-2 text-sm focus:outline-none focus:border-slate-900 dark:focus:border-teal-400"
          />
          <select
            aria-label="Aspect ratio"
            value={aspectRatio}
            onChange={(e) => setAspectRatio(e.target.value as '16:9' | '4:3' | '1:1')}
            className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs font-mono-num"
          >
            <option value="16:9" className="dark:bg-slate-900">16:9 Slide</option>
            <option value="4:3" className="dark:bg-slate-900">4:3 Report</option>
            <option value="1:1" className="dark:bg-slate-900">1:1 Card</option>
          </select>
          <button
            type="submit"
            disabled={generating || !prompt.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {generating ? 'Generating Layers...' : 'Generate Layered SVG'}
          </button>
        </form>

        {error && (
          <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 rounded-md px-3.5 py-2.5">
            {error}
          </div>
        )}
      </section>

      {/* Main Editor Workspace: Live Canvas + Layer & Copy Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Live Sanitized SVG Canvas (8 cols) */}
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Interactive Vector Canvas ({layers.length} layers · {textNodes.length} editable text fields)
            </span>
          </div>
          <div
            ref={svgContainerRef}
            data-testid="editable-svg-canvas"
            className="w-full overflow-hidden rounded-md border border-slate-200 dark:border-slate-700 bg-slate-950/5 dark:bg-slate-950/60 [&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
            dangerouslySetInnerHTML={{ __html: sanitizedCanvasHtml }}
          />
        </section>

        {/* Inspector Panel (4 cols) */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Layer Controls */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-slate-600 dark:text-slate-400" />
              SVG Layer Stack ({layers.length})
            </h3>
            {layers.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No semantic &lt;g&gt; layers detected.</p>
            ) : (
              <div className="space-y-2">
                {layers.map((layer, idx) => (
                  <div
                    key={`${layer.id}-${idx}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        aria-label={`Toggle visibility of ${layer.name}`}
                        onClick={() => toggleLayerVisibility(idx)}
                        className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shrink-0"
                      >
                        {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />}
                      </button>
                      <span
                        className={`text-xs truncate ${
                          layer.visible
                            ? 'text-slate-900 dark:text-slate-100 font-medium'
                            : 'text-slate-400 dark:text-slate-500 line-through'
                        }`}
                      >
                        {layer.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <label className="cursor-pointer p-1" title="Restyle primary fill color">
                        <Palette className="w-3.5 h-3.5 text-slate-500 sr-only" />
                        <input
                          type="color"
                          aria-label={`Change color of ${layer.name}`}
                          value={layer.primaryFill}
                          onChange={(e) => recolorLayer(idx, e.target.value)}
                          className="w-5 h-5 border-0 bg-transparent cursor-pointer p-0"
                        />
                      </label>
                      <button
                        type="button"
                        aria-label={`Move ${layer.name} backward`}
                        disabled={idx === 0}
                        onClick={() => moveLayer(idx, -1)}
                        className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${layer.name} forward`}
                        disabled={idx === layers.length - 1}
                        onClick={() => moveLayer(idx, 1)}
                        className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Text Copy Editor */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-1.5">
              <TypeIcon className="w-4 h-4 text-slate-600 dark:text-slate-400" />
              Live Copy Editor
            </h3>
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {textNodes.map((node) => (
                <div key={node.index}>
                  <label
                    htmlFor={`svg-text-${node.index}`}
                    className="block text-[11px] text-slate-500 dark:text-slate-400 mb-0.5"
                  >
                    {node.layerName} · Text #{node.index + 1}
                  </label>
                  <input
                    id={`svg-text-${node.index}`}
                    type="text"
                    value={node.text}
                    onChange={(e) => updateTextNode(node.index, e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-teal-400"
                  />
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
