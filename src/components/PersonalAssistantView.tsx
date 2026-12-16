import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  ListChecks,
  ListTodo,
  Loader2,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Send,
  Square,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { GoogleTasksSyncPanel } from './GoogleTasksSyncPanel';
import type {
  AssistantChatMessage,
  AssistantTodo,
  GroundingSource,
  KhataAccountType,
  KhataDirection,
  KhataEntry,
  KhataParty,
  TodoPriority,
} from '../types';
import { formatINR } from '../utils/financeEngine';
import {
  classifyTodoReminder,
  computeKhataBookSummary,
  computeSnoozedIso,
  findPartyByName,
  getActiveDueReminders,
  validateKhataEntryInput,
  validateKhataPartyInput,
  validateTodoInput,
} from '../utils/assistantEngine';
import { getDictionary, getLanguageOption, type AppLanguage } from '../utils/i18n';

interface AssistantActionPayload {
  type: 'add_todo' | 'complete_todo' | 'add_khata_entry' | 'add_khata_party';
  title?: string;
  notes?: string;
  dueAt?: string;
  priority?: string;
  todoId?: number;
  partyName?: string;
  accountType?: string;
  direction?: string;
  amount?: number;
  description?: string;
  entryDate?: string;
  openingBalance?: number;
}

interface Props {
  language: AppLanguage;
  todos: AssistantTodo[];
  parties: KhataParty[];
  entries: KhataEntry[];
  messages: AssistantChatMessage[];
  businessContext: string;
  onAddTodo: (input: Omit<AssistantTodo, 'id' | 'status' | 'reminded'>) => Promise<AssistantTodo>;
  onToggleTodo: (todo: AssistantTodo) => Promise<void>;
  onSnoozeTodo: (todo: AssistantTodo, nextDueAt: string) => Promise<void>;
  onDeleteTodo: (todoId: number) => Promise<void>;
  onAddParty: (input: Omit<KhataParty, 'id'>) => Promise<KhataParty>;
  onDeleteParty: (partyId: number) => Promise<void>;
  onAddEntry: (input: Omit<KhataEntry, 'id'>) => Promise<KhataEntry>;
  onDeleteEntry: (entryId: number) => Promise<void>;
  onAppendMessage: (msg: Omit<AssistantChatMessage, 'id' | 'timestamp'>) => Promise<void>;
  workspaceToken: string | null;
  userEmail: string | null;
  onSignIn: () => Promise<void>;
  isLoggingIn: boolean;
}

