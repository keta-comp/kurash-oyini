import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Gauge,
  Maximize2,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { WRESTLING_TECHNIQUES } from '../data/wrestlingTechniques';
import { CombatCallout, WrestlingTechniqueId } from '../types/game';
import { toggleFullscreenLandscape } from './LandscapeGate';

export type TrainingDemoId = WrestlingTechniqueId | 'siltash' | 'chalish';

interface TrainingItemMeta {
  id: TrainingDemoId;
  badge: string;
  shortName: string;
  title: string;
  gradeLabel: string;
  gradeTone: string;
  tip: string;
}

const TECHNIQUE_TIPS: Record<TrainingDemoId, { gradeLabel: string; gradeTone: string; tip: string }> = {
  yelkadan_oshirish: {
    gradeLabel: 'HALOL · +10',
    gradeTone: 'text-amber-300 border-amber-400/50 bg-amber-500/15',
    tip: 'Raqibning yengidan tortib orqangizni bering va yelka osha oldinga aylantirib tashlang.',
  },
  belidan_oshirish: {
    gradeLabel: 'YONBOSH · +7',
    gradeTone: 'text-emerald-300 border-emerald-400/50 bg-emerald-500/15',
    tip: 'Belbog‘ va yoqadan mahkam tutib, sonni raqib beliga tirab oshirib uloqtiring.',
  },
  oyoqdan_chalish: {
    gradeLabel: 'CHALA · +5',
    gradeTone: 'text-sky-300 border-sky-400/50 bg-sky-500/15',
    tip: 'Tashqi oyog‘ingiz bilan raqib oyog‘ini orqaga ilib, yuqori tanani itaring.',
  },
  oyoqni_supurish: {
    gradeLabel: 'CHALA · +5',
    gradeTone: 'text-sky-300 border-sky-400/50 bg-sky-500/15',
    tip: 'Qadam tashlayotgan paytda tovon bilan to‘pig‘idan tez supurib muvozanatni buzing.',
  },
  kotarib_uloqtirish: {
    gradeLabel: 'HALOL · +10',
    gradeTone: 'text-amber-300 border-amber-400/50 bg-amber-500/15',
    tip: 'Belbog‘dan ikki qo‘llab dast ko‘taring va yon tomonga aylantirib gilamga bosing.',
  },
  yon_tomonga: {
    gradeLabel: 'YONBOSH · +7',
    gradeTone: 'text-emerald-300 border-emerald-400/50 bg-emerald-500/15',
    tip: 'Yon tomonga tushib, raqibni o‘zingizdan oshirib yonbosh holatida yiqiting.',
  },
  orqaga_yiqitish: {
    gradeLabel: 'YONBOSH · +7',
    gradeTone: 'text-emerald-300 border-emerald-400/50 bg-emerald-500/15',
    tip: 'Oldinga bosib kirib, raqibning bir oyog‘ini to‘sib orqaga chalqancha yiqiting.',
  },
  muvozanatdan_chiqarish: {
    gradeLabel: 'MUVOZANAT',
    gradeTone: 'text-cyan-300 border-cyan-400/50 bg-cyan-500/15',
    tip: 'Yaxtadan keskin tortib silkitish orqali raqib muvozanatini tushiring — katta tashlashga yo‘l ochadi.',
  },
  quloqdan_olish: {
    gradeLabel: 'HALOL · +10',
    gradeTone: 'text-amber-300 border-amber-400/50 bg-amber-500/15',
    tip: 'Milliy kurashning mashhur usuli: quloq-yoqa tarafdan tortib chuqur kirib halol tashlang.',
  },
  tizzalab_yiqitish: {
    gradeLabel: 'YONBOSH · +7',
    gradeTone: 'text-emerald-300 border-emerald-400/50 bg-emerald-500/15',
    tip: 'Bir tizzaga tez tushib og‘irlik markazini pasaytiring va raqibni oldinga ag‘daring.',
  },
  ichdan_chil: {
    gradeLabel: 'CHALA · +5',
    gradeTone: 'text-sky-300 border-sky-400/50 bg-sky-500/15',
    tip: 'Oyoqni ichki tomondan ilib ko‘taring va bir vaqtda yoqadan orqaga bosing.',
  },
  belbogdan_siltash: {
    gradeLabel: 'HALOL · +10',
    gradeTone: 'text-amber-300 border-amber-400/50 bg-amber-500/15',
    tip: 'Belbog‘dan kuchli ko‘tarib chap tomonga keskin siltab gilamga yopishtiring.',
  },
  siltash: {
    gradeLabel: 'TAYYORLOV',
    gradeTone: 'text-sky-300 border-sky-400/50 bg-sky-500/15',
    tip: 'Yaxtadan tortib muvozanatni buzing; muvozanat past bo‘lsa raqibni yiqitadi.',
  },
  chalish: {
    gradeLabel: 'TAYYORLOV',
    gradeTone: 'text-orange-300 border-orange-400/50 bg-orange-500/15',
    tip: 'Yuqoridan ushlab turib pastdan oyoqni iling va raqibni tezda qulating.',
  },
};

