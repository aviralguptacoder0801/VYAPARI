import 'dotenv/config';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import multer from 'multer';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  ImageTask,
  Modality,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
} from '@google/genai';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  appendAssistantMessage,
  createDailyReportRecord,
  createKhataEntry,
  createKhataParty,
  createSubmittedBill,
  createTodoItem,
  deleteKhataEntry,
  deleteKhataParty,
  deleteSubmittedBill,
  deleteTodoItem,
  getAssistantWorkspace,
  updateAccountProfile,
  updateDailyReportDriveId,
  updateTodoItem,
  updateUserLanguage,
} from './src/db/assistantRepo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

// Shared standard v1 Gemini client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    timeout: 25_000,
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Nano Banana 3 advanced capabilities (Layered SVG)
const imageBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    apiVersion: 'v1beta',
    timeout: 300_000,
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini Live API (gemini-4-live)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini 3.8 Text-to-Speech (gemini-3.8-flash-lite-tts)
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const app = express();
app.use(express.json({ limit: '6mb' }));

// In-memory multer upload — files are NEVER written to disk (zero disk persistence for privacy)
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/csv',
  'text/plain',
  'image/png',
  'image/jpeg',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB cap
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_DOC_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Upload PDF, DOCX, XLSX, PPTX, CSV, TXT, PNG, or JPG.'));
    }
  },
});

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
  'audio/flac',
]);

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB audio cap
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_AUDIO_MIMES.has(file.mimetype) || file.mimetype.startsWith('audio/')) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported audio format. Upload WAV, MP3, WEBM, M4A, or OGG audio.'));
    }
  },
});

function extractGroundingSources(response: {
  candidates?: Array<{
    groundingMetadata?: {
      groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
    };
  }>;
}): Array<{ title: string; uri: string }> {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: Array<{ title: string; uri: string }> = [];
  for (const ch of chunks) {
    const uri = ch.web?.uri;
    if (uri && (uri.startsWith('https://') || uri.startsWith('http://')) && !seen.has(uri)) {
      seen.add(uri);
      sources.push({
        title: (ch.web?.title || uri).slice(0, 140),
        uri,
      });
    }
  }
  return sources.slice(0, 8);
}

const LANGUAGE_DIRECTIVES: Record<string, string> = {
  en: 'Respond in clear, professional Indian Business English.',
  hi: 'Respond naturally in Hindi (Devanagari script, हिन्दी), keeping ₹ figures and names crisp.',
  hinglish: 'Respond naturally in conversational Hinglish (Hindi written in English letters).',
  mr: 'Respond naturally in Marathi (मराठी), keeping ₹ figures clear.',
  gu: 'Respond naturally in Gujarati (ગુજરાતી), keeping ₹ figures clear.',
  ta: 'Respond naturally in Tamil (தமிழ்), keeping ₹ figures clear.',
};

function isTransientGeminiError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    raw.includes('ECONNRESET') ||
    raw.includes('ETIMEDOUT') ||
    raw.includes('fetch failed') ||
    raw.includes('timeout') ||
    raw.includes('500')
  );
}

function isQuotaGeminiError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('429') ||
    raw.toLowerCase().includes('quota')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type GenerateContentParams = Parameters<typeof ai.models.generateContent>[0];
type GenerateContentResult = Awaited<ReturnType<typeof ai.models.generateContent>>;

function fastThinkingConfig(model: string): { thinkingConfig?: { thinkingLevel: ThinkingLevel } } {
  return model.startsWith('gemini-4') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {};
}

async function generateWithRetry(
  buildParams: (model: string) => GenerateContentParams,
  options?: { models?: string[]; retriesPerModel?: number }
): Promise<GenerateContentResult> {
  const models = options?.models ?? ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  const retriesPerModel = options?.retriesPerModel ?? 1;
  let lastError: unknown;

  for (const model of models) {
    for (let attempt = 0; attempt < retriesPerModel; attempt++) {
      try {
        return await ai.models.generateContent(buildParams(model));
      } catch (err) {
        lastError = err;
        const canRetrySameModel =
          attempt < retriesPerModel - 1 && (isTransientGeminiError(err) || isQuotaGeminiError(err));
        if (canRetrySameModel) {
          await sleep(450 * Math.pow(2, attempt));
          continue;
        }
        if (isTransientGeminiError(err) || isQuotaGeminiError(err)) {
          // Immediately move to fallback model
          break;
        }
        throw err;
      }
    }
  }

  throw lastError ?? new Error('AI service did not return a response.');
}

async function generateWithOptionalSearch(
  buildGrounded: (model: string) => GenerateContentParams,
  buildFallback: (model: string) => GenerateContentParams
): Promise<{
  response: GenerateContentResult;
  searchGrounded: boolean;
  notice?: string;
}> {
  try {
    const response = await generateWithRetry(buildGrounded, {
      models: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
      retriesPerModel: 1,
    });
    return { response, searchGrounded: true };
  } catch (err) {
    if (isQuotaGeminiError(err) || isTransientGeminiError(err)) {
      const response = await generateWithRetry(buildFallback, {
        models: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        retriesPerModel: 1,
      });
      return {
        response,
        searchGrounded: false,
        notice:
          'Live Google Web Search is temporarily unavailable or rate-limited, so this reply uses VYAPARI financial & regulatory intelligence directly.',
      };
    }
    throw err;
  }
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('403') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'Gemini API key authorization failed. Verify your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (isQuotaGeminiError(err)) {
    return {
      status: 429,
      message:
        'AI request rate limit or quota reached right now. Please wait a few seconds and try again.',
    };
  }
  if (isTransientGeminiError(err)) {
    return {
      status: 503,
      message:
        'AI service is experiencing a temporary spike in demand. Please click Retry in a moment.',
    };
  }
  return { status: 500, message: raw || 'Upstream Gemini service error.' };
}

function getFullInteractionOutputText(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
}): string {
  let fullOutput = '';
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const item of step.content ?? []) {
        if (item.type === 'text' && item.text) {
          fullOutput += item.text;
        }
      }
    }
  }
  return fullOutput;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// 1. Virtual CEO & Chartered Accountant Real-Time Advisor (gemini-4-hydrogen + optional Google Search Grounding)