function downsampleBuffer(
  buffer: Float32Array,
  sampleRate: number,
  outSampleRate = 16000
): Float32Array {
  if (outSampleRate === sampleRate || sampleRate < outSampleRate) {
    return buffer;
  }
  const sampleRateRatio = sampleRate / outSampleRate;
  const newLength = Math.round(buffer.length / sampleRateRatio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function floatTo16BitPcmBase64(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function defaultDueAtIso(): string {
  const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const PersonalAssistantView: React.FC<Props> = ({
  language,
  todos,
  parties,
  entries,
  messages,
  businessContext,
  onAddTodo,
  onToggleTodo,
  onSnoozeTodo,
  onDeleteTodo,
  onAddParty,
  onDeleteParty,
  onAddEntry,
  onDeleteEntry,
  onAppendMessage,
  workspaceToken,
  userEmail,
  onSignIn,
  isLoggingIn,
}) => {
  const dict = getDictionary(language);
  const langOpt = getLanguageOption(language);
  const t = dict.assistant;

  const [rightTab, setRightTab] = useState<'todos' | 'khata' | 'google_tasks'>('khata');
  const [selectedPartyId, setSelectedPartyId] = useState<number>(parties[0]?.id ?? 0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Command chat & live voice state
  const [commandInput, setCommandInput] = useState('');
  const [useGoogleSearch, setUseGoogleSearch] = useState(false);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Always-On Live Transcription (gemini-3.5-transcribe-live) & Quick Clip Recorder
  const [isListening, setIsListening] = useState(false);
  const [isRecordingClip, setIsRecordingClip] = useState(false);
  const [autoExecuteVoice, setAutoExecuteVoice] = useState(true);
  const [interimText, setInterimText] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [transcribingFile, setTranscribingFile] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const clipStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const listeningRef = useRef(false);
  const autoExecuteRef = useRef(true);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transcriptBufferRef = useRef('');
  const executeCommandRef = useRef<(text: string, fromVoice?: boolean) => Promise<void>>(async () => {});
  const lastCommandRef = useRef<{ text: string; fromVoice: boolean } | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const didMountChatRef = useRef(false);

  // Manual To-Do Form state
  const [todoTitle, setTodoTitle] = useState('');
  const [todoNotes, setTodoNotes] = useState('');
  const [todoDueAt, setTodoDueAt] = useState(defaultDueAtIso);
  const [todoPriority, setTodoPriority] = useState<TodoPriority>('high');
  const [todoFormError, setTodoFormError] = useState<string | null>(null);

  // Manual Khata Party Form state
  const [showAddParty, setShowAddParty] = useState(false);
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [partyType, setPartyType] = useState<KhataAccountType>('customer');
  const [partyOpening, setPartyOpening] = useState('0');
  const [partyFormError, setPartyFormError] = useState<string | null>(null);

  // Manual Khata Entry Form state
  const [entryDirection, setEntryDirection] = useState<KhataDirection>('gave');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryDesc, setEntryDesc] = useState('');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [entryFormError, setEntryFormError] = useState<string | null>(null);

  useEffect(() => {
    autoExecuteRef.current = autoExecuteVoice;
  }, [autoExecuteVoice]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (parties.length > 0 && !parties.some((p) => p.id === selectedPartyId)) {
      setSelectedPartyId(parties[0].id);
    }
  }, [parties, selectedPartyId]);

  const khataSummary = useMemo(
    () => computeKhataBookSummary(parties, entries),
    [parties, entries]
  );

  const dueReminders = useMemo(
    () => getActiveDueReminders(todos, nowMs),
    [todos, nowMs]
  );

  const pendingTodos = useMemo(() => todos.filter((item) => item.status === 'pending'), [todos]);
  const completedTodos = useMemo(() => todos.filter((item) => item.status === 'done'), [todos]);

  const selectedPartySummary = useMemo(
    () => khataSummary.partySummaries.find((s) => s.party.id === selectedPartyId) ?? khataSummary.partySummaries[0] ?? null,
    [khataSummary, selectedPartyId]
  );

  const selectedPartyEntries = useMemo(
    () =>
      selectedPartySummary
        ? entries.filter((e) => e.partyId === selectedPartySummary.party.id)
        : [],
    [entries, selectedPartySummary]
  );

  useEffect(() => {
    if (!didMountChatRef.current) {
      didMountChatRef.current = true;
      return;
    }
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages.length, sending]);

  const stopLiveListener = () => {
    listeningRef.current = false;
    setIsListening(false);
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    try {
      processorRef.current?.disconnect();
      gainRef.current?.disconnect();
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
      wsRef.current?.close();
    } catch {
      // ignore teardown errors
    }
    processorRef.current = null;
    gainRef.current = null;
    streamRef.current = null;
    audioCtxRef.current = null;
    wsRef.current = null;
  };

  const stopClipRecorder = () => {
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      clipStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    } catch {
      // ignore
    }
    setIsRecordingClip(false);
  };

  useEffect(() => {
    return () => {
      stopLiveListener();
      stopClipRecorder();
    };
  }, []);

  const executeAssistantCommand = async (rawText: string, fromVoice = false, skipUserAppend = false) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    lastCommandRef.current = { text: trimmed, fromVoice };
    setSending(true);
    setChatError(null);
    if (!fromVoice) setCommandInput('');

    try {
      if (!skipUserAppend) {
        await onAppendMessage({
          role: 'user',
          content: trimmed,
          language,
        });
      }

      const response = await fetch('/api/assistant/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          language,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
          todos,
          parties: khataSummary.partySummaries.map((s) => ({
            id: s.party.id,
            name: s.party.name,
            accountType: s.party.accountType,
            netBalance: s.netBalance,
          })),
          khataSummary: {
            totalReceivable: khataSummary.totalReceivable,
            totalPayable: khataSummary.totalPayable,
            netPartyPosition: khataSummary.netPartyPosition,
            cashAndBankBalance: khataSummary.cashAndBankBalance,
          },
          businessContext,
          useGoogleSearch,
          currentDateTime: new Date().toISOString(),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Personal Assistant request failed.');
      }

      const actions: AssistantActionPayload[] = Array.isArray(data.actions) ? data.actions : [];
      const appliedLabels: string[] = [];
      let currentParties = [...parties];

      for (const act of actions) {
        if (act.type === 'add_todo' && act.title) {
          const dueAt = act.dueAt && !Number.isNaN(Date.parse(act.dueAt)) ? act.dueAt : defaultDueAtIso();
          const prio: TodoPriority =
            act.priority === 'high' || act.priority === 'low' ? act.priority : 'medium';
          await onAddTodo({
            title: act.title,
            notes: act.notes ?? '',
            dueAt,
            priority: prio,
            source: fromVoice ? 'voice' : 'manual',
          });
          appliedLabels.push(`Added To-Do: ${act.title}`);
        } else if (act.type === 'complete_todo' && act.todoId) {
          const target = todos.find((td) => td.id === Number(act.todoId));
          if (target && target.status !== 'done') {
            await onToggleTodo(target);
            appliedLabels.push(`Completed: ${target.title}`);
          }
        } else if (act.type === 'add_khata_party' && act.partyName) {
          const existing = findPartyByName(currentParties, act.partyName);
          if (!existing) {
            const validType: KhataAccountType =
              act.accountType === 'supplier' ||
              act.accountType === 'bank_cash' ||
              act.accountType === 'staff'
                ? act.accountType
                : 'customer';
            const createdParty = await onAddParty({
              name: act.partyName,
              phone: '',
              accountType: validType,
              openingBalance: Number(act.openingBalance) || 0,
              notes: act.notes ?? '',
            });
            currentParties = [createdParty, ...currentParties];
            setSelectedPartyId(createdParty.id);
            appliedLabels.push(`Created Khata: ${createdParty.name}`);
          }
        } else if (act.type === 'add_khata_entry' && act.partyName && Number(act.amount) > 0) {
          let targetParty = findPartyByName(currentParties, act.partyName);
          if (!targetParty) {
            const validType: KhataAccountType =
              act.accountType === 'supplier' ||
              act.accountType === 'bank_cash' ||
              act.accountType === 'staff'
                ? act.accountType
                : 'customer';
            targetParty = await onAddParty({
              name: act.partyName,
              phone: '',
              accountType: validType,
              openingBalance: 0,
              notes: 'Created via Personal Assistant command',
            });
            currentParties = [targetParty, ...currentParties];
          }
          const dir: KhataDirection = act.direction === 'got' ? 'got' : 'gave';
          await onAddEntry({
            partyId: targetParty.id,
            direction: dir,
            amount: Number(act.amount),
            description: act.description || (dir === 'gave' ? 'Voice Khata Udhar' : 'Voice Khata Receipt'),
            entryDate: act.entryDate || new Date().toISOString().slice(0, 10),
            source: fromVoice ? 'voice' : 'manual',
          });
          setSelectedPartyId(targetParty.id);
          appliedLabels.push(
            `${dir === 'gave' ? 'You Gave' : 'You Got'} ${formatINR(Number(act.amount))} · ${targetParty.name}`
          );
        }
      }

      const sources: GroundingSource[] = Array.isArray(data.sources) ? data.sources : [];
      await onAppendMessage({
        role: 'assistant',
        content: String(data.reply ?? 'Command processed.'),
        language,
        actionsApplied: appliedLabels.length > 0 ? appliedLabels : undefined,
        sources: sources.length > 0 ? sources : undefined,
        notice: typeof data.notice === 'string' && data.notice.trim() ? data.notice.trim() : undefined,
      });
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to process command.');
    } finally {
      setSending(false);
    }
  };

  executeCommandRef.current = (txt, fromVoice) => executeAssistantCommand(txt, fromVoice, false);

  const startLiveListener = async () => {
    setVoiceError(null);
    setInterimText('');
    if (isRecordingClip) stopClipRecorder();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/live-transcribe`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'init',
            languageCodes: [langOpt.bcp47],
          })
        );
      };

      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            listeningRef.current = true;
            setIsListening(true);

            const ctx = new AudioContext();
            audioCtxRef.current = ctx;
            if (ctx.state === 'suspended') {
              await ctx.resume();
            }
            const source = ctx.createMediaStreamSource(stream);
            const processor = ctx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;
            const zeroGain = ctx.createGain();
            zeroGain.gain.value = 0;
            gainRef.current = zeroGain;

            processor.onaudioprocess = (ev) => {
              if (!listeningRef.current || ws.readyState !== WebSocket.OPEN) return;
              const raw = ev.inputBuffer.getChannelData(0);
              const downsampled = downsampleBuffer(raw, ctx.sampleRate, 16000);
              const pcm = floatTo16BitPcmBase64(downsampled);
              ws.send(JSON.stringify({ type: 'audio', audio: pcm }));
            };

            source.connect(processor);
            processor.connect(zeroGain);
            zeroGain.connect(ctx.destination);
          } else if (msg.type === 'interimTranscript' && msg.text) {
            setInterimText(String(msg.text));
          } else if (msg.type === 'transcript' && msg.text) {
            const chunk = String(msg.text).trim();
            if (!chunk) return;
            setInterimText('');
            const combined = `${transcriptBufferRef.current} ${chunk}`.trim();
            transcriptBufferRef.current = combined;
            setFinalTranscript(combined);

            if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
            if (autoExecuteRef.current) {
              silenceTimerRef.current = setTimeout(() => {
                const toRun = transcriptBufferRef.current.trim();
                if (toRun) {
                  transcriptBufferRef.current = '';
                  setFinalTranscript('');
                  void executeCommandRef.current(toRun, true);
                }
              }, 2200);
            }
          } else if (msg.type === 'error') {
            setVoiceError(msg.message || 'Live transcription error.');
            stopLiveListener();
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        setVoiceError('Live streaming mic unavailable — try "Tap to Record" for instant transcription.');
        stopLiveListener();
      };

      ws.onclose = () => {
        if (listeningRef.current) {
          stopLiveListener();
        }
      };
    } catch (err) {
      setVoiceError(
        err instanceof Error
          ? err.message
          : 'Microphone access was denied. Enable microphone permission to use Always-On Listening.'
      );
      stopLiveListener();
    }
  };

  const handleToggleQuickVoiceClip = async () => {
    setVoiceError(null);
    if (isListening) stopLiveListener();

    if (isRecordingClip && recorderRef.current) {
      try {
        recorderRef.current.stop();
      } catch {
        setIsRecordingClip(false);
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      clipStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recordedChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        setIsRecordingClip(false);
        stream.getTracks().forEach((tr) => tr.stop());
        clipStreamRef.current = null;
        const blob = new Blob(recordedChunksRef.current, { type: mimeType || 'audio/webm' });
        if (blob.size < 250) {
          setVoiceError('Recording too short — speak for at least 1 second and tap Stop.');
          return;
        }
        setTranscribingFile(true);
        try {
          const formData = new FormData();
          formData.append('audio', blob, mimeType.includes('mp4') ? 'voice-command.mp4' : 'voice-command.webm');
          formData.append('language', language);
          const res = await fetch('/api/audio/transcribe', {
            method: 'POST',
            body: formData,
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Voice transcription failed.');
          const transcript = String(data.transcript ?? '').trim();
          if (!transcript) {
            setVoiceError('Could not catch speech in clip. Try speaking closer to mic or type below.');
            return;
          }
          setFinalTranscript(transcript);
          transcriptBufferRef.current = transcript;
          setCommandInput(transcript);
          if (autoExecuteRef.current) {
            setFinalTranscript('');
            transcriptBufferRef.current = '';
            void executeCommandRef.current(transcript, true);
          }
        } catch (err) {
          setVoiceError(err instanceof Error ? err.message : 'Unable to process recorded voice clip.');
        } finally {
          setTranscribingFile(false);
        }
      };

      recorder.start(250);
      setIsRecordingClip(true);
    } catch (err) {
      setVoiceError(
        err instanceof Error ? err.message : 'Microphone access denied. Check browser mic permissions.'
      );
      setIsRecordingClip(false);
    }
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setTranscribingFile(true);
    setVoiceError(null);
    try {
      const formData = new FormData();
      formData.append('audio', file);
      formData.append('language', language);

      const res = await fetch('/api/audio/transcribe', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Audio transcription failed.');
      }
      const transcript = String(data.transcript ?? '').trim();
      if (transcript) {
        setFinalTranscript(transcript);
        transcriptBufferRef.current = transcript;
        setCommandInput(transcript);
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Unable to transcribe audio clip.');
    } finally {
      setTranscribingFile(false);
    }
  };

  const handleManualAddTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateTodoInput({ title: todoTitle, dueAt: todoDueAt });
    if (err) {
      setTodoFormError(err);
      return;
    }
    setTodoFormError(null);
    await onAddTodo({
      title: todoTitle.trim(),
      notes: todoNotes.trim(),
      dueAt: todoDueAt,
      priority: todoPriority,
      source: 'manual',
    });
    setTodoTitle('');
    setTodoNotes('');
    setTodoDueAt(defaultDueAtIso());
  };

  const handleManualAddParty = async (e: React.FormEvent) => {
    e.preventDefault();
    const opening = Number(partyOpening) || 0;
    const err = validateKhataPartyInput({ name: partyName, openingBalance: opening });
    if (err) {
      setPartyFormError(err);
      return;
    }
    setPartyFormError(null);
    const created = await onAddParty({
      name: partyName.trim(),
      phone: partyPhone.trim(),
      accountType: partyType,
      openingBalance: opening,
      notes: '',
    });
    setSelectedPartyId(created.id);
    setPartyName('');
    setPartyPhone('');
    setPartyOpening('0');
    setShowAddParty(false);
  };

  const handleManualAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(entryAmount);
    const partyId = selectedPartySummary?.party.id ?? 0;
    const err = validateKhataEntryInput({ partyId, amount: amt, description: entryDesc });
    if (err) {
      setEntryFormError(err);
      return;
    }
    setEntryFormError(null);
    await onAddEntry({
      partyId,
      direction: entryDirection,
      amount: amt,
      description: entryDesc.trim(),
      entryDate,
      source: 'manual',
    });
    setEntryAmount('');
    setEntryDesc('');
  };

  const sampleCommands =
    language === 'hi'
      ? [
          'शर्मा ट्रेडर्स को 15000 उधार दिए आज',
          'कल सुबह 10 बजे GST फाइल करने का रिमाइंडर लगाओ',
          'शर्मा ट्रेडर्स का कुल बैलेंस कितना बाकी है?',
        ]
      : language === 'hinglish'
      ? [
          'Sharma Traders ko 15000 udhar diye',
          'Kal subah 10 baje CA ko call ka reminder lagao',
          'Mera total lena aur dena balance batao',
        ]
      : [
          'Remind me to verify Q3 Advance Tax challan today at 5 PM',
          'Record ₹12,500 You Got from Sharma Traders via UPI',
          'What is my total receivable, payable, and pending work today?',
        ];

  return (
    <div className="space-y-6">
      {/* Active Proactive Work Reminders Strip */}
      <section
        aria-label={t.dueRemindersTitle}
        className={`rounded-lg border px-4 py-3.5 ${
          dueReminders.length > 0
            ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/80'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Bell className={`w-4 h-4 ${dueReminders.length > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`} />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.dueRemindersTitle}</h2>
            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
              ({dueReminders.length} due)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setRightTab('todos')}
            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
          >
            {t.todosTab} →
          </button>
        </div>

        {dueReminders.length === 0 ? (
          <p className="text-xs text-slate-600 dark:text-slate-400">{t.noDueReminders}</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {dueReminders.slice(0, 4).map((rem) => {
              const urgency = classifyTodoReminder(rem, nowMs);
              return (
                <div
                  key={rem.id}
                  className="bg-white dark:bg-slate-900 border border-amber-200/90 dark:border-amber-800/70 rounded-md px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{rem.title}</div>
                    <div className="text-[11px] font-mono-num text-amber-800 dark:text-amber-300 mt-0.5 flex items-center gap-1.5">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>{rem.dueAt.replace('T', ' ')}</span>
                      <span>· {urgency === 'overdue' ? 'Overdue' : 'Due Soon'}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onSnoozeTodo(rem, computeSnoozedIso(rem.dueAt, 30, nowMs))}
                      className="px-2 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      {t.snooze30m}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleTodo(rem)}
                      className="px-2 py-1 text-[11px] font-medium bg-slate-900 dark:bg-teal-600 text-white rounded hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
                    >
                      {t.markDone}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* KPI Strip: Khata Receivable / Payable / Cash-Bank / Pending Work */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.khataSummaryReceivable}</div>
          <div className="text-2xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400 mt-1.5">
            {formatINR(khataSummary.totalReceivable)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.youWillGet}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.khataSummaryPayable}</div>
          <div className="text-2xl font-bold font-mono-num text-rose-700 dark:text-rose-400 mt-1.5">
            {formatINR(khataSummary.totalPayable)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.youWillGive}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.khataSummaryAccounts}</div>
          <div className="text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1.5">
            {formatINR(khataSummary.cashAndBankBalance)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t.khataSummaryNet}:{' '}
            <span className="font-mono-num font-medium text-slate-700 dark:text-slate-200">
              {khataSummary.netPartyPosition >= 0 ? '+' : ''}
              {formatINR(khataSummary.netPartyPosition)}
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.pendingTasks}</div>
          <div className="text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1.5">
            {pendingTodos.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {dueReminders.length} due · {completedTodos.length} {t.completedTasks.toLowerCase()}
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Always-On Voice Listener + Command Assistant Chat */}
        <section
          aria-label="Personal Assistant Voice and Command Console"
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col min-w-0 overflow-hidden"
        >
          {/* Voice Listener Control Header */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.heading}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.subheading}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => (isListening ? stopLiveListener() : void startLiveListener())}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  isListening
                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                    : 'bg-slate-900 dark:bg-teal-600 text-white hover:bg-slate-800 dark:hover:bg-teal-500'
                }`}
              >
                {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {isListening ? t.stopListening : t.startListening}
              </button>

              <button
                type="button"
                onClick={() => void handleToggleQuickVoiceClip()}
                disabled={transcribingFile}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap disabled:opacity-50 ${
                  isRecordingClip
                    ? 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {isRecordingClip ? <Square className="w-3 h-3 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
                {isRecordingClip ? 'Stop & Transcribe' : 'Tap to Record'}
              </button>

              <button
                type="button"
                onClick={() => audioFileInputRef.current?.click()}
                disabled={transcribingFile}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {transcribingFile ? t.transcribing : t.uploadAudio}
              </button>
              <input
                ref={audioFileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => void handleAudioFileUpload(e)}
                aria-label={t.uploadAudio}
              />

              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 ml-auto cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoExecuteVoice}
                  onChange={(e) => setAutoExecuteVoice(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 accent-teal-600"
                />
                <span>Auto-run voice</span>
              </label>
            </div>

            {/* Live Transcript Strip */}
            {(isListening || isRecordingClip || interimText || finalTranscript) && (
              <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-md p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 uppercase tracking-wide">
                    {isRecordingClip
                      ? `Recording voice clip (${langOpt.nativeLabel})`
                      : isListening
                      ? `${t.alwaysListeningOn} (${langOpt.nativeLabel})`
                      : `${t.liveTranscriptLabel} (${langOpt.nativeLabel})`}
                  </span>
                  {finalTranscript && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const txt = finalTranscript;
                          setFinalTranscript('');
                          transcriptBufferRef.current = '';
                          void executeAssistantCommand(txt, true);
                        }}
                        className="text-[11px] font-semibold text-slate-900 dark:text-teal-300 hover:underline"
                      >
                        {t.runTranscriptBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFinalTranscript('');
                          setInterimText('');
                          transcriptBufferRef.current = '';
                        }}
                        className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        {t.clearTranscriptBtn}
                      </button>
                    </div>
                  )}
                </div>
                <p className="text-xs text-slate-800 dark:text-slate-100 break-words min-h-[20px]">
                  {finalTranscript}
                  {interimText && <span className="text-slate-400 italic"> {interimText}</span>}
                  {!finalTranscript && !interimText && (
                    <span className="text-slate-400">
                      {isRecordingClip ? 'Speak your command now, then tap Stop & Transcribe...' : t.listeningHint}
                    </span>
                  )}
                </p>
              </div>
            )}

            {voiceError && (
              <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-md px-3 py-2">
                {voiceError}
              </div>
            )}
          </div>

          {/* Conversation History Thread */}
          <div ref={chatContainerRef} className="p-4 space-y-3 max-h-[390px] overflow-y-auto bg-[#FAFAF9] dark:bg-slate-950/70">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-md p-3 text-xs border ${
                  msg.role === 'user'
                    ? 'bg-slate-900 dark:bg-teal-700 text-white border-slate-900 dark:border-teal-600 ml-6'
                    : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-800 mr-2'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1 opacity-75 text-[11px]">
                  <span className="font-medium">
                    {msg.role === 'user' ? 'You' : 'VYAPARI AI Helper'}
                  </span>
                  <span>{msg.timestamp}</span>
                </div>
                <div className={msg.role === 'user' ? 'whitespace-pre-wrap break-words' : 'executive-prose break-words'}>
                  {msg.role === 'user' ? msg.content : <ReactMarkdown>{msg.content}</ReactMarkdown>}
                </div>

                {msg.notice && (
                  <div className="mt-2 px-2.5 py-1.5 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/80 text-[11px] text-amber-800 dark:text-amber-300">
                    {msg.notice}
                  </div>
                )}

                {msg.actionsApplied && msg.actionsApplied.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
                    {msg.actionsApplied.map((act, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-teal-50 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 rounded"
                      >
                        <Check className="w-3 h-3" />
                        {act}
                      </span>
                    ))}
                  </div>
                )}

                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {t.sourcesLabel}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.sources.map((src, idx) => (
                        <a
                          key={idx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-teal-700 dark:text-teal-300 hover:underline bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 max-w-full truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{src.title}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div
                role="status"
                aria-live="polite"
                className="bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800/80 rounded-md p-3 mr-2 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200"
              >
                <Loader2 className="w-4 h-4 animate-spin text-teal-600 dark:text-teal-400 shrink-0" />
                <span>Thinking &amp; running your command...</span>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Quick Command Suggestions + Input Bar */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 bg-white dark:bg-slate-900">
            <div className="flex flex-wrap gap-1.5">
              {sampleCommands.map((sample, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => void executeAssistantCommand(sample, false)}
                  disabled={sending}
                  className="text-left text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1 transition-colors max-w-full truncate disabled:opacity-50"
                >
                  {sample}
                </button>
              ))}
            </div>

            {chatError && (
              <div className="flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded px-3 py-2">
                <span className="min-w-0">{chatError}</span>
                {lastCommandRef.current && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      const prev = lastCommandRef.current;
                      if (prev) void executeAssistantCommand(prev.text, prev.fromVoice, true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-rose-700 text-white rounded hover:bg-rose-800 shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Retry
                  </button>
                )}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeAssistantCommand(commandInput, false);
              }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setUseGoogleSearch((v) => !v)}
                  aria-pressed={useGoogleSearch}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded border transition-colors ${
                    useGoogleSearch
                      ? 'bg-teal-50 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300 border-teal-300 dark:border-teal-700'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  <Globe className="w-3 h-3" />
                  {useGoogleSearch ? t.webSearchActive : t.webSearchToggle}
                </button>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">{langOpt.nativeLabel}</span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <label htmlFor="assistant-command-input" className="sr-only">
                  {t.commandPlaceholder}
                </label>
                <input
                  id="assistant-command-input"
                  type="text"
                  value={commandInput}
                  onChange={(e) => setCommandInput(e.target.value)}
                  placeholder={t.commandPlaceholder}
                  className="flex-1 min-w-0 px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button
                  type="submit"
                  disabled={sending || !commandInput.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  {sending ? 'Thinking...' : t.sendCommand}
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Right: Accounts / Khata Book & To-Do Manager */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg min-w-0 overflow-hidden">
          {/* Sub-navigation tabs */}
          <div className="border-b border-slate-200 dark:border-slate-800 px-4 pt-3 flex items-center gap-4 overflow-x-auto">
            <button
              type="button"
              onClick={() => setRightTab('khata')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                rightTab === 'khata'
                  ? 'border-slate-900 dark:border-teal-400 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              {t.khataTab}
            </button>
            <button
              type="button"
              onClick={() => setRightTab('todos')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                rightTab === 'todos'
                  ? 'border-slate-900 dark:border-teal-400 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <ListTodo className="w-4 h-4" />
              {t.todosTab}
              <span className="text-xs font-mono-num text-slate-400 dark:text-slate-500">({pendingTodos.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('google_tasks')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                rightTab === 'google_tasks'
                  ? 'border-slate-900 dark:border-teal-400 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <ListChecks className="w-4 h-4" />
              Google Tasks
              {workspaceToken && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              )}
            </button>
          </div>

          {rightTab === 'google_tasks' ? (
            <GoogleTasksSyncPanel
              workspaceToken={workspaceToken}
              userEmail={userEmail}
              onSignIn={onSignIn}
              isLoggingIn={isLoggingIn}
              localPendingTodos={pendingTodos}
              onImportToAssistant={onAddTodo}
            />
          ) : rightTab === 'khata' ? (
            <div className="p-4 space-y-5">
              {/* Party / Account Directory Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                  Parties &amp; Accounts ({parties.length})
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddParty((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.addParty}
                </button>
              </div>

              {showAddParty && (
                <form
                  onSubmit={(e) => void handleManualAddParty(e)}
                  className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3.5 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="khata-party-name" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Account / Party Name
                      </label>
                      <input
                        id="khata-party-name"
                        type="text"
                        value={partyName}
                        onChange={(e) => setPartyName(e.target.value)}
                        placeholder={t.partyNamePlaceholder}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label htmlFor="khata-party-type" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Account Type
                      </label>
                      <select
                        id="khata-party-type"
                        value={partyType}
                        onChange={(e) => setPartyType(e.target.value as KhataAccountType)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        <option value="customer">Customer Khata</option>
                        <option value="supplier">Supplier Khata</option>
                        <option value="bank_cash">Bank / Cash Account</option>
                        <option value="staff">Staff Advance</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="khata-party-phone" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Phone (Optional)
                      </label>
                      <input
                        id="khata-party-phone"
                        type="text"
                        value={partyPhone}
                        onChange={(e) => setPartyPhone(e.target.value)}
                        placeholder="+91 98..."
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label htmlFor="khata-party-opening" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Opening Balance (₹)
                      </label>
                      <input
                        id="khata-party-opening"
                        type="number"
                        value={partyOpening}
                        onChange={(e) => setPartyOpening(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  {partyFormError && <p className="text-xs text-rose-700 dark:text-rose-400">{partyFormError}</p>}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddParty(false)}
                      className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded hover:bg-slate-800 dark:hover:bg-teal-500"
                    >
                      Save Khata
                    </button>
                  </div>
                </form>
              )}

              {/* Party Balance Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {khataSummary.partySummaries.map((ps) => {
                  const active = selectedPartySummary?.party.id === ps.party.id;
                  const isBank = ps.party.accountType === 'bank_cash';
                  return (
                    <button
                      key={ps.party.id}
                      type="button"
                      onClick={() => setSelectedPartyId(ps.party.id)}
                      className={`text-left p-3 rounded-md border transition-colors ${
                        active
                          ? 'border-slate-900 dark:border-teal-500 bg-slate-50/90 dark:bg-slate-800'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5">
                            {isBank && <Wallet className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />}
                            <span className="truncate">{ps.party.name}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize mt-0.5">
                            {ps.party.accountType.replace('_', ' / ')} · {ps.entryCount} entries
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`text-sm font-bold font-mono-num ${
                              isBank
                                ? 'text-slate-900 dark:text-slate-100'
                                : ps.netBalance > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : ps.netBalance < 0
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {formatINR(Math.abs(ps.netBalance))}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {isBank
                              ? 'Balance'
                              : ps.netBalance > 0
                              ? t.youWillGet
                              : ps.netBalance < 0
                              ? t.youWillGive
                              : t.settled}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Party Ledger + Record Entry Form */}
              {selectedPartySummary && (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {selectedPartySummary.party.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Opening: <span className="font-mono-num">{formatINR(selectedPartySummary.party.openingBalance)}</span> ·{' '}
                        Gave: <span className="font-mono-num">{formatINR(selectedPartySummary.totalGave)}</span> ·{' '}
                        Got: <span className="font-mono-num">{formatINR(selectedPartySummary.totalGot)}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteParty(selectedPartySummary.party.id)}
                      aria-label={`Delete Khata ${selectedPartySummary.party.name}`}
                      className="text-xs text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Quick Record You Gave / You Got Form */}
                  <form
                    onSubmit={(e) => void handleManualAddEntry(e)}
                    className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEntryDirection('gave')}
                        className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors ${
                          entryDirection === 'gave'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {t.youGave}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntryDirection('got')}
                        className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors ${
                          entryDirection === 'got'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {t.youGot}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-3">
                        <label htmlFor="khata-entry-amount" className="sr-only">
                          {t.amountPlaceholder}
                        </label>
                        <input
                          id="khata-entry-amount"
                          type="number"
                          min="1"
                          step="any"
                          value={entryAmount}
                          onChange={(e) => setEntryAmount(e.target.value)}
                          placeholder={t.amountPlaceholder}
                          className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label htmlFor="khata-entry-desc" className="sr-only">
                          {t.notePlaceholder}
                        </label>
                        <input
                          id="khata-entry-desc"
                          type="text"
                          value={entryDesc}
                          onChange={(e) => setEntryDesc(e.target.value)}
                          placeholder={t.notePlaceholder}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label htmlFor="khata-entry-date" className="sr-only">
                          Entry date
                        </label>
                        <input
                          id="khata-entry-date"
                          type="date"
                          value={entryDate}
                          onChange={(e) => setEntryDate(e.target.value)}
                          className="w-full px-2 py-1.5 text-xs font-mono-num border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <button
                          type="submit"
                          className="w-full px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
                        >
                          {t.addEntry}
                        </button>
                      </div>
                    </div>
                    {entryFormError && <p className="text-xs text-rose-700 dark:text-rose-400">{entryFormError}</p>}
                  </form>

                  {/* Entry Ledger Table */}
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase">
                          <th className="py-2 px-3 whitespace-nowrap">Date</th>
                          <th className="py-2 px-3">Narration</th>
                          <th className="py-2 px-3 text-right whitespace-nowrap">{t.youGave}</th>
                          <th className="py-2 px-3 text-right whitespace-nowrap">{t.youGot}</th>
                          <th className="py-2 px-2 w-8" aria-label="Action" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {selectedPartyEntries.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-6 px-3 text-center text-slate-400 dark:text-slate-500">
                              No entries recorded yet for {selectedPartySummary.party.name}.
                            </td>
                          </tr>
                        ) : (
                          selectedPartyEntries.map((entry) => (
                            <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                              <td className="py-2.5 px-3 font-mono-num text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                {entry.entryDate}
                              </td>
                              <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200">
                                <span>{entry.description}</span>
                                {entry.source === 'voice' && (
                                  <span className="ml-1.5 text-[10px] font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 rounded px-1.5 py-0.5">
                                    {t.voiceBadge}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num font-medium text-rose-700 dark:text-rose-400 whitespace-nowrap">
                                {entry.direction === 'gave' ? formatINR(entry.amount) : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                {entry.direction === 'got' ? formatINR(entry.amount) : '—'}
                              </td>
                              <td className="py-2.5 px-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => void onDeleteEntry(entry.id)}
                                  aria-label={`Delete entry ${entry.description}`}
                                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* To-Do & Reminders Manager Tab */
            <div className="p-4 space-y-5">
              <form
                onSubmit={(e) => void handleManualAddTodo(e)}
                className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md p-3.5 space-y-3"
              >
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">{t.addTodoTitle}</div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-6">
                    <label htmlFor="todo-title-input" className="sr-only">
                      {t.todoPlaceholder}
                    </label>
                    <input
                      id="todo-title-input"
                      type="text"
                      value={todoTitle}
                      onChange={(e) => setTodoTitle(e.target.value)}
                      placeholder={t.todoPlaceholder}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label htmlFor="todo-due-input" className="sr-only">
                      Reminder Date &amp; Time
                    </label>
                    <input
                      id="todo-due-input"
                      type="datetime-local"
                      value={todoDueAt}
                      onChange={(e) => setTodoDueAt(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs font-mono-num border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="todo-priority-select" className="sr-only">
                      Priority
                    </label>
                    <select
                      id="todo-priority-select"
                      value={todoPriority}
                      onChange={(e) => setTodoPriority(e.target.value as TodoPriority)}
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={todoNotes}
                    onChange={(e) => setTodoNotes(e.target.value)}
                    placeholder="Optional notes or context..."
                    aria-label="Task notes"
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t.addTodoBtn}
                  </button>
                </div>
                {todoFormError && <p className="text-xs text-rose-700 dark:text-rose-400">{todoFormError}</p>}
              </form>

              {/* Pending Tasks */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
                  {t.pendingTasks} ({pendingTodos.length})
                </h3>
                {pendingTodos.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500 py-3">All work items completed.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
                    {pendingTodos.map((item) => {
                      const urgency = classifyTodoReminder(item, nowMs);
                      return (
                        <div
                          key={item.id}
                          className="p-3 flex items-start justify-between gap-3 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/50"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => void onToggleTodo(item)}
                              aria-label={`Mark "${item.title}" complete`}
                              className="mt-0.5 text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 shrink-0"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 break-words">
                                {item.title}
                              </div>
                              {item.notes && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                                  {item.notes}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-mono-num">
                                <span
                                  className={
                                    urgency === 'overdue'
                                      ? 'text-rose-700 dark:text-rose-400 font-semibold'
                                      : urgency === 'due_soon'
                                      ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }
                                >
                                  {item.dueAt.replace('T', ' ')}
                                </span>
                                <span className="capitalize text-slate-500 dark:text-slate-400">· {item.priority}</span>
                                {item.source === 'voice' && (
                                  <span className="text-[10px] text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 rounded px-1.5 py-0.25">
                                    {t.voiceBadge}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void onSnoozeTodo(item, computeSnoozedIso(item.dueAt, 30, nowMs))
                              }
                              className="px-2 py-1 text-[11px] border border-slate-200 dark:border-slate-700 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              +30m
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteTodo(item.id)}
                              aria-label={`Delete task "${item.title}"`}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Completed Tasks */}
              {completedTodos.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                    {t.completedTasks} ({completedTodos.length})
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md bg-slate-50/50 dark:bg-slate-800/40 overflow-hidden">
                    {completedTodos.map((item) => (
                      <div key={item.id} className="p-2.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void onToggleTodo(item)}
                          className="flex items-center gap-2 text-left min-w-0"
                        >
                          <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                          <span className="text-xs text-slate-500 dark:text-slate-400 line-through truncate">
                            {item.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteTodo(item.id)}
                          aria-label={`Delete completed task "${item.title}"`}
                          className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
