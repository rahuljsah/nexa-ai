import {
  ArrowUp,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  Settings,
  Square,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { transcribeGroqAudio } from '../../services/groq.js';
import { GROQ_ARABIC_TTS_VOICES, GROQ_TTS_VOICES } from '../../utils/constants.js';
import { normalizeThrownError } from '../../utils/errors.js';

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export function MessageInput({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming = false,
  disabled = false,
}) {
  const {
    hasApiKey,
    hasGroqApiKey,
    groqApiKey,
    activeGateway,
    activeModel,
    openSettings,
    preferences,
    updatePreferences,
    showToast,
  } = useApp();

  const textareaRef = useRef(null);
  const imageInputRef = useRef(null);
  const audioInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const lastCompositionEndRef = useRef(null);

  const [images, setImages] = useState([]); // [{ id, name, url }]
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const caps = activeModel?.capabilities || [];
  const isTts = caps.includes('tts');
  const isStt = caps.includes('stt');
  const supportsVision = caps.includes('vision');
  const supportsTools = caps.includes('tools');
  const isArabicTts = activeModel?.id?.toLowerCase().includes('arabic');
  const voiceOptions = isArabicTts ? GROQ_ARABIC_TTS_VOICES : GROQ_TTS_VOICES;

  const missingActiveKey = activeGateway === 'groq' ? !hasGroqApiKey : !hasApiKey;

  useEffect(() => {
    if (window.matchMedia?.('(min-width: 768px)').matches) {
      textareaRef.current?.focus();
    }
    return () => {
      try {
        mediaRecorderRef.current?.stop();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const canSend =
    (value.trim().length > 0 || images.length > 0) &&
    !isStreaming &&
    !disabled &&
    !transcribing;

  const handleImageFiles = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        showToast('Please select a valid image file.', 'warning');
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        showToast(`“${file.name}” exceeds the 4 MB image limit.`, 'warning');
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImages((prev) => [
            ...prev.slice(-3),
            { id: `${Date.now()}_${Math.random()}`, name: file.name, url: reader.result },
          ]);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const transcribeFile = async (file) => {
    if (!hasGroqApiKey) {
      showToast('Add your Groq API key in Settings to use Whisper speech-to-text.', 'warning');
      openSettings('api');
      return;
    }
    setTranscribing(true);
    try {
      const sttModel = isStt ? activeModel.id : 'whisper-large-v3-turbo';
      const transcript = await transcribeGroqAudio({
        apiKey: groqApiKey,
        model: sttModel,
        file,
      });
      onChange(value ? `${value.trimEnd()} ${transcript}` : transcript);
      showToast('Audio transcribed to message box.', 'success');
      textareaRef.current?.focus();
    } catch (err) {
      const normalized = normalizeThrownError(err, groqApiKey, { gateway: 'groq' });
      showToast(normalized.message, 'error');
    } finally {
      setTranscribing(false);
    }
  };

  const handleAudioFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) await transcribeFile(file);
  };

  const handleToggleMic = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!hasGroqApiKey) {
      showToast('Add your Groq API key in Settings for voice transcription.', 'warning');
      openSettings('api');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      audioInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size > 0) {
          const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
          await transcribeFile(new File([blob], `voice.${ext}`, { type: blob.type }));
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      showToast('Microphone access denied. You can upload an audio file instead.', 'warning');
    }
  };

  const handleKeyDown = (event) => {
    if (!preferences.sendWithEnter) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) return;
      if (
        lastCompositionEndRef.current !== null &&
        Math.abs(event.timeStamp - lastCompositionEndRef.current) < 50
      ) {
        return;
      }
      if (canSend) {
        event.currentTarget.form?.requestSubmit();
      }
    }
  };

  const handleFormSubmit = (event) => {
    event.preventDefault();
    if (!canSend) return;
    const attached = images;
    setImages([]);
    onSubmit?.(value, { images: attached });
  };

  const currentVoice = voiceOptions.some((v) => v.id === preferences.ttsVoice)
    ? preferences.ttsVoice
    : voiceOptions[0].id;

  return (
    <div className="shrink-0 bg-bg px-3 pb-3 pt-2 sm:px-6 sm:pb-4">
      <div className="mx-auto w-full max-w-3xl">
        {missingActiveKey && (
          <div className="mb-2.5 flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/8 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            <span>
              {activeGateway === 'groq'
                ? 'Connect your Groq API key in Settings to use Groq models.'
                : 'Connect your OpenRouter API key in Settings to start chatting.'}
            </span>
            <button
              type="button"
              onClick={() => openSettings('api')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-bg px-2.5 py-1 font-medium text-fg transition-colors hover:bg-surface-hover"
            >
              <Settings className="h-3.5 w-3.5" />
              Settings
            </button>
          </div>
        )}

        <form
          onSubmit={handleFormSubmit}
          className="rounded-2xl border border-border bg-surface-elevated p-2 shadow-sm transition-colors focus-within:border-accent/60"
        >
          {/* Image attachment previews */}
          {images.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2 px-1.5 pt-1">
              {images.map((img) => (
                <div
                  key={img.id}
                  className="group relative h-16 w-16 overflow-hidden rounded-xl border border-border"
                >
                  <img
                    src={img.url}
                    alt={img.name}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((item) => item.id !== img.id))}
                    aria-label={`Remove ${img.name}`}
                    className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900/75 text-white transition-colors hover:bg-zinc-900"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* TTS Voice selector */}
          {isTts && (
            <div className="mb-1.5 flex items-center gap-2 px-2.5 pt-1 text-xs text-fg-muted">
              <Volume2 className="h-3.5 w-3.5 text-pink-500" />
              <label htmlFor="tts-voice-select">Voice</label>
              <select
                id="tts-voice-select"
                value={currentVoice}
                onChange={(e) => updatePreferences({ ttsVoice: e.target.value })}
                className="rounded-lg border border-border bg-bg px-2 py-1 text-xs text-fg focus:border-accent focus:outline-none"
              >
                {voiceOptions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <label htmlFor="chat-composer" className="sr-only">
            Message Nexa AI
          </label>
          <textarea
            id="chat-composer"
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onCompositionEnd={(e) => {
              lastCompositionEndRef.current = e.timeStamp;
            }}
            placeholder={
              missingActiveKey
                ? activeGateway === 'groq'
                  ? 'Connect your Groq API key in Settings…'
                  : 'Connect your OpenRouter API key in Settings…'
                : isTts
                  ? 'Type text to convert into speech…'
                  : isStt
                    ? 'Tap the microphone to transcribe audio via Groq Whisper…'
                    : 'Message Nexa AI…'
            }
            disabled={disabled}
            rows={1}
            className="nexa-composer-input nexa-scroll max-h-48 w-full overflow-y-auto bg-transparent px-2.5 py-1.5 text-[0.95rem] leading-relaxed text-fg placeholder:text-fg-subtle focus:outline-none disabled:opacity-60"
          />

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleImageFiles}
            className="hidden"
          />
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*"
            onChange={handleAudioFileChange}
            className="hidden"
          />

          <div className="mt-1 flex items-center justify-between gap-2 px-1 pb-0.5">
            <div className="flex flex-wrap items-center gap-1 text-[11px] text-fg-subtle">
              {/* Attach image (Vision) */}
              {!isTts && !isStt && (
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  title={
                    supportsVision
                      ? 'Attach image for vision model'
                      : 'Attach image (best with Vision models)'
                  }
                  aria-label="Attach image"
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-surface-hover hover:text-fg ${
                    supportsVision ? 'text-sky-600 dark:text-sky-400' : 'text-fg-muted'
                  }`}
                >
                  <ImagePlus className="h-4 w-4" />
                </button>
              )}

              {/* Voice input (Groq Whisper STT) */}
              {(hasGroqApiKey || isStt) && !isTts && (
                <button
                  type="button"
                  onClick={handleToggleMic}
                  disabled={transcribing}
                  title={
                    recording
                      ? 'Stop recording and transcribe'
                      : 'Record audio (Groq Whisper STT)'
                  }
                  aria-label={recording ? 'Stop recording' : 'Record audio'}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-surface-hover ${
                    recording
                      ? 'bg-red-500/12 text-red-600 dark:text-red-400'
                      : 'text-fg-muted hover:text-fg'
                  }`}
                >
                  {transcribing ? (
                    <Loader2 className="h-4 w-4 animate-spin text-accent" />
                  ) : recording ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>
              )}

              {/* Tool Use toggle */}
              {supportsTools && !isTts && !isStt && (
                <button
                  type="button"
                  onClick={() => updatePreferences({ enableTools: !preferences.enableTools })}
                  aria-pressed={preferences.enableTools}
                  title="Toggle built-in client tools (date/time, calculator, JSON formatter)"
                  className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors ${
                    preferences.enableTools
                      ? 'border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                      : 'border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg'
                  }`}
                >
                  <Wrench className="h-3 w-3" />
                  <span className="hidden sm:inline">Tools</span>
                </button>
              )}

              {value.length > 0 && (
                <span className="ml-1 tabular-nums">{value.length.toLocaleString()} chars</span>
              )}
            </div>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generation"
                title="Stop generation"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-fg px-3 text-xs font-medium text-bg transition-opacity hover:opacity-90"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSend}
                aria-label={isTts ? 'Generate speech' : 'Send message'}
                title={isTts ? 'Generate speech' : 'Send message'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-surface-hover disabled:text-fg-subtle"
              >
                {isTts ? <Volume2 className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
              </button>
            )}
          </div>
        </form>

        <p className="mt-2 text-center text-[11px] text-fg-subtle">
          Requests are sent directly from your browser using your own API keys.
        </p>
      </div>
    </div>
  );
}