app.post('/api/advisor/chat', async (req, res) => {
  try {
    const {
      message,
      roleMode = 'dual',
      history = [],
      businessContext = '',
      language = 'en',
      useGoogleSearch = false,
    } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Prompt message is required.' });
      return;
    }

    const roleDirective =
      roleMode === 'ceo'
        ? 'Act strictly as a sharp, pragmatic Virtual CEO focusing on capital allocation, unit economics, revenue growth, pricing, hiring, and strategic risk.'
        : roleMode === 'ca'
        ? 'Act strictly as a senior Indian Chartered Accountant (FCA) focusing on the Income Tax Act (FY 2025-26 / AY 2026-27), ITR-3/ITR-4/ITR-6, Section 115BAA, GST ITC reconciliation, TDS (192/194C/194I/194J), Advance Tax (208/211/234B/234C), and statutory audit compliance.'
        : 'Act simultaneously as both Virtual CEO (strategic growth, liquidity, execution) and Senior Indian Chartered Accountant (tax optimization, ITR compliance, GST/TDS accuracy). Structure answers clearly with Executive Recommendation, Financial/Tax Impact, and Concrete Next Actions.';

    const langDirective = LANGUAGE_DIRECTIVES[String(language)] ?? LANGUAGE_DIRECTIVES.en;

    const systemInstruction = `${roleDirective}
${langDirective}
You have real-time access to the user's internal business financials, ITR status, regulatory alerts, flagged executive emails, and internal Document Vault knowledge provided below.
Always ground every recommendation in exact figures from the provided context. Cite specific document filenames or ledger numbers when referencing them. Keep responses crisp, decisive, and formatted in clean Markdown with tables where helpful. Never output raw LaTeX/KaTeX math notation (such as $$ or \text{}); write all formulas and calculations in plain readable text with ₹ numbers.

=== LIVE INTERNAL BUSINESS CONTEXT ===
${String(businessContext).slice(0, 14000)}`;

    const conversationParts = Array.isArray(history)
      ? history
          .slice(-8)
          .map((h: { role?: string; content?: string }) => ({
            role: h.role === 'model' ? 'model' : 'user',
            parts: [{ text: String(h.content ?? '').slice(0, 4000) }],
          }))
      : [];

    conversationParts.push({
      role: 'user',
      parts: [{ text: message.trim().slice(0, 4000) }],
    });

    if (useGoogleSearch) {
      const result = await generateWithOptionalSearch(
        (model) => ({
          model,
          contents: conversationParts,
          config: { systemInstruction, ...fastThinkingConfig(model), tools: [{ googleSearch: {} }] },
        }),
        (model) => ({
          model,
          contents: conversationParts,
          config: { systemInstruction, ...fastThinkingConfig(model) },
        })
      );
      const sources = result.searchGrounded ? extractGroundingSources(result.response) : [];
      res.json({
        text: result.response.text ?? '',
        sources,
        searchGrounded: result.searchGrounded,
        notice: result.notice,
      });
      return;
    }

    const response = await generateWithRetry((model) => ({
      model,
      contents: conversationParts,
      config: { systemInstruction, ...fastThinkingConfig(model) },
    }));

    res.json({ text: response.text ?? '', sources: [] });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Document Vault Parsing & Analysis Pipeline (gemini-4-hydrogen + inlineData)
app.post('/api/documents/analyze', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please attach a document (PDF, DOCX, XLSX, PPTX, CSV, TXT, PNG, or JPG).' });
      return;
    }

    const base64Data = file.buffer.toString('base64');
    const customPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 500) : '';

    const response = await generateWithRetry((model) => ({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: file.mimetype,
              data: base64Data,
            },
          },
          {
            text: `Analyze this internal business document (${file.originalname}) for the Virtual CEO and Chartered Accountant knowledge vault.
${customPrompt ? `Additional user focus: ${customPrompt}` : ''}
Automatically categorize the document, write an executive summary, extract concrete financial/operational metrics with exact figures, highlight any tax/legal/contractual risk flags, and extract the essential text/facts so the CEO and CA can answer future questions grounded in this file.`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: {
              type: Type.STRING,
              description:
                'One of: financial_statement, tax_filing, contract, board_deck, invoice, policy',
            },
            summary: {
              type: Type.STRING,
              description: 'Concise 2-4 sentence executive summary grounded in the file.',
            },
            keyMetrics: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 6 concrete figures, dates, or KPIs extracted from the document.',
            },
            riskFlags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 5 compliance, tax, SLA, or financial risks found in the document.',
            },
            extractedContent: {
              type: Type.STRING,
              description:
                'Detailed structured factual digest (up to 6000 characters) of tables, clauses, amounts, counterparties, and obligations for real-time Q&A.',
            },
          },
          required: ['category', 'summary', 'keyMetrics', 'riskFlags', 'extractedContent'],
        },
      },
    }));

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const validCategories = new Set([
      'financial_statement',
      'tax_filing',
      'contract',
      'board_deck',
      'invoice',
      'policy',
    ]);

    res.json({
      fileName: file.originalname,
      mimeType: file.mimetype,
      fileSizeBytes: file.size,
      category: validCategories.has(parsed.category) ? parsed.category : 'financial_statement',
      summary: String(parsed.summary ?? 'Document analyzed successfully.').slice(0, 2000),
      keyMetrics: Array.isArray(parsed.keyMetrics)
        ? parsed.keyMetrics.slice(0, 10).map((s: unknown) => String(s).slice(0, 300))
        : [],
      riskFlags: Array.isArray(parsed.riskFlags)
        ? parsed.riskFlags.slice(0, 10).map((s: unknown) => String(s).slice(0, 300))
        : [],
      extractedContent: String(parsed.extractedContent ?? '').slice(0, 12000),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Grounded Q&A across Document Vault (gemini-4-hydrogen)
app.post('/api/documents/ask', async (req, res) => {
  try {
    const { question, documents = [] } = req.body ?? {};
    if (typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }

    const docsDigest = Array.isArray(documents)
      ? documents
          .slice(0, 12)
          .map(
            (d: { fileName?: string; category?: string; summary?: string; extractedContent?: string }) =>
              `--- DOCUMENT: ${d.fileName} (${d.category}) ---\nSummary: ${d.summary}\nDetails: ${String(
                d.extractedContent ?? ''
              ).slice(0, 3500)}`
          )
          .join('\n\n')
      : '';

    const response = await generateWithRetry((model) => ({
      model,
      contents: `Answer the executive's question strictly using the internal documents provided below. Cite exact document filenames for every fact. If a detail is absent from the documents, state that clearly.\n\nINTERNAL DOCUMENTS:\n${docsDigest}\n\nQUESTION: ${question.trim()}`,
      config: {
        systemInstruction:
          'You are an internal document intelligence analyst for a Virtual CEO and Chartered Accountant. Be concise, accurate, and cite exact document names.',
      },
    }));

    res.json({ answer: response.text ?? '' });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. CA Tax & Compliance Review + ITR Filing Draft Preparation (gemini-4-hydrogen)
app.post('/api/itr/review', async (req, res) => {
  try {
    const { profile, taxSummary, ledgerSummary, alerts } = req.body ?? {};
    const prompt = `Perform a comprehensive Chartered Accountant Tax & Compliance Review and prepare an ITR Filing Draft Memorandum for the following business.

Business Profile: ${JSON.stringify(profile ?? {})}
Computed Tax Engine Summary: ${JSON.stringify(taxSummary ?? {})}
Ledger Highlights: ${JSON.stringify(ledgerSummary ?? {})}
Upcoming Regulatory Deadlines: ${JSON.stringify(alerts ?? [])}

Produce a structured Markdown CA Memorandum covering:
1. Recommended ITR Form & Tax Regime Rationale (citing FY 2025-26 / AY 2026-27 rules, Section 115BAA or New vs Old slabs)
2. Line-by-Line ITR Draft Computation Schedule (Markdown table)
3. GST, TDS & Section 44AB Audit Compliance Findings
4. Priority Pre-Filing Action Checklist & Risk Mitigations`;

    const response = await generateWithRetry((model) => ({
      model,
      contents: prompt,
      config: {
        systemInstruction:
          'You are a practicing Indian Chartered Accountant (FCA) preparing an authoritative ITR draft review and statutory compliance report. Be precise with sections of the Income Tax Act and CGST Act.',
      },
    }));

    res.json({ draftReport: response.text ?? '' });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Executive Gmail Triage & CEO Flagging Pipeline (gemini-4-hydrogen)
app.post('/api/mail/triage', async (req, res) => {
  try {
    const { emails = [] } = req.body ?? {};
    if (!Array.isArray(emails) || emails.length === 0) {
      res.status(400).json({ error: 'No emails supplied for triage.' });
      return;
    }

    const digest = emails.slice(0, 15).map((m: { id: string; from: string; subject: string; snippet: string }) => ({
      id: m.id,
      from: String(m.from ?? '').slice(0, 120),
      subject: String(m.subject ?? '').slice(0, 180),
      snippet: String(m.snippet ?? '').slice(0, 400),
    }));

    const response = await generateWithRetry((model) => ({
      model,
      contents: `Analyze and triage these business emails for a Virtual CEO and Chartered Accountant. Categorize each message, assign executive priority, extract any monetary amounts or deadlines, and suggest the concrete next action.\n\nEmails:\n${JSON.stringify(
        digest
      )}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              category: {
                type: Type.STRING,
                description:
                  'One of: Tax Notice, Investor / Board, Invoice / Payable, Client Contract, Banking / Treasury, General',
              },
              priority: {
                type: Type.STRING,
                description: 'One of: Urgent CEO Flag, CA Action Required, Standard',
              },
              executiveSummary: { type: Type.STRING },
              suggestedAction: { type: Type.STRING },
              detectedAmount: { type: Type.STRING },
              detectedDeadline: { type: Type.STRING },
            },
            required: ['id', 'category', 'priority', 'executiveSummary', 'suggestedAction'],
          },
        },
      },
    }));

    const results = JSON.parse((response.text ?? '[]').trim());
    res.json({ results });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 6. Executive Email Reply Drafter (gemini-4-hydrogen)
app.post('/api/mail/draft-reply', async (req, res) => {
  try {
    const { email, instruction = '', businessContext = '' } = req.body ?? {};
    if (!email || !email.subject) {
      res.status(400).json({ error: 'Email details are required.' });
      return;
    }

    const response = await generateWithRetry((model) => ({
      model,
      contents: `Draft a concise, executive-ready email reply to the following email.
From: ${email.from}
Subject: ${email.subject}
Body: ${String(email.body ?? email.snippet ?? '').slice(0, 3000)}

Additional instruction: ${String(instruction).slice(0, 500) || 'Write a crisp, professional response aligned with our financial and legal posture.'}

Business & Document Context:
${String(businessContext).slice(0, 8000)}

Return ONLY the email body text ready to review and send (no subject line prefix or markdown fences).`,
      config: {
        systemInstruction:
          'You draft sharp, clear, polite executive and Chartered Accountant correspondence. Never invent figures not present in the context.',
      },
    }));

    res.json({ draftBody: (response.text ?? '').trim() });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 7. Autonomous Deep Research Agent (deep-research-preview-04-2026 via Interactions API)
app.post('/api/research/start', async (req, res) => {
  try {
    const {
      topic,
      collaborativePlanning = false,
      previousInteractionId,
      businessContext = '',
    } = req.body ?? {};
    if (typeof topic !== 'string' || !topic.trim()) {
      res.status(400).json({ error: 'Research topic is required.' });
      return;
    }

    const enrichedPrompt = previousInteractionId
      ? topic.trim()
      : `${topic.trim()}\n\nFormat as an executive CEO & Chartered Accountant research brief with: 1) Executive Summary, 2) Key Findings & Quantitative Comparison Table, 3) Tax/Regulatory Implications, 4) Strategic Recommendations & Cited Sources.${
          businessContext ? `\n\nInternal Company Context:\n${String(businessContext).slice(0, 3000)}` : ''
        }`;

    const createParams: Record<string, unknown> = {
      agent: 'deep-research-preview-04-2026',
      input: enrichedPrompt,
      background: true,
      agent_config: {
        type: 'deep-research',
        thinking_summaries: 'auto',
        collaborative_planning: Boolean(collaborativePlanning),
      },
    };

    if (typeof previousInteractionId === 'string' && previousInteractionId.trim()) {
      createParams.previous_interaction_id = previousInteractionId.trim();
    }

    const interaction = await ai.interactions.create(createParams as never);

    res.json({
      interactionId: interaction.id,
      status: interaction.status ?? 'in_progress',
      collaborativePlanning: Boolean(collaborativePlanning),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.get('/api/research/status/:interactionId', async (req, res) => {
  try {
    const { interactionId } = req.params;
    if (!interactionId || interactionId.length > 180) {
      res.status(400).json({ error: 'Invalid interaction ID.' });
      return;
    }

    const interaction = (await ai.interactions.get(interactionId)) as unknown as {
      id: string;
      status: string;
      error?: unknown;
      steps?: Array<{
        type?: string;
        summary?: Array<{ type?: string; text?: string }>;
        content?: Array<{ type?: string; text?: string }>;
        arguments?: Record<string, unknown>;
      }>;
    };

    const thoughts: string[] = [];
    const searches: string[] = [];

    for (const step of interaction.steps ?? []) {
      if (step.type === 'thought' && Array.isArray(step.summary)) {
        const txt = step.summary
          .map((c) => c.text ?? '')
          .join('')
          .trim();
        if (txt) thoughts.push(txt);
      } else if (step.type === 'google_search_call' && step.arguments) {
        const q = step.arguments.queries ?? step.arguments.query;
        if (Array.isArray(q)) {
          for (const item of q) searches.push(String(item));
        } else if (typeof q === 'string') {
          searches.push(q);
        }
      }
    }

    const fullText = getFullInteractionOutputText(interaction);

    res.json({
      interactionId: interaction.id,
      status: interaction.status,
      thoughts: thoughts.slice(-12),
      searches: searches.slice(-16),
      reportMarkdown: fullText,
      error: interaction.error ? String(interaction.error) : undefined,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 8. Nano Banana 3 Editable Layered SVG Generation (v1beta ImageTask.SVG_LAYERING)
app.post('/api/visuals/generate-layers', async (req, res) => {
  try {
    const { prompt, aspectRatio = '16:9' } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Visual prompt is required.' });
      return;
    }

    const allowedRatios = new Set(['1:1', '16:9', '4:3', '3:2', '4:5', '3:4']);
    const safeRatio = allowedRatios.has(aspectRatio) ? aspectRatio : '16:9';

    const response = await imageBetaAi.models.generateContent({
      model: 'gemini-nano-banana-3',
      contents: {
        parts: [
          {
            text: `Create a clean, executive boardroom-grade layered vector diagram with well-named semantic <g> layers and crisp editable <text> elements: ${prompt.trim()}`,
          },
        ],
      },
      config: {
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.HIGH,
        },
        imageConfig: {
          task: ImageTask.SVG_LAYERING,
          aspectRatio: safeRatio,
        },
      },
    });

    let svgMarkup = '';
    let previewDataUrl = '';

    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.thought) continue;
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType ?? '';
        if (mime.includes('svg')) {
          svgMarkup = Buffer.from(part.inlineData.data, 'base64').toString('utf-8');
        } else if (mime.startsWith('image/')) {
          previewDataUrl = `data:${mime};base64,${part.inlineData.data}`;
        }
      }
    }

    if (!svgMarkup) {
      res.status(502).json({
        error: 'Nano Banana 3 did not return an SVG layer payload. Try refining your diagram prompt.',
      });
      return;
    }

    res.json({ svg: svgMarkup, previewDataUrl });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 9. Audio Note Transcription (gemini-3.5-transcribe)
app.post('/api/audio/transcribe', audioUpload.single('audio'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please attach or record an audio file to transcribe.' });
      return;
    }

    const language = typeof req.body?.language === 'string' ? req.body.language : 'en';
    const langHint = LANGUAGE_DIRECTIVES[language] ?? '';

    const response = await generateWithRetry(
      (model) => ({
        model,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: file.mimetype || 'audio/webm',
                data: file.buffer.toString('base64'),
              },
            },
            {
              text: `Transcribe this spoken business command accurately (preserve party names, ₹ amounts, dates, and times). ${langHint}`,
            },
          ],
        },
      }),
      { models: ['gemini-3.5-transcribe', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'], retriesPerModel: 2 }
    );

    res.json({ transcript: (response.text ?? '').trim() });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 10. Personal Assistant Voice/Text Command Executor + Google Search Grounding (gemini-4-hydrogen)
app.post('/api/assistant/command', async (req, res) => {
  try {
    const {
      message,
      language = 'en',
      history = [],
      todos = [],
      parties = [],
      khataSummary = {},
      businessContext = '',
      useGoogleSearch = false,
      currentDateTime = new Date().toISOString(),
    } = req.body ?? {};

    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Command or message is required.' });
      return;
    }

    const langDirective = LANGUAGE_DIRECTIVES[String(language)] ?? LANGUAGE_DIRECTIVES.en;

    // Live Google Search Grounding path (with graceful search-free fallback on 429 quota)
    if (useGoogleSearch) {
      const searchSystem = `You are the user's always-available Personal Business Assistant inside VYAPARI.
${langDirective}
Answer accurately (tax deadlines, GST rates, RBI rates, market prices, compliance updates, or general queries) and relate them back to the user's live To-Do list, Khata balances, and business finances when relevant.

Current Date/Time: ${String(currentDateTime)}
Khata Summary: ${JSON.stringify(khataSummary).slice(0, 3000)}
Pending To-Dos: ${JSON.stringify(Array.isArray(todos) ? todos.slice(0, 15) : []).slice(0, 3000)}`;

      const chatContents = Array.isArray(history)
        ? history.slice(-6).map((h: { role?: string; content?: string }) => ({
            role: h.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: String(h.content ?? '').slice(0, 2000) }],
          }))
        : [];
      chatContents.push({ role: 'user', parts: [{ text: message.trim().slice(0, 2500) }] });

      const result = await generateWithOptionalSearch(
        (model) => ({
          model,
          contents: chatContents,
          config: {
            systemInstruction: searchSystem,
            ...fastThinkingConfig(model),
            tools: [{ googleSearch: {} }],
          },
        }),
        (model) => ({
          model,
          contents: chatContents,
          config: {
            systemInstruction: searchSystem,
            ...fastThinkingConfig(model),
          },
        })
      );

      res.json({
        reply: result.response.text ?? '',
        actions: [],
        sources: result.searchGrounded ? extractGroundingSources(result.response) : [],
        searchGrounded: result.searchGrounded,
        notice: result.notice,
      });
      return;
    }

    // Structured Command Parsing + Conversational Response path
    const systemInstruction = `You are the user's always-available Personal Assistant managing their To-Do list, work reminders, and Indian business Accounts / Khata Book (Udhar / Credit-Debit balances).
${langDirective}
Current local date/time: ${String(currentDateTime)}

Rules for extracting structured actions from spoken or typed commands (in English, Hindi, Hinglish, Marathi, Gujarati, or Tamil):
1. "add_todo": Use when the user asks to add a task, reminder, or follow-up (e.g., "remind me to call CA at 5 PM", "kal subah 10 baje GST bharna yaad dilana"). ALWAYS populate "title", "dueAt" ("YYYY-MM-DDTHH:mm" using current local date/time; default 1 hour from now if omitted), and "priority" ("high", "medium", or "low").
2. "complete_todo": Use when the user says a task is finished/done. Match the closest existing todoId from the pending list.
3. "add_khata_entry": Use when the user reports giving or receiving money/credit/udhar for a party or bank/cash account:
   - "gave" = You gave money/goods on credit (Udhar diya / paid / withdrawal from cash/bank).
   - "got" = You got/received money/goods (Jama / mila / deposit into cash/bank).
   ALWAYS populate ALL of: "partyName", "direction" ("gave" or "got"), "amount" (positive numeric INR), "description", and "entryDate" ("YYYY-MM-DD").
4. "add_khata_party": Use when the user asks to open a new Khata account/party without a transaction yet. Always populate "partyName" and "accountType".
5. If the user is only asking a question (e.g. "How much does Sharma Traders owe me?", "What work is pending today?"), return an empty actions array and answer accurately from the live data below!

LIVE KHATA PARTIES & BALANCES:
${JSON.stringify(parties).slice(0, 4000)}
KHATA SUMMARY:
${JSON.stringify(khataSummary).slice(0, 2000)}
EXISTING TO-DOS:
${JSON.stringify(Array.isArray(todos) ? todos.slice(0, 25) : []).slice(0, 4000)}
BUSINESS CONTEXT:
${String(businessContext).slice(0, 4000)}`;

    const conversation = Array.isArray(history)
      ? history.slice(-6).map((h: { role?: string; content?: string }) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(h.content ?? '').slice(0, 2000) }],
        }))
      : [];
    conversation.push({ role: 'user', parts: [{ text: message.trim().slice(0, 2500) }] });

    const response = await generateWithRetry(
      (model) => ({
        model,
        contents: conversation,
        config: {
          systemInstruction,
          ...fastThinkingConfig(model),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Friendly, concise confirmation or answer in the requested language.',
              },
              actions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: {
                      type: Type.STRING,
                      description: 'One of: add_todo, complete_todo, add_khata_entry, add_khata_party',
                    },
                    title: { type: Type.STRING },
                    notes: { type: Type.STRING },
                    dueAt: { type: Type.STRING, description: 'YYYY-MM-DDTHH:mm' },
                    priority: { type: Type.STRING, description: 'high, medium, or low' },
                    todoId: { type: Type.NUMBER },
                    partyName: { type: Type.STRING },
                    accountType: { type: Type.STRING, description: 'customer, supplier, bank_cash, or staff' },
                    direction: { type: Type.STRING, description: 'gave or got' },
                    amount: { type: Type.NUMBER },
                    description: { type: Type.STRING },
                    entryDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
                    openingBalance: { type: Type.NUMBER },
                  },
                  required: ['type'],
                },
              },
            },
            required: ['reply', 'actions'],
          },
        },
      }),
      { models: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'], retriesPerModel: 2 }
    );

    const rawText = (response.text ?? '{}').trim();
    let parsed: { reply?: string; actions?: unknown[] } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { reply: rawText || 'Processed.', actions: [] };
    }
    res.json({
      reply: String(parsed.reply ?? 'Done.'),
      actions: Array.isArray(parsed.actions) ? parsed.actions.slice(0, 8) : [],
      sources: [],
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 11. Protected Cloud SQL PostgreSQL Persistence Routes (Firebase ID Token Verified)
app.get('/api/sql/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const data = await getAssistantWorkspace(uid, email);
    res.json(data);
  } catch (err) {
    console.error('SQL workspace load error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Database load failed.' });
  }
});

app.put('/api/sql/language', requireAuth, async (req: AuthRequest, res) => {
  try {
    const allowed = new Set(['en', 'hi', 'hinglish', 'mr', 'gu', 'ta']);
    const lang = String(req.body?.language ?? 'en');
    if (!allowed.has(lang)) {
      res.status(400).json({ error: 'Unsupported language code.' });
      return;
    }
    const updated = await updateUserLanguage(req.user!.uid, req.user!.email ?? '', lang);
    res.json({ preferredLanguage: updated.preferredLanguage });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save language.' });
  }
});

app.post('/api/sql/todos', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { title, notes = '', dueAt, priority = 'medium', source = 'manual' } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || typeof dueAt !== 'string' || !dueAt.trim()) {
      res.status(400).json({ error: 'Task title and due date/time are required.' });
      return;
    }
    const created = await createTodoItem(req.user!.uid, req.user!.email ?? '', {
      title,
      notes: String(notes ?? ''),
      dueAt,
      priority: String(priority),
      source: String(source),
    });
    res.status(201).json({ todo: created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create to-do.' });
  }
});

app.patch('/api/sql/todos/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const todoId = Number(req.params.id);
    if (!Number.isInteger(todoId) || todoId <= 0) {
      res.status(400).json({ error: 'Invalid to-do ID.' });
      return;
    }
    const updated = await updateTodoItem(req.user!.uid, req.user!.email ?? '', todoId, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'To-do not found.' });
      return;
    }
    res.json({ todo: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update to-do.' });
  }
});

app.delete('/api/sql/todos/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const todoId = Number(req.params.id);
    if (!Number.isInteger(todoId) || todoId <= 0) {
      res.status(400).json({ error: 'Invalid to-do ID.' });
      return;
    }
    await deleteTodoItem(req.user!.uid, req.user!.email ?? '', todoId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete to-do.' });
  }
});

app.post('/api/sql/khata/parties', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { name, phone = '', accountType = 'customer', openingBalance = 0, notes = '' } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Party or account name is required.' });
      return;
    }
    const created = await createKhataParty(req.user!.uid, req.user!.email ?? '', {
      name,
      phone: String(phone ?? ''),
      accountType: String(accountType),
      openingBalance: Number(openingBalance) || 0,
      notes: String(notes ?? ''),
    });
    res.status(201).json({ party: created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create Khata party.' });
  }
});

app.delete('/api/sql/khata/parties/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const partyId = Number(req.params.id);
    if (!Number.isInteger(partyId) || partyId <= 0) {
      res.status(400).json({ error: 'Invalid party ID.' });
      return;
    }
    await deleteKhataParty(req.user!.uid, req.user!.email ?? '', partyId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete Khata party.' });
  }
});

app.post('/api/sql/khata/entries', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { partyId, direction, amount, description, entryDate, source = 'manual' } = req.body ?? {};
    const parsedPartyId = Number(partyId);
    const parsedAmount = Number(amount);
    if (!Number.isInteger(parsedPartyId) || parsedPartyId <= 0 || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      res.status(400).json({ error: 'Valid partyId and positive amount are required.' });
      return;
    }
    const created = await createKhataEntry(req.user!.uid, req.user!.email ?? '', {
      partyId: parsedPartyId,
      direction: direction === 'got' ? 'got' : 'gave',
      amount: parsedAmount,
      description: String(description ?? 'Khata entry'),
      entryDate: String(entryDate ?? new Date().toISOString().slice(0, 10)),
      source: String(source),
    });
    if (!created) {
      res.status(404).json({ error: 'Khata party not found.' });
      return;
    }
    res.status(201).json({ entry: created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save Khata entry.' });
  }
});

app.delete('/api/sql/khata/entries/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const entryId = Number(req.params.id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      res.status(400).json({ error: 'Invalid entry ID.' });
      return;
    }
    await deleteKhataEntry(req.user!.uid, req.user!.email ?? '', entryId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete Khata entry.' });
  }
});

app.post('/api/sql/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { role, content, language = 'en' } = req.body ?? {};
    if (typeof content !== 'string' || !content.trim()) {
      res.status(400).json({ error: 'Message content is required.' });
      return;
    }
    const created = await appendAssistantMessage(
      req.user!.uid,
      req.user!.email ?? '',
      role === 'assistant' ? 'assistant' : 'user',
      content,
      String(language)
    );
    res.status(201).json({ message: created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save message.' });
  }
});

// 12. Account Profile, Submitted Bills & Daily Reports Cloud SQL Routes
app.put('/api/sql/account-profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const updated = await updateAccountProfile(req.user!.uid, req.user!.email ?? '', req.body ?? {});
    res.json({ accountProfile: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save account profile.' });
  }
});

app.post('/api/sql/bills', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { billDate, vendorName, billType = 'bill', amount } = req.body ?? {};
    if (typeof vendorName !== 'string' || !vendorName.trim() || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      res.status(400).json({ error: 'Vendor name and positive amount are required.' });
      return;
    }
    const created = await createSubmittedBill(req.user!.uid, req.user!.email ?? '', {
      billDate: String(billDate || new Date().toISOString().slice(0, 10)),
      vendorName,
      billType: String(billType),
      invoiceNumber: String(req.body?.invoiceNumber ?? ''),
      category: String(req.body?.category ?? 'General Expense'),
      amount: Number(amount),
      gstAmount: Number(req.body?.gstAmount) || 0,
      paymentStatus: String(req.body?.paymentStatus ?? 'paid'),
      notes: String(req.body?.notes ?? ''),
      fileName: String(req.body?.fileName ?? ''),
    });
    res.status(201).json({ bill: created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save bill.' });
  }
});

app.delete('/api/sql/bills/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const billId = Number(req.params.id);
    if (!Number.isInteger(billId) || billId <= 0) {
      res.status(400).json({ error: 'Invalid bill ID.' });
      return;
    }
    await deleteSubmittedBill(req.user!.uid, req.user!.email ?? '', billId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete bill.' });
  }
});

app.post('/api/sql/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { reportDate, title, summaryMarkdown } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || typeof summaryMarkdown !== 'string' || !summaryMarkdown.trim()) {
      res.status(400).json({ error: 'Report title and summaryMarkdown are required.' });
      return;
    }
    const created = await createDailyReportRecord(req.user!.uid, req.user!.email ?? '', {
      reportDate: String(reportDate || new Date().toISOString().slice(0, 10)),
      folderName: String(req.body?.folderName || 'Daily Reports'),
      title,
      totalInflow: Number(req.body?.totalInflow) || 0,
      totalOutflow: Number(req.body?.totalOutflow) || 0,
      billsCount: Number(req.body?.billsCount) || 0,
      summaryMarkdown,
      driveFileId: String(req.body?.driveFileId ?? ''),
    });
    res.status(201).json({ report: created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save daily report.' });
  }
});

app.patch('/api/sql/reports/:id/drive', requireAuth, async (req: AuthRequest, res) => {
  try {
    const reportId = Number(req.params.id);
    const driveFileId = String(req.body?.driveFileId ?? '');
    if (!Number.isInteger(reportId) || reportId <= 0 || !driveFileId) {
      res.status(400).json({ error: 'Valid report ID and driveFileId are required.' });
      return;
    }
    const updated = await updateDailyReportDriveId(req.user!.uid, req.user!.email ?? '', reportId, driveFileId);
    res.json({ report: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to link Drive file.' });
  }
});

// 13. Bill / Receipt / Invoice OCR & Structured Extraction (gemini-4-hydrogen + inlineData)
app.post('/api/bills/parse', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please attach a bill, receipt, or invoice (PDF, PNG, JPG, CSV, TXT).' });
      return;
    }

    const response = await generateWithRetry((model) => ({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: file.mimetype,
              data: file.buffer.toString('base64'),
            },
          },
          {
            text: `Extract structured accounting fields from this business bill, receipt, or invoice (${file.originalname}) for daily reporting in India. Identify whether it is a vendor purchase 'bill', cash/expense 'receipt', or customer sales 'invoice'. Extract exact INR amount (total payable/receivable) and GST component if shown.`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            vendorName: { type: Type.STRING },
            billType: { type: Type.STRING, description: 'One of: bill, receipt, invoice' },
            invoiceNumber: { type: Type.STRING },
            billDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
            category: { type: Type.STRING },
            amount: { type: Type.NUMBER },
            gstAmount: { type: Type.NUMBER },
            notes: { type: Type.STRING },
          },
          required: ['vendorName', 'billType', 'amount', 'category'],
        },
      },
    }));

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const validTypes = new Set(['bill', 'receipt', 'invoice']);
    res.json({
      fileName: file.originalname,
      vendorName: String(parsed.vendorName || file.originalname).slice(0, 160),
      billType: validTypes.has(parsed.billType) ? parsed.billType : 'bill',
      invoiceNumber: String(parsed.invoiceNumber ?? '').slice(0, 80),
      billDate: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.billDate ?? ''))
        ? String(parsed.billDate)
        : new Date().toISOString().slice(0, 10),
      category: String(parsed.category || 'General Expense').slice(0, 80),
      amount: Math.max(1, Number(parsed.amount) || 0),
      gstAmount: Math.max(0, Number(parsed.gstAmount) || 0),
      notes: String(parsed.notes ?? '').slice(0, 400),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 14. Auto-Generate Daily Executive & CA Close Report (gemini-4-hydrogen)
app.post('/api/reports/daily', async (req, res) => {
  try {
    const {
      reportDate,
      firmName = 'Business Firm',
      language = 'en',
      dailyMetrics = {},
      bills = [],
      khataSummary = {},
      pendingTodos = [],
      businessContext = '',
    } = req.body ?? {};

    const langDirective = LANGUAGE_DIRECTIVES[String(language)] ?? LANGUAGE_DIRECTIVES.en;
    const response = await generateWithRetry((model) => ({
      model,
      contents: `Generate a crisp, structured Daily Close Report for ${String(firmName)} dated ${String(reportDate)}.
${langDirective}

DAILY AGGREGATED METRICS:
${JSON.stringify(dailyMetrics)}

SUBMITTED BILLS, RECEIPTS & INVOICES FOR ${String(reportDate)}:
${JSON.stringify(Array.isArray(bills) ? bills.slice(0, 40) : [])}

KHATA SUMMARY:
${JSON.stringify(khataSummary)}

PENDING TASKS:
${JSON.stringify(Array.isArray(pendingTodos) ? pendingTodos.slice(0, 10) : [])}

OVERALL BUSINESS CONTEXT:
${String(businessContext).slice(0, 5000)}

Structure the Markdown report cleanly with:
1. Executive Daily Close Summary Table (Inflow, Outflow, Net Movement, GST Impact, Bills Count)
2. Bills, Receipts & Invoices Audit Breakdown
3. Chartered Accountant (CA) Tax & Compliance Check
4. Virtual CEO Priorities for Tomorrow`,
      config: {
        systemInstruction:
          'You are the joint Virtual CEO and Chartered Accountant (FCA) preparing an authoritative daily close report stored in the firm Daily Reports folder. Use exact INR numbers from the provided bills, Khata, and ledger.',
        ...fastThinkingConfig(model),
      },
    }));

    res.json({
      title: `Daily Close Report — ${String(reportDate)} (${String(firmName)})`,
      summaryMarkdown: (response.text ?? '').trim(),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 15. Proactive CA Government Rules & Regulatory Change Watch (gemini-4-hydrogen + optional Google Search Grounding)
app.post('/api/ca/regulatory-watch', async (req, res) => {
  try {
    const {
      firmName = 'Business',
      entityType = 'pvt_ltd',
      businessDomain = '',
      gstRegistered = true,
      language = 'en',
    } = req.body ?? {};
    const langDirective = LANGUAGE_DIRECTIVES[String(language)] ?? LANGUAGE_DIRECTIVES.en;

    const watchPrompt = `Act as an extraordinarily proactive Indian Chartered Accountant (FCA). Prepare an early-warning Regulatory Change Briefing for:
Firm: ${String(firmName)} | Entity Type: ${String(entityType)} | GST Registered: ${Boolean(gstRegistered)} | Industry/Domain: ${String(businessDomain || 'General Business & Services')}
${langDirective}

Check recent & upcoming rules from:
1. GST Council & CBIC notifications (GSTR-1/2B/3B, IMS, e-invoicing, HSN/rate updates)
2. Income Tax Act / CBDT circulars (TDS/TCS slabs, Advance Tax, ITR filing rule updates)
3. MCA / ROC or MSME (Section 43B(h) 45-day vendor payment rule) & RBI business compliance updates

Format as clean Markdown with:
- A quick **Priority Alert Table** (Authority | Rule Change | Impact | Action Before Deadline)
- **What Changed & Early Action Steps** tailored to this firm so the owner is informed PRIOR to enforcement.`;

    const watchSystem =
      'You are a proactive senior Indian Chartered Accountant (FCA) monitoring Indian government regulatory changes. Cite specific official circulars, sections, effective dates, and concrete compliance steps.';

    const result = await generateWithOptionalSearch(
      (model) => ({
        model,
        contents: watchPrompt,
        config: { systemInstruction: watchSystem, ...fastThinkingConfig(model), tools: [{ googleSearch: {} }] },
      }),
      (model) => ({
        model,
        contents: watchPrompt,
        config: { systemInstruction: watchSystem, ...fastThinkingConfig(model) },
      })
    );

    res.json({
      briefMarkdown: (result.response.text ?? '').trim(),
      sources: result.searchGrounded ? extractGroundingSources(result.response) : [],
      searchGrounded: result.searchGrounded,
      notice: result.notice,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 16. Virtual CEO Online Market Rate Comparison & Domain Benchmarking (gemini-4-hydrogen + optional Google Search Grounding)
app.post('/api/ceo/market-compare', async (req, res) => {
  try {
    const {
      firmName = 'Business',
      businessDomain = '',
      businessField = '',
      primaryProducts = '',
      currentPricingNotes = '',
      language = 'en',
    } = req.body ?? {};

    if (!String(businessDomain).trim() && !String(primaryProducts).trim()) {
      res.status(400).json({ error: 'Please enter your business domain or products/services to compare market rates.' });
      return;
    }

    const langDirective = LANGUAGE_DIRECTIVES[String(language)] ?? LANGUAGE_DIRECTIVES.en;
    const marketPrompt = `Act as a sharp Virtual CEO conducting online market rate & competitor pricing benchmarking for:
Firm: ${String(firmName)}
Working Domain / Industry: ${String(businessDomain)}
Specific Field / Market Segment: ${String(businessField)}
Key Products / Services: ${String(primaryProducts)}
Current Rates / Pricing Notes: ${String(currentPricingNotes || 'Not specified — suggest standard competitive Indian market bands')}
${langDirective}

Compare current Indian online market prices, competitor rates, and B2B/D2C marketplace benchmarks (e.g., IndiaMART, Amazon/Flipkart/SaaS pricing tiers, industry standards).
Provide clean Markdown with:
1. **Online Market Rate Comparison Table** (Item/Tier | User Current Rate | Market Rate Range | Position: Underpriced / Competitive / Premium)
2. **Margin & Pricing Strategy Recommendations** (where to raise prices, bundle, or optimize sourcing)
3. **3 Immediate Revenue Moves** for this week.`;

    const marketSystem =
      'You are a commercial Virtual CEO comparing the user’s business rates against Indian online market benchmarks. Be concrete with INR ranges and actionable pricing tactics.';

    const result = await generateWithOptionalSearch(
      (model) => ({
        model,
        contents: marketPrompt,
        config: { systemInstruction: marketSystem, ...fastThinkingConfig(model), tools: [{ googleSearch: {} }] },
      }),
      (model) => ({
        model,
        contents: marketPrompt,
        config: { systemInstruction: marketSystem, ...fastThinkingConfig(model) },
      })
    );

    res.json({
      analysisMarkdown: (result.response.text ?? '').trim(),
      sources: result.searchGrounded ? extractGroundingSources(result.response) : [],
      searchGrounded: result.searchGrounded,
      notice: result.notice,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 17. Reliable Turn-Based Spoken Voice Advisor (gemini-4-hydrogen + gemini-3.8-flash-lite-tts WAV)
app.post('/api/voice/converse', async (req, res) => {
  try {
    const {
      message,
      voiceName = 'Zephyr',
      language = 'en',
      history = [],
      businessContext = '',
    } = req.body ?? {};

    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Please speak or type a question for your Voice Advisor.' });
      return;
    }

    const allowedVoices = new Set(['Zephyr', 'Charon', 'Kore', 'Fenrir', 'Puck']);
    const safeVoice = allowedVoices.has(String(voiceName)) ? String(voiceName) : 'Zephyr';
    const langDirective = LANGUAGE_DIRECTIVES[String(language)] ?? LANGUAGE_DIRECTIVES.en;

    const systemInstruction = `You are the user's live spoken Virtual CEO and Chartered Accountant (FCA) inside VYAPARI.
${langDirective}
Answer clearly in 2 to 4 crisp spoken sentences (plain conversational text — NO markdown symbols, NO asterisks, NO bullet characters, NO tables) so your response sounds completely natural when read aloud. Always cite exact ₹ numbers from the business snapshot when relevant.

LIVE BUSINESS SNAPSHOT:
${String(businessContext).slice(0, 10000)}`;

    const contents = Array.isArray(history)
      ? history.slice(-6).map((h: { speaker?: string; text?: string }) => ({
          role: h.speaker === 'You' ? 'user' : 'model',
          parts: [{ text: String(h.text ?? '').slice(0, 1200) }],
        }))
      : [];
    contents.push({ role: 'user', parts: [{ text: message.trim().slice(0, 1500) }] });

    const textResp = await generateWithRetry((model) => ({
      model,
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    }));

    const replyText = (textResp.text ?? 'I reviewed your workspace, please ask again.').trim();

    let audioBase64: string | null = null;
    let ttsWarning: string | null = null;

    try {
      const ttsResp = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: replyText.slice(0, 1500),
                speechMetadata: {
                  style: 'Calm, warm, executive advisor speaking clearly',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice },
            },
          },
        },
      });

      audioBase64 =
        ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? null;
    } catch (ttsErr) {
      const formattedTts = formatGeminiError(ttsErr);
      ttsWarning = formattedTts.message;
    }

    res.json({
      replyText,
      audioBase64,
      audioMimeType: audioBase64 ? 'audio/wav' : null,
      ttsWarning,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Create HTTP server and cleanly route WebSocket bridges (/live and /live-transcribe)
const server = http.createServer(app);
const wssLive = new WebSocketServer({ noServer: true });
const wssTranscribe = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const pathname = (request.url ?? '').split('?')[0];
  if (pathname === '/live') {
    wssLive.handleUpgrade(request, socket, head, (ws) => {
      wssLive.emit('connection', ws, request);
    });
  } else if (pathname === '/live-transcribe') {
    wssTranscribe.handleUpgrade(request, socket, head, (ws) => {
      wssTranscribe.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

// Bridge A: Gemini Live Voice Advisor (gemini-4-live)
wssLive.on('connection', (clientWs: WebSocket) => {
  let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let connecting = false;

  const closeSession = () => {
    try {
      liveSession?.close();
    } catch {
      // ignore close errors
    }
    liveSession = null;
  };

  clientWs.on('message', async (raw) => {
    try {
      const payload = JSON.parse(raw.toString());

      if (payload.type === 'init') {
        if (liveSession || connecting) return;
        connecting = true;
        const voiceName = typeof payload.voiceName === 'string' ? payload.voiceName : 'Zephyr';
        const language = typeof payload.language === 'string' ? payload.language : 'en';
        const langDirective = LANGUAGE_DIRECTIVES[language] ?? LANGUAGE_DIRECTIVES.en;
        const contextSummary =
          typeof payload.contextSummary === 'string' ? payload.contextSummary.slice(0, 12000) : '';

        const systemInstruction = `You are the user's live spoken Virtual CEO, Chartered Accountant, and Personal Assistant inside VYAPARI.
${langDirective}
Speak concisely, calmly, and decisively like a seasoned partner on an executive call. Cite exact numbers from the live workspace context below whenever relevant.

LIVE WORKSPACE SNAPSHOT:
${contextSummary}`;

        try {
          const connectedSession = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              systemInstruction,
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (clientWs.readyState !== WebSocket.OPEN) return;
                const sc = message.serverContent;
                if (sc?.inputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({ type: 'inputTranscript', text: sc.inputTranscription.text })
                  );
                }
                if (sc?.outputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({ type: 'outputTranscript', text: sc.outputTranscription.text })
                  );
                }
                for (const part of sc?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    clientWs.send(JSON.stringify({ type: 'audio', audio: part.inlineData.data }));
                  }
                }
                if (sc?.interrupted) {
                  clientWs.send(JSON.stringify({ type: 'interrupted' }));
                }
              },
              onerror: (e: { message?: string }) => {
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(
                    JSON.stringify({ type: 'error', message: e?.message || 'Live audio stream error.' })
                  );
                }
              },
              onclose: (e?: { reason?: string }) => {
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'closed',
                      reason: e?.reason || '',
                    })
                  );
                }
              },
            },
          });
          liveSession = connectedSession;
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'ready' }));
          }
        } catch (err) {
          const formatted = formatGeminiError(err);
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'error', message: formatted.message }));
          }
        } finally {
          connecting = false;
        }
        return;
      }

      if (payload.type === 'audio' && typeof payload.audio === 'string' && liveSession) {
        try {
          liveSession.sendRealtimeInput({
            audio: { data: payload.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch {
          // ignore transient send errors on closing session
        }
        return;
      }

      if (payload.type === 'text' && typeof payload.text === 'string' && liveSession) {
        try {
          liveSession.sendRealtimeInput({
            text: payload.text.slice(0, 1500),
          });
        } catch {
          // ignore
        }
        return;
      }

      if (payload.type === 'context_update' && typeof payload.contextSummary === 'string' && liveSession) {
        liveSession.sendContextUpdate({
          systemInstruction: `Updated live workspace context:\n${payload.contextSummary.slice(0, 10000)}`,
        });
      }
    } catch {
      // Ignore malformed client frames
    }
  });

  clientWs.on('close', closeSession);
  clientWs.on('error', closeSession);
});

// Bridge B: Always-On Live Speech-to-Text Transcription (gemini-3.5-transcribe-live)
wssTranscribe.on('connection', (clientWs: WebSocket) => {
  let transcribeSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let connecting = false;

  const closeSession = () => {
    try {
      transcribeSession?.close();
    } catch {
      // ignore close errors
    }
    transcribeSession = null;
  };

  clientWs.on('message', async (raw) => {
    try {
      const payload = JSON.parse(raw.toString());

      if (payload.type === 'init') {
        if (transcribeSession || connecting) return;
        connecting = true;
        const languageCodes =
          Array.isArray(payload.languageCodes) && payload.languageCodes.length > 0
            ? payload.languageCodes.slice(0, 3).map((c: unknown) => String(c))
            : [];

        try {
          const connectedTranscribe = await liveAi.live.connect({
            model: 'gemini-3.5-transcribe-live',
            config: {
              responseModalities: [Modality.TEXT],
              inputAudioTranscription: {
                languageCodes,
              },
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (clientWs.readyState !== WebSocket.OPEN) return;
                const sc = message.serverContent as {
                  interimInputTranscription?: { text?: string };
                  inputTranscription?: { text?: string };
                } | undefined;
                if (sc?.interimInputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'interimTranscript',
                      text: sc.interimInputTranscription.text,
                    })
                  );
                }
                if (sc?.inputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'transcript',
                      text: sc.inputTranscription.text,
                    })
                  );
                }
              },
              onerror: (e: { message?: string }) => {
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'error',
                      message: e?.message || 'Live transcription connection error.',
                    })
                  );
                }
              },
              onclose: () => {
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(JSON.stringify({ type: 'closed' }));
                }
              },
            },
          });
          transcribeSession = connectedTranscribe;
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'ready' }));
          }
        } catch (err) {
          const formatted = formatGeminiError(err);
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'error', message: formatted.message }));
          }
        } finally {
          connecting = false;
        }
        return;
      }

      if (payload.type === 'audio' && typeof payload.audio === 'string' && transcribeSession) {
        transcribeSession.sendRealtimeInput({
          audio: { data: payload.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      }
    } catch {
      // Ignore malformed client frames
    }
  });

  clientWs.on('close', closeSession);
  clientWs.on('error', closeSession);
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VYAPARI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
