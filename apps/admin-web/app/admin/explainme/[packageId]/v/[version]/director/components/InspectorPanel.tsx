'use client';

import { useState } from 'react';

type TtsOptions = {
  model?: string;
  voice?: string;
  languageCode?: string;
  stylePrompt?: string;
  speakingRate?: number;
  pitch?: number;
};

type Segment = {
  segmentId: string;
  role: string;
  startHintSec: number;
  durationSec: number;
  shot?: { type?: string; cameraPreset?: string; transitionIn?: string; transitionOut?: string };
  narrationText: string;
  subtitleText?: string;
  visualPlan?: { backgroundType?: string; assetPrompt?: string };
  overlays?: unknown[];
  imageUrl?: string;
  audioUrl?: string;
  ttsOptions?: TtsOptions;
};

const GEMINI_TTS_VOICES = [
  'Kore', 'Charon', 'Aoede', 'Puck', 'Leda', 'Callirrhoe', 'Zephyr',
  'Achernar', 'Achird', 'Algenib', 'Algieba', 'Alnilam', 'Autonoe', 'Despina',
  'Enceladus', 'Erinome', 'Fenrir', 'Gacrux', 'Iapetus', 'Laomedeia', 'Orus',
  'Pulcherrima', 'Rasalgethi', 'Sadachbia', 'Sadaltager', 'Schedar', 'Sulafat',
  'Umbriel', 'Vindemiatrix', 'Zubenelgenubi',
] as const;

const GEMINI_TTS_LANGUAGES = [
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-IN', label: 'English (India)' },
  { value: 'hi-IN', label: 'Hindi (India)' },
  { value: 'es-ES', label: 'Spanish (Spain)' },
  { value: 'fr-FR', label: 'French (France)' },
  { value: 'de-DE', label: 'German (Germany)' },
  { value: 'it-IT', label: 'Italian (Italy)' },
  { value: 'pt-BR', label: 'Portuguese (Brazil)' },
  { value: 'ja-JP', label: 'Japanese' },
  { value: 'ko-KR', label: 'Korean' },
  { value: 'ar-EG', label: 'Arabic (Egypt)' },
  { value: 'nl-NL', label: 'Dutch' },
  { value: 'id-ID', label: 'Indonesian' },
  { value: 'ta-IN', label: 'Tamil (India)' },
  { value: 'te-IN', label: 'Telugu (India)' },
  { value: 'th-TH', label: 'Thai' },
  { value: 'vi-VN', label: 'Vietnamese' },
];

type Props = {
  segment: Segment | null;
  onChange: (segment: Segment) => void;
  packageId: string;
  version: number;
  onGenerateImage: (segmentId: string, prompt?: string) => Promise<void>;
  onGenerateAudio: (segmentId: string) => Promise<void>;
};

