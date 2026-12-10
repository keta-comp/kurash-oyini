import React, { useEffect, useRef, useState } from 'react';
import { Footprints, Hand, Maximize2, Pause, Play, RotateCcw, Home, Shield, Swords, Zap } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { getFighterById } from '../data/gameData';
import { getTechniqueById, WRESTLING_TECHNIQUES } from '../data/wrestlingTechniques';
import {
  CombatActionType,
  CombatCallout,
  CombatSnapshot,
  GameMode,
  OnlineRole,
  WrestlingTechniqueId,
} from '../types/game';
import { FighterPortrait } from './FighterPortrait';
import { toggleFullscreenLandscape } from './LandscapeGate';

const TOASTY_IMAGE_URL = '/assets/aistudio/_________________21____________________cf991b3c.png';
const TOASTY_DELAY_MS = 4000;
const TOASTY_DURATION_MS = 1900;

interface CombatHUDProps {
  snapshot: CombatSnapshot;
  callouts: CombatCallout[];
  gameMode: GameMode;
  onlineRole?: OnlineRole;
  matchRunId: number;
  onAction: (action: CombatActionType) => void;
  onTechnique: (techniqueId: WrestlingTechniqueId) => void;
  onJoystick: (x: number, y: number) => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onExitToMenu: () => void;
}

