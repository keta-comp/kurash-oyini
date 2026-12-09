import React from 'react';
import { ArrowLeft, Coins, Gem, Maximize2, Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { toggleFullscreenLandscape } from './LandscapeGate';

interface TopBarProps {
  title: string;
  coins: number;
  gems: number;
  soundEnabled: boolean;
  onBack?: () => void;
  onToggleSound: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  coins,
  gems,
  soundEnabled,
  onBack,
  onToggleSound,
}) => {
  return (
    <header className="relative z-20 flex items-center justify-between gap-2 sm:gap-3 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:py-3.5 short:py-1.5 bg-gradient-to-b from-[#070a13]/96 via-[#090e1b]/86 to-transparent">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-amber-400/35 to-transparent" />
      <div className="flex items-center gap-2 min-w-[40px] sm:min-w-[140px]">
        {onBack && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onBack();
            }}
            className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 short:w-8 short:h-8 rounded-lg dark-card text-amber-200 hover:border-amber-400 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer shrink-0"
            aria-label="Orqaga"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        )}
      </div>

      <h1 className="font-display text-sm sm:text-2xl md:text-3xl short:text-lg font-bold tracking-wider gold-text uppercase text-center whitespace-nowrap truncate">
        {title}
      </h1>

      <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 min-w-[40px] sm:min-w-[140px] shrink-0">
        <div className="flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 short:py-1 rounded-lg dark-card text-[11px] sm:text-sm short:text-xs font-mono-num whitespace-nowrap">
          <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
          <span className="text-amber-100 font-semibold">{coins.toLocaleString('en-US').replace(/,/g, ' ')}</span>
        </div>
        <div className="flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 short:py-1 rounded-lg dark-card text-[11px] sm:text-sm short:text-xs font-mono-num whitespace-nowrap">
          <Gem className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 shrink-0" />
          <span className="text-sky-100 font-semibold">{gems}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            void toggleFullscreenLandscape();
          }}
          className="hidden sm:flex short:flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 short:w-8 short:h-8 rounded-lg dark-card text-amber-200 hover:border-amber-400 cursor-pointer shrink-0"
          aria-label="To‘liq ekran"
        >
          <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
        <button
          type="button"
          onClick={onToggleSound}
          className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 short:w-8 short:h-8 rounded-lg dark-card text-slate-200 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer shrink-0"
          aria-label={soundEnabled ? 'Ovozni o‘chirish' : 'Ovozni yoqish'}
        >
          {soundEnabled ? <Volume2 className="w-4 h-4 text-amber-300" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
        </button>
      </div>
    </header>
  );
};
