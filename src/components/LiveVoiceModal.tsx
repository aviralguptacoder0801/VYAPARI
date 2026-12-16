import React, { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Radio,
  Send,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { AppLanguage } from '../utils/i18n';

interface Props {
  open: boolean;
  onClose: () => void;
  contextSummary: string;
  language: AppLanguage;
}

interface TranscriptLine {
  id: string;
  speaker: 'You' | 'Virtual CEO & CA';
  text: string;
  audioUrl?: string;
}

type VoiceMode = 'conversational' | 'live_call';

const VOICES = [
  { id: 'Zephyr', label: 'Zephyr (Executive Clear)' },
  { id: 'Charon', label: 'Charon (Boardroom Deep)' },
  { id: 'Kore', label: 'Kore (Analytical Crisp)' },
  { id: 'Fenrir', label: 'Fenrir (Direct Advisory)' },
  { id: 'Puck', label: 'Puck (Conversational)' },
];

const QUICK_VOICE_PROMPTS = [
  'Give me a 20-second cash and profit update.',
  'What is my next GST or ITR tax deadline?',
  'Summarize my pending Khata receivables.',
];

// Clean downsampler from native hardware mic sample rate (e.g. 48kHz / 44.1kHz) to 16kHz PCM
function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  const targetRate = 16000;
  if (inputSampleRate <= targetRate) return input;
  const ratio = inputSampleRate / targetRate;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const srcIdx = i * ratio;
    const low = Math.floor(srcIdx);
    const high = Math.min(low + 1, input.length - 1);
    const frac = srcIdx - low;
    result[i] = input[low] * (1 - frac) + input[high] * frac;
  }
  return result;
}

function pcmFloatToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export const LiveVoiceModal: React.FC<Props> = ({ open, onClose, contextSummary, language }) => {
  const [mode, setMode] = useState<VoiceMode>('conversational');
  const [voiceName, setVoiceName] = useState('Zephyr');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptLine[]>([]);
  const [textInput, setTextInput] = useState('');

  // Reliable Voice Chat (Record -> Transcribe -> Speak WAV) state
  const [isRecording, setIsRecording] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

  // Real-time Live WebSocket refs
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const zeroGainRef = useRef<GainNode | null>(null);
  const mutedRef = useRef<boolean>(false);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts, isThinking]);

  const stopAudioPlayer = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    setPlayingId(null);
  };

  const stopLivePlayback = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
  };

  const stopRecordingStream = () => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    mediaRecorderRef.current = null;
    recordStreamRef.current?.getTracks().forEach((t) => t.stop());
    recordStreamRef.current = null;
    setIsRecording(false);
  };

  const cleanupLiveCall = () => {
    stopLivePlayback();
    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;
    try {
      zeroGainRef.current?.disconnect();
    } catch {
      // ignore
    }
    zeroGainRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void inputCtxRef.current?.close();
    inputCtxRef.current = null;
    void outputCtxRef.current?.close();
    outputCtxRef.current = null;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setStatus('idle');
  };

  const cleanupAll = () => {
    stopAudioPlayer();
    stopRecordingStream();
    cleanupLiveCall();
  };

  useEffect(() => {
    if (!open) {
      cleanupAll();
    }
    return () => {
      cleanupAll();
      for (const u of createdUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      createdUrlsRef.current = [];
    };
  }, [open]);

  const appendOrMergeTranscript = (speaker: 'You' | 'Virtual CEO & CA', chunk: string) => {
    const clean = chunk;
    if (!clean.trim()) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker && !last.audioUrl) {
        const needsSpace =
          last.text.length > 0 &&
          !/\s$/.test(last.text) &&
          !/^[\s.,!?;:]/.test(clean);
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text}${needsSpace ? ' ' : ''}${clean}` },
        ];
      }
      return [...prev, { id: `t_${Date.now()}_${Math.random()}`, speaker, text: clean.trim() }];
    });
  };

  const playWavUrl = (id: string, url: string) => {
    stopAudioPlayer();
    const audio = new Audio(url);
    audioPlayerRef.current = audio;
    setPlayingId(id);
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    void audio.play().catch(() => {
      // Browser autoplay restriction — user can tap Replay button on the message
      setPlayingId(null);
    });
  };

  // --- MODE 1: Reliable Speak & Hear (HTTP Transcribe + Gemini 4 Hydrogen + Gemini 3.8 TTS WAV) ---
  const askConversationalVoice = async (spokenOrTyped: string) => {
    const question = spokenOrTyped.trim();
    if (!question || isThinking) return;
    setError(null);
    setTextInput('');
    setIsThinking(true);

    const userItem: TranscriptLine = {
      id: `u_${Date.now()}`,
      speaker: 'You',
      text: question,
    };
    const nextHistory = [...transcripts, userItem];
    setTranscripts(nextHistory);

    try {
      const res = await fetch('/api/voice/converse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: question,
          voiceName,
          language,
          history: nextHistory.slice(-6).map((h) => ({ speaker: h.speaker, text: h.text })),
          businessContext: contextSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Voice advisor could not answer right now.');
      }

      let audioUrl: string | undefined;
      if (typeof data.audioBase64 === 'string' && data.audioBase64.length > 0) {
        const binary = atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: data.audioMimeType || 'audio/wav' });
        audioUrl = URL.createObjectURL(blob);
        createdUrlsRef.current.push(audioUrl);
      }

      const replyId = `a_${Date.now()}`;
      setTranscripts((prev) => [
        ...prev,
        {
          id: replyId,
          speaker: 'Virtual CEO & CA',
          text: data.replyText || 'Done.',
          audioUrl,
        },
      ]);

      if (audioUrl) {
        playWavUrl(replyId, audioUrl);
      } else if (data.ttsWarning) {
        setError(`Answered in text (voice audio unavailable: ${data.ttsWarning})`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Voice Advisor.');
    } finally {
      setIsThinking(false);
    }
  };

  const toggleVoiceRecording = async () => {
    if (isRecording) {
      // Stop recording -> triggers onstop -> transcribes & answers
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    setError(null);
    stopAudioPlayer();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Microphone is unavailable in this browser window. Type your question below to still hear spoken voice answers.'
        );
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      recordedChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        recordStreamRef.current = null;
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 400) {
          setError('No voice detected. Tap Speak, ask your question clearly, then tap Stop.');
          return;
        }

        setIsThinking(true);
        try {
          const form = new FormData();
          form.append('audio', blob, 'voice-query.webm');
          form.append('language', language);
          const transRes = await fetch('/api/audio/transcribe', {
            method: 'POST',
            body: form,
          });
          const transData = await transRes.json();
          if (!transRes.ok) {
            throw new Error(transData.error || 'Could not transcribe voice recording.');
          }
          const spoken = String(transData.transcript || '').trim();
          if (!spoken) {
            setError('Could not catch any words. Please try speaking closer to the mic or type below.');
            setIsThinking(false);
            return;
          }
          setIsThinking(false);
          await askConversationalVoice(spoken);
        } catch (err) {
          setIsThinking(false);
          setError(err instanceof Error ? err.message : 'Voice transcription failed.');
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Microphone permission denied. You can still type below and hear spoken answers.'
      );
      setIsRecording(false);
    }
  };

  // --- MODE 2: Real-Time Live Call (gemini-4-live WebSocket with fixed AudioContext & resampling) ---
  const scheduleLiveAudioChunk = (base64Pcm: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      void outCtx.resume();
    }
    const samples = base64PcmToFloat32(base64Pcm);
    const buffer = outCtx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  };

  const startLiveCall = async () => {
    cleanupLiveCall();
    stopAudioPlayer();
    setError(null);
    setStatus('connecting');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Live microphone is unavailable in this browser. Switch to Speak & Hear mode to type and hear answers.'
        );
      }

      // Create AudioContexts inside user gesture and explicitly resume them!
      const inputCtx = new AudioContext();
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      await Promise.all([inputCtx.resume(), outputCtx.resume()]);
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = mediaStream;

      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${wsProtocol}//${window.location.host}/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'init',
            voiceName,
            language,
            contextSummary,
          })
        );
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ready') {
          setStatus('connected');
          const source = inputCtx.createMediaStreamSource(mediaStream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          const zeroGain = inputCtx.createGain();
          zeroGain.gain.value = 0; // Prevents mic echo / speaker feedback loop!
          processorRef.current = processor;
          zeroGainRef.current = zeroGain;

          source.connect(processor);
          processor.connect(zeroGain);
          zeroGain.connect(inputCtx.destination);

          processor.onaudioprocess = (audioEvent) => {
            if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
            const rawChannel = audioEvent.inputBuffer.getChannelData(0);
            const pcm16k = downsampleTo16k(rawChannel, inputCtx.sampleRate);
            ws.send(JSON.stringify({ type: 'audio', audio: pcmFloatToBase64(pcm16k) }));
          };
        } else if (msg.type === 'audio' && msg.audio) {
          scheduleLiveAudioChunk(msg.audio);
        } else if (msg.type === 'interrupted') {
          stopLivePlayback();
        } else if (msg.type === 'inputTranscript' && msg.text) {
          appendOrMergeTranscript('You', msg.text);
        } else if (msg.type === 'outputTranscript' && msg.text) {
          appendOrMergeTranscript('Virtual CEO & CA', msg.text);
        } else if (msg.type === 'error') {
          setError(
            `${msg.message || 'Live call error.'} Tip: Switch to "Speak & Hear" mode for instant voice replies.`
          );
          setStatus('error');
        } else if (msg.type === 'closed') {
          setStatus('idle');
        }
      };

      ws.onerror = () => {
        setError(
          'Live call connection interrupted. Switch to "Speak & Hear" mode above for instant spoken voice replies.'
        );
        setStatus('error');
      };
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Microphone access or Live Call failed. Try Speak & Hear mode.'
      );
      setStatus('error');
    }
  };

  const handleSubmitText = (e: React.FormEvent) => {
    e.preventDefault();
    const text = textInput.trim();
    if (!text) return;

    if (mode === 'live_call' && status === 'connected' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'text', text }));
      setTranscripts((prev) => [...prev, { id: `txt_${Date.now()}`, speaker: 'You', text }]);
      setTextInput('');
      return;
    }

    void askConversationalVoice(text);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-voice-title"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-xl w-full overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 dark:bg-slate-950 border-b border-transparent dark:border-slate-800 text-white flex items-center justify-between gap-3">
          <div>
            <h2 id="live-voice-title" className="text-base font-semibold text-white">
              VYAPARI Voice Advisor
            </h2>
            <p className="text-xs text-slate-300 dark:text-slate-400 mt-0.5">
              Speak or type to hear spoken briefings from your Virtual CEO &amp; CA
            </p>
          </div>
          <button
            type="button"
            aria-label="Close voice advisor"
            onClick={() => {
              cleanupAll();
              onClose();
            }}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Mode Switcher + Voice Preset */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3">
            <div className="flex items-center gap-1 p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md">
              <button
                type="button"
                onClick={() => {
                  cleanupLiveCall();
                  setMode('conversational');
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  mode === 'conversational'
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                Speak &amp; Hear
              </button>
              <button
                type="button"
                onClick={() => {
                  stopRecordingStream();
                  stopAudioPlayer();
                  setMode('live_call');
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  mode === 'live_call'
                    ? 'bg-teal-700 dark:bg-teal-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                Live Call
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="live-voice-select" className="sr-only">
                Advisor voice preset
              </label>
              <select
                id="live-voice-select"
                value={voiceName}
                disabled={status === 'connected' || status === 'connecting'}
                onChange={(e) => setVoiceName(e.target.value)}
                className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
              >
                {VOICES.map((v) => (
                  <option key={v.id} value={v.id} className="dark:bg-slate-900">
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Primary Call / Record Action Bar */}
          {mode === 'conversational' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-teal-50/60 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800 rounded-lg px-4 py-3">
              <div className="text-xs text-teal-950 dark:text-teal-100 min-w-0">
                <div className="font-semibold">
                  {isRecording
                    ? 'Listening... Tap Stop when finished speaking'
                    : isThinking
                    ? 'Preparing spoken CEO & CA briefing...'
                    : 'Ready to listen in your selected language'}
                </div>
                <div className="text-[11px] text-teal-800 dark:text-teal-300 mt-0.5">
                  Works cleanly on all browsers — tap Speak, or tap a quick question below.
                </div>
              </div>
              <button
                type="button"
                disabled={isThinking}
                onClick={() => void toggleVoiceRecording()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  isRecording
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-teal-700 dark:bg-teal-600 text-white hover:bg-teal-800 dark:hover:bg-teal-500 disabled:opacity-50'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Stop &amp; Ask
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Tap to Speak
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-3">
              <div className="text-xs text-slate-700 dark:text-slate-300">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {status === 'connected'
                    ? 'Live Call Connected — Speak naturally anytime'
                    : status === 'connecting'
                    ? 'Connecting to Live Voice Boardroom...'
                    : 'Hands-Free Two-Way Live Voice Call'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Echo-cancelled 16kHz mic capture with 24kHz real-time voice playback.
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {status === 'connected' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
                    >
                      {muted ? <MicOff className="w-3.5 h-3.5 text-red-600 dark:text-red-400" /> : <Mic className="w-3.5 h-3.5" />}
                      {muted ? 'Unmute' : 'Mute'}
                    </button>
                    <button
                      type="button"
                      onClick={cleanupLiveCall}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-red-700 text-white rounded-md hover:bg-red-800 whitespace-nowrap"
                    >
                      <PhoneOff className="w-3.5 h-3.5" />
                      End Call
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={status === 'connecting'}
                    onClick={() => void startLiveCall()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    {status === 'connecting' ? 'Connecting...' : 'Start Live Call'}
                  </button>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-md p-3">
              {error}
            </div>
          )}

          {/* Transcript Area */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 h-56 overflow-y-auto space-y-2.5 bg-white dark:bg-slate-950/60">
            {transcripts.length === 0 && !isThinking ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tap <span className="font-semibold text-slate-800 dark:text-slate-200">Tap to Speak</span>, type below, or try one of these instant voice briefings:
                </p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {QUICK_VOICE_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void askConversationalVoice(q)}
                      className="px-2.5 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-md hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {transcripts.map((t) => (
                  <div
                    key={t.id}
                    className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                      t.speaker === 'You'
                        ? 'bg-slate-900 dark:bg-teal-600 text-white ml-8'
                        : 'bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 mr-4'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span
                        className={`text-[10px] font-semibold ${
                          t.speaker === 'You' ? 'text-slate-300 dark:text-teal-100' : 'text-teal-800 dark:text-teal-400'
                        }`}
                      >
                        {t.speaker}
                      </span>
                      {t.audioUrl && (
                        <button
                          type="button"
                          onClick={() => playWavUrl(t.id, t.audioUrl!)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300"
                        >
                          <Volume2 className="w-3 h-3" />
                          {playingId === t.id ? 'Playing...' : 'Replay Voice'}
                        </button>
                      )}
                    </div>
                    <p>{t.text}</p>
                  </div>
                ))}
                {isThinking && (
                  <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700 dark:text-teal-400" />
                    <span>Thinking &amp; generating spoken response...</span>
                  </div>
                )}
                <div ref={scrollEndRef} />
              </>
            )}
          </div>

          {/* Always-Available Text Input for Spoken Replies */}
          <form onSubmit={handleSubmitText} className="flex items-center gap-2">
            <label htmlFor="live-text-cue" className="sr-only">
              Ask your Voice Advisor
            </label>
            <input
              id="live-text-cue"
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Ask anything to hear a spoken CEO & CA reply..."
              className="flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-teal-400"
            />
            <button
              type="submit"
              disabled={isThinking || !textInput.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Speak Reply
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
