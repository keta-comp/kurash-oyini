import React from 'react';
import { Award, Check, Coins, Gem, Settings, Shirt, ShoppingBag, Trophy, User } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ACHIEVEMENTS, getFighterById, OUTFITS } from '../data/gameData';
import { Difficulty, ProfileTab, SaveData } from '../types/game';
import { xpForNextLevel } from '../utils/storage';
import { FighterPortrait } from './FighterPortrait';
import { TopBar } from './TopBar';

interface ProfileScreenProps {
  save: SaveData;
  activeTab: ProfileTab;
  onChangeTab: (tab: ProfileTab) => void;
  onBack: () => void;
  onToggleSound: () => void;
  onBuyOutfit: (outfitId: string) => void;
  onEquipOutfit: (outfitId: string | null) => void;
  onClaimAchievement: (achievementId: string) => void;
  onUpdateSettings: (patch: Partial<SaveData['settings']>) => void;
  onResetSave: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  save,
  activeTab,
  onChangeTab,
  onBack,
  onToggleSound,
  onBuyOutfit,
  onEquipOutfit,
  onClaimAchievement,
  onUpdateSettings,
  onResetSave,
}) => {
  const fighter = getFighterById(save.selectedFighterId);
  const totalGames = save.wins + save.losses;
  const winRate = totalGames > 0 ? Math.round((save.wins / totalGames) * 100) : 0;
  const xpGoal = xpForNextLevel(save.level);
  const xpPct = Math.min(100, Math.round((save.xp / xpGoal) * 100));

  const tabs: Array<{ id: ProfileTab; label: string; icon: React.ReactNode }> = [
    { id: 'profil', label: 'Profil', icon: <User className="w-4 h-4" /> },
    { id: 'jetistikler', label: 'Yutuqlar', icon: <Award className="w-4 h-4" /> },
    { id: 'dukan', label: 'Do‘kon', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'kiyimler', label: 'Kiyimlar', icon: <Shirt className="w-4 h-4" /> },
    { id: 'sazlamalar', label: 'Sozlamalar', icon: <Settings className="w-4 h-4" /> },
  ];

  const featuredOutfit = OUTFITS[0];
  const featuredOwned = save.unlockedOutfitIds.includes(featuredOutfit.id);
  const featuredEquipped = save.equippedOutfitId === featuredOutfit.id;

  return (
    <div className="relative z-10 w-full h-full flex flex-col bg-[radial-gradient(ellipse_at_top,rgba(30,58,138,0.30),rgba(6,10,20,0.84))]">
      <TopBar
        title="PROFIL"
        coins={save.coins}
        gems={save.gems}
        soundEnabled={save.settings.soundEnabled}
        onBack={onBack}
        onToggleSound={onToggleSound}
      />

      <div className="flex-1 flex items-start sm:items-center justify-center pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-6 pt-1.5 sm:pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] overflow-y-auto touch-pan-y">
        <div className="w-full max-w-5xl grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-4 lg:gap-5 items-stretch">
          {/* Navigation Menu: horizontal bar on narrow portrait, vertical sidebar on landscape & desktop */}
          <div className="sm:col-span-3 dark-panel rounded-xl p-2 sm:p-2.5 lg:p-3 flex flex-row sm:flex-col gap-1.5 sm:gap-2 overflow-x-auto touch-pan-x shrink-0">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onChangeTab(tab.id);
                  }}
                  className={`flex items-center gap-2 sm:gap-2.5 px-3 sm:px-3.5 py-2 sm:py-2.5 lg:py-3 short:py-2 rounded-lg text-xs sm:text-sm short:text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'gold-btn text-[#1a1103] font-bold'
                      : 'text-slate-200 hover:bg-white/5'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Center Panel */}
          <div className="sm:col-span-6 dark-panel rounded-xl p-4 sm:p-5 lg:p-6 short:p-3.5 short:max-h-[calc(100dvh-68px)] overflow-y-auto touch-pan-y flex flex-col justify-between">
            {activeTab === 'profil' && (
              <div>
                <div className="flex items-center gap-4 pb-5 border-b border-white/10">
                  <div className="w-20 h-20 rounded-xl overflow-hidden border-2 border-amber-400/70 shrink-0">
                    <FighterPortrait fighter={fighter} />
                  </div>
                  <div className="flex-1">
                    <div className="font-display text-2xl font-bold text-white">{fighter.name}</div>
                    <div className="text-xs text-amber-300 font-semibold mt-0.5">
                      Daraja {save.level} · {fighter.title}
                    </div>
                    <div className="mt-2.5 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                      <div className="h-full bg-amber-400" style={{ width: `${xpPct}%` }} />
                    </div>
                    <div className="text-[11px] font-mono-num text-slate-300 mt-1 text-right">
                      {save.xp} / {xpGoal} XP
                    </div>
                  </div>
                </div>

                <h3 className="text-sm font-bold text-amber-200 mt-5 mb-3">Statistika</h3>
                <div className="flex flex-col gap-3 text-sm">
                  <div className="flex justify-between items-center py-2 border-b border-white/5">
                    <span className="text-slate-300">G‘alabalar</span>
                    <span className="font-mono-num font-bold text-emerald-300">{save.wins}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-white/5">
                    <span className="text-slate-300">Mag‘lubiyatlar</span>
                    <span className="font-mono-num font-bold text-rose-300">{save.losses}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-white/5">
                    <span className="text-slate-300">G‘alaba foizi</span>
                    <span className="font-mono-num font-bold text-amber-300">{winRate}%</span>
                  </div>
                  <div className="flex justify-between items-center py-2">
                    <span className="text-slate-300">Turnir kuboklari</span>
                    <span className="font-mono-num font-bold text-white">{save.tournamentsWon}</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'jetistikler' && (
              <div className="flex flex-col gap-3">
                <h3 className="text-base font-bold text-amber-200 mb-1">Yutuqlar</h3>
                {ACHIEVEMENTS.map((ach) => {
                  const val =
                    ach.metric === 'wins'
                      ? save.wins
                      : ach.metric === 'throws'
                        ? save.totalThrows
                        : ach.metric === 'strikes'
                          ? save.totalStrikes
                          : save.tournamentsWon;
                  const done = val >= ach.target;
                  const claimed = save.claimedAchievementIds.includes(ach.id);
                  return (
                    <div
                      key={ach.id}
                      className="rounded-lg bg-slate-900/80 border border-white/10 p-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-bold text-white flex items-center gap-2">
                          <Trophy className="w-4 h-4 text-amber-400" />
                          <span>{ach.title}</span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">{ach.description}</div>
                        <div className="text-[11px] font-mono-num text-amber-300 mt-1">
                          {Math.min(val, ach.target)} / {ach.target} · +{ach.rewardCoins} oltin, +{ach.rewardGems} olmos
                        </div>
                      </div>
                      {claimed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300 px-3 py-1.5">
                          <Check className="w-4 h-4" /> Olindi
                        </span>
                      ) : done ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onClaimAchievement(ach.id);
                          }}
                          className="gold-btn px-3.5 py-1.5 rounded-md text-xs font-extrabold text-[#1a1103] cursor-pointer shrink-0"
                        >
                          Olish
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500 px-2">Jarayonda</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {(activeTab === 'kiyimler' || activeTab === 'dukan') && (
              <div className="flex flex-col gap-3">
                <h3 className="text-base font-bold text-amber-200 mb-1">
                  {activeTab === 'kiyimler' ? 'Milliy kiyimlar' : 'Do‘kon'}
                </h3>
                {OUTFITS.map((o) => {
                  const owned = save.unlockedOutfitIds.includes(o.id);
                  const equipped = save.equippedOutfitId === o.id;
                  const canAfford = save.coins >= o.priceCoins && save.gems >= o.priceGems;
                  return (
                    <div
                      key={o.id}
                      className="rounded-lg bg-slate-900/80 border border-white/10 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="w-11 h-11 rounded-lg border border-amber-300/60 shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${o.chapanColor} 65%, ${o.trimColor} 100%)`,
                          }}
                        />
                        <div>
                          <div className="text-sm font-bold text-white">{o.name}</div>
                          <div className="text-xs text-slate-400">{o.subtitle}</div>
                          <div className="text-[11px] text-amber-300 mt-0.5">{o.bonusText}</div>
                        </div>
                      </div>

                      {owned ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onEquipOutfit(equipped ? null : o.id);
                          }}
                          className={`px-3.5 py-2 rounded-md text-xs font-bold cursor-pointer ${
                            equipped
                              ? 'bg-emerald-600 text-white'
                              : 'dark-card text-amber-200 hover:border-amber-400'
                          }`}
                        >
                          {equipped ? 'Kiyilgan' : 'Kiyish'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => {
                            soundEngine.playUiClick();
                            onBuyOutfit(o.id);
                          }}
                          className={`px-3.5 py-2 rounded-md text-xs font-bold inline-flex items-center gap-1.5 ${
                            canAfford
                              ? 'gold-btn text-[#1a1103] cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <Coins className="w-3.5 h-3.5" />
                          <span className="font-mono-num">{o.priceCoins}</span>
                          {o.priceGems > 0 && (
                            <>
                              <Gem className="w-3.5 h-3.5 ml-1" />
                              <span className="font-mono-num">{o.priceGems}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === 'sazlamalar' && (
              <div className="flex flex-col gap-5">
                <h3 className="text-base font-bold text-amber-200">O‘yin sozlamalari</h3>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">Ovoz effektlari</div>
                    <div className="text-xs text-slate-400">Zarba, nog‘ora va kurash ovozlari</div>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleSound}
                    className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      save.settings.soundEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {save.settings.soundEnabled ? 'Yoqilgan' : 'O‘chirilgan'}
                  </button>
                </div>

                <div>
                  <div className="text-sm font-semibold text-white mb-2">AI Qiyinligi</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'easy', label: 'Oson' },
                        { id: 'medium', label: 'O‘rta' },
                        { id: 'hard', label: 'Qiyin' },
                      ] as Array<{ id: Difficulty; label: string }>
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateSettings({ difficulty: d.id });
                        }}
                        className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                          save.settings.difficulty === d.id
                            ? 'gold-btn text-[#1a1103]'
                            : 'dark-card text-slate-300'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-sm font-semibold text-white mb-2">Raund vaqti</div>
                  <div className="grid grid-cols-3 gap-2">
                    {[90, 120, 180].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateSettings({ roundSeconds: sec });
                        }}
                        className={`py-2 rounded-lg text-xs font-bold font-mono-num cursor-pointer ${
                          save.settings.roundSeconds === sec
                            ? 'gold-btn text-[#1a1103]'
                            : 'dark-card text-slate-300'
                        }`}
                      >
                        {sec / 60 === 1.5 ? '01:30' : sec === 120 ? '02:00' : '03:00'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 flex justify-between items-center">
                  <span className="text-xs text-slate-400">Natijalarni boshidan boshlash</span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onResetSave();
                    }}
                    className="px-3.5 py-2 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs font-bold text-rose-200 hover:bg-rose-900/70 cursor-pointer"
                  >
                    Tozalash
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Featured Outfit Showcase Card */}
          <div className="sm:col-span-3 dark-panel rounded-xl p-4 lg:p-5 short:p-3 flex flex-col items-center justify-between text-center">
            <div className="text-[11px] lg:text-xs uppercase tracking-widest text-amber-300 font-semibold">
              {featuredOutfit.name}
            </div>
            <div
              className="w-28 h-32 lg:w-36 lg:h-44 short:w-24 short:h-24 rounded-xl my-2.5 lg:my-4 short:my-2 border border-amber-400/50 flex flex-col items-center justify-center shadow-inner"
              style={{
                background: `linear-gradient(180deg, ${featuredOutfit.chapanColor} 0%, #0f172a 100%)`,
              }}
            >
              <Shirt className="w-12 h-12 lg:w-16 lg:h-16 short:w-10 short:h-10 text-amber-300" />
              <div className="mt-1.5 h-2 w-12 lg:w-14 rounded-full bg-red-600" />
            </div>
            <div className="w-full">
              <div className="text-xs text-slate-300 mb-3">{featuredOutfit.subtitle}</div>
              {featuredOwned ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onEquipOutfit(featuredEquipped ? null : featuredOutfit.id);
                  }}
                  className="gold-btn w-full h-11 rounded-lg text-sm font-extrabold text-[#1a1103] cursor-pointer"
                >
                  {featuredEquipped ? 'Yechish' : 'Kiyish'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={save.coins < featuredOutfit.priceCoins}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onBuyOutfit(featuredOutfit.id);
                  }}
                  className={`w-full h-11 rounded-lg text-sm font-extrabold flex items-center justify-center gap-2 ${
                    save.coins >= featuredOutfit.priceCoins
                      ? 'gold-btn text-[#1a1103] cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <span>Sotib olish</span>
                  <span className="inline-flex items-center gap-1 font-mono-num">
                    <Coins className="w-4 h-4" />
                    {featuredOutfit.priceCoins}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
