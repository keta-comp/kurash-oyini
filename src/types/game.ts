export type ScreenId =
  | 'title'
  | 'mode'
  | 'online_lobby'
  | 'fighters'
  | 'arenas'
  | 'vs'
  | 'combat'
  | 'training'
  | 'tournament'
  | 'result'
  | 'profile';

export type GameMode = 'ai' | 'local2p' | 'tournament' | 'online';

export type OnlineRole = 'none' | 'host' | 'guest';

export interface OnlineRoomData {
  roomCode: string;
  hostUid: string;
  hostName: string;
  hostFighterId: string;
  guestUid: string | null;
  guestName: string | null;
  guestFighterId: string | null;
  arenaId: ArenaId;
  roundSeconds: number;
  status: 'waiting' | 'ready' | 'playing' | 'finished';
  winnerSlot: 1 | 2 | null;
  hostOfferSdp: string;
  guestAnswerSdp: string;
}

export interface OnlineGuestInput {
  seq: number;
  moveX: number;
  moveZ: number;
  action: CombatActionType | '';
  techniqueId: WrestlingTechniqueId | '';
  actionSeq: number;
}

export interface OnlineCombatEvent {
  seq: number;
  kind: 'strike' | 'kick' | 'grapple' | 'throw' | 'slam' | 'break' | 'counter' | 'dodge' | 'gong' | 'victory';
  text?: string;
  subtext?: string;
  color?: string;
  x?: number;
  z?: number;
}

export interface OnlineCombatState {
  seq: number;
  round: number;
  maxRounds: number;
  timeRemaining: number;
  phase: 'intro' | 'fighting' | 'round_end' | 'match_end';
  bannerText: string | null;
  p1X: number;
  p1Y: number;
  p1Z: number;
  p1Yaw: number;
  p1Action: CombatActionType;
  p1Hp: number;
  p1MaxHp: number;
  p1Stam: number;
  p1Bal: number;
  p1Usul: number;
  p1Score: number;
  p1Rounds: number;
  p1Flash: number;
  p2X: number;
  p2Y: number;
  p2Z: number;
  p2Yaw: number;
  p2Action: CombatActionType;
  p2Hp: number;
  p2MaxHp: number;
  p2Stam: number;
  p2Bal: number;
  p2Usul: number;
  p2Score: number;
  p2Rounds: number;
  p2Flash: number;
  gActive: boolean;
  gInit: 1 | 2;
  gSide: 'left' | 'right';
  gTime: number;
  gMaxTime: number;
  gThrow: boolean;
  gTech: WrestlingTechniqueId | null;
  gCounterSlot: 1 | 2 | null;
  gCounterTime: number;
  selectedTech: WrestlingTechniqueId;
  lastEventSeq: number;
  lastEventKind: string;
  lastEventText: string;
  lastEventSub: string;
  lastEventColor: string;
  lastEventX: number;
  lastEventZ: number;
  winnerSlot: 1 | 2 | null;
  strikesLanded: number;
  grapplesLanded: number;
  throwsLanded: number;
}

export type ArenaId = 'sport_zali' | 'aqsham_maydani' | 'kegeyli_arenasi';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type ProfileTab = 'profil' | 'jetistikler' | 'dukan' | 'kiyimler' | 'sazlamalar';

export interface FighterStats {
  kush: number; // Strength / Damage (0-100)
  tezlik: number; // Speed (0-100)
  chidamliq: number; // Health & Stamina (0-100)
  texnika: number; // Throw & Usul power (0-100)
}

export interface FighterConfig {
  id: string;
  name: string;
  title: string;
  origin: string;
  portraitUrl?: string;
  stats: FighterStats;
  chapanColor: string;
  trimColor: string;
  beltColor: string;
  skinTone: string;
  hairColor: string;
  scale: number;
  unlockCostCoins: number;
  unlockCostGems: number;
}

export interface OutfitConfig {
  id: string;
  name: string;
  subtitle: string;
  chapanColor: string;
  trimColor: string;
  beltColor: string;
  priceCoins: number;
  priceGems: number;
  bonusText: string;
}

export interface ArenaConfig {
  id: ArenaId;
  name: string;
  subtitle: string;
  description: string;
  skyTop: string;
  skyBottom: string;
  accentColor: string;
}

export interface AchievementConfig {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardCoins: number;
  rewardGems: number;
  metric: 'wins' | 'throws' | 'strikes' | 'tournaments';
}

export interface TournamentMatch {
  id: string;
  round: 0 | 1 | 2; // 0: Quarterfinal, 1: Semifinal, 2: Final
  fighterAId: string | null;
  fighterBId: string | null;
  winnerId: string | null;
}

