import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Copy,
  KeyRound,
  LogIn,
  LogOut,
  PlusCircle,
  Swords,
  Users,
  Wifi,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ARENAS, FIGHTERS, getFighterById } from '../data/gameData';
import { OnlineTransportMode } from '../services/onlineMatch';
import { ArenaId, OnlineRole, OnlineRoomData } from '../types/game';
import { FighterPortrait } from './FighterPortrait';
import { TopBar } from './TopBar';

interface OnlineLobbyScreenProps {
  coins: number;
  gems: number;
  soundEnabled: boolean;
  firebaseUser: User | null;
  authBusy: boolean;
  playerName: string;
  selectedFighterId: string;
  selectedArenaId: ArenaId;
  unlockedFighterIds: string[];
  role: OnlineRole;
  room: OnlineRoomData | null;
  transport: OnlineTransportMode;
  busy: boolean;
  errorMsg: string | null;
  onToggleSound: () => void;
  onBack: () => void;
  onChangePlayerName: (name: string) => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onCreateRoom: (fighterId: string, arenaId: ArenaId) => void;
  onJoinRoom: (code: string, fighterId: string) => void;
  onSelectFighter: (fighterId: string) => void;
  onSelectArena: (arenaId: ArenaId) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

export const OnlineLobbyScreen: React.FC<OnlineLobbyScreenProps> = ({
  coins,
  gems,
  soundEnabled,
  firebaseUser,
  authBusy,
  playerName,
  selectedFighterId,
  selectedArenaId,
  unlockedFighterIds,
  role,
  room,
  transport,
  busy,
  errorMsg,
  onToggleSound,
  onBack,
  onChangePlayerName,
  onSignInGoogle,
  onSignOut,
  onCreateRoom,
  onJoinRoom,
  onSelectFighter,
  onSelectArena,
  onStartMatch,
  onLeaveRoom,
}) => {
  const [joinOpen, setJoinOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [copied, setCopied] = useState(false);

  const availableFighters = FIGHTERS.filter((f) => unlockedFighterIds.includes(f.id));
  const myFighter = getFighterById(selectedFighterId);
  const activeDisplayName = firebaseUser?.displayName || playerName || 'Polvon';

  const handleCopyCode = () => {
    if (!room?.roomCode) return;
    void navigator.clipboard?.writeText(room.roomCode);
    soundEngine.playUiClick();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="relative z-10 w-full h-full flex flex-col bg-[radial-gradient(ellipse_at_top,rgba(30,58,138,0.32),rgba(6,10,20,0.82))]">
      <TopBar
        title="ONLAYN BELLASHUV"
        coins={coins}
        gems={gems}
        soundEnabled={soundEnabled}
        onBack={() => {
          onLeaveRoom();
          onBack();
        }}
        onToggleSound={onToggleSound}
      />

      <div className="flex-1 overflow-y-auto touch-pan-y flex items-center justify-center pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
        {!room ? (
          <div className="w-full max-w-4xl flex flex-col gap-3 sm:gap-4">
            {/* Player Identity & Optional Google Sign-In bar (never blocks online play) */}
            <div className="dark-panel rounded-xl px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-full bg-amber-400/20 border border-amber-400/50 flex items-center justify-center text-xs font-bold text-amber-300 shrink-0">
                  {(activeDisplayName[0] || 'P').toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  {firebaseUser ? (
                    <div className="text-xs sm:text-sm font-bold text-white truncate">
                      {activeDisplayName}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={28}
                        value={playerName}
                        onChange={(e) => onChangePlayerName(e.target.value)}
                        placeholder="Ismingiz (Polvon)"
                        className="w-36 sm:w-48 px-2.5 py-1 rounded-lg bg-slate-950/90 border border-white/15 focus:border-amber-400 focus:outline-none text-xs sm:text-sm font-bold text-white"
                      />
                    </div>
                  )}
                  <div
                    className={`text-[10px] truncate mt-0.5 flex items-center gap-1 ${
                      firebaseUser ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    <Users className="w-3 h-3 shrink-0" />
                    <span>
                      {firebaseUser
                        ? 'Google hisobi ulangan • Onlayn tayyor'
                        : 'Mehmon rejimi • Google-siz ham kod orqali o‘ynash tayyor'}
                    </span>
                  </div>
                </div>
              </div>

              {firebaseUser ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onSignOut();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-slate-300 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Chiqish</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onSignInGoogle();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-amber-400/40 text-[11px] font-bold text-amber-200 flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{authBusy ? 'Kirilmoqda...' : 'Google (ixtiyoriy)'}</span>
                </button>
              )}
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-rose-950/80 border border-rose-400/55 px-4 py-2.5 text-xs sm:text-sm text-rose-100 font-semibold text-center leading-relaxed">
                {errorMsg}
              </div>
            )}

            {/* Two Primary Actions requested: "Yangi o'yin yaratish" & "O'yinga kirish" */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-5">
              {/* 1. Yangi o'yin yaratish */}
              <div className="dark-panel panel-gold-edge rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4">
                <div>
                  <div className="w-12 h-12 rounded-xl bg-amber-400/15 border border-amber-400/45 flex items-center justify-center mb-3">
                    <PlusCircle className="w-6 h-6 text-amber-300" />
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                    Yangi o‘yin yaratish
                  </h2>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    Maxfiy 6 xonali xona kodi ochiladi. Do‘stingiz shu kodni kiritib sizga
                    ulanadi.
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider">
                    Sizning polvoningiz: {myFighter.name}
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {availableFighters.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onSelectFighter(f.id);
                        }}
                        className={`w-11 h-11 rounded-lg overflow-hidden shrink-0 cursor-pointer border-2 transition-all ${
                          f.id === selectedFighterId
                            ? 'border-amber-400 scale-105'
                            : 'border-white/15 opacity-75 hover:opacity-100'
                        }`}
                        title={f.name}
                      >
                        <FighterPortrait fighter={f} />
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onCreateRoom(selectedFighterId, selectedArenaId);
                  }}
                  className="gold-btn w-full h-11 sm:h-12 rounded-xl font-extrabold text-[#1a1103] text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <PlusCircle className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span>{busy ? 'Yaratilmoqda...' : 'Yangi o‘yin yaratish'}</span>
                </button>
              </div>

              {/* 2. O'yinga kirish */}
              <div className="dark-panel panel-gold-edge rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4">
                <div>
                  <div className="w-12 h-12 rounded-xl bg-emerald-400/15 border border-emerald-400/45 flex items-center justify-center mb-3">
                    <KeyRound className="w-6 h-6 text-emerald-300" />
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                    O‘yinga kirish
                  </h2>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    Do‘stingiz yuborgan 6 xonali kodni kiriting va bellashuvga qo‘shiling.
                  </p>
                </div>

                {!joinOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setJoinOpen(true);
                    }}
                    className="w-full h-11 sm:h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <KeyRound className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span>O‘yinga kirish</span>
                  </button>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = codeInput.replace(/\D/g, '').slice(0, 6);
                      if (clean.length !== 6) return;
                      soundEngine.playUiClick();
                      onJoinRoom(clean, selectedFighterId);
                    }}
                    className="flex flex-col gap-2.5"
                  >
                    <label className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
                      Xona kodini kiriting (6 ta raqam)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      autoFocus
                      value={codeInput}
                      onChange={(e) =>
                        setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="123456"
                      className="w-full h-12 px-4 rounded-xl bg-slate-950/90 border-2 border-emerald-400/60 focus:border-amber-400 focus:outline-none text-center font-mono-num text-2xl font-extrabold tracking-[0.35em] text-white"
                    />
                    <button
                      type="submit"
                      disabled={busy || codeInput.replace(/\D/g, '').length !== 6}
                      className="w-full h-11 sm:h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Swords className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>{busy ? 'Ulanmoqda...' : 'Ulanish va kirish'}</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Active Room Waiting / Ready View */
          <div className="dark-panel panel-gold-edge rounded-2xl p-5 sm:p-7 max-w-2xl w-full flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                  {role === 'host' ? 'Siz o‘yin yaratdingiz (1-Polvon)' : 'Siz xonaga kirdingiz (2-Polvon)'}
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs text-slate-400">Xona kodi:</span>
                  <span className="font-mono-num text-2xl sm:text-3xl font-black tracking-[0.22em] gold-text">
                    {room.roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-400/40 text-xs font-bold text-amber-200 flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Nusxalandi' : 'Nusxalash'}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/90 border border-white/10 text-xs">
                <Wifi
                  className={`w-4 h-4 ${
                    transport === 'p2p'
                      ? 'text-emerald-400'
                      : transport === 'cloud'
                        ? 'text-sky-400'
                        : 'text-amber-300 animate-pulse'
                  }`}
                />
                <span className="text-slate-200 font-semibold">
                  {transport === 'p2p'
                    ? 'P2P Tezkor aloqa'
                    : transport === 'cloud'
                      ? 'Bulut aloqa tayyor'
                      : 'Aloqa o‘rnatilmoqda...'}
                </span>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg bg-rose-950/75 border border-rose-400/50 px-3 py-2 text-xs text-rose-200 font-semibold">
                {errorMsg}
              </div>
            )}

            {/* Players Slot Comparison */}
            <div className="grid grid-cols-2 gap-3">
              {/* Host Slot 1 */}
              <div className="rounded-xl bg-slate-900/85 border border-blue-400/40 p-3 flex items-center gap-3">
                <div className="w-14 h-14 rounded-lg overflow-hidden border border-blue-300/60 shrink-0">
                  <FighterPortrait fighter={getFighterById(room.hostFighterId)} />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-blue-300 uppercase">1-O‘yinchi (Mezbon)</div>
                  <div className="text-sm font-bold text-white truncate">{room.hostName}</div>
                  <div className="text-xs text-amber-300 font-semibold truncate">
                    {getFighterById(room.hostFighterId).name}
                  </div>
                </div>
              </div>

              {/* Guest Slot 2 */}
              <div
                className={`rounded-xl border p-3 flex items-center gap-3 ${
                  room.guestUid
                    ? 'bg-slate-900/85 border-emerald-400/50'
                    : 'bg-slate-950/60 border-dashed border-slate-600'
                }`}
              >
                {room.guestUid && room.guestFighterId ? (
                  <>
                    <div className="w-14 h-14 rounded-lg overflow-hidden border border-emerald-300/60 shrink-0">
                      <FighterPortrait fighter={getFighterById(room.guestFighterId)} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold text-emerald-300 uppercase">
                        2-O‘yinchi (Mehmon)
                      </div>
                      <div className="text-sm font-bold text-white truncate">
                        {room.guestName || 'Raqib'}
                      </div>
                      <div className="text-xs text-amber-300 font-semibold truncate">
                        {getFighterById(room.guestFighterId).name}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="w-full text-center py-2">
                    <div className="text-xs font-bold text-amber-300 animate-pulse">
                      Raqib kutilmoqda...
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Do‘stingizga {room.roomCode} kodini bering
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Fighter & Arena Switcher inside Room */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] font-semibold text-slate-300 mb-1.5">
                  Polvoningizni almashtirish:
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {availableFighters.map((f) => {
                    const active =
                      (role === 'host' ? room.hostFighterId : room.guestFighterId) === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onSelectFighter(f.id);
                        }}
                        className={`w-10 h-10 rounded-lg overflow-hidden shrink-0 border-2 cursor-pointer ${
                          active ? 'border-amber-400' : 'border-white/15 opacity-70 hover:opacity-100'
                        }`}
                        title={f.name}
                      >
                        <FighterPortrait fighter={f} />
                      </button>
                    );
                  })}
                </div>
              </div>

              {role === 'host' && (
                <div>
                  <div className="text-[11px] font-semibold text-slate-300 mb-1.5">
                    Arena tanlash:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ARENAS.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onSelectArena(a.id);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border ${
                          room.arenaId === a.id
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-slate-800/80 text-slate-200 border-white/10 hover:border-amber-400/50'
                        }`}
                      >
                        {a.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onLeaveRoom();
                }}
                className="px-4 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs sm:text-sm font-bold text-slate-200 cursor-pointer"
              >
                Bekor qilish
              </button>

              {role === 'host' ? (
                <button
                  type="button"
                  disabled={!room.guestUid || busy}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onStartMatch();
                  }}
                  className="flex-1 h-11 rounded-xl gold-btn disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none font-extrabold text-[#1a1103] text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Swords className="w-5 h-5" />
                  <span>
                    {room.guestUid ? 'Bellashuvni boshlash!' : 'Raqib ulanishini kuting...'}
                  </span>
                </button>
              ) : (
                <div className="flex-1 h-11 rounded-xl bg-slate-900/90 border border-emerald-400/40 text-xs sm:text-sm font-bold text-emerald-300 flex items-center justify-center">
                  Mezbon bellashuvni boshlashini kuting...
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