export const CombatHUD: React.FC<CombatHUDProps> = ({
  snapshot,
  callouts,
  gameMode,
  onlineRole = 'none',
  matchRunId,
  onAction,
  onTechnique,
  onJoystick,
  onTogglePause,
  onRestart,
  onExitToMenu,
}) => {
  const f1 = getFighterById(snapshot.p1.id);
  const f2 = getFighterById(snapshot.p2.id);

  const localSlot: 1 | 2 = gameMode === 'online' && onlineRole === 'guest' ? 2 : 1;
  const localActor = localSlot === 2 ? snapshot.p2 : snapshot.p1;
  const oppActor = localSlot === 2 ? snapshot.p1 : snapshot.p2;

  const p1HpPct = Math.max(0, Math.min(100, (snapshot.p1.hp / snapshot.p1.maxHp) * 100));
  const p2HpPct = Math.max(0, Math.min(100, (snapshot.p2.hp / snapshot.p2.maxHp) * 100));
  const p1StamPct = Math.max(0, Math.min(100, (snapshot.p1.stamina / snapshot.p1.maxStamina) * 100));
  const p2StamPct = Math.max(0, Math.min(100, (snapshot.p2.stamina / snapshot.p2.maxStamina) * 100));
  const p1BalPct = Math.max(0, Math.min(100, (snapshot.p1.balance / snapshot.p1.maxBalance) * 100));
  const p2BalPct = Math.max(0, Math.min(100, (snapshot.p2.balance / snapshot.p2.maxBalance) * 100));
  const oppBalPct = Math.max(0, Math.min(100, (oppActor.balance / oppActor.maxBalance) * 100));

  const grapple = snapshot.grapple;
  const inNeutralGrapple = Boolean(grapple?.active && !grapple.inThrow);
  const counterActive = grapple?.counterWindowForSlot === localSlot;
  const usulReady = inNeutralGrapple || counterActive || localActor.usul >= 35;
  const selectedTech = getTechniqueById(snapshot.selectedTechniqueId);

  const mins = Math.floor(snapshot.timeRemaining / 60);
  const secs = snapshot.timeRemaining % 60;
  const clockStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  // Virtual Joystick tracking (PUBG / Free Fire left-thumb zone)
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const activePointerId = useRef<number | null>(null);
  const pointerTriggeredRef = useRef<number>(0);

  // Mortal Kombat style "TOASTY!" easter egg: pops in once per round at 4s after combat begins
  const [toastyVisible, setToastyVisible] = useState(false);
  const [toastyAnimKey, setToastyAnimKey] = useState(0);
  const triggeredRoundsRef = useRef<Set<string>>(new Set());
  const roundFightElapsedRef = useRef<number>(0);
  const activeRoundKeyRef = useRef<string>('');
  const hideToastyTimerRef = useRef<number | null>(null);

  const roundKey = `${matchRunId}-${snapshot.round}`;

  useEffect(() => {
    soundEngine.preloadToasty();
    const img = new Image();
    img.src = TOASTY_IMAGE_URL;
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
    return () => {
      if (hideToastyTimerRef.current !== null) {
        window.clearTimeout(hideToastyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (activeRoundKeyRef.current !== roundKey) {
      activeRoundKeyRef.current = roundKey;
      roundFightElapsedRef.current = 0;
      setToastyVisible(false);
      if (hideToastyTimerRef.current !== null) {
        window.clearTimeout(hideToastyTimerRef.current);
        hideToastyTimerRef.current = null;
      }
    }
  }, [roundKey]);

  useEffect(() => {
    if (snapshot.phase === 'intro') {
      roundFightElapsedRef.current = 0;
    }
  }, [snapshot.phase]);

  useEffect(() => {
    if (snapshot.phase !== 'fighting' || snapshot.paused) return;
    if (triggeredRoundsRef.current.has(roundKey)) return;

    let lastTick = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = Math.min(120, Math.max(0, now - lastTick));
      lastTick = now;
      roundFightElapsedRef.current += delta;

      if (
        roundFightElapsedRef.current >= TOASTY_DELAY_MS &&
        !triggeredRoundsRef.current.has(roundKey)
      ) {
        triggeredRoundsRef.current.add(roundKey);
        setToastyAnimKey((prev) => prev + 1);
        setToastyVisible(true);
        soundEngine.playToasty();
        window.clearInterval(timer);

        if (hideToastyTimerRef.current !== null) {
          window.clearTimeout(hideToastyTimerRef.current);
        }
        hideToastyTimerRef.current = window.setTimeout(() => {
          setToastyVisible(false);
          hideToastyTimerRef.current = null;
        }, TOASTY_DURATION_MS);
      }
    }, 50);

    return () => window.clearInterval(timer);
  }, [roundKey, snapshot.phase, snapshot.paused]);

  const triggerInstantAction = (action: CombatActionType) => {
    pointerTriggeredRef.current = performance.now();
    onAction(action);
  };

  const handleActionClick = (action: CombatActionType) => {
    // Avoid double-fire right after pointerDown while preserving keyboard accessibility
    if (performance.now() - pointerTriggeredRef.current < 320) return;
    onAction(action);
  };

  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnobPos({ x: kx, y: ky });
    onJoystick(kx / maxR, ky / maxR);
  };

  const resetJoystick = () => {
    activePointerId.current = null;
    setKnobPos({ x: 0, y: 0 });
    onJoystick(0, 0);
  };

  return (
    <div className="relative z-10 w-full h-full flex flex-col justify-between pointer-events-none select-none">
      {/* Top Health, Stamina, Balance & Round Timer Bar */}
      <div className="pl-[max(0.65rem,env(safe-area-inset-left))] pr-[max(0.65rem,env(safe-area-inset-right))] pt-[max(0.4rem,env(safe-area-inset-top))] sm:px-5 sm:pt-3 md:px-7 md:pt-4 short:pt-1.5 flex items-start justify-between gap-2 sm:gap-3">
        {/* Player 1 Cluster */}
        <div className="flex-1 max-w-[390px] flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <div className="w-9 h-9 sm:w-11 sm:h-11 short:w-9 short:h-9 md:w-14 md:h-14 rounded-lg overflow-hidden border-2 border-amber-400/85 bg-slate-900 shrink-0">
            <FighterPortrait fighter={f1} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-0.5 sm:mb-1">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <span className="font-display text-xs sm:text-sm md:text-base short:text-xs font-bold text-white truncate">
                  {snapshot.p1.name}
                </span>
                <span className="font-mono-num text-[10px] sm:text-[11px] font-bold text-amber-300 bg-slate-950/75 px-1.5 py-0.5 rounded border border-amber-400/30">
                  {snapshot.p1.score}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {[0, 1].map((i) => (
                  <span
                    key={i}
                    className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full border ${
                      snapshot.p1.roundsWon > i
                        ? 'bg-amber-400 border-amber-200'
                        : 'bg-slate-800 border-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>
            {/* Health Bar */}
            <div className="h-2.5 sm:h-3.5 short:h-2.5 rounded bg-slate-950/95 border border-amber-300/25 shadow-inner overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  p1HpPct < 30
                    ? 'bg-gradient-to-r from-rose-600 to-amber-400'
                    : 'bg-gradient-to-r from-emerald-600 via-emerald-400 to-lime-300'
                }`}
                style={{ width: `${p1HpPct}%` }}
              />
            </div>
            {/* Stamina, Balance & Usul bars */}
            <div className="mt-1 flex items-center gap-1">
              <div className="flex-1 h-1.5 rounded bg-slate-950/90 overflow-hidden" title="Chidam">
                <div
                  className={`h-full transition-all duration-100 ${
                    snapshot.p1.fatigued ? 'bg-rose-400' : 'bg-sky-400'
                  }`}
                  style={{ width: `${p1StamPct}%` }}
                />
              </div>
              <div className="flex-1 h-1.5 rounded bg-slate-950/90 overflow-hidden" title="Muvozanat">
                <div
                  className={`h-full transition-all duration-100 ${
                    p1BalPct < 38 ? 'bg-orange-400' : 'bg-emerald-300'
                  }`}
                  style={{ width: `${p1BalPct}%` }}
                />
              </div>
              <div className="w-10 sm:w-12 h-1.5 rounded bg-slate-950/90 overflow-hidden" title="Usul">
                <div
                  className="h-full bg-amber-400 transition-all duration-100"
                  style={{ width: `${snapshot.p1.usul}%` }}
                />
              </div>
            </div>
            <div className="hidden sm:flex short:hidden mt-0.5 justify-between text-[9px] font-semibold tracking-wider text-slate-300/80 uppercase">
              <span>Chidam {snapshot.p1.stamina}%</span>
              <span className={p1BalPct < 38 ? 'text-orange-300 font-bold' : ''}>
                Muvozanat {snapshot.p1.balance}%
              </span>
            </div>
          </div>
        </div>

        {/* Center Round & Clock */}
        <div className="flex flex-col items-center gap-1 shrink-0">
          <div className="dark-panel panel-gold-edge rounded-lg px-2.5 sm:px-5 short:px-3 py-1 sm:py-1.5 short:py-1 text-center overflow-hidden">
            <div className="text-[9px] sm:text-[11px] short:text-[9px] font-bold text-amber-300 uppercase tracking-wider">
              R{snapshot.round}/{snapshot.maxRounds}
            </div>
            <div className="font-mono-num text-sm sm:text-xl md:text-2xl short:text-base font-extrabold text-white leading-none mt-0.5">
              {clockStr}
            </div>
          </div>
          {grapple?.active && !grapple.inThrow && (
            <div className="dark-panel rounded-md px-2 sm:px-3 py-0.5 border-amber-400/70 text-[10px] font-bold text-amber-200 tracking-wide whitespace-nowrap">
              USHLASH ({grapple.gripSide === 'left' ? 'Chap' : 'O‘ng'}) · {grapple.timeLeft}s
            </div>
          )}
        </div>

        {/* Player 2 Cluster + Fullscreen & Pause */}
        <div className="flex-1 max-w-[390px] flex items-center justify-end gap-1.5 sm:gap-2.5 min-w-0">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-0.5 sm:mb-1">
              <div className="flex items-center gap-1">
                {[0, 1].map((i) => (
                  <span
                    key={i}
                    className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full border ${
                      snapshot.p2.roundsWon > i
                        ? 'bg-amber-400 border-amber-200'
                        : 'bg-slate-800 border-slate-600'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <span className="font-mono-num text-[10px] sm:text-[11px] font-bold text-emerald-300 bg-slate-950/75 px-1.5 py-0.5 rounded border border-emerald-400/30">
                  {snapshot.p2.score}
                </span>
                <span className="font-display text-xs sm:text-sm md:text-base short:text-xs font-bold text-white truncate">
                  {snapshot.p2.name}
                </span>
              </div>
            </div>
            <div className="h-2.5 sm:h-3.5 short:h-2.5 rounded bg-slate-950/95 border border-emerald-300/25 shadow-inner overflow-hidden">
              <div
                className={`h-full ml-auto transition-all duration-100 ${
                  p2HpPct < 30
                    ? 'bg-gradient-to-l from-rose-600 to-amber-400'
                    : 'bg-gradient-to-l from-emerald-600 via-emerald-400 to-lime-300'
                }`}
                style={{ width: `${p2HpPct}%` }}
              />
            </div>
            <div className="mt-1 flex items-center gap-1">
              <div className="w-10 sm:w-12 h-1.5 rounded bg-slate-950/90 overflow-hidden">
                <div
                  className="h-full ml-auto bg-amber-400 transition-all duration-100"
                  style={{ width: `${snapshot.p2.usul}%` }}
                />
              </div>
              <div className="flex-1 h-1.5 rounded bg-slate-950/90 overflow-hidden">
                <div
                  className={`h-full ml-auto transition-all duration-100 ${
                    p2BalPct < 38 ? 'bg-orange-400' : 'bg-emerald-300'
                  }`}
                  style={{ width: `${p2BalPct}%` }}
                />
              </div>
              <div className="flex-1 h-1.5 rounded bg-slate-950/90 overflow-hidden">
                <div
                  className={`h-full ml-auto transition-all duration-100 ${
                    snapshot.p2.fatigued ? 'bg-rose-400' : 'bg-sky-400'
                  }`}
                  style={{ width: `${p2StamPct}%` }}
                />
              </div>
            </div>
            <div className="hidden sm:flex short:hidden mt-0.5 justify-between text-[9px] font-semibold tracking-wider text-slate-300/80 uppercase">
              <span className={p2BalPct < 38 ? 'text-orange-300 font-bold' : ''}>
                Muvozanat {snapshot.p2.balance}%
              </span>
              <span>Chidam {snapshot.p2.stamina}%</span>
            </div>
          </div>

          <div className="w-9 h-9 sm:w-11 sm:h-11 short:w-9 short:h-9 md:w-14 md:h-14 rounded-lg overflow-hidden border-2 border-emerald-400/75 bg-slate-900 shrink-0">
            <FighterPortrait fighter={f2} />
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              void toggleFullscreenLandscape();
            }}
            className="pointer-events-auto hidden sm:flex short:flex w-9 h-9 sm:w-10 sm:h-10 short:w-9 short:h-9 rounded-lg dark-card items-center justify-center text-amber-200 hover:border-amber-400 cursor-pointer shrink-0"
            aria-label="To‘liq ekran"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onTogglePause();
            }}
            className="pointer-events-auto w-9 h-9 sm:w-10 sm:h-10 short:w-9 short:h-9 rounded-lg dark-card flex items-center justify-center text-white hover:border-amber-400 cursor-pointer shrink-0"
            aria-label="Pauza"
          >
            <Pause className="w-4 h-4 sm:w-5 sm:h-5 short:w-4 short:h-4" />
          </button>
        </div>
      </div>

      {/* Floating World Callouts */}
      <div className="relative flex-1 overflow-hidden">
        {callouts.map((c) => (
          <div
            key={c.id}
            className="animate-callout absolute pointer-events-none text-center"
            style={{ left: `${c.xPercent}%`, top: `${c.yPercent}%` }}
          >
            <div
              className="font-display text-lg sm:text-xl md:text-2xl font-extrabold drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]"
              style={{ color: c.color }}
            >
              {c.text}
            </div>
            {c.subtext && (
              <div className="text-[10px] font-bold tracking-widest text-amber-200 uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                {c.subtext}
              </div>
            )}
          </div>
        ))}

        {/* Round Banner */}
        {snapshot.bannerText && (
          <div className="absolute inset-x-0 top-1/3 flex justify-center">
            <div className="dark-panel px-6 sm:px-8 py-2 sm:py-3 rounded-xl border-amber-400/70">
              <span className="font-display text-xl sm:text-2xl md:text-4xl font-extrabold gold-text tracking-wider">
                {snapshot.bannerText}
              </span>
            </div>
          </div>
        )}

        {/* Timing Counter Window Prompt when P2 initiates a throw */}
        {counterActive && (
          <div className="absolute inset-x-0 bottom-1.5 flex justify-center px-3">
            <div className="pointer-events-auto dark-panel rounded-xl px-3.5 py-1.5 sm:py-2 border-amber-400 shadow-[0_0_24px_rgba(250,204,21,0.45)] flex items-center gap-2 max-w-md">
              <Swords className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300 shrink-0" />
              <div>
                <div className="text-[10px] sm:text-xs font-extrabold text-amber-300 uppercase tracking-wider">
                  QARSHI USUL IMKONIYATI!
                </div>
                <div className="text-[10px] text-slate-200">
                  Qaytarish: <span className="font-bold text-amber-300">USUL</span> · Chiqish: <span className="font-bold text-sky-300">BUZISH</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Grappling Technique Selection Dock (appears ONLY during neutral clinch) */}
        {inNeutralGrapple && (
          <div className="absolute inset-x-0 bottom-1 flex justify-center px-28 sm:px-36 short:px-32 md:px-4">
            <div className="pointer-events-auto touch-pan-y dark-panel panel-gold-edge rounded-xl p-1.5 sm:p-2.5 max-w-2xl w-full border-amber-400/65 max-h-[30vh] short:max-h-[112px] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-1 px-1 mb-1">
                <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider">
                  KURASH USULLARI (1–8)
                </span>
                <span className="text-[10px] text-slate-300">
                  Muvozanat: <strong className={oppBalPct < 55 ? 'text-emerald-300' : 'text-amber-200'}>{oppActor.balance}%</strong>
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 sm:gap-1.5">
                {WRESTLING_TECHNIQUES.map((t) => {
                  const canAfford = localActor.stamina >= t.staminaCost;
                  const favorable = oppActor.balance <= t.maxTargetBalance;
                  const isSelected = snapshot.selectedTechniqueId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onTechnique(t.id)}
                      className={`px-2 py-1 sm:py-1.5 rounded-lg border text-left transition-all ${
                        !canAfford
                          ? 'bg-slate-900/50 border-slate-700/60 text-slate-500 cursor-not-allowed'
                          : isSelected
                            ? 'bg-amber-500/25 border-amber-300 ring-1 ring-amber-300 text-white cursor-pointer'
                            : favorable
                              ? 'bg-slate-900/95 border-amber-400/75 hover:bg-amber-500/20 text-white cursor-pointer'
                              : 'bg-slate-900/85 border-white/15 hover:border-amber-300/60 text-slate-200 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold truncate">
                          <span className="inline-flex items-center justify-center w-3.5 h-3.5 sm:w-4 sm:h-4 rounded bg-amber-400/20 border border-amber-300/40 font-mono-num text-[9px] text-amber-200 shrink-0">
                            {t.keyNum}
                          </span>
                          <span className="truncate">{t.shortName}</span>
                        </span>
                        <span className="font-mono-num text-[9px] text-sky-300 shrink-0">
                          {t.staminaCost}
                        </span>
                      </div>
                      <div className="hidden md:block short:hidden text-[9px] text-slate-400 truncate mt-0.5">
                        {t.englishName}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls: PUBG / Free Fire Left Thumbstick + Right Thumb Ergonomic Action Arc */}
      <div className="pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.6rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-4 short:pb-[max(0.45rem,env(safe-area-inset-bottom))] flex items-end justify-between gap-2">
        {/* Left Virtual Thumbstick */}
        <div
          ref={joyBaseRef}
          onPointerDown={(e) => {
            activePointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateJoystickFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (activePointerId.current === e.pointerId) {
              updateJoystickFromPointer(e.clientX, e.clientY);
            }
          }}
          onPointerUp={resetJoystick}
          onPointerCancel={resetJoystick}
          className="pointer-events-auto relative w-24 h-24 sm:w-28 sm:h-28 short:w-24 short:h-24 md:w-32 md:h-32 rounded-full bg-slate-950/60 border-2 border-white/25 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing shrink-0"
          aria-label="Harakat joystigi"
        >
          <div className="w-14 h-14 sm:w-16 sm:h-16 short:w-14 short:h-14 rounded-full border border-white/12" />
          <div className="absolute top-1.5 w-1 h-1.5 rounded-full bg-white/30" />
          <div className="absolute bottom-1.5 w-1 h-1.5 rounded-full bg-white/30" />
          <div className="absolute left-1.5 w-1.5 h-1 rounded-full bg-white/30" />
          <div className="absolute right-1.5 w-1.5 h-1 rounded-full bg-white/30" />
          <div
            className="absolute w-10 h-10 sm:w-12 sm:h-12 short:w-10 short:h-10 rounded-full bg-slate-200/85 border-2 border-amber-300 shadow-lg"
            style={{
              transform: `translate(${knobPos.x}px, ${knobPos.y}px)`,
            }}
          />
        </div>

        {/* Keyboard Quick Hint on Desktop Only */}
        <div className="hidden lg:block short:hidden text-[11px] font-mono-num text-slate-200/75 bg-slate-950/70 px-3.5 py-1.5 rounded-lg border border-white/10">
          {gameMode === 'local2p'
            ? '1-O‘yinchi: WASD + F/G/H/R/Space + 1–8 · 2-O‘yinchi: ↑↓←→ + B/N/M/,/Enter · Esc Pauza'
            : 'WASD Harakat · J Zarba · K Ushlash · L Tepish · U Usul (1–8) · Space Qochish · Esc Pauza'}
        </div>

        {/* Right 5 Circular Kurash Action Buttons: 2-row PUBG/Free Fire thumb cluster on short landscape, 3-row classic cluster on tall viewports */}
        <div className="pointer-events-auto grid grid-cols-3 gap-1.5 sm:gap-2 short:gap-1.5 items-end shrink-0">
          {/* Desktop Spacer Row */}
          <div className="short:hidden md:block hidden" />
          <div className="short:hidden md:block hidden" />
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerInstantAction('ushlash');
            }}
            onClick={() => handleActionClick('ushlash')}
            className={`w-12 h-12 sm:w-14 sm:h-14 short:w-12 short:h-12 md:w-16 md:h-16 short:col-start-2 short:row-start-1 rounded-full border-2 flex flex-col items-center justify-center text-white active:scale-95 transition-transform cursor-pointer touch-manipulation ${
              inNeutralGrapple
                ? 'bg-amber-900/75 border-amber-400'
                : 'bg-slate-900/85 border-slate-300/60 hover:border-amber-300'
            }`}
          >
            <Hand className="w-4 h-4 sm:w-5 sm:h-5 short:w-4 short:h-4 text-amber-200" />
            <span className="text-[9px] sm:text-[10px] short:text-[8.5px] font-bold leading-none mt-0.5">
              {inNeutralGrapple ? 'Almashtir' : 'Ushlash'}
            </span>
          </button>

          <div className="short:hidden md:block hidden" />
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerInstantAction('zarba');
            }}
            onClick={() => handleActionClick('zarba')}
            className="w-12 h-12 sm:w-14 sm:h-14 short:w-[52px] short:h-[52px] md:w-16 md:h-16 short:col-start-2 short:row-start-2 rounded-full bg-slate-900/85 border-2 border-slate-300/60 hover:border-amber-300 flex flex-col items-center justify-center text-white active:scale-95 transition-transform cursor-pointer touch-manipulation"
          >
            <Zap className="w-4 h-4 sm:w-5 sm:h-5 short:w-4 short:h-4 text-sky-300" />
            <span className="text-[9px] sm:text-[10px] short:text-[9px] font-bold leading-none mt-0.5">Zarba</span>
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerInstantAction('tepish');
            }}
            onClick={() => handleActionClick('tepish')}
            className="w-12 h-12 sm:w-14 sm:h-14 short:w-12 short:h-12 md:w-16 md:h-16 short:col-start-3 short:row-start-1 rounded-full bg-slate-900/85 border-2 border-slate-300/60 hover:border-amber-300 flex flex-col items-center justify-center text-white active:scale-95 transition-transform cursor-pointer touch-manipulation"
          >
            <Footprints className="w-4 h-4 sm:w-5 sm:h-5 short:w-4 short:h-4 text-orange-300" />
            <span className="text-[9px] sm:text-[10px] short:text-[9px] font-bold leading-none mt-0.5">Tepish</span>
          </button>

          <div className="short:hidden md:block hidden" />
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerInstantAction('qochish');
            }}
            onClick={() => handleActionClick('qochish')}
            className={`w-12 h-12 sm:w-14 sm:h-14 short:w-12 short:h-12 md:w-15 md:h-15 short:col-start-1 short:row-start-1 rounded-full border-2 flex flex-col items-center justify-center text-white active:scale-95 transition-transform cursor-pointer touch-manipulation ${
              counterActive
                ? 'bg-sky-900/90 border-sky-300 shadow-[0_0_18px_rgba(56,189,248,0.65)]'
                : 'bg-slate-900/85 border-slate-400/60 hover:border-sky-300'
            }`}
          >
            <Shield className="w-4 h-4 text-sky-300" />
            <span className="text-[9px] sm:text-[10px] short:text-[8.5px] font-bold leading-none mt-0.5">
              {inNeutralGrapple || counterActive ? 'Buzish' : 'Qochish'}
            </span>
          </button>
          <button
            type="button"
            disabled={!usulReady}
            onPointerDown={(e) => {
              if (!usulReady) return;
              e.preventDefault();
              triggerInstantAction('usul');
            }}
            onClick={() => {
              if (usulReady) handleActionClick('usul');
            }}
            className={`w-15 h-15 sm:w-17 sm:h-17 short:w-16 short:h-16 md:w-18 md:h-18 short:col-start-3 short:row-start-2 rounded-full flex flex-col items-center justify-center active:scale-95 transition-transform touch-manipulation ${
              usulReady
                ? 'gold-btn text-[#1a1103] cursor-pointer shadow-[0_0_24px_rgba(234,179,73,0.65)]'
                : 'bg-slate-900/75 border-2 border-slate-600 text-slate-400 cursor-not-allowed'
            }`}
          >
            <span className="text-[11px] sm:text-xs font-extrabold tracking-wide leading-none">
              {counterActive ? 'Qarshi!' : 'Usul'}
            </span>
            <span className="font-mono-num text-[8px] sm:text-[9px] font-bold truncate max-w-[54px] sm:max-w-[62px] mt-0.5">
              {counterActive
                ? 'QAYTARISH'
                : inNeutralGrapple
                  ? selectedTech.shortName
                  : usulReady
                    ? selectedTech.shortName
                    : `${localActor.usul}%`}
            </span>
          </button>
        </div>
      </div>

      {/* Mortal Kombat style TOASTY! easter-egg popup (always mounted & pre-decoded so frame 1 paints instantly) */}
      <div
        aria-hidden="true"
        data-toasty-run={toastyAnimKey}
        className={`pointer-events-none fixed right-0 bottom-[212px] sm:bottom-[224px] md:bottom-[242px] short:bottom-[128px] z-20 flex items-end justify-end pr-[max(0.25rem,env(safe-area-inset-right))] select-none ${
          toastyVisible ? 'animate-toasty' : 'opacity-0 translate-x-[130%]'
        }`}
      >
        <div className="relative flex flex-col items-end">
          <img
            src={TOASTY_IMAGE_URL}
            alt="TOASTY!"
            loading="eager"
            decoding="sync"
            draggable={false}
            className="w-36 sm:w-44 md:w-52 short:w-28 h-auto object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.88)]"
          />
          <div className="absolute -left-4 sm:-left-6 bottom-2 sm:bottom-3 -rotate-6 font-display italic font-black text-amber-300 text-xl sm:text-2xl md:text-3xl short:text-lg tracking-wider [text-shadow:0_3px_0_#1c0f02,0_6px_14px_rgba(0,0,0,0.95)]">
            TOASTY!
          </div>
        </div>
      </div>

      {/* Pause Modal */}
      {snapshot.paused && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              soundEngine.playUiClick();
              onTogglePause();
            }
          }}
          className="pointer-events-auto absolute inset-0 z-30 bg-black/75 flex items-center justify-center p-4 sm:p-6"
        >
          <div className="dark-panel rounded-2xl p-5 sm:p-7 short:p-4 w-full max-w-sm short:max-w-xs text-center">
            <h2 className="font-display text-2xl sm:text-3xl short:text-xl font-bold gold-text mb-4 sm:mb-6 short:mb-3">
              PAUZA
            </h2>
            <div className="flex flex-col gap-2.5 sm:gap-3 short:gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onTogglePause();
                }}
                className="gold-btn w-full h-11 sm:h-12 short:h-10 rounded-lg font-extrabold text-[#1a1103] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Davom etish</span>
              </button>
              {gameMode !== 'online' && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onRestart();
                  }}
                  className="dark-card hover:border-amber-400 w-full h-11 sm:h-12 short:h-10 rounded-lg font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-amber-300" />
                  <span>Qayta boshlash</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onExitToMenu();
                }}
                className="dark-card hover:border-amber-400 w-full h-11 sm:h-12 short:h-10 rounded-lg font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4 text-amber-300" />
                <span>Bosh menyu</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
