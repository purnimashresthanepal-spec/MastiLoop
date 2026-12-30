import React from 'react';
import { RotateCcw } from 'lucide-react';
import {
  BEAUTY_PRESETS,
  hasBeautyEdits,
  type BeautyPreset,
  type PhotoEditState,
} from '../../utils/photoEditorLogic';

interface BeautyPanelProps {
  edit: PhotoEditState;
  onChange: (patch: Partial<PhotoEditState>) => void;
  previewSrc?: string | null;
  onTap?: () => void;
}

const SLIDERS: Array<{
  key: 'beautySmooth' | 'beautyGlow' | 'beautyTone' | 'beautyRosy';
  label: string;
  hint: string;
  accent: string;
}> = [
  { key: 'beautySmooth', label: 'Clear Skin', hint: 'Smooth', accent: 'accent-[#F4A28C]' },
  { key: 'beautyGlow', label: 'Skin Glow', hint: 'Radiant', accent: 'accent-[#FFD166]' },
  { key: 'beautyTone', label: 'Brighten', hint: 'Natural', accent: 'accent-[#FDE2E4]' },
  { key: 'beautyRosy', label: 'Rosy Blush', hint: 'Fresh', accent: 'accent-[#FF8FAB]' },
];

export const BeautyPanel: React.FC<BeautyPanelProps> = ({
  edit,
  onChange,
  previewSrc,
  onTap,
}) => {
  const smooth = edit.beautySmooth ?? 0;
  const glow = edit.beautyGlow ?? 0;
  const tone = edit.beautyTone ?? 0;
  const rosy = edit.beautyRosy ?? 0;
  const activeAny = hasBeautyEdits(edit);

  const isPresetActive = (p: BeautyPreset) =>
    smooth === p.beautySmooth &&
    glow === p.beautyGlow &&
    tone === p.beautyTone &&
    rosy === p.beautyRosy;

  return (
    <div className="space-y-2.5" data-testid="beauty-panel">
      {/* One-tap Natural Beauty Presets */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {BEAUTY_PRESETS.map((preset) => {
          const active = isPresetActive(preset);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onChange({
                  beautySmooth: preset.beautySmooth,
                  beautyGlow: preset.beautyGlow,
                  beautyTone: preset.beautyTone,
                  beautyRosy: preset.beautyRosy,
                });
                onTap?.();
              }}
              className={`flex shrink-0 flex-col items-center gap-1 rounded-xl border p-1 transition ${
                active
                  ? 'border-[#FF9AB2] bg-[#FF9AB2]/20'
                  : 'border-white/10 bg-white/5 hover:border-white/25'
              }`}
            >
              <div className="relative h-12 w-12 overflow-hidden rounded-lg">
                {previewSrc ? (
                  <>
                    <img
                      src={previewSrc}
                      alt={preset.label}
                      style={{
                        filter:
                          preset.beautyTone > 0
                            ? `brightness(${(1 + preset.beautyTone * 0.0018).toFixed(2)}) saturate(${(1 + preset.beautyRosy * 0.0015).toFixed(2)})`
                            : 'none',
                      }}
                      className="h-full w-full object-cover"
                    />
                    {preset.beautySmooth > 0 && (
                      <img
                        src={previewSrc}
                        alt=""
                        aria-hidden="true"
                        style={{
                          filter: `blur(${(preset.beautySmooth * 0.045).toFixed(1)}px)`,
                          opacity: Math.min(0.45, preset.beautySmooth / 190),
                        }}
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                    )}
                    {preset.beautyGlow > 0 && (
                      <div
                        aria-hidden="true"
                        style={{
                          background: `radial-gradient(circle at 50% 35%, rgba(255,240,224,${((preset.beautyGlow / 100) * 0.48).toFixed(2)}) 0%, rgba(255,190,175,0) 75%)`,
                          mixBlendMode: 'soft-light',
                        }}
                        className="pointer-events-none absolute inset-0"
                      />
                    )}
                    {preset.beautyRosy > 0 && (
                      <div
                        aria-hidden="true"
                        style={{
                          backgroundColor: `rgba(255,148,174,${((preset.beautyRosy / 100) * 0.25).toFixed(2)})`,
                          mixBlendMode: 'soft-light',
                        }}
                        className="pointer-events-none absolute inset-0"
                      />
                    )}
                  </>
                ) : (
                  <div className={`h-full w-full bg-gradient-to-br ${preset.accent}`} />
                )}
              </div>
              <span className="max-w-[58px] truncate text-[10px] font-semibold text-white/90">
                {preset.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Natural Beauty Sliders */}
      <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {SLIDERS.map((s) => {
          const val = edit[s.key] ?? 0;
          return (
            <label key={s.key} className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-white/90">
                  {s.label} <span className="font-normal text-white/45">· {s.hint}</span>
                </span>
                <span className="tabular-nums font-semibold text-[#FFC2D4]">{val}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={val}
                onChange={(e) => onChange({ [s.key]: Number(e.target.value) })}
                aria-label={s.label}
                className={`h-1.5 w-full ${s.accent}`}
              />
            </label>
          );
        })}
      </div>

      {activeAny && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              onChange({
                beautySmooth: 0,
                beautyGlow: 0,
                beautyTone: 0,
                beautyRosy: 0,
              });
              onTap?.();
            }}
            className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/80 hover:bg-white/20"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset beauty
          </button>
        </div>
      )}
    </div>
  );
};