export function InspectorPanel({ segment, onChange, packageId, version, onGenerateImage, onGenerateAudio }: Props) {
  const [generatingImage, setGeneratingImage] = useState(false);
  const [generatingAudio, setGeneratingAudio] = useState(false);

  if (!segment) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-white/10 bg-[#121827] p-4 text-white/62">
        Select a segment
      </div>
    );
  }

  const update = (partial: Partial<Segment>) => onChange({ ...segment, ...partial });
  const updateShot = (partial: NonNullable<Segment['shot']>) => update({ shot: { ...segment.shot, ...partial } });
  const updateTts = (partial: Partial<TtsOptions>) => {
    const currentTts = segment.ttsOptions ?? {};
    const updatedTts = { ...currentTts, ...partial };
    // Ensure model is always set
    if (!updatedTts.model) {
      updatedTts.model = 'gemini-2.5-flash-tts';
    }
    update({ ttsOptions: updatedTts });
  };

  const handleGenerateImage = async () => {
    if (!segment.visualPlan?.assetPrompt || generatingImage) return;
    setGeneratingImage(true);
    try {
      await onGenerateImage(segment.segmentId, segment.visualPlan.assetPrompt);
    } catch (error) {
      console.error('Failed to generate image:', error);
    } finally {
      setGeneratingImage(false);
    }
  };

  const handleGenerateAudio = async () => {
    if (!segment.narrationText || generatingAudio) return;
    setGeneratingAudio(true);
    try {
      await onGenerateAudio(segment.segmentId);
    } catch (error) {
      console.error('Failed to generate audio:', error);
    } finally {
      setGeneratingAudio(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-auto rounded-xl border border-white/10 bg-[#121827] p-3">
      <h2 className="mb-3 text-sm font-semibold text-white">Inspector</h2>

      <section className="mb-4 border-b border-white/10 pb-3">
        <p className="text-xs uppercase text-white/62">Segment</p>
        <p className="mt-1 text-sm text-white">
          {segment.role} — {segment.startHintSec.toFixed(1)}s → {(segment.startHintSec + segment.durationSec).toFixed(1)}s
        </p>
        <button type="button" className="mt-2 w-full rounded border border-white/20 py-1.5 text-xs hover:bg-white/10">
          Regenerate this segment
        </button>
      </section>

      <section className="mb-4 border-b border-white/10 pb-3">
        <p className="text-xs uppercase text-white/62">Shot & Camera</p>
        <div className="mt-2 flex gap-2">
          {(['FULL_TUTOR', 'HALF_TUTOR_VISUAL', 'FULL_VISUAL'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => updateShot({ type })}
              className={`rounded-lg border px-2 py-1.5 text-xs ${
                segment.shot?.type === type ? 'border-[#4F7CFF] bg-[#4F7CFF]/20' : 'border-white/20 hover:bg-white/5'
              }`}
            >
              {type.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
        <select
          className="mt-2 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
          value={segment.shot?.cameraPreset ?? ''}
          onChange={(e) => updateShot({ cameraPreset: e.target.value })}
        >
          <option value="">Camera preset</option>
          <option value="HalfRight">HalfRight</option>
          <option value="FullFront">FullFront</option>
        </select>
        <div className="mt-2 flex gap-2">
          <select
            className="flex-1 rounded border border-white/20 bg-white/5 px-2 py-1 text-xs"
            value={segment.shot?.transitionIn ?? 'CUT'}
            onChange={(e) => updateShot({ transitionIn: e.target.value })}
          >
            <option value="CUT">In: CUT</option>
            <option value="FADE">In: FADE</option>
            <option value="SLIDE">In: SLIDE</option>
          </select>
          <select
            className="flex-1 rounded border border-white/20 bg-white/5 px-2 py-1 text-xs"
            value={segment.shot?.transitionOut ?? 'CUT'}
            onChange={(e) => updateShot({ transitionOut: e.target.value })}
          >
            <option value="CUT">Out: CUT</option>
            <option value="FADE">Out: FADE</option>
            <option value="SLIDE">Out: SLIDE</option>
          </select>
        </div>
      </section>

      <section className="mb-4 border-b border-white/10 pb-3">
        <p className="text-xs uppercase text-white/62">Script & Subtitle</p>
        <textarea
          className="mt-2 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
          rows={3}
          value={segment.narrationText}
          onChange={(e) => update({ narrationText: e.target.value })}
          placeholder="Narration"
        />
        <p className="mt-3 text-xs uppercase text-white/62">Voice (TTS)</p>
        <div className="mt-1">
          <label className="block text-xs text-white/62">Model</label>
          <select
            className="mt-0.5 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
            value={segment.ttsOptions?.model ?? 'gemini-2.5-flash-tts'}
            onChange={(e) => updateTts({ model: e.target.value })}
          >
            <option value="gemini-2.5-flash-tts">Gemini 2.5 Flash TTS (Default)</option>
            <option value="gemini-2.5-pro-tts">Gemini 2.5 Pro TTS</option>
            <option value="gemini-2.5-flash-lite-preview-tts">Gemini 2.5 Flash Lite (Preview)</option>
          </select>
        </div>
        <div className="mt-1 grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs text-white/62">Voice</label>
            <select
              className="mt-0.5 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
              value={segment.ttsOptions?.voice ?? 'Kore'}
              onChange={(e) => updateTts({ voice: e.target.value })}
            >
              {GEMINI_TTS_VOICES.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-white/62">Language</label>
            <select
              className="mt-0.5 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
              value={segment.ttsOptions?.languageCode ?? 'en-US'}
              onChange={(e) => updateTts({ languageCode: e.target.value })}
            >
              {GEMINI_TTS_LANGUAGES.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-2 flex gap-2">
          <div className="flex-1">
            <label className="block text-xs text-white/62">Speaking rate (0.25–4)</label>
            <input
              type="number"
              min={0.25}
              max={4}
              step={0.1}
              className="mt-0.5 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
              value={segment.ttsOptions?.speakingRate ?? 1}
              onChange={(e) => updateTts({ speakingRate: Number(e.target.value) || 1 })}
            />
          </div>
          <div className="flex-1">
            <label className="block text-xs text-white/62">Pitch (-20–20)</label>
            <input
              type="number"
              min={-20}
              max={20}
              step={0.5}
              className="mt-0.5 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
              value={segment.ttsOptions?.pitch ?? 0}
              onChange={(e) => updateTts({ pitch: Number(e.target.value) || 0 })}
            />
          </div>
        </div>
        <div className="mt-2">
          <label className="block text-xs text-white/62">Style prompt (optional)</label>
          <input
            type="text"
            className="mt-0.5 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
            value={segment.ttsOptions?.stylePrompt ?? ''}
            onChange={(e) => updateTts({ stylePrompt: e.target.value })}
            placeholder="e.g. Say in a friendly, educational tone"
          />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateAudio}
            disabled={generatingAudio || !segment.narrationText}
            className="flex flex-1 items-center justify-center gap-2 rounded border border-white/20 py-1.5 text-xs hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {generatingAudio ? (
              <>
                <svg className="h-3 w-3 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Generating...
              </>
            ) : (
              <>
                {segment.audioUrl ? (
                  <>
                    <svg className="h-3 w-3 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Audio Ready
                  </>
                ) : (
                  'Generate Audio'
                )}
              </>
            )}
          </button>
        </div>
        <textarea
          className="mt-2 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
          rows={2}
          value={segment.subtitleText ?? ''}
          onChange={(e) => update({ subtitleText: e.target.value })}
          placeholder="Subtitle"
        />
      </section>

      <section className="mb-4 border-b border-white/10 pb-3">
        <p className="text-xs uppercase text-white/62">Visuals</p>
        <select
          className="mt-2 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
          value={segment.visualPlan?.backgroundType ?? 'IMAGE'}
          onChange={(e) => update({ visualPlan: { ...segment.visualPlan, backgroundType: e.target.value as 'IMAGE' | 'VIDEO' } })}
        >
          <option value="IMAGE">IMAGE</option>
          <option value="VIDEO">VIDEO</option>
        </select>
        <input
          type="text"
          className="mt-2 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
          value={segment.visualPlan?.assetPrompt ?? ''}
          onChange={(e) => update({ visualPlan: { ...segment.visualPlan, assetPrompt: e.target.value } })}
          placeholder="Asset prompt"
        />
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateImage}
            disabled={generatingImage || !segment.visualPlan?.assetPrompt}
            className="flex flex-1 items-center justify-center gap-2 rounded border border-white/20 py-1.5 text-xs hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {generatingImage ? (
              <>
                <svg className="h-3 w-3 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Generating...
              </>
            ) : (
              <>
                {segment.imageUrl ? (
                  <>
                    <svg className="h-3 w-3 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Image Ready
                  </>
                ) : (
                  'Generate Image'
                )}
              </>
            )}
          </button>
        </div>
      </section>

      <section>
        <p className="text-xs uppercase text-white/62">Validation</p>
        <p className="mt-1 text-xs text-white/62">Edit and save to see validation.</p>
      </section>
    </div>
  );
}