export interface TournamentState {
  active: boolean;
  playerFighterId: string;
  matches: TournamentMatch[];
  currentRound: 0 | 1 | 2;
  championId: string | null;
}

export interface SaveData {
  playerName: string;
  coins: number;
  gems: number;
  xp: number;
  level: number;
  wins: number;
  losses: number;
  totalStrikes: number;
  totalThrows: number;
  tournamentsWon: number;
  selectedFighterId: string;
  selectedArenaId: ArenaId;
  equippedOutfitId: string | null;
  unlockedFighterIds: string[];
  unlockedOutfitIds: string[];
  claimedAchievementIds: string[];
  settings: {
    soundEnabled: boolean;
    volume: number;
    difficulty: Difficulty;
    roundSeconds: number;
  };
}

export type CombatActionType =
  | 'idle'
  | 'move'
  | 'run'
  | 'zarba'
  | 'ushlash'
  | 'grappling'
  | 'left_hand_grip'
  | 'right_hand_grip'
  | 'tepish'
  | 'usul'
  | 'hip_throw'
  | 'shoulder_throw'
  | 'leg_trip'
  | 'foot_sweep'
  | 'lifting_throw'
  | 'side_throw'
  | 'backward_takedown'
  | 'balance_break'
  | 'ear_collar_throw'
  | 'kneel_takedown'
  | 'inner_reap'
  | 'belt_snap_slam'
  | 'thrown'
  | 'falling_forward'
  | 'falling_backward'
  | 'grounded'
  | 'qochish'
  | 'hit'
  | 'knockdown'
  | 'getting_up'
  | 'victory'
  | 'defeat';

export type WrestlingTechniqueId =
  | 'yelkadan_oshirish'
  | 'belidan_oshirish'
  | 'oyoqdan_chalish'
  | 'oyoqni_supurish'
  | 'kotarib_uloqtirish'
  | 'yon_tomonga'
  | 'orqaga_yiqitish'
  | 'muvozanatdan_chiqarish'
  | 'quloqdan_olish'
  | 'tizzalab_yiqitish'
  | 'ichdan_chil'
  | 'belbogdan_siltash';

export interface WrestlingTechniqueConfig {
  id: WrestlingTechniqueId;
  keyNum: number;
  name: string;
  shortName: string;
  englishName: string;
  animClip: CombatActionType;
  defenderFallClip: 'falling_forward' | 'falling_backward';
  staminaCost: number;
  damage: number;
  balanceDamage: number;
  maxTargetBalance: number; // Above this threshold, defender resists/counters much more easily
  duration: number;
  counterWindowEnd: number; // Normalized 0..1 end of counter opportunity
  commitTime: number; // Normalized 0..1 throw launch moment
  impactTime: number; // Normalized 0..1 mat landing moment
  peakHeight: number; // Meters above mat during throw arc (0 for balance break)
  throwDistance: number; // Forward (+) or backward (-) landing offset from attacker
  sideOffset: number; // Lateral trajectory curve
  kurashCallout: string;
  scorePoints: number;
}

export type InspectorViewMode = 'free' | 'front' | 'side' | 'back' | 'head';

export interface FighterHudState {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  balance: number;
  maxBalance: number;
  usul: number; // 0..100
  score: number;
  roundsWon: number;
  action: CombatActionType;
  chapanColor: string;
  trimColor: string;
  fatigued: boolean;
}

export interface CombatCallout {
  id: number;
  text: string;
  subtext?: string;
  color: string;
  xPercent: number;
  yPercent: number;
}

export interface GrappleHudState {
  active: boolean;
  initiatorSlot: 1 | 2;
  gripSide: 'left' | 'right';
  timeLeft: number;
  maxTime: number;
  inThrow: boolean;
  activeTechniqueId: WrestlingTechniqueId | null;
  counterWindowForSlot: 1 | 2 | null;
  counterTimeLeft: number;
}

export interface CombatSnapshot {
  p1: FighterHudState;
  p2: FighterHudState;
  round: number;
  maxRounds: number;
  timeRemaining: number;
  phase: 'intro' | 'fighting' | 'round_end' | 'match_end';
  bannerText: string | null;
  paused: boolean;
  grapple: GrappleHudState | null;
  selectedTechniqueId: WrestlingTechniqueId;
}

export interface MatchResult {
  winnerSlot: 1 | 2;
  winnerId: string;
  loserId: string;
  p1Rounds: number;
  p2Rounds: number;
  durationSeconds: number;
  strikesLanded: number;
  grapplesLanded: number;
  throwsLanded: number;
  coinsEarned: number;
  gemsEarned: number;
  xpEarned: number;
}