interface TrainingScreenProps {
  soundEnabled: boolean;
  callouts: CombatCallout[];
  onToggleSound: () => void;
  onTriggerDemo: (demoId: TrainingDemoId) => void;
  onResetPositions: () => void;
  onSpeedChange: (scale: 0.5 | 1) => void;
  onBack: () => void;
}

export const TrainingScreen: React.FC<TrainingScreenProps> = ({
  soundEnabled,
  callouts,
  onToggleSound,
  onTriggerDemo,
  onResetPositions,
  onSpeedChange,
  onBack,
}) => {
  const [selectedId, setSelectedId] = useState<TrainingDemoId>('yelkadan_oshirish');
  const [speed, setSpeed] = useState<0.5 | 1>(1);

  const items: TrainingItemMeta[] = useMemo(() => {
    const base: TrainingItemMeta[] = WRESTLING_TECHNIQUES.map((t) => {
      const meta = TECHNIQUE_TIPS[t.id];
      return {
        id: t.id,
        badge: String(t.keyNum),
        shortName: t.shortName,
        title: `${t.keyNum}. ${t.name}`,
        gradeLabel: meta.gradeLabel,
        gradeTone: meta.gradeTone,
        tip: meta.tip,
      };
    });
    base.push(
      {
        id: 'siltash',
        badge: 'J',
        shortName: 'Siltash',
        title: 'Siltash (Yoqadan tortish)',
        ...TECHNIQUE_TIPS.siltash,
      },
      {
        id: 'chalish',
        badge: 'L',
        shortName: 'Chalish',
        title: 'Chalish (Oyoqdan ilish)',
        ...TECHNIQUE_TIPS.chalish,
      },
    );
    return base;
  }, []);

  const activeItem = items.find((item) => item.id === selectedId) ?? items[0];

  const handleToggleSpeed = () => {
    soundEngine.playUiClick();
    const next: 0.5 | 1 = speed === 1 ? 0.5 : 1;
    setSpeed(next);
    onSpeedChange(next);
  };

  return (
    <div className="relative z-10 w-full h-full flex flex-col justify-between pointer-events-none select-none">
      {/* Compact Top Bar */}
      <header className="relative z-20 flex items-center justify-between gap-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.45rem,env(safe-area-inset-top))] pb-1.5 sm:py-3 short:py-1.5 bg-gradient-to-b from-[#070a13]/92 via-[#090e1b]/70 to-transparent pointer-events-auto">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onBack();
            }}
            className="flex items-center justify-center min-w-[44px] min-h-[44px] short:min-w-[40px] short:min-h-[40px] rounded-lg dark-card text-amber-200 hover:border-amber-400 cursor-pointer shrink-0"
            aria-label="Orqaga"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-xl short:text-base font-bold tracking-wider gold-text uppercase truncate">
              MASHG‘ULOT
            </h1>
            <p className="hidden sm:block short:hidden text-[11px] text-slate-300 truncate">
              Usul ustiga bosing — polvon darhol o‘sha usulni bajarib ko‘rsatadi
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleSpeed}
            className={`min-h-[44px] short:min-h-[40px] px-2.5 sm:px-3.5 rounded-lg border text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              speed === 0.5
                ? 'bg-sky-500/25 border-sky-300 text-sky-200'
                : 'dark-card text-slate-100 hover:border-amber-400'
            }`}
            aria-label="Tezlikni almashtirish"
          >
            <Gauge className="w-4 h-4 text-sky-300 shrink-0" />
            <span>{speed === 0.5 ? '0.5x Sekin' : '1x Tez'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onResetPositions();
            }}
            className="min-w-[44px] min-h-[44px] short:min-w-[40px] short:min-h-[40px] px-2.5 sm:px-3 rounded-lg dark-card text-xs sm:text-sm font-semibold text-amber-200 hover:border-amber-400 flex items-center justify-center gap-1.5 cursor-pointer"
            aria-label="Tiklash"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline short:hidden">Tiklash</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              void toggleFullscreenLandscape();
            }}
            className="hidden sm:flex short:flex items-center justify-center min-w-[44px] min-h-[44px] short:min-w-[40px] short:min-h-[40px] rounded-lg dark-card text-amber-200 hover:border-amber-400 cursor-pointer shrink-0"
            aria-label="To‘liq ekran"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="flex items-center justify-center min-w-[44px] min-h-[44px] short:min-w-[40px] short:min-h-[40px] rounded-lg dark-card text-slate-200 hover:border-amber-400 cursor-pointer shrink-0"
            aria-label={soundEnabled ? 'Ovozni o‘chirish' : 'Ovozni yoqish'}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-amber-300" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
          </button>
        </div>
      </header>

      {/* Open Central 3D Viewport with World Callouts & Compact Coaching Tip Card */}
      <div className="relative flex-1 overflow-hidden">
        {callouts.map((c) => (
          <div
            key={c.id}
            className="animate-callout absolute pointer-events-none text-center"
            style={{ left: `${c.xPercent}%`, top: `${c.yPercent}%` }}
          >
            <div
              className="font-display text-lg sm:text-2xl font-extrabold drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]"
              style={{ color: c.color }}
            >
              {c.text}
            </div>
            {c.subtext && (
              <div className="text-[11px] font-bold tracking-widest text-amber-200 uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                {c.subtext}
              </div>
            )}
          </div>
        ))}

        {/* Compact Top-Left Coaching Guide Card (kept unobtrusive so 3D wrestlers remain huge & clear) */}
        <div className="pl-[max(0.75rem,env(safe-area-inset-left))] pt-1 sm:pl-6 max-w-[270px] sm:max-w-xs short:max-w-[250px]">
          <div className="dark-panel panel-gold-edge rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5 short:py-1.5 border-amber-400/45">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs sm:text-sm short:text-xs font-bold text-white truncate">
                {activeItem.title}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded border font-mono-num text-[9.5px] sm:text-[10px] font-bold shrink-0 ${activeItem.gradeTone}`}
              >
                {activeItem.gradeLabel}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs short:text-[10.5px] text-slate-200 leading-snug mt-1 line-clamp-2">
              {activeItem.tip}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Thumb-Zone Dock: Tapping any technique card immediately demonstrates it in 3D */}
      <div className="relative z-20 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.55rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-4 short:pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-2 bg-gradient-to-t from-[#060a14]/95 via-[#060a14]/80 to-transparent pointer-events-auto">
        <div className="w-full min-w-0 overflow-x-auto touch-pan-x pb-0.5">
          <div className="flex items-stretch gap-1.5 sm:gap-2 w-max">
            {items.map((item) => {
              const isSelected = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSelectedId(item.id);
                    onTriggerDemo(item.id);
                  }}
                  className={`min-h-[50px] sm:min-h-[56px] short:min-h-[46px] min-w-[112px] sm:min-w-[132px] px-3 py-1.5 rounded-xl border text-left transition-all active:scale-[0.97] cursor-pointer flex flex-col justify-center shrink-0 ${
                    isSelected
                      ? 'dark-card-active text-white'
                      : 'dark-card text-slate-200 hover:border-amber-400/75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-amber-400/20 border border-amber-300/45 font-mono-num text-[10px] font-bold text-amber-200 shrink-0">
                      {item.badge}
                    </span>
                    <span className="text-[9.5px] font-bold text-amber-300/90 truncate">
                      {item.gradeLabel.split('·')[0].trim()}
                    </span>
                  </div>
                  <div className="text-xs sm:text-[13px] font-bold truncate mt-1">
                    {item.shortName}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
