import React from 'react';
import {
  BookOpen,
  ChevronRight,
  Maximize2,
  Play,
  Settings,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ProfileTab, ScreenId } from '../types/game';
import { KuresCrestSvg } from './FighterPortrait';
import { enterLandscapeFullscreen, toggleFullscreenLandscape } from './LandscapeGate';

interface TitleScreenProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onNavigate: (screen: ScreenId, profileTab?: ProfileTab) => void;
  onStartTournament: () => void;
  onStartTraining: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  soundEnabled,
  onToggleSound,
  onNavigate,
  onStartTournament,
  onStartTraining,
}) => {
  const secondaryActions: Array<{
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      label: 'POLVONLAR',
      icon: <Users className="w-4 h-4 text-amber-300 shrink-0" />,
      onClick: () => onNavigate('fighters'),
    },
    {
      label: 'TURNIR',
      icon: <Trophy className="w-4 h-4 text-amber-300 shrink-0" />,
      onClick: onStartTournament,
    },
    {
      label: 'SOZLAMALAR',
      icon: <Settings className="w-4 h-4 text-amber-300 shrink-0" />,
      onClick: () => onNavigate('profile', 'sazlamalar'),
    },
    {
      label: 'PROFIL',
      icon: <User className="w-4 h-4 text-amber-300 shrink-0" />,
      onClick: () => onNavigate('profile', 'profil'),
    },
  ];

  return (
    <div className="relative z-10 w-full h-full flex flex-col justify-between pointer-events-none select-none">
      {/* Subtle edge-only directional contrast scrim keeping wrestler & stadium center unobstructed */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#060a14]/92 via-[#060a14]/25 to-transparent sm:bg-gradient-to-l sm:from-[#060a14]/88 sm:via-[#060a14]/22 sm:to-transparent pointer-events-none" />

      {/* Minimal Top Utility Bar */}
      <div className="relative z-20 flex items-center justify-between pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 pt-[max(0.6rem,env(safe-area-inset-top))] pointer-events-auto">
        <div className="flex items-center gap-2.5">
          <div className="w-1 h-4 bg-amber-400 rounded-full" />
          <span className="text-[11px] sm:text-xs font-semibold tracking-[0.22em] text-amber-200/90 uppercase whitespace-nowrap">
            O‘zbek Milliy Kurashi
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              void toggleFullscreenLandscape();
            }}
            className="flex items-center justify-center sm:justify-start gap-1.5 min-w-[40px] min-h-[40px] short:min-w-[36px] short:min-h-[36px] px-2.5 sm:px-3 rounded-lg dark-card text-xs font-medium text-amber-200 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="To‘liq ekran"
          >
            <Maximize2 className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline short:hidden">To‘liq ekran</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="flex items-center justify-center sm:justify-start gap-2 min-w-[40px] min-h-[40px] short:min-w-[36px] short:min-h-[36px] px-2.5 sm:px-3 rounded-lg dark-card text-xs font-medium text-slate-200 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
            aria-label={soundEnabled ? 'Ovozni o‘chirish' : 'Ovozni yoqish'}
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="hidden sm:inline short:hidden">Ovoz yoqilgan</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="hidden sm:inline short:hidden">Ovoz o‘chirilgan</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Championship Menu Rail: right-aligned to preserve hero & stadium center */}
      <div className="relative z-20 flex-1 flex items-end sm:items-center justify-center sm:justify-end pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 md:px-12 lg:px-16 pb-2 sm:pb-0">
        <nav
          aria-label="Asosiy menyu"
          className="animate-menu-enter relative w-full max-w-[350px] sm:max-w-[335px] md:max-w-[365px] short:max-w-[330px] rounded-2xl bg-[#070c18]/92 border border-amber-400/30 shadow-[0_24px_60px_rgba(0,0,0,0.72)] panel-gold-edge p-4 sm:p-6 short:p-3.5 flex flex-col items-center text-center pointer-events-auto"
        >
          {/* Prominent MILLIY KURASH Emblem & Wordmark */}
          <KuresCrestSvg className="w-16 h-9 sm:w-20 sm:h-11 short:w-14 short:h-8 mb-1.5 short:mb-1" />
          <h1 className="font-display text-2xl sm:text-[32px] md:text-[36px] short:text-2xl font-extrabold tracking-[0.06em] gold-text leading-none whitespace-nowrap">
            MILLIY KURASH
          </h1>

          <div className="w-full flex items-center gap-3 my-3 sm:my-4 short:my-2">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-400/55" />
            <span className="w-1.5 h-1.5 rotate-45 bg-amber-400/85 shrink-0" />
            <div className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-400/55" />
          </div>

          {/* Primary Play Action + Training + 4 Uniform Championship Menu Buttons */}
          <div className="w-full flex flex-col gap-2 sm:gap-2.5 short:gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                if (window.matchMedia?.('(pointer: coarse)')?.matches) {
                  void enterLandscapeFullscreen();
                }
                onNavigate('mode');
              }}
              className="gold-btn w-full h-12 sm:h-[52px] short:h-11 rounded-xl flex items-center justify-center gap-2.5 text-[#170f02] font-extrabold text-sm sm:text-base short:text-sm tracking-[0.08em] uppercase active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-amber-200 whitespace-nowrap cursor-pointer"
            >
              <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current shrink-0" />
              <span>O‘YINNI BOSHLASH</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                if (window.matchMedia?.('(pointer: coarse)')?.matches) {
                  void enterLandscapeFullscreen();
                }
                onStartTraining();
              }}
              className="group menu-nav-btn w-full h-11 sm:h-[46px] short:h-10 px-3.5 sm:px-4 rounded-xl flex items-center justify-between text-amber-100 font-bold text-xs sm:text-[13px] tracking-[0.07em] border-amber-400/35 focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap cursor-pointer"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-6 h-6 sm:w-7 sm:h-7 short:w-5 short:h-5 rounded-md bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
                </span>
                <span className="truncate">MASHG‘ULOT (USULLAR)</span>
              </span>
              <ChevronRight className="w-4 h-4 text-amber-300/80 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </button>

            <div className="grid grid-cols-2 sm:grid-cols-1 short:grid-cols-2 gap-2 sm:gap-2 short:gap-1.5">
              {secondaryActions.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.playUiClick();
                    item.onClick();
                  }}
                  className="group menu-nav-btn w-full h-11 sm:h-[46px] short:h-10 px-3 sm:px-4 rounded-xl flex items-center justify-between text-slate-100 font-semibold text-xs sm:text-[13px] tracking-[0.07em] focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 sm:w-7 sm:h-7 short:w-5 short:h-5 rounded-md bg-amber-400/10 border border-amber-400/25 flex items-center justify-center group-hover:border-amber-300/60 transition-colors shrink-0">
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  <ChevronRight className="hidden sm:block short:hidden w-4 h-4 text-slate-500 group-hover:text-amber-300 group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </nav>
      </div>

      {/* Minimal Sports Footer */}
      <div className="relative z-20 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 pb-[max(0.55rem,env(safe-area-inset-bottom))] flex items-center justify-center sm:justify-between gap-4 text-[11px] sm:text-xs short:text-[10px] text-slate-300/75">
        <span className="whitespace-nowrap tracking-wide">3D Milliy Kurash Chempionati</span>
        <span className="hidden lg:inline short:hidden font-mono-num whitespace-nowrap text-slate-400">
          WASD / ↑↓←→ Harakat · J Siltash · K Ushlash · L Chalish · U Usul · Space Qochish
        </span>
      </div>
    </div>
  );
};
