import { SaveData } from '../types/game';

const STORAGE_KEY = 'kures_arenasi_save_v1';

export const DEFAULT_SAVE: SaveData = {
  playerName: 'BOTIR',
  coins: 3500,
  gems: 120,
  xp: 3450,
  level: 12,
  wins: 24,
  losses: 6,
  totalStrikes: 18,
  totalThrows: 6,
  tournamentsWon: 0,
  selectedFighterId: 'nuras',
  selectedArenaId: 'sport_zali',
  equippedOutfitId: null,
  unlockedFighterIds: ['nuras', 'bolat', 'qayrat', 'berdax', 'alpamis', 'dawran'],
  unlockedOutfitIds: [],
  claimedAchievementIds: [],
  settings: {
    soundEnabled: true,
    volume: 0.7,
    difficulty: 'medium',
    roundSeconds: 120,
  },
};

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      settings: {
        ...DEFAULT_SAVE.settings,
        ...(parsed.settings ?? {}),
      },
      unlockedFighterIds: Array.isArray(parsed.unlockedFighterIds)
        ? parsed.unlockedFighterIds
        : DEFAULT_SAVE.unlockedFighterIds,
      unlockedOutfitIds: Array.isArray(parsed.unlockedOutfitIds)
        ? parsed.unlockedOutfitIds
        : DEFAULT_SAVE.unlockedOutfitIds,
      claimedAchievementIds: Array.isArray(parsed.claimedAchievementIds)
        ? parsed.claimedAchievementIds
        : DEFAULT_SAVE.claimedAchievementIds,
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function saveSaveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetSaveData(): SaveData {
  const fresh = structuredClone(DEFAULT_SAVE);
  saveSaveData(fresh);
  return fresh;
}

export function xpForNextLevel(level: number): number {
  return 1000 + level * 350;
}
