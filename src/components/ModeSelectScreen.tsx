import React from 'react';
import { BookOpen, Bot, Globe, Trophy, Users } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { GameMode } from '../types/game';
import { TopBar } from './TopBar';

interface ModeSelectScreenProps {
  coins: number;
  gems: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onSelectMode: (mode: GameMode) => void;
  onStartTraining: () => void;
}

export const ModeSelectScreen: React.FC<ModeSelectScreenProps> = ({
  coins,
  gems,
  soundEnabled,
  onToggleSound,
  onBack,
  onSelectMode,
  onStartTraining,
}) => {
  const modes: Array<{
    id: GameMode | 'training';
    title: string;
    subtitle: string;
    detail: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    {
      id: 'ai',
      title: 'Bir o‘yinchi',
      subtitle: 'AI raqibga qarshi',
      detail: 'Kompyuter raqibga qarshi 3 raundlik bellashuv.',
      icon: <Bot className="w-14 h-14 text-amber-300" />,
      accent: 'from-blue-900/60 to-slate-900/90',
    },
    {
      id: 'training',
      title: 'Mashg‘ulot',
      subtitle: 'Usullarni o‘rganish',
      detail: '12 ta milliy kurash usulini uloqtirib ko‘rish va mashq qilish.',
      icon: <BookOpen className="w-14 h-14 text-cyan-300" />,
      accent: 'from-cyan-900/60 to-slate-900/90',
    },
    {
      id: 'online',
      title: 'Onlayn o‘yin',
      subtitle: '6 xonali kod bilan',
      detail: 'Do‘stingiz bilan ikki telefondan jonli 1v1 bellashuv.',
      icon: <Globe className="w-14 h-14 text-sky-300" />,
      accent: 'from-sky-900/60 to-slate-900/90',
    },
    {
      id: 'local2p',
      title: 'Ikki o‘yinchi',
      subtitle: '2P Lokal Bellashuv',
      detail: 'Bir klaviaturada do‘stingiz bilan (WASD va Strelkalar).',
      icon: <Users className="w-14 h-14 text-emerald-300" />,
      accent: 'from-emerald-900/55 to-slate-900/90',
    },
    {
      id: 'tournament',
      title: 'Turnir',
      subtitle: '8 Polvon Kubogi',
      detail: '3 bosqichli olimpiya tizimidagi Oltin Kubok uchun kurash.',
      icon: <Trophy className="w-14 h-14 text-amber-400" />,
      accent: 'from-amber-900/55 to-slate-900/90',
    },
  ];

  return (
    <div className="relative z-10 w-full h-full flex flex-col bg-[radial-gradient(ellipse_at_top,rgba(30,58,138,0.34),rgba(6,10,20,0.78))]">
      <TopBar
        title="O‘YIN REJIMI"
        coins={coins}
        gems={gems}
        soundEnabled={soundEnabled}
        onBack={onBack}
        onToggleSound={onToggleSound}
      />

      <div className="flex-1 overflow-y-auto touch-pan-y flex items-center justify-center pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
        <div className="w-full max-w-6xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 short:gap-2.5">
          {modes.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                if (m.id === 'training') {
                  onStartTraining();
                } else {
                  onSelectMode(m.id);
                }
              }}
              className={`group panel-gold-edge relative rounded-xl p-3.5 sm:p-4 md:p-5 short:p-3 text-left sm:text-center flex flex-row sm:flex-col items-center gap-3.5 sm:gap-0 justify-start sm:justify-between md:min-h-[260px] short:min-h-0 transition-all cursor-pointer overflow-hidden ${
                idx === 0 ? 'dark-card-active' : 'dark-card hover:border-amber-400/80'
              }`}
            >
              <div
                className={`w-16 h-16 sm:w-full sm:h-24 md:h-30 short:h-16 rounded-lg bg-gradient-to-b ${m.accent} border border-amber-400/20 flex items-center justify-center sm:mb-3 md:mb-4 short:mb-2 group-hover:scale-[1.02] transition-transform shrink-0`}
              >
                <div className="w-12 h-12 sm:w-14 sm:h-14 md:w-18 md:h-18 short:w-11 short:h-11 rounded-full bg-black/35 border border-amber-300/30 flex items-center justify-center shadow-[0_0_24px_rgba(234,179,73,0.18)] scale-75 sm:scale-90 md:scale-100 short:scale-75">
                  {m.icon}
                </div>
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg md:text-xl short:text-base font-bold text-white tracking-wide truncate">
                  {m.title}
                </h2>
                <p className="text-xs sm:text-sm short:text-[11px] font-semibold text-amber-300 mt-0.5 md:mt-1 truncate">
                  {m.subtitle}
                </p>
                <p className="text-[11px] md:text-xs short:text-[10px] text-slate-300 mt-1 md:mt-2 leading-snug line-clamp-2">
                  {m.detail}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
