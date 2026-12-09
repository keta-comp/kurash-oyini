import React from 'react';
import { ChevronLeft, ChevronRight, Flame, Landmark, Shield } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ARENAS } from '../data/gameData';
import { ArenaId } from '../types/game';
import { TopBar } from './TopBar';

interface ArenaSelectScreenProps {
  coins: number;
  gems: number;
  soundEnabled: boolean;
  selectedArenaId: ArenaId;
  onToggleSound: () => void;
  onBack: () => void;
  onSelectArena: (id: ArenaId) => void;
  onConfirm: () => void;
}

export const ArenaSelectScreen: React.FC<ArenaSelectScreenProps> = ({
  coins,
  gems,
  soundEnabled,
  selectedArenaId,
  onToggleSound,
  onBack,
  onSelectArena,
  onConfirm,
}) => {
  const arenaIcons: Record<ArenaId, React.ReactNode> = {
    sport_zali: <Shield className="w-10 h-10 text-sky-300" />,
    aqsham_maydani: <Flame className="w-10 h-10 text-amber-300" />,
    kegeyli_arenasi: <Landmark className="w-10 h-10 text-amber-200" />,
  };

  const currentIdx = ARENAS.findIndex((a) => a.id === selectedArenaId);

  const stepArena = (dir: -1 | 1) => {
    soundEngine.playUiClick();
    const next = (currentIdx + dir + ARENAS.length) % ARENAS.length;
    onSelectArena(ARENAS[next].id);
  };

  return (
    <div className="relative z-10 w-full h-full flex flex-col justify-between pointer-events-none">
      <div className="absolute inset-x-0 bottom-0 h-72 short:h-48 bg-gradient-to-t from-[#070b14]/95 via-[#070b14]/65 to-transparent pointer-events-none" />

      <div className="pointer-events-auto">
        <TopBar
          title="ARENANI TANLASH"
          coins={coins}
          gems={gems}
          soundEnabled={soundEnabled}
          onBack={onBack}
          onToggleSound={onToggleSound}
        />
      </div>

      {/* Bottom Docked Arena Cards so the rotating 3D arena fills the upper viewport */}
      <div className="relative z-20 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] short:pb-[max(0.45rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-2.5 sm:gap-5 short:gap-2 pointer-events-auto">
        <div className="w-full max-w-4xl flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => stepArena(-1)}
            className="hidden sm:flex items-center justify-center w-11 h-11 short:w-9 short:h-9 rounded-full dark-card text-amber-300 hover:border-amber-400 cursor-pointer shrink-0"
            aria-label="Oldingi arena"
          >
            <ChevronLeft className="w-6 h-6 short:w-5 short:h-5" />
          </button>

          <div className="flex-1 grid grid-cols-3 gap-2 sm:gap-4 short:gap-2">
            {ARENAS.map((arena) => {
              const active = arena.id === selectedArenaId;
              return (
                <button
                  key={arena.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onSelectArena(arena.id);
                  }}
                  className={`panel-gold-edge rounded-xl p-2 sm:p-4 short:p-2 text-left transition-all cursor-pointer flex flex-col justify-between overflow-hidden ${
                    active ? 'dark-card-active' : 'dark-card hover:border-amber-400/70'
                  }`}
                >
                  <div
                    className="relative h-14 sm:h-24 short:h-11 rounded-lg mb-2 sm:mb-3 short:mb-1.5 flex items-center justify-center border border-amber-300/20 overflow-hidden"
                    style={{
                      background: `linear-gradient(180deg, ${arena.skyTop} 0%, ${arena.skyBottom} 100%)`,
                    }}
                  >
                    <div className="absolute inset-x-0 bottom-0 h-6 sm:h-8 short:h-4 bg-gradient-to-t from-black/45 to-transparent" />
                    <div className="relative w-10 h-10 sm:w-14 sm:h-14 short:w-8 short:h-8 rounded-full bg-black/30 border border-amber-200/30 flex items-center justify-center scale-75 sm:scale-100 short:scale-65">
                      {arenaIcons[arena.id]}
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-xs sm:text-base short:text-xs font-bold text-white leading-tight truncate">
                      {arena.name}
                    </div>
                    <div className="text-[10px] sm:text-xs short:text-[10px] text-amber-300 font-medium truncate mt-0.5">
                      {arena.subtitle}
                    </div>
                    <p className="hidden md:line-clamp-2 short:hidden text-[11px] text-slate-300 mt-1.5">
                      {arena.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => stepArena(1)}
            className="hidden sm:flex items-center justify-center w-11 h-11 short:w-9 short:h-9 rounded-full dark-card text-amber-300 hover:border-amber-400 cursor-pointer shrink-0"
            aria-label="Keyingi arena"
          >
            <ChevronRight className="w-6 h-6 short:w-5 short:h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onConfirm();
          }}
          className="gold-btn w-full sm:w-auto px-10 sm:px-12 h-12 short:h-10 rounded-lg font-extrabold text-[#1a1103] text-base short:text-sm tracking-wide cursor-pointer"
        >
          Bellashuvni boshlash
        </button>
      </div>
    </div>
  );
};
