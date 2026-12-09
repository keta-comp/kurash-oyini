import React from 'react';
import {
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
import { toggleFullscreenLandscape, enterLandscapeFullscreen } from './LandscapeGate';

interface TitleScreenProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onNavigate: (screen: ScreenId, profileTab?: ProfileTab) => void;
  onStartTournament: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  soundEnabled,
  onToggleSound,
  onNavigate,
  onStartTournament,
}) => {
  const secondaryActions: Array<{
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      label: 'Polvonlar',
      icon: <Users className="w-4 h-4 text-amber-300 shrink-0" />,
      onClick: () => onNavigate('fighters'),
    },
    {
      label: 'Turnir',
      icon: <Trophy className="w-4 h-4 text-amber-300 shrink-0" />,
      onClick: onStartTournament,
    },
    {
      label: 'Sozlamalar',
      icon: <Settings className="w-4 h-4 text-amber-300 shrink-0" />,
      onClick: () => onNavigate('profile', 'sazlamalar'),
    },
    {
      label: 'Profil',
      icon: <User className="w-4 h-4 text-amber-300 shrink-0" />,
      onClick: () => onNavigate('profile', 'profil'),
    },
  ];

  return (
    <div className="relative z-10 w-full h-full flex flex-col justify-between pointer-events-none">
      {/* Directional contrast scrim: right-to-left on landscape & desktop, bottom-up on tall portrait */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#060913]/96 via-[#070b15]/58 to-transparent sm:bg-gradient-to-l sm:from-[#060913]/95 sm:via-[#070b15]/52 sm:to-transparent pointer-events-none" />
      <div className="hidden sm:block absolute inset-x-0 bottom-0 h-20 short:h-12 bg-gradient-to-t from-[#060913]/85 to-transparent pointer-events-none" />

      {/* Top Bar: Minimal Brand Tag + Fullscreen & Sound Controls */}
      <div className="relative z-20 flex items-center justify-between pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-7 pt-[max(0.6rem,env(safe-area-inset-top))] pointer-events-auto">
        <span className="text-[11px] sm:text-xs font-semibold tracking-[0.18em] text-amber-200/85 uppercase whitespace-nowrap">
          O‘zbek Milliy Kurashi
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              void toggleFullscreenLandscape();
            }}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg dark-card text-xs font-medium text-amber-200 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="To‘liq ekran"
          >
            <Maximize2 className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline short:hidden">To‘liq ekran</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg dark-card text-xs font-medium text-slate-200 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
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

      {/* Main Championship Menu Card: right-docked lobby on landscape phones & desktop */}
      <div className="relative z-20 flex-1 flex items-end sm:items-center justify-center sm:justify-end pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 md:px-14 lg:px-20 pb-2 sm:pb-0">
        <div className="relative w-full max-w-[360px] sm:max-w-[385px] short:max-w-[340px] dark-panel panel-gold-edge rounded-2xl p-4 sm:p-6 short:p-3.5 flex flex-col items-center text-center pointer-events-auto overflow-hidden">
          <KuresCrestSvg className="w-16 h-9 sm:w-22 sm:h-12 short:w-14 short:h-8 mb-1" />
          <h1 className="font-display text-2xl sm:text-4xl short:text-2xl font-extrabold tracking-wide gold-text leading-[1.08] text-balance drop-shadow-[0_2px_10px_rgba(234,179,73,0.22)]">
            MILLIY KURASH
          </h1>

          <div className="w-full flex items-center gap-2.5 my-2 sm:my-3 short:my-1.5">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-400/55" />
            <span className="w-1.5 h-1.5 rotate-45 bg-amber-400/80 shrink-0" />
            <span className="text-[10px] sm:text-[11px] short:text-[9px] tracking-[0.22em] text-amber-200/90 font-semibold uppercase whitespace-nowrap">
              O‘zbek Kurash O‘yini
            </span>
            <span className="w-1.5 h-1.5 rotate-45 bg-amber-400/80 shrink-0" />
            <div className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-400/55" />
          </div>

          <div className="w-full flex flex-col gap-2 sm:gap-2.5 short:gap-1.5 mt-0.5">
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
              className="gold-btn w-full h-12 sm:h-13 short:h-10 rounded-xl flex items-center justify-center gap-2 text-[#1a1103] font-extrabold text-base sm:text-lg short:text-sm tracking-wide active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-amber-200 whitespace-nowrap cursor-pointer"
            >
              <Play className="w-5 h-5 short:w-4 short:h-4 fill-current shrink-0" />
              <span>O‘yinni boshlash</span>
            </button>

            <div className="grid grid-cols-2 lg:grid-cols-1 short:grid-cols-2 gap-1.5 sm:gap-2 mt-0.5">
              {secondaryActions.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.playUiClick();
                    item.onClick();
                  }}
                  className="group dark-card hover:border-amber-400/75 w-full h-10 sm:h-11 short:h-9 px-2.5 sm:px-3.5 rounded-xl flex items-center justify-between text-slate-100 font-semibold text-xs sm:text-sm lg:text-base short:text-xs focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap cursor-pointer"
                >
                  <span className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <span className="w-6 h-6 sm:w-7 sm:h-7 short:w-5 short:h-5 rounded-md bg-amber-400/10 border border-amber-400/25 flex items-center justify-center group-hover:border-amber-300/55 transition-colors shrink-0">
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  <ChevronRight className="hidden lg:block short:hidden w-4 h-4 text-slate-400 group-hover:text-amber-300 group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Clean Bottom Control Guide */}
      <div className="relative z-20 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-7 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-center sm:justify-between gap-4 text-[11px] sm:text-xs short:text-[10px] text-slate-300/80">
        <span className="whitespace-nowrap">3D Kurash · Milliy Bellashuv</span>
        <span className="hidden lg:inline short:hidden font-mono-num whitespace-nowrap">
          WASD / ↑↓←→ Harakat · J Zarba · K Ushlash · L Tepish · U Usul · Space Qochish
        </span>
      </div>
    </div>
  );
};
