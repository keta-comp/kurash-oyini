import React, { useRef, useState } from 'react';
import { Box, Check, Cloud, Coins, Download, Eye, Gem, Link2, Lock, RotateCcw, Upload } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { FIGHTERS, getFighterById } from '../data/gameData';
import { getCustomGLBCharacter, GLOBAL_GLB_KEY } from '../three/characterPipeline';
import { CombatActionType, GameMode, InspectorViewMode } from '../types/game';
import { FighterPortrait } from './FighterPortrait';
import { TopBar } from './TopBar';

interface FighterSelectScreenProps {
  coins: number;
  gems: number;
  soundEnabled: boolean;
  gameMode: GameMode;
  p1FighterId: string;
  p2FighterId: string;
  unlockedFighterIds: string[];
  glbVersion?: number;
  cloudSignedIn?: boolean;
  cloudStatus?: string | null;
  cloudProgress?: number | null;
  onToggleSound: () => void;
  onBack: () => void;
  onPreviewFighter: (id: string) => void;
  onInspectorChange: (view: InspectorViewMode, anim: CombatActionType | 'hero', wireframe: boolean) => void;
  onImportGLB: (fighterId: string, applyAll: boolean, file: File) => Promise<void>;
  onImportGLBUrl: (fighterId: string, applyAll: boolean, url: string) => Promise<void>;
  onPublishGlobalCloud?: () => Promise<void>;
  onApplyAllGlb?: (fighterId: string) => Promise<void>;
  onResetGLB: (fighterId: string, clearGlobal: boolean) => void;
  onExportGLB: () => void;
  onSelectFighter: (slot: 1 | 2, id: string) => void;
  onUnlockFighter: (id: string) => void;
  onContinue: () => void;
}

const VIEW_MODES: Array<{ id: InspectorViewMode; label: string }> = [
  { id: 'free', label: 'Erkin' },
  { id: 'front', label: 'Oldi' },
  { id: 'side', label: 'Yon' },
  { id: 'back', label: 'Orqa' },
  { id: 'head', label: 'Yuz' },
];

const ANIM_MODES: Array<{ id: CombatActionType | 'hero'; label: string }> = [
  { id: 'idle', label: 'Tayyor turish' },
  { id: 'move', label: 'Yurish' },
  { id: 'run', label: 'Yugurish' },
  { id: 'zarba', label: 'Siltash (Tortish)' },
  { id: 'tepish', label: 'Chalish (Oyoq ilish)' },
  { id: 'grappling', label: 'Ushlash' },
  { id: 'shoulder_throw', label: '1. Yelkadan' },
  { id: 'hip_throw', label: '2. Belidan' },
  { id: 'leg_trip', label: '3. Oyoqdan chalish' },
  { id: 'foot_sweep', label: '4. Oyoq supurish' },
  { id: 'lifting_throw', label: '5. Ko‘tarib tashlash' },
  { id: 'side_throw', label: '6. Yon tomonga' },
  { id: 'backward_takedown', label: '7. Orqaga yiqitish' },
  { id: 'balance_break', label: '8. Muvozanat buzish' },
  { id: 'ear_collar_throw', label: '9. Quloqdan olish' },
  { id: 'kneel_takedown', label: '10. Tizzalab yiqitish' },
  { id: 'inner_reap', label: '11. Ichdan chil' },
  { id: 'belt_snap_slam', label: '12. Siltab yiqitish' },
  { id: 'falling_forward', label: 'Yiqilish' },
  { id: 'getting_up', label: 'Qayta turish' },
  { id: 'victory', label: 'G‘alaba' },
];

