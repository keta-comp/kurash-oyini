import React from 'react';
import {
  Clock,
  Coins,
  Gem,
  Home,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { getFighterById } from '../data/gameData';
import { GameMode, MatchResult, OnlineRole } from '../types/game';

interface ResultScreenProps {
  result: MatchResult;
  gameMode: GameMode;
  onlineRole?: OnlineRole;
  onRematch: () => void;
  onContinueTournament: () => void;
  onMainMenu: () => void;
}

const LaurelWingSvg: React.FC<{ flip?: boolean }> = ({ flip = false }) => (
  <svg
    viewBox="0 0 46 68"
    className={`w-8 h-12 md:w-10 md:h-14 shrink-0 drop-shadow-[0_2px_10px_rgba(234,179,73,0.4)] ${flip ? '-scale-x-100' : ''}`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="laurelGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fff3c4" />
        <stop offset="55%" stopColor="#eab349" />
        <stop offset="100%" stopColor="#a86811" />
      </linearGradient>
    </defs>
    <path
      d="M36 62 C20 52, 12 36, 16 14"
      fill="none"
      stroke="url(#laurelGold)"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <ellipse cx="13" cy="14" rx="4.2" ry="8" transform="rotate(-24 13 14)" fill="url(#laurelGold)" />
    <ellipse cx="22" cy="17" rx="3.8" ry="7.2" transform="rotate(24 22 17)" fill="url(#laurelGold)" />
    <ellipse cx="10" cy="27" rx="4.4" ry="8.2" transform="rotate(-38 10 27)" fill="url(#laurelGold)" />
    <ellipse cx="21" cy="29" rx="4" ry="7.4" transform="rotate(14 21 29)" fill="url(#laurelGold)" />
    <ellipse cx="12" cy="40" rx="4.4" ry="8.2" transform="rotate(-52 12 40)" fill="url(#laurelGold)" />
    <ellipse cx="23" cy="41" rx="4" ry="7.2" transform="rotate(-4 23 41)" fill="url(#laurelGold)" />
    <ellipse cx="19" cy="52" rx="4.2" ry="7.8" transform="rotate(-68 19 52)" fill="url(#laurelGold)" />
    <ellipse cx="29" cy="51" rx="3.8" ry="6.8" transform="rotate(-22 29 51)" fill="url(#laurelGold)" />
  </svg>
);

export const ResultScreen: React.FC<ResultScreenProps> = ({
  result,
  gameMode,
  onlineRole = 'none',
  onRematch,
  onContinueTournament,
  onMainMenu,
}) => {
  const winner = getFighterById(result.winnerId);
  const mySlot: 1 | 2 = gameMode === 'online' && onlineRole === 'guest' ? 2 : 1;
  const playerWon = result.winnerSlot === mySlot;
  const isVictoryBanner = gameMode === 'local2p' || playerWon;

  const mins = Math.floor(result.durationSeconds / 60);
  const secs = result.durationSeconds % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div className="relative z-10 w-full h-full flex items-end sm:items-center justify-center sm:justify-end pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 md:px-14 lg:px-20 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-0 pointer-events-none">
      {/* Contrast scrim: right-to-left on landscape & desktop, bottom-up on tall portrait */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#060a14]/96 via-[#060a14]/55 to-transparent sm:bg-gradient-to-l sm:from-[#060a14]/94 sm:via-[#060a14]/45 md:to-transparent pointer-events-none" />

      <div className="relative z-20 w-full max-w-[360px] sm:max-w-[395px] short:max-w-[360px] flex flex-col items-center pointer-events-auto">
        <div className="text-[10px] sm:text-[11px] md:text-xs uppercase tracking-[0.24em] text-amber-300/95 font-bold">
          {winner.name} · {winner.title}
        </div>

        <div className="mt-0.5 mb-2.5 sm:mb-4 short:mb-2 flex items-center justify-center gap-2">
          {isVictoryBanner && <LaurelWingSvg />}
          <h1 className="font-display text-3xl sm:text-4xl md:text-[52px] short:text-3xl font-extrabold gold-text tracking-wide leading-none drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]">
            {gameMode === 'local2p'
              ? `${result.winnerSlot}-O‘YINCHI G‘OLIB!`
              : playerWon
                ? 'G‘ALABA!'
                : 'MAG‘LUBIYAT'}
          </h1>
          {isVictoryBanner && <LaurelWingSvg flip />}
        </div>

        {/* Result Summary Card */}
        <div className="relative w-full dark-panel rounded-xl p-3.5 sm:p-5 short:p-3 mb-3 sm:mb-4 short:mb-2.5 overflow-hidden">
          <div className="absolute inset-x-10 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/90 to-transparent" />

          <h2 className="hidden sm:block short:hidden text-base font-bold text-amber-200 tracking-wide mb-3.5 border-b border-white/10 pb-2.5">
            Natija
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-1 short:grid-cols-2 gap-x-4 gap-y-2 sm:gap-y-2.5 short:gap-y-1.5 text-xs sm:text-sm short:text-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 sm:gap-2.5 text-slate-200">
                <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
                <span>Raund</span>
              </span>
              <span className="font-mono-num font-bold text-white">
                {result.p1Rounds} - {result.p2Rounds}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 sm:gap-2.5 text-slate-200">
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
                <span>Vaqt</span>
              </span>
              <span className="font-mono-num font-bold text-white">{formattedTime}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 sm:gap-2.5 text-slate-200">
                <Swords className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
                <span>Siltash / Chalish</span>
              </span>
              <span className="font-mono-num font-bold text-white">{result.strikesLanded}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 sm:gap-2.5 text-slate-200">
                <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
                <span>Usul</span>
              </span>
              <span className="font-mono-num font-bold text-white">
                {result.grapplesLanded + result.throwsLanded}
              </span>
            </div>
          </div>

          <div className="mt-2.5 sm:mt-4 short:mt-2 pt-2.5 sm:pt-3.5 short:pt-2 border-t border-white/10 flex items-center justify-between text-xs font-mono-num">
            <span className="text-slate-300 font-semibold">Mukofot:</span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                <Coins className="w-3.5 h-3.5" />+{result.coinsEarned}
              </span>
              <span className="inline-flex items-center gap-1 text-sky-300 font-bold">
                <Gem className="w-3.5 h-3.5" />+{result.gemsEarned}
              </span>
              <span className="text-emerald-300 font-bold">XP +{result.xpEarned}</span>
            </div>
          </div>
        </div>

        <div className="w-full flex flex-row sm:flex-col short:flex-row gap-2 sm:gap-2.5">
          {gameMode === 'tournament' ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onContinueTournament();
              }}
              className="gold-btn flex-1 sm:flex-none sm:w-full h-11 sm:h-12 short:h-10 rounded-lg font-extrabold text-xs sm:text-base short:text-xs text-[#1a1103] flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-transform active:scale-[0.98]"
            >
              <Trophy className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>Turnir jadvali</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onRematch();
              }}
              className="gold-btn flex-1 sm:flex-none sm:w-full h-11 sm:h-12 short:h-10 rounded-lg font-extrabold text-xs sm:text-base short:text-xs text-[#1a1103] flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-transform active:scale-[0.98]"
            >
              <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>Qayta o‘ynash</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onMainMenu();
            }}
            className="dark-card hover:border-amber-400/75 flex-1 sm:flex-none sm:w-full h-11 sm:h-12 short:h-10 rounded-lg font-semibold text-xs sm:text-base short:text-xs text-slate-100 flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Bosh menyu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
