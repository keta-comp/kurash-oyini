import React, { useEffect } from 'react';
import { getArenaById, getFighterById } from '../data/gameData';
import { ArenaId } from '../types/game';
import { FighterPortrait, KuresCrestSvg } from './FighterPortrait';

interface VsScreenProps {
  p1Id: string;
  p2Id: string;
  arenaId: ArenaId;
  onStartCombat: () => void;
}

export const VsScreen: React.FC<VsScreenProps> = ({ p1Id, p2Id, arenaId, onStartCombat }) => {
  const f1 = getFighterById(p1Id);
  const f2 = getFighterById(p2Id);
  const arena = getArenaById(arenaId);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onStartCombat();
    }, 2100);
    return () => window.clearTimeout(timer);
  }, [onStartCombat]);

  return (
    <div
      className="relative z-10 w-full h-full flex flex-col justify-between items-center pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] short:py-2 px-3 sm:px-6 cursor-pointer"
      onClick={onStartCombat}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-[#070b14]/80 via-transparent to-[#070b14]/90 pointer-events-none" />

      {/* Top Crest & Arena */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <KuresCrestSvg className="w-20 h-10 sm:w-24 sm:h-12 short:w-14 short:h-7" />
        <div className="font-display text-xl sm:text-2xl md:text-3xl short:text-lg font-bold gold-text tracking-wider">
          MILLIY KURASH
        </div>
        <div className="text-[11px] sm:text-xs short:text-[10px] text-amber-200/80 uppercase tracking-[0.22em] mt-0.5 sm:mt-1">
          {arena.name} · {arena.subtitle}
        </div>
      </div>

      {/* Center VS Callout */}
      <div className="relative z-10 flex items-center justify-center">
        <div className="font-display text-5xl sm:text-7xl md:text-8xl short:text-5xl font-extrabold gold-text drop-shadow-[0_6px_28px_rgba(234,179,73,0.65)]">
          VS
        </div>
      </div>

      {/* Bottom Fighter Nameplates */}
      <div className="relative z-10 w-full max-w-4xl flex items-center justify-between gap-2.5 sm:gap-4 pb-2 sm:pb-4 short:pb-1">
        <div className="relative flex-1 min-w-0 dark-panel rounded-xl py-2 sm:py-2.5 short:py-1.5 px-2.5 sm:px-4 border-blue-400/50 overflow-hidden flex items-center gap-2.5 sm:gap-3">
          <div className="absolute inset-x-3 sm:inset-x-4 top-0 h-[2px] bg-gradient-to-r from-blue-400/80 via-blue-300/60 to-transparent" />
          <div className="w-11 h-11 sm:w-14 sm:h-14 short:w-9 short:h-9 rounded-lg overflow-hidden border border-blue-400/60 shrink-0">
            <FighterPortrait fighter={f1} />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] sm:text-[11px] text-blue-300 font-semibold uppercase tracking-wider truncate">
              {f1.title}
            </div>
            <div className="font-display text-base sm:text-2xl md:text-3xl short:text-lg font-bold text-white truncate">
              {f1.name}
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-300 font-medium px-2 whitespace-nowrap hidden sm:block">
          Boshlash uchun bosing
        </div>

        <div className="relative flex-1 min-w-0 dark-panel rounded-xl py-2 sm:py-2.5 short:py-1.5 px-2.5 sm:px-4 text-right border-emerald-400/50 overflow-hidden flex items-center justify-end gap-2.5 sm:gap-3">
          <div className="absolute inset-x-3 sm:inset-x-4 top-0 h-[2px] bg-gradient-to-l from-emerald-400/80 via-emerald-300/60 to-transparent" />
          <div className="min-w-0">
            <div className="text-[10px] sm:text-[11px] text-emerald-300 font-semibold uppercase tracking-wider truncate">
              {f2.title}
            </div>
            <div className="font-display text-base sm:text-2xl md:text-3xl short:text-lg font-bold text-white truncate">
              {f2.name}
            </div>
          </div>
          <div className="w-11 h-11 sm:w-14 sm:h-14 short:w-9 short:h-9 rounded-lg overflow-hidden border border-emerald-400/60 shrink-0">
            <FighterPortrait fighter={f2} />
          </div>
        </div>
      </div>
    </div>
  );
};