export const FighterSelectScreen: React.FC<FighterSelectScreenProps> = ({
  coins,
  gems,
  soundEnabled,
  gameMode,
  p1FighterId,
  p2FighterId,
  unlockedFighterIds,
  glbVersion = 0,
  cloudSignedIn = false,
  cloudStatus = null,
  cloudProgress = null,
  onToggleSound,
  onBack,
  onPreviewFighter,
  onInspectorChange,
  onImportGLB,
  onImportGLBUrl,
  onPublishGlobalCloud,
  onApplyAllGlb,
  onResetGLB,
  onExportGLB,
  onSelectFighter,
  onUnlockFighter,
  onContinue,
}) => {
  void glbVersion;
  const [editingSlot, setEditingSlot] = useState<1 | 2>(1);
  const [previewId, setPreviewId] = useState<string>(p1FighterId);
  const [studioOpen, setStudioOpen] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<InspectorViewMode>('free');
  const [animMode, setAnimMode] = useState<CombatActionType | 'hero'>('hero');
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [applyAllGlb, setApplyAllGlb] = useState<boolean>(true);
  const [glbBusy, setGlbBusy] = useState<boolean>(false);
  const [glbError, setGlbError] = useState<string | null>(null);
  const [urlOpen, setUrlOpen] = useState<boolean>(false);
  const [glbUrl, setGlbUrl] = useState<string>('');
  const [, setGlbTick] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeFighter = getFighterById(previewId);
  const isUnlocked = unlockedFighterIds.includes(activeFighter.id);
  const fighterGlb = getCustomGLBCharacter(activeFighter.id);
  const globalGlb = getCustomGLBCharacter(GLOBAL_GLB_KEY);
  const customGlb = fighterGlb ?? globalGlb;

  const applyInspector = (
    nextView: InspectorViewMode,
    nextAnim: CombatActionType | 'hero',
    nextWire: boolean,
  ) => {
    setViewMode(nextView);
    setAnimMode(nextAnim);
    setWireframe(nextWire);
    onInspectorChange(nextView, nextAnim, nextWire);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setGlbBusy(true);
    setGlbError(null);
    try {
      await onImportGLB(activeFighter.id, applyAllGlb, file);
      setGlbTick((n) => n + 1);
    } catch {
      setGlbError('GLB/GLTF faylini yuklashda xato');
    } finally {
      setGlbBusy(false);
    }
  };

  const handleLoadUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = glbUrl.trim();
    if (!trimmed) return;
    setGlbBusy(true);
    setGlbError(null);
    try {
      await onImportGLBUrl(activeFighter.id, applyAllGlb, trimmed);
      setGlbTick((n) => n + 1);
      setUrlOpen(false);
    } catch {
      setGlbError('GLB havolasini yuklashda xato (CORS yoki manzilni tekshiring)');
    } finally {
      setGlbBusy(false);
    }
  };

  const statRows: Array<{ label: string; value: number; color: string }> = [
    { label: 'Kuch', value: activeFighter.stats.kush, color: 'bg-amber-400' },
    { label: 'Tezlik', value: activeFighter.stats.tezlik, color: 'bg-emerald-400' },
    { label: 'Chidamlilik', value: activeFighter.stats.chidamliq, color: 'bg-sky-400' },
    { label: 'Texnika', value: activeFighter.stats.texnika, color: 'bg-orange-400' },
  ];

  const canAfford =
    coins >= activeFighter.unlockCostCoins && gems >= activeFighter.unlockCostGems;

  return (
    <div className="relative z-10 w-full h-full flex flex-col pointer-events-none">
      {/* Side scrims leaving 3D pedestal clear */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#070b14]/95 via-transparent to-[#070b14]/45 sm:bg-gradient-to-r sm:from-[#070b14]/45 sm:via-transparent sm:to-[#070b14]/92 pointer-events-none" />

      <div className="pointer-events-auto">
        <TopBar
          title="POLVON TANLASH"
          coins={coins}
          gems={gems}
          soundEnabled={soundEnabled}
          onBack={() => {
            applyInspector('free', 'hero', false);
            onBack();
          }}
          onToggleSound={onToggleSound}
        />
      </div>

      <div className="relative z-10 flex-1 overflow-y-auto touch-pan-y pointer-events-auto sm:pointer-events-none sm:overflow-hidden flex flex-col sm:flex-row sm:items-center sm:justify-between pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-6 md:px-10 pt-[26vh] sm:pt-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] gap-3 sm:gap-4 lg:gap-6">
        {/* Left: Fighter Identity + 3D Model Sheet Studio Controls */}
        <div className="order-2 sm:order-1 flex flex-col justify-end w-full sm:w-[34%] lg:w-[33%] sm:h-full pb-1 sm:pb-2 lg:pb-3 gap-2 shrink-0">
          <div className="dark-panel panel-gold-edge rounded-xl p-3 sm:p-3.5 lg:p-4 short:p-2.5 pointer-events-auto">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-11 h-11 sm:w-12 sm:h-12 short:w-9 short:h-9 rounded-lg overflow-hidden border border-amber-400/60 shrink-0 bg-slate-950">
                  <FighterPortrait fighter={activeFighter} locked={!isUnlocked} />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] sm:text-xs text-amber-300 font-semibold uppercase tracking-wider truncate">
                    {activeFighter.origin}
                  </div>
                  <div className="font-display text-lg sm:text-xl lg:text-2xl short:text-base font-bold text-white truncate">
                    {activeFighter.name}
                  </div>
                  <div className="text-[11px] sm:text-xs short:hidden text-slate-300 truncate">
                    {activeFighter.title}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  const nextOpen = !studioOpen;
                  setStudioOpen(nextOpen);
                  if (!nextOpen) applyInspector('free', 'hero', false);
                }}
                className={`px-2.5 sm:px-3 py-1.5 sm:py-2 short:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                  studioOpen
                    ? 'gold-btn text-[#1a1103]'
                    : 'dark-card text-amber-200 hover:border-amber-400'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>3D Model</span>
              </button>
            </div>

            {studioOpen && (
              <div className="mt-2.5 pt-2.5 border-t border-white/10 flex flex-col gap-2 max-h-[48vh] short:max-h-[38vh] overflow-y-auto touch-pan-y pr-1">
                {/* Camera angles: Oldi / Yon / Orqa / Yuz + Wireframe */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {VIEW_MODES.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        applyInspector(v.id, animMode, wireframe);
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        viewMode === v.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      applyInspector(viewMode, animMode, !wireframe);
                    }}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                      wireframe
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <Box className="w-3 h-3" />
                    <span>Setka</span>
                  </button>
                </div>

                {/* Core Rigged Animations + 8 Kurash Throws */}
                <div>
                  <div className="text-[11px] text-slate-400 font-semibold mb-1.5">
                    Skelet animatsiyasi
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ANIM_MODES.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          applyInspector(viewMode, a.id, wireframe);
                        }}
                        className={`px-2 py-1.5 rounded text-[11px] font-semibold text-left truncate cursor-pointer ${
                          animMode === a.id
                            ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-200'
                            : 'bg-slate-900/80 border border-white/10 text-slate-300 hover:border-amber-300/50'
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* GLB / GLTF Pipeline Controls */}
                <div className="pt-2 border-t border-white/10 flex flex-col gap-1.5">
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setApplyAllGlb(true);
                      }}
                      className={`px-2 py-1 rounded text-[10px] font-bold truncate cursor-pointer ${
                        applyAllGlb
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      Barcha 9 polvonga
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setApplyAllGlb(false);
                      }}
                      className={`px-2 py-1 rounded text-[10px] font-bold truncate cursor-pointer ${
                        !applyAllGlb
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      Faqat {activeFighter.name}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".glb,.gltf"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={glbBusy}
                      onClick={() => {
                        soundEngine.playUiClick();
                        fileInputRef.current?.click();
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-amber-300" />
                      <span>{glbBusy ? 'Yuklanmoqda...' : 'GLB/GLTF Yuklash'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setUrlOpen((v) => !v);
                      }}
                      title="GLB havola (URL) orqali yuklash"
                      className={`px-2 py-1.5 rounded border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                        urlOpen
                          ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                          : 'bg-slate-800/90 hover:bg-slate-700 border-white/10 text-slate-100'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>URL</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onExportGLB();
                      }}
                      className="px-2.5 py-1.5 rounded bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-slate-100 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-300" />
                      <span>GLB</span>
                    </button>
                    {customGlb && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onResetGLB(activeFighter.id, !fighterGlb && Boolean(globalGlb));
                          setGlbTick((n) => n + 1);
                        }}
                        title="Standart modelga qaytish"
                        className="px-2 py-1.5 rounded bg-rose-950/70 hover:bg-rose-900 border border-rose-400/30 text-[11px] font-semibold text-rose-200 flex items-center cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {urlOpen && (
                    <form onSubmit={handleLoadUrl} className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={glbUrl}
                        onChange={(e) => setGlbUrl(e.target.value)}
                        placeholder="https://.../polvon.glb"
                        className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-950/90 border border-white/15 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="submit"
                        disabled={glbBusy || !glbUrl.trim()}
                        className="px-2.5 py-1 rounded bg-amber-400 text-slate-950 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                      >
                        Ochish
                      </button>
                    </form>
                  )}
                  {customGlb && customGlb.rigStatus === 'unrigged' && (
                    <div className="text-[10px] leading-tight text-amber-300 bg-amber-950/50 border border-amber-400/30 rounded px-2 py-1">
                      Statik model (skeletsiz): {customGlb.name}. Jonlantirish uchun Mixamo.com da Auto-Rig qilib yuklang.
                    </div>
                  )}
                  {customGlb && customGlb.rigStatus !== 'unrigged' && (
                    <div className="text-[10px] text-emerald-300 truncate">
                      GLB faol ({fighterGlb ? activeFighter.name : 'barcha polvonlar'}): {customGlb.name} • {customGlb.mappedBoneCount}/22 suyak • {customGlb.animationCount} klip
                    </div>
                  )}
                  {cloudProgress !== null && (
                    <div className="flex flex-col gap-1">
                      <div className="text-[10px] text-sky-300 font-semibold">
                        Bulutga yuklanmoqda... {cloudProgress}%
                      </div>
                      <div className="h-1.5 rounded bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-sky-400 transition-all duration-150"
                          style={{ width: `${cloudProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {cloudStatus && (
                    <div className="text-[10px] text-sky-300 font-medium">{cloudStatus}</div>
                  )}
                  {customGlb && onPublishGlobalCloud && cloudProgress === null && (
                    <button
                      type="button"
                      disabled={glbBusy}
                      onClick={() => {
                        soundEngine.playUiClick();
                        void onPublishGlobalCloud();
                      }}
                      className="w-full px-2.5 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-[10px] font-bold text-sky-200 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Cloud className="w-3.5 h-3.5 text-sky-300" />
                      <span>
                        {cloudSignedIn
                          ? 'Hamma telefonga qayta ulashish'
                          : 'Barcha qurilmalarga umumiy o‘rnatish'}
                      </span>
                    </button>
                  )}
                  {glbError && <div className="text-[10px] text-rose-300">{glbError}</div>}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center-Right: 3x3 Fighter Grid + Stats Panel */}
        <div className="order-1 sm:order-2 w-full sm:w-[64%] lg:w-[65%] flex flex-col sm:flex-row items-stretch justify-end gap-2.5 sm:gap-3 lg:gap-5 pointer-events-auto">
          {/* 3x3 Grid */}
          <div className="dark-panel panel-gold-edge rounded-xl p-2.5 sm:p-3 lg:p-4 short:p-2 flex flex-col justify-between">
            {gameMode === 'local2p' && (
              <div className="flex items-center gap-1.5 sm:gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setEditingSlot(1);
                    setPreviewId(p1FighterId);
                    onPreviewFighter(p1FighterId);
                  }}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] sm:text-xs font-bold transition-colors cursor-pointer truncate ${
                    editingSlot === 1
                      ? 'bg-blue-600 text-white border border-blue-300'
                      : 'bg-slate-800/80 text-slate-300 hover:text-white'
                  }`}
                >
                  1P: {getFighterById(p1FighterId).name}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setEditingSlot(2);
                    setPreviewId(p2FighterId);
                    onPreviewFighter(p2FighterId);
                  }}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] sm:text-xs font-bold transition-colors cursor-pointer truncate ${
                    editingSlot === 2
                      ? 'bg-emerald-600 text-white border border-emerald-300'
                      : 'bg-slate-800/80 text-slate-300 hover:text-white'
                  }`}
                >
                  2P: {getFighterById(p2FighterId).name}
                </button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-1.5 sm:gap-2 lg:gap-2.5 short:gap-1.5">
              {FIGHTERS.map((f) => {
                const unlocked = unlockedFighterIds.includes(f.id);
                const selected = f.id === (editingSlot === 1 ? p1FighterId : p2FighterId);
                const inspected = f.id === previewId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setPreviewId(f.id);
                      onPreviewFighter(f.id);
                      onSelectFighter(editingSlot, f.id);
                    }}
                    className={`relative aspect-square w-full sm:w-16 sm:h-16 md:w-20 md:h-20 lg:w-24 lg:h-24 short:w-14 short:h-14 rounded-lg overflow-hidden transition-all cursor-pointer ${
                      inspected
                        ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(234,179,73,0.45)]'
                        : 'border border-white/15 hover:border-amber-300/60'
                    }`}
                  >
                    <FighterPortrait fighter={f} locked={!unlocked} />
                    <div className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 px-1 text-[9px] lg:text-[10px] font-bold text-center text-white truncate">
                      {f.name}
                    </div>
                    {!unlocked && (
                      <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                        <Lock className="w-5 h-5 lg:w-6 lg:h-6 text-amber-300" />
                      </div>
                    )}
                    {selected && unlocked && (
                      <div className="absolute top-1 right-1 w-3.5 h-3.5 lg:w-4 lg:h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 lg:w-3 lg:h-3 stroke-[3]" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Stats & Confirm Card */}
          <div className="dark-panel panel-gold-edge rounded-xl p-3.5 sm:p-4 lg:p-5 short:p-2.5 w-full sm:w-52 md:w-64 lg:w-72 flex flex-col justify-between">
            <div>
              <div className="text-[10px] lg:text-xs font-semibold text-amber-300 uppercase tracking-wider truncate">
                {activeFighter.title}
              </div>
              <h2 className="font-display text-xl lg:text-3xl short:text-lg font-bold text-white mt-0.5 truncate">
                {activeFighter.name}
              </h2>
              <p className="text-[11px] lg:text-xs short:hidden text-slate-400 mt-0.5 truncate">
                Kelib chiqishi: {activeFighter.origin}
              </p>

              <div className="mt-2.5 lg:mt-5 short:mt-1.5 flex flex-col gap-2 lg:gap-3.5 short:gap-1.5">
                {statRows.map((row) => (
                  <div key={row.label}>
                    <div className="flex items-center justify-between text-[11px] lg:text-xs mb-0.5 lg:mb-1">
                      <span className="text-slate-200 font-medium">{row.label}</span>
                      <span className="font-mono-num text-amber-200 font-bold">{row.value}</span>
                    </div>
                    <div className="h-1.5 lg:h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${row.color} transition-all duration-200`}
                        style={{ width: `${row.value}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-3 lg:mt-6 short:mt-2">
              {isUnlocked ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    applyInspector('free', 'hero', false);
                    onContinue();
                  }}
                  className="gold-btn w-full h-10 lg:h-12 short:h-9 rounded-lg font-extrabold text-[#1a1103] text-sm lg:text-base tracking-wide cursor-pointer"
                >
                  Tanlash
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onUnlockFighter(activeFighter.id);
                  }}
                  className={`w-full h-10 lg:h-12 short:h-9 rounded-lg font-bold text-xs lg:text-sm flex items-center justify-center gap-1.5 transition-colors ${
                    canAfford
                      ? 'gold-btn text-[#1a1103] cursor-pointer'
                      : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                  <span>Ochish:</span>
                  {activeFighter.unlockCostCoins > 0 && (
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Coins className="w-3 h-3 lg:w-3.5 lg:h-3.5" />
                      {activeFighter.unlockCostCoins}
                    </span>
                  )}
                  {activeFighter.unlockCostGems > 0 && (
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Gem className="w-3 h-3 lg:w-3.5 lg:h-3.5" />
                      {activeFighter.unlockCostGems}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
