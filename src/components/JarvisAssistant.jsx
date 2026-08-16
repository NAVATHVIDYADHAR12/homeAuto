import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSmartHome } from '../context/SmartHomeContext';
import { X, Mic, Send, Bot, Cpu, Volume2, Sparkles, AlertCircle, Play, VolumeX, MicOff, Check, Pause, Square } from 'lucide-react';

// Mic session states. 'listening' survives the browser ending its own recognition
// session — the engine is restarted automatically until the user pauses or stops.
const MIC_IDLE = 'idle';
const MIC_LISTENING = 'listening';
const MIC_PAUSED = 'paused';

export const JarvisAssistant = () => {
  const {
    jarvisActive,
    setJarvisActive,
    jarvisLogs,
    processJarvisCommand
  } = useSmartHome();

  const [inputQuery, setInputQuery] = useState('');
  const [micState, setMicState] = useState(MIC_IDLE);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lastSpeechResponse, setLastSpeechResponse] = useState('');
  const [speechSupported, setSpeechSupported] = useState(false);
  const [synthSupported, setSynthSupported] = useState(false);
  const [availableVoices, setAvailableVoices] = useState([]);
  const [selectedVoice, setSelectedVoice] = useState(null);
  const [micError, setMicError] = useState(null);
  const [speechMuted, setSpeechMuted] = useState(false);
  const [interimText, setInterimText] = useState('');

  const isListening = micState === MIC_LISTENING;
  const isPaused = micState === MIC_PAUSED;

  const recognitionRef = useRef(null);
  const inputRef = useRef(null);
  const audioCtxRef = useRef(null);
  const keepAliveRef = useRef(null);
  const restartTimerRef = useRef(null);
  const processedIndexRef = useRef(-1);
  const voicePinnedRef = useRef(false);
  const speakingRef = useRef(false);

  // Live mirrors of state that async speech callbacks need. Handlers are bound
  // once per session and would otherwise capture stale values (e.g. muting
  // mid-listen had no effect).
  const micStateRef = useRef(MIC_IDLE);
  const speechMutedRef = useRef(speechMuted);
  const selectedVoiceRef = useRef(selectedVoice);
  const synthSupportedRef = useRef(synthSupported);
  useEffect(() => { speechMutedRef.current = speechMuted; }, [speechMuted]);
  useEffect(() => { selectedVoiceRef.current = selectedVoice; }, [selectedVoice]);
  useEffect(() => { synthSupportedRef.current = synthSupported; }, [synthSupported]);

  const applyMicState = useCallback((next) => {
    micStateRef.current = next;
    setMicState(next);
  }, []);

  // Initialize Speech Recognition & Synthesis capability
  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      setSpeechSupported(true);
    }

    if (!('speechSynthesis' in window)) return undefined;

    setSynthSupported(true);

    const updateVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return;
      setAvailableVoices(voices);

      // Never clobber a voice the user picked by hand — onvoiceschanged can
      // fire repeatedly as the platform finishes enumerating voices.
      if (voicePinnedRef.current) return;

      // Find best English voice for Jarvis (e.g. Google UK English Male, Microsoft David/Guy, or en-US)
      const jarvisVoice = voices.find(v =>
        (v.name.includes('UK English Male') || v.name.includes('David') || v.name.includes('Guy') || v.name.includes('Natural')) && v.lang.startsWith('en')
      ) || voices.find(v => v.lang.startsWith('en')) || voices[0];

      setSelectedVoice(jarvisVoice || null);
    };

    updateVoices();
    window.speechSynthesis.addEventListener('voiceschanged', updateVoices);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', updateVoices);
  }, []);

  // Single shared AudioContext. Constructing one per chime exhausted the
  // browser's context budget (~6 in Chrome) and permanently killed Jarvis audio.
  const getAudioContext = useCallback(() => {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtor();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  // Sci-Fi Sound Generator via Web Audio API
  const playSciFiChime = useCallback((type = 'speak') => {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;

      if (type === 'listen') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.15);
      } else if (type === 'speak') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1050, ctx.currentTime + 0.2);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.2);
      } else if (type === 'stop') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.18);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.18);
      }
    } catch (e) {
      console.warn('AudioContext error:', e);
    }
  }, [getAudioContext]);

  const stopKeepAlive = useCallback(() => {
    if (keepAliveRef.current) {
      clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
  }, []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  // Tears down the current recognition instance without touching mic state, so
  // callers decide whether this is a pause, a stop, or a speech suspension.
  const teardownRecognition = useCallback(() => {
    clearRestartTimer();
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onend = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onstart = null;
      try {
        // abort() drops the session instantly; stop() waits for the engine to
        // flush, which made the mic button feel unresponsive.
        recognition.abort();
      } catch (e) {
        /* recognition already ended */
      }
    }
    setInterimText('');
  }, [clearRestartTimer]);

  const handleSendRef = useRef(null);
  const beginRecognitionRef = useRef(null);

  // Creates and starts a fresh recognition session. A new instance per session
  // is more reliable across browsers than restarting a spent one.
  const beginRecognition = useCallback((announce) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    teardownRecognition();

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      processedIndexRef.current = -1;

      // continuous keeps the session alive across multiple utterances instead
      // of closing the mic after the first sentence.
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = 'en-US';

      recognition.onstart = () => {
        if (announce) playSciFiChime('listen');
      };

      recognition.onresult = (event) => {
        let interimTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0].transcript;

          if (result.isFinal) {
            // Guard against the same final result arriving in more than one
            // event, which used to run a command twice (AC off, then on again).
            if (i <= processedIndexRef.current) continue;
            processedIndexRef.current = i;

            const spoken = transcript.trim();
            setInterimText('');
            setInputQuery('');
            if (spoken) handleSendRef.current?.(spoken);
          } else {
            interimTranscript += transcript;
          }
        }
        if (interimTranscript) {
          setInterimText(interimTranscript);
          setInputQuery(interimTranscript);
        }
      };

      recognition.onerror = (event) => {
        console.warn('Speech recognition error:', event.error);
        setInterimText('');

        // Benign: the engine simply heard nothing, or we aborted it ourselves.
        // Let onend restart the session instead of dropping out of listening.
        if (event.error === 'no-speech' || event.error === 'aborted') return;

        if (event.error === 'not-allowed' || event.error === 'permission-denied') {
          setMicError('Microphone permission blocked. Please click the mic icon in your browser address bar to allow microphone access.');
          applyMicState(MIC_IDLE);
        } else if (event.error === 'audio-capture') {
          setMicError('No microphone detected. Please connect a microphone, or type your command below.');
          applyMicState(MIC_IDLE);
        } else if (event.error === 'network') {
          setMicError('Voice recognition needs a network connection for this browser engine. You can type your command below.');
          applyMicState(MIC_IDLE);
        } else {
          setMicError(`Voice input error: ${event.error}. You can type your command below.`);
        }
      };

      recognition.onend = () => {
        setInterimText('');
        // Browsers end the session on their own after a silence window even in
        // continuous mode — this is why the mic kept switching itself off.
        // Restart it unless the user paused/stopped, or Jarvis is talking.
        if (micStateRef.current === MIC_LISTENING && !speakingRef.current) {
          clearRestartTimer();
          restartTimerRef.current = setTimeout(() => {
            if (micStateRef.current === MIC_LISTENING && !speakingRef.current) {
              beginRecognitionRef.current?.(false);
            }
          }, 220);
        }
      };

      recognition.start();
    } catch (e) {
      console.error('Failed to start recognition:', e);
      applyMicState(MIC_IDLE);
      setMicError('Could not start microphone listener. Please ensure mic access is granted.');
    }
  }, [teardownRecognition, playSciFiChime, applyMicState, clearRestartTimer]);

  useEffect(() => { beginRecognitionRef.current = beginRecognition; }, [beginRecognition]);

  // Text-to-Speech Engine with voice selection
  const speakText = useCallback((text) => {
    if (speechMutedRef.current || !synthSupportedRef.current) return;

    try {
      window.speechSynthesis.cancel(); // Stop current speech
      stopKeepAlive();

      playSciFiChime('speak');

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95; // Slightly slower, measured AI pacing
      utterance.pitch = 0.95; // Deep futuristic tone
      utterance.volume = 1.0;

      const voice = selectedVoiceRef.current;
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }

      utterance.onstart = () => {
        setIsSpeaking(true);
        speakingRef.current = true;

        // Half-duplex: close the mic while Jarvis talks so it cannot transcribe
        // its own voice, then reopen it automatically when the reply ends.
        if (micStateRef.current === MIC_LISTENING) teardownRecognition();

        // Chrome silently drops utterances past ~15s. Pumping pause/resume
        // resets that watchdog so long briefings finish.
        stopKeepAlive();
        keepAliveRef.current = setInterval(() => {
          if (!window.speechSynthesis.speaking) {
            stopKeepAlive();
            return;
          }
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        }, 9000);
      };

      const finish = () => {
        setIsSpeaking(false);
        speakingRef.current = false;
        stopKeepAlive();
        // Hand the microphone back if the user is still in a listening session.
        if (micStateRef.current === MIC_LISTENING) {
          clearRestartTimer();
          restartTimerRef.current = setTimeout(() => {
            if (micStateRef.current === MIC_LISTENING) beginRecognitionRef.current?.(false);
          }, 260);
        }
      };
      utterance.onend = finish;
      utterance.onerror = finish;

      window.speechSynthesis.resume();
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.error('Speech synthesis error:', e);
      setIsSpeaking(false);
      speakingRef.current = false;
      stopKeepAlive();
    }
  }, [playSciFiChime, stopKeepAlive, teardownRecognition, clearRestartTimer]);

  const stopSpeaking = useCallback(() => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    stopKeepAlive();
    speakingRef.current = false;
    setIsSpeaking(false);
  }, [stopKeepAlive]);

  const handleSend = useCallback((textToSend) => {
    const text = typeof textToSend === 'string' ? textToSend : inputQuery;
    if (!text.trim()) return;

    setMicError(null);
    setInterimText('');
    const response = processJarvisCommand(text);
    setLastSpeechResponse(response);
    speakText(response);
    setInputQuery('');
  }, [inputQuery, processJarvisCommand, speakText]);

  useEffect(() => { handleSendRef.current = handleSend; }, [handleSend]);

  // --- Mic transport controls -----------------------------------------------
  const startListening = useCallback(() => {
    setMicError(null);

    if (!speechSupported) {
      setMicError('Speech recognition is not supported in this browser. Please type or use quick prompts. Chrome or Edge support voice input.');
      return;
    }

    // Barge-in: never leave Jarvis talking into its own microphone.
    stopSpeaking();
    applyMicState(MIC_LISTENING);
    beginRecognition(true);
  }, [speechSupported, stopSpeaking, applyMicState, beginRecognition]);

  const pauseListening = useCallback(() => {
    applyMicState(MIC_PAUSED);
    teardownRecognition();
    playSciFiChime('stop');
  }, [applyMicState, teardownRecognition, playSciFiChime]);

  const resumeListening = useCallback(() => {
    setMicError(null);
    stopSpeaking();
    applyMicState(MIC_LISTENING);
    beginRecognition(true);
  }, [stopSpeaking, applyMicState, beginRecognition]);

  const stopListening = useCallback(() => {
    applyMicState(MIC_IDLE);
    teardownRecognition();
    setInputQuery('');
    playSciFiChime('stop');
  }, [applyMicState, teardownRecognition, playSciFiChime]);

  // Single-tap behaviour for the HUD core: start when idle, stop when active.
  const toggleVoiceListen = useCallback(() => {
    if (micState === MIC_IDLE) startListening();
    else if (micState === MIC_PAUSED) resumeListening();
    else pauseListening();
  }, [micState, startListening, resumeListening, pauseListening]);

  const closeJarvis = useCallback(() => {
    stopSpeaking();
    applyMicState(MIC_IDLE);
    teardownRecognition();
    setJarvisActive(false);
  }, [stopSpeaking, applyMicState, teardownRecognition, setJarvisActive]);

  // Escape to close, autofocus the command line, and lock background scroll
  // while the overlay owns the screen.
  useEffect(() => {
    if (!jarvisActive) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeJarvis();
    };
    document.addEventListener('keydown', onKeyDown);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = setTimeout(() => inputRef.current?.focus(), 80);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      clearTimeout(focusTimer);
    };
  }, [jarvisActive, closeJarvis]);

  // Release every audio resource when the assistant unmounts.
  useEffect(() => () => {
    stopKeepAlive();
    clearRestartTimer();
    micStateRef.current = MIC_IDLE;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    try { recognitionRef.current?.abort(); } catch (e) { /* not running */ }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
    }
  }, [stopKeepAlive, clearRestartTimer]);

  if (!jarvisActive) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain bg-[#050811]/85 backdrop-blur-md animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label="Jarvis AI Voice Core"
      onMouseDown={(e) => { if (e.target === e.currentTarget) closeJarvis(); }}
    >
      {/* max-h + column layout keeps the header pinned on screen; the middle
          section scrolls instead of the panel overflowing past the viewport. */}
      <div className="relative w-full max-w-2xl my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[92vh] flex flex-col glass-panel-glow rounded-3xl border border-cyan-400/40 shadow-[0_0_50px_rgba(0,243,255,0.25)] overflow-hidden animate-scaleIn">

        {/* Ambient Top Glow */}
        <div className="absolute -top-20 -left-20 w-60 h-60 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -right-20 w-60 h-60 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="relative shrink-0 flex items-center justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-cyan-500/20">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400 text-cyan-300 animate-pulse shadow-[0_0_15px_rgba(0,243,255,0.3)] shrink-0">
              <Bot className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-sans font-bold text-white tracking-wider flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>JARVIS AI VOICE CORE</span>
                <span className="px-2 py-0.5 text-[10px] font-mono bg-emerald-500/20 text-emerald-300 rounded border border-emerald-500/40 whitespace-nowrap">
                  AUDIO ONLINE
                </span>
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 font-mono truncate">Neural Voice Assistant &amp; Smart Energy Controller</p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {/* Speech Mute Toggle */}
            <button
              onClick={() => {
                stopSpeaking();
                setSpeechMuted(!speechMuted);
              }}
              className={`p-2 rounded-xl text-xs font-mono border transition-all ${
                speechMuted
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                  : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
              }`}
              title={speechMuted ? 'Unmute Jarvis Speech' : 'Mute Jarvis Speech'}
              aria-label={speechMuted ? 'Unmute Jarvis Speech' : 'Mute Jarvis Speech'}
            >
              {speechMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              onClick={closeJarvis}
              className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
              title="Close Jarvis (Esc)"
              aria-label="Close Jarvis"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable body — everything between the pinned header and input bar */}
        <div className="relative flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-4">

          {/* Voice Selection Bar (if multiple voices exist) */}
          {availableVoices.length > 0 && (
            <div className="flex items-center justify-between gap-3 text-xs font-mono px-3 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-slate-400">
              <span className="flex items-center space-x-1.5 shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>Voice Engine:</span>
              </span>
              <select
                value={selectedVoice?.name || ''}
                onChange={(e) => {
                  const voice = availableVoices.find(v => v.name === e.target.value);
                  if (voice) {
                    voicePinnedRef.current = true;
                    setSelectedVoice(voice);
                  }
                }}
                className="bg-slate-950 text-cyan-300 border border-slate-700 rounded px-2 py-0.5 text-xs focus:outline-none min-w-0 max-w-[60%] truncate"
                title="Select the voice Jarvis speaks with"
              >
                {availableVoices.map((v, i) => (
                  <option key={`${v.name}-${v.lang}-${i}`} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Jarvis Holographic HUD Arc Reactor Core */}
          <div className="my-5 flex flex-col items-center justify-center">
            <button
              type="button"
              onClick={toggleVoiceListen}
              className="relative w-32 h-32 sm:w-36 sm:h-36 flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              title={isListening ? 'Pause listening' : isPaused ? 'Resume listening' : 'Tap the core to speak'}
              aria-label={isListening ? 'Pause listening' : isPaused ? 'Resume listening' : 'Start voice input'}
            >

              {/* Outer Spinning Arc Ring */}
              <div className={`absolute inset-0 rounded-full border-2 border-dashed transition-all ${
                isListening
                  ? 'border-rose-400 animate-spin-fast shadow-[0_0_20px_rgba(244,63,94,0.4)]'
                  : isSpeaking
                  ? 'border-emerald-400 animate-spin-slow shadow-[0_0_20px_rgba(16,185,129,0.4)]'
                  : isPaused
                  ? 'border-amber-400/60 shadow-[0_0_18px_rgba(245,158,11,0.35)]'
                  : 'border-cyan-400/40 animate-spin-slow'
              }`} />

              <div className="absolute inset-2 rounded-full border border-purple-500/30 animate-pulse-glow" />

              <div className={`absolute inset-6 rounded-full border transition-all flex items-center justify-center ${
                isListening
                  ? 'bg-rose-950/40 border-rose-400 shadow-[0_0_30px_rgba(244,63,94,0.5)]'
                  : isSpeaking
                  ? 'bg-emerald-950/40 border-emerald-400 shadow-[0_0_30px_rgba(16,185,129,0.5)]'
                  : isPaused
                  ? 'bg-amber-950/40 border-amber-400/70 shadow-[0_0_25px_rgba(245,158,11,0.35)]'
                  : 'bg-cyan-500/10 border-cyan-400/60 shadow-[0_0_25px_rgba(0,243,255,0.4)]'
              }`}>
                {isPaused ? (
                  <Pause className="w-11 h-11 sm:w-12 sm:h-12 text-amber-300" />
                ) : (
                  <Cpu className={`w-11 h-11 sm:w-12 sm:h-12 transition-colors ${
                    isListening ? 'text-rose-400 animate-pulse' : isSpeaking ? 'text-emerald-400 animate-bounce' : 'text-cyan-300 animate-pulse'
                  }`} />
                )}
              </div>

              {/* Audio Wavebars Visualizer */}
              {(isListening || isSpeaking) && (
                <div className="absolute -bottom-1 flex items-end space-x-1">
                  <span className="w-1 h-5 bg-cyan-400 rounded-full animate-wave" style={{ animationDelay: '0ms' }} />
                  <span className="w-1 h-7 bg-purple-400 rounded-full animate-wave" style={{ animationDelay: '120ms' }} />
                  <span className="w-1 h-9 bg-emerald-400 rounded-full animate-wave" style={{ animationDelay: '240ms' }} />
                  <span className="w-1 h-7 bg-purple-400 rounded-full animate-wave" style={{ animationDelay: '360ms' }} />
                  <span className="w-1 h-5 bg-cyan-400 rounded-full animate-wave" style={{ animationDelay: '480ms' }} />
                </div>
              )}
            </button>

            <p className="mt-3 text-xs font-mono tracking-wider font-semibold text-center px-2" aria-live="polite">
              {isListening ? (
                <span className="text-rose-400 animate-pulse">🔴 LISTENING TO YOUR VOICE...</span>
              ) : isSpeaking ? (
                <span className="text-emerald-400 animate-pulse">🔊 JARVIS IS SPEAKING...</span>
              ) : isPaused ? (
                <span className="text-amber-400">⏸ MIC PAUSED — RESUME WHEN READY</span>
              ) : (
                <span className="text-cyan-400">AWAITING VOICE OR TEXT COMMAND</span>
              )}
            </p>

            {/* Live transcript preview while the user is still speaking */}
            {isListening && interimText && (
              <p className="mt-1.5 text-[11px] font-mono text-slate-400 italic text-center px-4 line-clamp-2">
                “{interimText}”
              </p>
            )}

            {/* Mic Transport: Start / Pause / Resume / Stop */}
            <div className="mt-4 flex items-center justify-center gap-2 flex-wrap">
              {micState === MIC_IDLE && (
                <button
                  onClick={startListening}
                  className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/50 text-xs font-mono font-bold transition-all shadow-[0_0_12px_rgba(0,243,255,0.25)]"
                  title="Start continuous voice listening"
                >
                  <Mic className="w-4 h-4" />
                  <span>START MIC</span>
                </button>
              )}

              {isListening && (
                <button
                  onClick={pauseListening}
                  className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/50 text-xs font-mono font-bold transition-all"
                  title="Pause listening (keeps the session, mic goes quiet)"
                >
                  <Pause className="w-4 h-4" />
                  <span>PAUSE</span>
                </button>
              )}

              {isPaused && (
                <button
                  onClick={resumeListening}
                  className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/50 text-xs font-mono font-bold transition-all"
                  title="Resume listening"
                >
                  <Play className="w-4 h-4" />
                  <span>RESUME</span>
                </button>
              )}

              {micState !== MIC_IDLE && (
                <button
                  onClick={stopListening}
                  className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/50 text-xs font-mono font-bold transition-all"
                  title="Stop and close the microphone session"
                >
                  <Square className="w-4 h-4" />
                  <span>STOP</span>
                </button>
              )}

              {isSpeaking && (
                <button
                  onClick={stopSpeaking}
                  className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-xs font-mono font-bold transition-all"
                  title="Stop Jarvis speaking"
                >
                  <VolumeX className="w-4 h-4" />
                  <span>STOP VOICE</span>
                </button>
              )}
            </div>

            {isListening && (
              <p className="mt-2 text-[10px] font-mono text-slate-500 text-center px-4">
                Continuous mode — keep speaking, the mic stays open between commands.
              </p>
            )}
          </div>

          {/* Mic Permission Banner / Warning */}
          {micError && (
            <div className="mb-3 p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs font-mono flex items-center space-x-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="flex-1">{micError}</span>
              <button
                onClick={() => setMicError(null)}
                className="p-1 rounded-md hover:bg-rose-500/20 text-rose-300 shrink-0 transition-colors"
                aria-label="Dismiss warning"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Mute confirmation strip — speech is suppressed but commands still run */}
          {speechMuted && (
            <div className="mb-3 p-2.5 rounded-xl bg-slate-900/70 border border-slate-700 text-slate-400 text-[11px] font-mono flex items-center space-x-2">
              <MicOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span>Voice output muted. Commands still execute and responses appear below.</span>
            </div>
          )}

          {/* Jarvis Output Readout with Speech Replay Button */}
          {lastSpeechResponse && (
            <div className="mb-3 p-3.5 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-200 text-sm font-sans flex items-start justify-between gap-3">
              <div className="flex items-start space-x-3 min-w-0">
                <Volume2 className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-xs text-cyan-400 font-mono flex items-center space-x-2">
                    <span>JARVIS RESPONSE</span>
                    {isSpeaking
                      ? <span className="text-[10px] text-emerald-400 animate-pulse">(Speaking...)</span>
                      : <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </p>
                  <p className="mt-1 leading-relaxed text-xs sm:text-sm break-words">{lastSpeechResponse}</p>
                </div>
              </div>

              <button
                onClick={() => (isSpeaking ? stopSpeaking() : speakText(lastSpeechResponse))}
                className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-400/40 text-xs font-mono flex items-center space-x-1 shrink-0 transition-colors"
                title={isSpeaking ? 'Stop Jarvis speech' : 'Listen to Jarvis response again'}
              >
                {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{isSpeaking ? 'Stop Voice' : 'Replay Voice'}</span>
              </button>
            </div>
          )}

          {/* Quick Suggestion Chips */}
          <div className="mb-3 flex flex-wrap gap-1.5">
            {[
              "Why did you turn off the lights?",
              "Turn off AC",
              "What is battery level?",
              "Solar power status",
              "Enable Eco Mode",
              "Turn off the TV",
              "Dim the lights to 40",
              "Set temperature to 24",
              "Full system report",
              "What is my cost today?",
              "Goodnight"
            ].map((prompt, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(prompt)}
                className="px-2.5 py-1 rounded-full text-xs font-mono bg-slate-900/80 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 border border-slate-800 hover:border-cyan-500/40 transition-all"
              >
                "{prompt}"
              </button>
            ))}
          </div>

          {/* Jarvis Activity & Rationale Logs */}
          <div className="max-h-36 overflow-y-auto p-3 rounded-xl bg-slate-950/90 border border-slate-800 font-mono text-xs space-y-1.5">
            {jarvisLogs.map(log => (
              <div key={log.id} className="flex items-start space-x-2 text-slate-300">
                <span className="text-slate-500 shrink-0">[{log.timestamp}]</span>
                <span className={log.type === 'ai' ? 'text-cyan-400' : log.type === 'user' ? 'text-purple-300' : 'text-emerald-400'}>
                  {log.type === 'ai' ? 'JARVIS:' : log.type === 'user' ? 'USER:' : 'SYS:'} {log.text}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Input Bar — pinned to the bottom of the panel */}
        <div className="relative shrink-0 flex items-center space-x-2 px-5 sm:px-6 pt-3 pb-5 border-t border-cyan-500/20 bg-slate-950/40">
          <input
            ref={inputRef}
            type="text"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Ask Jarvis anything about energy, appliances, or automation..."
            aria-label="Jarvis command input"
            className="flex-1 min-w-0 px-4 py-2.5 rounded-xl bg-slate-900/90 border border-cyan-500/30 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400"
          />

          {/* Mic button mirrors the transport state */}
          <button
            onClick={toggleVoiceListen}
            className={`p-2.5 rounded-xl border transition-all flex items-center space-x-1.5 shrink-0 ${
              isListening
                ? 'bg-rose-500 border-rose-400 text-white animate-pulse shadow-[0_0_15px_rgba(244,63,94,0.6)]'
                : isPaused
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-cyan-400'
            }`}
            title={isListening ? 'Pause voice input' : isPaused ? 'Resume voice input' : 'Start voice input'}
          >
            {isListening ? <Pause className="w-5 h-5" /> : isPaused ? <Play className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            <span className="text-xs font-mono font-bold hidden sm:inline">
              {isListening ? 'Listening' : isPaused ? 'Paused' : 'Mic'}
            </span>
          </button>

          {/* Hard stop, only while a session is open */}
          {micState !== MIC_IDLE && (
            <button
              onClick={stopListening}
              className="p-2.5 rounded-xl bg-slate-800 hover:bg-rose-950/50 border border-slate-700 hover:border-rose-500/50 text-rose-400 transition-all shrink-0"
              title="Stop microphone"
              aria-label="Stop microphone"
            >
              <Square className="w-5 h-5" />
            </button>
          )}

          <button
            onClick={() => handleSend()}
            className="p-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold transition-all shadow-[0_0_15px_rgba(0,243,255,0.4)] shrink-0"
            title="Send command"
            aria-label="Send command"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>

      </div>
    </div>
  );
};
