import React from 'react';
import { Play, Trophy } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { getFighterById } from '../data/gameData';
import { TournamentMatch, TournamentState } from '../types/game';
import { FighterPortrait } from './FighterPortrait';
import { TopBar } from './TopBar';

interface TournamentScreenProps {
  coins: number;
  gems: number;
  soundEnabled: boolean;
  tournament: TournamentState;
  onToggleSound: () => void;
  onBack: () => void;
  onStartNextMatch: () => void;
  onRestartTournament: () => void;
}

const MatchSlot: React.FC<{
  match: TournamentMatch;
  playerFighterId: string;
}> = ({ match, playerFighterId }) => {
  const fA = match.fighterAId ? getFighterById(match.fighterAId) : null;
  const fB = match.fighterBId ? getFighterById(match.fighterBId) : null;

  const renderRow = (f: ReturnType<typeof getFighterById> | null) => {
    const isPlayer = f?.id === playerFighterId;
    const isWinner = f && match.winnerId === f.id;
    return (
      <div
        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border ${
          isWinner
            ? 'bg-amber-500/20 border-amber-400 text-amber-100'
            : isPlayer
              ? 'bg-blue-950/80 border-blue-400/70 text-white'
              : 'bg-slate-900/85 border-white/10 text-slate-300'
        }`}
      >
        <div className="w-7 h-7 rounded overflow-hidden shrink-0 bg-slate-800">
          {f ? <FighterPortrait fighter={f} /> : <div className="w-full h-full bg-slate-800" />}
        </div>
        <span className="text-xs font-bold truncate">{f ? f.name : '???'}</span>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-1 sm:gap-1.5 w-28 sm:w-32 lg:w-44">
      {renderRow(fA)}
      {renderRow(fB)}
    </div>
  );
};

export const TournamentScreen: React.FC<TournamentScreenProps> = ({
  coins,
  gems,
  soundEnabled,
  tournament,
  onToggleSound,
  onBack,
  onStartNextMatch,
  onRestartTournament,
}) => {
  const qfLeft = tournament.matches.filter((m) => m.round === 0).slice(0, 2);
  const qfRight = tournament.matches.filter((m) => m.round === 0).slice(2, 4);
  const sfLeft = tournament.matches.find((m) => m.id === 'sf-0')!;
  const sfRight = tournament.matches.find((m) => m.id === 'sf-1')!;
  const finalMatch = tournament.matches.find((m) => m.id === 'final')!;

  const champion = tournament.championId ? getFighterById(tournament.championId) : null;
  const playerEliminated =
    !champion &&
    tournament.matches.some(
      (m) =>
        m.winnerId &&
        m.winnerId !== tournament.playerFighterId &&
        (m.fighterAId === tournament.playerFighterId || m.fighterBId === tournament.playerFighterId),
    );

  return (
    <div className="relative z-10 w-full h-full flex flex-col justify-between bg-[radial-gradient(ellipse_at_top,rgba(120,76,18,0.24),rgba(6,10,20,0.84))]">
      <TopBar
        title="TURNIR"
        coins={coins}
        gems={gems}
        soundEnabled={soundEnabled}
        onBack={onBack}
        onToggleSound={onToggleSound}
      />

      <div className="flex-1 flex flex-col items-center justify-start sm:justify-center pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-4 py-2 sm:py-4 overflow-y-auto overflow-x-auto touch-pan-y">
        <div className="w-full max-w-5xl flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-2 lg:gap-3">
          {/* Center Trophy & Final */}
          <div className="order-1 sm:order-3 flex flex-col items-center text-center px-1">
            <div className="w-14 h-14 sm:w-16 sm:h-16 lg:w-24 lg:h-24 short:w-12 short:h-12 rounded-full bg-amber-500/15 border border-amber-400/50 flex items-center justify-center mb-1.5 sm:mb-2 shadow-[0_0_32px_rgba(234,179,73,0.28)]">
              <Trophy className="w-7 h-7 sm:w-8 sm:h-8 lg:w-12 lg:h-12 short:w-6 short:h-6 text-amber-400" />
            </div>
            <div className="font-display text-sm sm:text-base lg:text-xl short:text-xs font-bold gold-text mb-1.5">
              {champion ? `G‘OLIB: ${champion.name}` : 'G‘OLIB KUBOGI'}
            </div>
            <MatchSlot match={finalMatch} playerFighterId={tournament.playerFighterId} />
          </div>

          {/* Left QF */}
          <div className="order-2 sm:order-1 grid grid-cols-2 sm:flex sm:flex-col gap-2.5 sm:gap-3 lg:gap-8 short:gap-2">
            {qfLeft.map((m) => (
              <MatchSlot key={m.id} match={m} playerFighterId={tournament.playerFighterId} />
            ))}
          </div>

          {/* Left SF */}
          <div className="order-3 sm:order-2 flex flex-col justify-center">
            <MatchSlot match={sfLeft} playerFighterId={tournament.playerFighterId} />
          </div>

          {/* Right SF */}
          <div className="order-4 sm:order-4 flex flex-col justify-center">
            <MatchSlot match={sfRight} playerFighterId={tournament.playerFighterId} />
          </div>

          {/* Right QF */}
          <div className="order-5 sm:order-5 grid grid-cols-2 sm:flex sm:flex-col gap-2.5 sm:gap-3 lg:gap-8 short:gap-2">
            {qfRight.map((m) => (
              <MatchSlot key={m.id} match={m} playerFighterId={tournament.playerFighterId} />
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Action */}
      <div className="pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] short:pb-[max(0.45rem,env(safe-area-inset-bottom))] flex justify-center gap-4 px-4 sm:px-6">
        {champion || playerEliminated ? (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onRestartTournament();
            }}
            className="gold-btn w-full sm:w-auto px-10 h-11 sm:h-12 short:h-10 rounded-lg font-extrabold text-[#1a1103] text-sm sm:text-base cursor-pointer"
          >
            Yangi turnir boshlash
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onStartNextMatch();
            }}
            className="gold-btn w-full sm:w-auto px-8 sm:px-10 h-11 sm:h-12 short:h-10 rounded-lg font-extrabold text-[#1a1103] text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current shrink-0" />
            <span>Keyingi bellashuv ({tournament.currentRound === 0 ? '1/4 Final' : tournament.currentRound === 1 ? 'Yarim final' : 'Final'})</span>
          </button>
        )}
      </div>
    </div>
  );
};
