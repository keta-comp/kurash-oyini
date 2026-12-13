import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { soundEngine } from './audio/soundEngine';
import { ArenaSelectScreen } from './components/ArenaSelectScreen';
import { CombatHUD } from './components/CombatHUD';
import { FighterSelectScreen } from './components/FighterSelectScreen';
import { LandscapeGate } from './components/LandscapeGate';
import { ModeSelectScreen } from './components/ModeSelectScreen';
import { OnlineLobbyScreen } from './components/OnlineLobbyScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { ResultScreen } from './components/ResultScreen';
import { TitleScreen } from './components/TitleScreen';
import { TournamentScreen } from './components/TournamentScreen';
import { TrainingDemoId, TrainingScreen } from './components/TrainingScreen';
import { VsScreen } from './components/VsScreen';
import { ACHIEVEMENTS, FIGHTERS, getFighterById, OUTFITS } from './data/gameData';
import {
  auth,
  formatFirebaseAuthError,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
} from './firebase';
import {
  publishGlobalGLBToCloud,
  subscribeGlobalModelMeta,
  syncGlobalModelFromCloud,
} from './services/globalModelSync';
import { OnlineMatchSession, OnlineTransportMode } from './services/onlineMatch';
import {
  clearCustomGLBCharacter,
  getCustomGLBCharacter,
  GLOBAL_GLB_KEY,
  hydratePersistedCustomGLBs,
  importGLBCharacterBuffer,
  loadGLBCharacterFromUrl,
} from './three/characterPipeline';
import { KuresEngine } from './three/combatEngine';
import { setProceduralFallbackAllowed } from './three/wrestlerModel';
import {
  ArenaId,
  CombatActionType,
  CombatCallout,
  CombatSnapshot,
  GameMode,
  MatchResult,
  OnlineRole,
  OnlineRoomData,
  ProfileTab,
  SaveData,
  ScreenId,
  TournamentMatch,
  TournamentState,
  WrestlingTechniqueId,
} from './types/game';
import {
  deletePersistedGLB,
  getPersistedGLB,
  loadAllPersistedGLBs,
  savePersistedGLB,
} from './utils/glbStorage';
import { loadSaveData, resetSaveData, saveSaveData, xpForNextLevel } from './utils/storage';

function buildInitialTournament(playerFighterId: string): TournamentState {
  const others = FIGHTERS.filter((f) => f.id !== playerFighterId).slice(0, 7);
  const roster = [playerFighterId, ...others.map((o) => o.id)];
  const matches: TournamentMatch[] = [
    { id: 'qf-0', round: 0, fighterAId: roster[0], fighterBId: roster[1], winnerId: null },
    { id: 'qf-1', round: 0, fighterAId: roster[2], fighterBId: roster[3], winnerId: null },
    { id: 'qf-2', round: 0, fighterAId: roster[4], fighterBId: roster[5], winnerId: null },
    { id: 'qf-3', round: 0, fighterAId: roster[6], fighterBId: roster[7], winnerId: null },
    { id: 'sf-0', round: 1, fighterAId: null, fighterBId: null, winnerId: null },
    { id: 'sf-1', round: 1, fighterAId: null, fighterBId: null, winnerId: null },
    { id: 'final', round: 2, fighterAId: null, fighterBId: null, winnerId: null },
  ];
  return {
    active: true,
    playerFighterId,
    matches,
    currentRound: 0,
    championId: null,
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KuresEngine | null>(null);
  const onlineSessionRef = useRef<OnlineMatchSession | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<ScreenId>('title');
  const [fighterBackScreen, setFighterBackScreen] = useState<'title' | 'mode'>('title');
  const [profileTab, setProfileTab] = useState<ProfileTab>('profil');
  const [gameMode, setGameMode] = useState<GameMode>('ai');
  const [p1OverrideId, setP1OverrideId] = useState<string | null>(null);
  const [p2FighterId, setP2FighterId] = useState<string>('bolat');
  const [tournament, setTournament] = useState<TournamentState>(() =>
    buildInitialTournament(loadSaveData().selectedFighterId),
  );
  const [lastResult, setLastResult] = useState<MatchResult | null>(null);

  const [snapshot, setSnapshot] = useState<CombatSnapshot | null>(null);
  const [callouts, setCallouts] = useState<CombatCallout[]>([]);
  const [matchRunId, setMatchRunId] = useState<number>(0);
  const [glbVersion, setGlbVersion] = useState<number>(0);

  // Firebase Auth + Global Cloud Model sync state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => auth.currentUser);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);
  const [cloudProgress, setCloudProgress] = useState<number | null>(null);

  // Online Room-Code Multiplayer state
  const [onlineRole, setOnlineRole] = useState<OnlineRole>('none');
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomData | null>(null);
  const [onlineTransport, setOnlineTransport] = useState<OnlineTransportMode>('connecting');
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  // Keep refs to current state for engine callbacks without tearing down WebGL
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;

  const onlineRoleRef = useRef(onlineRole);
  onlineRoleRef.current = onlineRole;

  const saveRef = useRef(save);
  saveRef.current = save;

  const p1OverrideRef = useRef(p1OverrideId);
  p1OverrideRef.current = p1OverrideId;

  const p2FighterIdRef = useRef(p2FighterId);
  p2FighterIdRef.current = p2FighterId;

  const tournamentRef = useRef(tournament);
  tournamentRef.current = tournament;

  const screenRef = useRef(screen);
  screenRef.current = screen;

  const fighterBackScreenRef = useRef(fighterBackScreen);
  fighterBackScreenRef.current = fighterBackScreen;

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveSaveData(next);
      return next;
    });
  }, []);

  useEffect(() => {
    soundEngine.configure(save.settings.soundEnabled, save.settings.volume);
  }, [save.settings.soundEnabled, save.settings.volume]);

  useEffect(() => {
    soundEngine.preloadToasty();
  }, []);

  useEffect(() => {
    return subscribeAuth((u) => {
      setFirebaseUser(u);
      if (u?.displayName && saveRef.current.playerName === 'Polvon') {
        updateSave((prev) => ({
          ...prev,
          playerName: u.displayName!.slice(0, 32),
        }));
      }
    });
  }, [updateSave]);

  const cleanupOnlineSession = useCallback(async () => {
    const sess = onlineSessionRef.current;
    if (sess) {
      await sess.finishRoom(null).catch(() => {});
      sess.dispose();
      onlineSessionRef.current = null;
    }
    setOnlineRole('none');
    setOnlineRoom(null);
    setOnlineTransport('connecting');
    setOnlineError(null);
    setP1OverrideId(null);
  }, []);

  const ensureOnlineSession = useCallback((): OnlineMatchSession => {
    if (onlineSessionRef.current) return onlineSessionRef.current;
    const sess = new OnlineMatchSession({
      onRoomUpdate: (room) => {
        setOnlineRoom(room);
        if (room.status === 'playing' && screenRef.current === 'online_lobby') {
          setGameMode('online');
          setP1OverrideId(room.hostFighterId);
          setP2FighterId(room.guestFighterId ?? 'bolat');
          updateSave((prev) => ({ ...prev, selectedArenaId: room.arenaId }));
          setScreen('vs');
        } else if (room.status === 'finished' && screenRef.current === 'online_lobby') {
          setOnlineError('Xona yopildi');
          setOnlineRoom(null);
          setOnlineRole('none');
        }
      },
      onTransportChange: (mode) => setOnlineTransport(mode),
      onHostState: (st) => engineRef.current?.applyRemoteHostState(st),
      onGuestInput: (inp) => engineRef.current?.applyRemoteGuestInput(inp),
      onError: (msg) => setOnlineError(msg),
    });
    onlineSessionRef.current = sess;
    return sess;
  }, [updateSave]);

  const handleMatchEnd = useCallback(
    (result: MatchResult) => {
      setLastResult(result);
      const isOnlineGuest =
        gameModeRef.current === 'online' && onlineRoleRef.current === 'guest';
      const playerWon = isOnlineGuest ? result.winnerSlot === 2 : result.winnerSlot === 1;

      if (gameModeRef.current === 'online' && onlineRoleRef.current === 'host') {
        void onlineSessionRef.current?.finishRoom(result.winnerSlot);
      }

      updateSave((prev) => {
        let nextXp = prev.xp + result.xpEarned;
        let nextLevel = prev.level;
        while (nextXp >= xpForNextLevel(nextLevel)) {
          nextXp -= xpForNextLevel(nextLevel);
          nextLevel += 1;
        }
        return {
          ...prev,
          coins: prev.coins + result.coinsEarned,
          gems: prev.gems + result.gemsEarned,
          xp: nextXp,
          level: nextLevel,
          wins: prev.wins + (playerWon ? 1 : 0),
          losses: prev.losses + (playerWon ? 0 : 1),
          totalStrikes: prev.totalStrikes + result.strikesLanded,
          totalThrows: prev.totalThrows + result.throwsLanded,
        };
      });

      if (gameModeRef.current === 'tournament') {
        setTournament((prev) => {
          const matches = prev.matches.map((m) => ({ ...m }));
          const round = prev.currentRound;
          for (const m of matches) {
            if (m.round !== round || m.winnerId) continue;
            if (
              m.fighterAId === prev.playerFighterId ||
              m.fighterBId === prev.playerFighterId
            ) {
              m.winnerId = playerWon
                ? prev.playerFighterId
                : m.fighterAId === prev.playerFighterId
                  ? m.fighterBId
                  : m.fighterAId;
            } else if (m.fighterAId && m.fighterBId) {
              const fA = getFighterById(m.fighterAId);
              const fB = getFighterById(m.fighterBId);
              const scoreA = fA.stats.kush + fA.stats.texnika + Math.random() * 25;
              const scoreB = fB.stats.kush + fB.stats.texnika + Math.random() * 25;
              m.winnerId = scoreA >= scoreB ? m.fighterAId : m.fighterBId;
            }
          }

          if (round === 0) {
            const qf = matches.filter((m) => m.round === 0);
            const sf0 = matches.find((m) => m.id === 'sf-0')!;
            const sf1 = matches.find((m) => m.id === 'sf-1')!;
            sf0.fighterAId = qf[0].winnerId;
            sf0.fighterBId = qf[1].winnerId;
            sf1.fighterAId = qf[2].winnerId;
            sf1.fighterBId = qf[3].winnerId;
          } else if (round === 1) {
            const sf = matches.filter((m) => m.round === 1);
            const fin = matches.find((m) => m.id === 'final')!;
            fin.fighterAId = sf[0].winnerId;
            fin.fighterBId = sf[1].winnerId;
          }

          const fin = matches.find((m) => m.id === 'final')!;
          const championId = round === 2 ? fin.winnerId : null;
          if (championId === prev.playerFighterId) {
            updateSave((s) => ({
              ...s,
              coins: s.coins + 1500,
              gems: s.gems + 50,
              tournamentsWon: s.tournamentsWon + 1,
            }));
          }

          return {
            ...prev,
            matches,
            currentRound: playerWon && round < 2 ? ((round + 1) as 0 | 1 | 2) : round,
            championId,
          };
        });
      }

      setScreen('result');
    },
    [updateSave],
  );

  // Initialize Three.js WebGL Engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new KuresEngine(mount, {
      onSnapshot: (snap) => setSnapshot(snap),
      onCallout: (callout) => {
        setCallouts((prev) => [...prev.slice(-4), callout]);
        window.setTimeout(() => {
          setCallouts((prev) => prev.filter((c) => c.id !== callout.id));
        }, 950);
      },
      onMatchEnd: handleMatchEnd,
      onHostSyncState: (st) => onlineSessionRef.current?.sendHostState(st),
      onGuestSendInput: (inp) => onlineSessionRef.current?.sendGuestInput(inp),
    });
    engineRef.current = engine;

    const initialSave = saveRef.current;
    engine.setArena(initialSave.selectedArenaId);
    engine.setShowcaseFighters(
      initialSave.selectedFighterId,
      'bolat',
      initialSave.equippedOutfitId,
    );
    engine.setCameraMode('title');

    return () => {
      engine.dispose();
      engineRef.current = null;
      onlineSessionRef.current?.dispose();
      onlineSessionRef.current = null;
    };
  }, [handleMatchEnd]);

  // Restore local IndexedDB GLBs first, then auto-sync the shared global GLB from Firestore for every visitor/phone
  useEffect(() => {
    let cancelled = false;
    let appliedCloudVersion = 0;
    let retryTimerId: number | null = null;

    const refreshEngineModels = () => {
      const engine = engineRef.current;
      if (!engine) return;
      const s = saveRef.current;
      if (screenRef.current === 'combat' || screenRef.current === 'training') {
        engine.refreshActiveRigModels(s.equippedOutfitId);
      } else {
        engine.setShowcaseFighters(
          p1OverrideRef.current ?? s.selectedFighterId,
          p2FighterIdRef.current,
          s.equippedOutfitId,
        );
      }
    };

    const promoteLocalToGlobalIfNeeded = async () => {
      if (getCustomGLBCharacter(GLOBAL_GLB_KEY)) return;
      const allRecs = await loadAllPersistedGLBs();
      const firstRec = allRecs.find((r) => Boolean(r.buffer || r.url));
      if (!firstRec) return;
      try {
        if (firstRec.sourceType === 'file' && firstRec.buffer) {
          await importGLBCharacterBuffer(GLOBAL_GLB_KEY, firstRec.buffer.slice(0), firstRec.name);
        } else if (firstRec.sourceType === 'url' && firstRec.url) {
          await loadGLBCharacterFromUrl(GLOBAL_GLB_KEY, firstRec.url);
        }
        await savePersistedGLB({
          slotKey: GLOBAL_GLB_KEY,
          name: firstRec.name,
          sourceType: firstRec.sourceType,
          buffer: firstRec.buffer,
          url: firstRec.url,
          updatedAt: Date.now(),
        });
      } catch {
        // Ignore promotion error
      }
    };

    const runCloudSync = async (attempt = 0): Promise<void> => {
      if (cancelled) return;
      const hasLocalGlobal = Boolean(getCustomGLBCharacter(GLOBAL_GLB_KEY));
      if (!hasLocalGlobal) {
        setCloudProgress((prev) => prev ?? 2);
        setCloudStatus('3D polvon yuklanmoqda...');
      }

      try {
        const cloudMeta = await syncGlobalModelFromCloud({
          onProgress: (pct) => {
            if (!cancelled && !getCustomGLBCharacter(GLOBAL_GLB_KEY)) {
              setCloudProgress(pct);
            }
          },
        });
        if (cancelled) return;

        if (cloudMeta) {
          appliedCloudVersion = cloudMeta.version;
          setCloudProgress(null);
          setCloudStatus(`Umumiy 3D model faol: ${cloudMeta.name}`);
          setGlbVersion((v) => v + 1);
          refreshEngineModels();
          return;
        }

        // Server explicitly confirmed no global GLB exists yet: auto-publish local GLB if present,
        // otherwise allow procedural fallback so app remains playable.
        const globalRec = await getPersistedGLB(GLOBAL_GLB_KEY);
        const fallbackRec = globalRec ?? (await loadAllPersistedGLBs())[0] ?? null;
        if (fallbackRec && (fallbackRec.buffer || fallbackRec.url)) {
          await promoteLocalToGlobalIfNeeded();
          setCloudProgress(0);
          setCloudStatus('3D polvon barcha qurilmalarga ulashilmoqda...');
          const meta = await publishGlobalGLBToCloud({
            name: fallbackRec.name,
            sourceType: fallbackRec.sourceType,
            buffer: fallbackRec.buffer,
            url: fallbackRec.url,
            uploaderName: saveRef.current.playerName,
            onProgress: (pct) => {
              if (!cancelled) setCloudProgress(pct);
            },
          });
          if (!cancelled) {
            appliedCloudVersion = meta.version;
            setCloudProgress(null);
            setCloudStatus(`Barcha telefonlarga o‘rnatildi: ${meta.name}`);
            setGlbVersion((v) => v + 1);
            refreshEngineModels();
          }
          return;
        }

        setCloudProgress(null);
        setProceduralFallbackAllowed(true);
        refreshEngineModels();
      } catch {
        if (cancelled) return;
        const retryDelays = [1500, 3000, 5000, 8000];
        if (attempt < retryDelays.length) {
          const delay = retryDelays[attempt];
          if (!getCustomGLBCharacter(GLOBAL_GLB_KEY)) {
            setCloudStatus('3D polvon qayta yuklanmoqda...');
          }
          retryTimerId = window.setTimeout(() => {
            void runCloudSync(attempt + 1);
          }, delay);
        } else {
          setCloudProgress(null);
          if (!getCustomGLBCharacter(GLOBAL_GLB_KEY)) {
            setProceduralFallbackAllowed(true);
            refreshEngineModels();
          }
        }
      }
    };

    const unsubGlobalMeta = subscribeGlobalModelMeta((meta) => {
      if (cancelled || meta.version <= appliedCloudVersion) return;
      void syncGlobalModelFromCloud({
        onProgress: (pct) => {
          if (!cancelled && !getCustomGLBCharacter(GLOBAL_GLB_KEY)) {
            setCloudProgress(pct);
          }
        },
      })
        .then((synced) => {
          if (!cancelled && synced) {
            appliedCloudVersion = synced.version;
            setCloudProgress(null);
            setCloudStatus(`Umumiy 3D model faol: ${synced.name}`);
            setGlbVersion((v) => v + 1);
            refreshEngineModels();
          }
        })
        .catch(() => {});
    });

    const handleOnline = () => {
      if (!cancelled && !getCustomGLBCharacter(GLOBAL_GLB_KEY)) {
        void runCloudSync(0);
      }
    };
    window.addEventListener('online', handleOnline);

    (async () => {
      try {
        const localCount = await hydratePersistedCustomGLBs();
        if (!cancelled && localCount > 0) {
          await promoteLocalToGlobalIfNeeded();
          setGlbVersion((v) => v + 1);
          refreshEngineModels();
        }
      } catch {
        // Ignore IndexedDB hiccup
      }

      await runCloudSync(0);
    })();

    return () => {
      cancelled = true;
      if (retryTimerId !== null) window.clearTimeout(retryTimerId);
      window.removeEventListener('online', handleOnline);
      unsubGlobalMeta();
    };
  }, []);

  // Keep 3D camera mode synced with active UI screen
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const showcaseP1 = p1OverrideId ?? save.selectedFighterId;
    if (
      screen === 'title' ||
      screen === 'mode' ||
      screen === 'online_lobby' ||
      screen === 'tournament' ||
      screen === 'profile'
    ) {
      engine.setArena(save.selectedArenaId);
      engine.setShowcaseFighters(showcaseP1, p2FighterId, save.equippedOutfitId);
      engine.setCameraMode('title');
    } else if (screen === 'fighters') {
      engine.setShowcaseFighters(save.selectedFighterId, p2FighterId, save.equippedOutfitId);
      engine.setCameraMode('pedestal');
    } else if (screen === 'arenas') {
      engine.setArena(save.selectedArenaId);
      engine.setCameraMode('arena_preview');
    } else if (screen === 'vs') {
      engine.setArena(save.selectedArenaId);
      engine.setShowcaseFighters(showcaseP1, p2FighterId, save.equippedOutfitId);
      engine.setCameraMode('vs');
    } else if (screen === 'result') {
      engine.setCameraMode('result');
    }
  }, [screen, save.selectedFighterId, save.selectedArenaId, save.equippedOutfitId, p1OverrideId, p2FighterId]);

  // Global keyboard shortcuts (Esc to pause/step back cleanly)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        const cur = screenRef.current;
        if (cur === 'combat') {
          engineRef.current?.togglePaused();
        } else if (cur === 'arenas') {
          setScreen('fighters');
        } else if (cur === 'fighters') {
          setScreen(fighterBackScreenRef.current);
        } else if (cur === 'online_lobby') {
          void cleanupOnlineSession();
          setScreen('mode');
        } else if (cur !== 'title' && cur !== 'vs') {
          setScreen('title');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cleanupOnlineSession]);

  const startCombatMatch = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const s = saveRef.current;
    soundEngine.preloadToasty();
    setMatchRunId((id) => id + 1);
    engine.startMatch({
      p1Id: p1OverrideRef.current ?? s.selectedFighterId,
      p2Id: p2FighterId,
      equippedOutfitId: s.equippedOutfitId,
      arenaId: s.selectedArenaId,
      gameMode: gameModeRef.current,
      difficulty: s.settings.difficulty,
      roundSeconds: s.settings.roundSeconds,
      onlineRole: onlineRoleRef.current,
    });
    setScreen('combat');
  }, [p2FighterId]);

  const startTrainingMode = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const s = saveRef.current;
    const partnerId = FIGHTERS.find((f) => f.id !== s.selectedFighterId)?.id ?? 'bolat';
    engine.startTraining({
      p1Id: s.selectedFighterId,
      p2Id: partnerId,
      equippedOutfitId: s.equippedOutfitId,
      arenaId: s.selectedArenaId,
    });
    setScreen('training');
  }, []);

  const handleToggleSound = () => {
    updateSave((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        soundEnabled: !prev.settings.soundEnabled,
      },
    }));
  };

  const handleSignInGoogle = async (): Promise<User | null> => {
    setAuthBusy(true);
    setOnlineError(null);
    try {
      const user = await signInWithGoogle();
      setFirebaseUser(user);
      return user;
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      setOnlineError(msg);
      return null;
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePublishSavedGlobalToCloud = async () => {
    let rec = await getPersistedGLB(GLOBAL_GLB_KEY);
    if (!rec) {
      const allRecs = await loadAllPersistedGLBs();
      rec = allRecs[0] ?? null;
    }
    if (!rec) return;
    if (rec.slotKey !== GLOBAL_GLB_KEY && rec.buffer) {
      await importGLBCharacterBuffer(GLOBAL_GLB_KEY, rec.buffer.slice(0), rec.name);
      await savePersistedGLB({
        slotKey: GLOBAL_GLB_KEY,
        name: rec.name,
        sourceType: rec.sourceType,
        buffer: rec.buffer,
        url: rec.url,
        updatedAt: Date.now(),
      });
      setGlbVersion((v) => v + 1);
    }
    setCloudProgress(0);
    setCloudStatus('Barcha qurilmalarga ulashilmoqda...');
    try {
      const meta = await publishGlobalGLBToCloud({
        name: rec.name,
        sourceType: rec.sourceType,
        buffer: rec.buffer,
        url: rec.url,
        uploaderName: saveRef.current.playerName,
        onProgress: (pct) => setCloudProgress(pct),
      });
      setCloudStatus(`Hamma telefonga ulashildi (${meta.name})`);
    } catch (err) {
      setCloudStatus(err instanceof Error ? err.message : 'Bulutga yuklashda xato');
    } finally {
      setCloudProgress(null);
    }
  };

  const handleUnlockFighter = (fighterId: string) => {
    const f = getFighterById(fighterId);
    updateSave((prev) => {
      if (prev.unlockedFighterIds.includes(fighterId)) return prev;
      if (prev.coins < f.unlockCostCoins || prev.gems < f.unlockCostGems) return prev;
      return {
        ...prev,
        coins: prev.coins - f.unlockCostCoins,
        gems: prev.gems - f.unlockCostGems,
        unlockedFighterIds: [...prev.unlockedFighterIds, fighterId],
        selectedFighterId: fighterId,
      };
    });
  };

  const handleBuyOutfit = (outfitId: string) => {
    const outfit = OUTFITS.find((o) => o.id === outfitId);
    if (!outfit) return;
    updateSave((prev) => {
      if (prev.unlockedOutfitIds.includes(outfitId)) return prev;
      if (prev.coins < outfit.priceCoins || prev.gems < outfit.priceGems) return prev;
      return {
        ...prev,
        coins: prev.coins - outfit.priceCoins,
        gems: prev.gems - outfit.priceGems,
        unlockedOutfitIds: [...prev.unlockedOutfitIds, outfitId],
        equippedOutfitId: outfitId,
      };
    });
  };

  const handleClaimAchievement = (achId: string) => {
    const ach = ACHIEVEMENTS.find((a) => a.id === achId);
    if (!ach) return;
    updateSave((prev) => {
      if (prev.claimedAchievementIds.includes(achId)) return prev;
      return {
        ...prev,
        coins: prev.coins + ach.rewardCoins,
        gems: prev.gems + ach.rewardGems,
        claimedAchievementIds: [...prev.claimedAchievementIds, achId],
      };
    });
  };

  const handleStartTournamentMatch = () => {
    const playerMatch = tournament.matches.find(
      (m) =>
        m.round === tournament.currentRound &&
        !m.winnerId &&
        (m.fighterAId === tournament.playerFighterId || m.fighterBId === tournament.playerFighterId),
    );
    if (!playerMatch) return;
    const oppId =
      playerMatch.fighterAId === tournament.playerFighterId
        ? playerMatch.fighterBId
        : playerMatch.fighterAId;
    if (oppId) {
      setP2FighterId(oppId);
      updateSave((prev) => ({ ...prev, selectedFighterId: tournament.playerFighterId }));
      setScreen('vs');
    }
  };

  const localCombatSlot: 1 | 2 = gameMode === 'online' && onlineRole === 'guest' ? 2 : 1;

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#080c16]">
      {/* Isolated Persistent 3D WebGL Viewport */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />
      <LandscapeGate />

      {cloudProgress !== null && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 py-2 rounded-xl bg-slate-950/92 border border-amber-400/55 shadow-lg flex flex-col gap-1 min-w-[230px]">
          <div className="text-[11px] font-bold text-amber-200 text-center">
            {cloudStatus || '3D polvon yuklanmoqda...'} ({cloudProgress}%)
          </div>
          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-150"
              style={{ width: `${cloudProgress}%` }}
            />
          </div>
        </div>
      )}

      {screen === 'title' && (
        <TitleScreen
          soundEnabled={save.settings.soundEnabled}
          onToggleSound={handleToggleSound}
          onNavigate={(nextScreen, tab) => {
            if (tab) setProfileTab(tab);
            if (nextScreen === 'fighters') setFighterBackScreen('title');
            setScreen(nextScreen);
          }}
          onStartTournament={() => {
            setGameMode('tournament');
            setTournament(buildInitialTournament(save.selectedFighterId));
            setScreen('tournament');
          }}
          onStartTraining={startTrainingMode}
        />
      )}

      {screen === 'mode' && (
        <ModeSelectScreen
          coins={save.coins}
          gems={save.gems}
          soundEnabled={save.settings.soundEnabled}
          onToggleSound={handleToggleSound}
          onBack={() => setScreen('title')}
          onSelectMode={(mode) => {
            setGameMode(mode);
            if (mode === 'tournament') {
              setTournament(buildInitialTournament(save.selectedFighterId));
              setScreen('tournament');
            } else if (mode === 'online') {
              setOnlineError(null);
              setScreen('online_lobby');
            } else {
              const alt = FIGHTERS.find((f) => f.id !== save.selectedFighterId)?.id ?? 'bolat';
              setP2FighterId(alt);
              setFighterBackScreen('mode');
              setScreen('fighters');
            }
          }}
          onStartTraining={startTrainingMode}
        />
      )}

      {screen === 'online_lobby' && (
        <OnlineLobbyScreen
          coins={save.coins}
          gems={save.gems}
          soundEnabled={save.settings.soundEnabled}
          firebaseUser={firebaseUser}
          authBusy={authBusy}
          playerName={save.playerName}
          selectedFighterId={save.selectedFighterId}
          selectedArenaId={save.selectedArenaId}
          unlockedFighterIds={save.unlockedFighterIds}
          role={onlineRole}
          room={onlineRoom}
          transport={onlineTransport}
          busy={onlineBusy}
          errorMsg={onlineError}
          onToggleSound={handleToggleSound}
          onBack={() => setScreen('mode')}
          onChangePlayerName={(name) => updateSave((prev) => ({ ...prev, playerName: name }))}
          onSignInGoogle={() => void handleSignInGoogle()}
          onSignOut={() => {
            void cleanupOnlineSession();
            void signOutUser();
          }}
          onCreateRoom={async (fighterId, arenaId) => {
            setOnlineBusy(true);
            setOnlineError(null);
            try {
              const sess = ensureOnlineSession();
              setOnlineRole('host');
              const room = await sess.createRoom({
                hostName: firebaseUser?.displayName || save.playerName || 'Mezbon',
                hostFighterId: fighterId,
                arenaId,
                roundSeconds: save.settings.roundSeconds,
              });
              setOnlineRoom(room);
            } catch (err) {
              setOnlineRole('none');
              setOnlineError(err instanceof Error ? err.message : 'Xona yaratishda xato');
            } finally {
              setOnlineBusy(false);
            }
          }}
          onJoinRoom={async (code, fighterId) => {
            setOnlineBusy(true);
            setOnlineError(null);
            try {
              const sess = ensureOnlineSession();
              setOnlineRole('guest');
              const room = await sess.joinRoom({
                roomCode: code,
                guestName: firebaseUser?.displayName || save.playerName || 'Mehmon',
                guestFighterId: fighterId,
              });
              setOnlineRoom(room);
            } catch (err) {
              setOnlineRole('none');
              setOnlineError(err instanceof Error ? err.message : 'Xonaga kirishda xato');
            } finally {
              setOnlineBusy(false);
            }
          }}
          onSelectFighter={(fighterId) => {
            updateSave((prev) => ({ ...prev, selectedFighterId: fighterId }));
            if (onlineRoom) {
              if (onlineRole === 'host') {
                void onlineSessionRef.current?.updateHostSettings({ hostFighterId: fighterId });
              } else if (onlineRole === 'guest') {
                void onlineSessionRef.current?.updateGuestFighter(fighterId);
              }
            }
          }}
          onSelectArena={(arenaId) => {
            updateSave((prev) => ({ ...prev, selectedArenaId: arenaId }));
            engineRef.current?.setArena(arenaId);
            if (onlineRoom && onlineRole === 'host') {
              void onlineSessionRef.current?.updateHostSettings({ arenaId });
            }
          }}
          onStartMatch={async () => {
            if (!onlineRoom) return;
            setOnlineBusy(true);
            setOnlineError(null);
            try {
              await onlineSessionRef.current?.startMatchAsHost({
                hostFighterId: save.selectedFighterId,
                arenaId: save.selectedArenaId,
                roundSeconds: save.settings.roundSeconds,
              });
            } catch (err) {
              setOnlineError(err instanceof Error ? err.message : 'Bellashuvni boshlashda xato');
            } finally {
              setOnlineBusy(false);
            }
          }}
          onLeaveRoom={() => {
            void cleanupOnlineSession();
          }}
        />
      )}

      {screen === 'fighters' && (
        <FighterSelectScreen
          coins={save.coins}
          gems={save.gems}
          soundEnabled={save.settings.soundEnabled}
          gameMode={gameMode}
          p1FighterId={save.selectedFighterId}
          p2FighterId={p2FighterId}
          unlockedFighterIds={save.unlockedFighterIds}
          glbVersion={glbVersion}
          cloudSignedIn={Boolean(firebaseUser)}
          cloudStatus={cloudStatus}
          cloudProgress={cloudProgress}
          onToggleSound={handleToggleSound}
          onBack={() => setScreen(fighterBackScreen)}
          onPreviewFighter={(id) => {
            engineRef.current?.setShowcaseFighters(id, p2FighterId, save.equippedOutfitId);
          }}
          onInspectorChange={(view, anim, wire) => {
            engineRef.current?.setInspectorState(view, anim, wire);
          }}
          onImportGLB={async (fighterId, applyAll, file) => {
            const slotKey = applyAll ? GLOBAL_GLB_KEY : fighterId;
            const buffer = await file.arrayBuffer();
            const template = await importGLBCharacterBuffer(slotKey, buffer.slice(0), file.name);
            await savePersistedGLB({
              slotKey,
              name: template.name,
              sourceType: 'file',
              buffer,
              updatedAt: Date.now(),
            });
            setGlbVersion((v) => v + 1);
            engineRef.current?.setShowcaseFighters(fighterId, p2FighterId, save.equippedOutfitId);

            if (applyAll) {
              setCloudProgress(0);
              setCloudStatus('Hamma qurilmaga yuklanmoqda...');
              try {
                const meta = await publishGlobalGLBToCloud({
                  name: template.name,
                  sourceType: 'file',
                  buffer,
                  uploaderName: saveRef.current.playerName,
                  onProgress: (pct) => setCloudProgress(pct),
                });
                setCloudStatus(`Hamma telefonda faol: ${meta.name}`);
              } catch (err) {
                setCloudStatus(
                  err instanceof Error
                    ? err.message
                    : 'Bu qurilmada saqlandi (bulutga chiqarishda xato)',
                );
              } finally {
                setCloudProgress(null);
              }
            }
          }}
          onImportGLBUrl={async (fighterId, applyAll, url) => {
            const slotKey = applyAll ? GLOBAL_GLB_KEY : fighterId;
            const template = await loadGLBCharacterFromUrl(slotKey, url);
            await savePersistedGLB({
              slotKey,
              name: template.name,
              sourceType: 'url',
              url,
              updatedAt: Date.now(),
            });
            setGlbVersion((v) => v + 1);
            engineRef.current?.setShowcaseFighters(fighterId, p2FighterId, save.equippedOutfitId);

            if (applyAll) {
              setCloudProgress(0);
              setCloudStatus('Bulutga ulashilmoqda...');
              try {
                const meta = await publishGlobalGLBToCloud({
                  name: template.name,
                  sourceType: 'url',
                  url,
                  uploaderName: saveRef.current.playerName,
                  onProgress: (pct) => setCloudProgress(pct),
                });
                setCloudStatus(`Hamma telefonda faol: ${meta.name}`);
              } catch (err) {
                setCloudStatus(err instanceof Error ? err.message : 'Bu qurilmada saqlandi');
              } finally {
                setCloudProgress(null);
              }
            }
          }}
          onPublishGlobalCloud={handlePublishSavedGlobalToCloud}
          onApplyAllGlb={async (fighterId) => {
            const fighterRec = await getPersistedGLB(fighterId);
            if (!fighterRec) return;
            if (fighterRec.sourceType === 'file' && fighterRec.buffer) {
              await importGLBCharacterBuffer(
                GLOBAL_GLB_KEY,
                fighterRec.buffer.slice(0),
                fighterRec.name,
              );
            } else if (fighterRec.sourceType === 'url' && fighterRec.url) {
              await loadGLBCharacterFromUrl(GLOBAL_GLB_KEY, fighterRec.url);
            }
            await savePersistedGLB({
              slotKey: GLOBAL_GLB_KEY,
              name: fighterRec.name,
              sourceType: fighterRec.sourceType,
              buffer: fighterRec.buffer,
              url: fighterRec.url,
              updatedAt: Date.now(),
            });
            setGlbVersion((v) => v + 1);
            engineRef.current?.setShowcaseFighters(fighterId, p2FighterId, save.equippedOutfitId);
            await handlePublishSavedGlobalToCloud();
          }}
          onResetGLB={(fighterId, clearGlobal) => {
            clearCustomGLBCharacter(fighterId);
            void deletePersistedGLB(fighterId);
            if (clearGlobal) {
              clearCustomGLBCharacter(GLOBAL_GLB_KEY);
              void deletePersistedGLB(GLOBAL_GLB_KEY);
            }
            setGlbVersion((v) => v + 1);
            engineRef.current?.setShowcaseFighters(fighterId, p2FighterId, save.equippedOutfitId);
          }}
          onExportGLB={() => {
            engineRef.current?.exportActiveFighterGLB();
          }}
          onSelectFighter={(slot, id) => {
            if (slot === 1) {
              if (save.unlockedFighterIds.includes(id)) {
                updateSave((prev) => ({ ...prev, selectedFighterId: id }));
              } else {
                engineRef.current?.setShowcaseFighters(id, p2FighterId, save.equippedOutfitId);
              }
            } else if (save.unlockedFighterIds.includes(id)) {
              setP2FighterId(id);
            }
          }}
          onUnlockFighter={handleUnlockFighter}
          onContinue={() => setScreen('arenas')}
        />
      )}

      {screen === 'arenas' && (
        <ArenaSelectScreen
          coins={save.coins}
          gems={save.gems}
          soundEnabled={save.settings.soundEnabled}
          selectedArenaId={save.selectedArenaId}
          onToggleSound={handleToggleSound}
          onBack={() => setScreen('fighters')}
          onSelectArena={(id: ArenaId) => {
            updateSave((prev) => ({ ...prev, selectedArenaId: id }));
            engineRef.current?.setArena(id);
          }}
          onConfirm={() => {
            if (gameMode === 'ai') {
              const pool = FIGHTERS.filter((f) => f.id !== save.selectedFighterId);
              const opp = pool[Math.floor(Math.random() * pool.length)] ?? FIGHTERS[1];
              setP2FighterId(opp.id);
            }
            setScreen('vs');
          }}
        />
      )}

      {screen === 'vs' && (
        <VsScreen
          p1Id={p1OverrideId ?? save.selectedFighterId}
          p2Id={p2FighterId}
          arenaId={save.selectedArenaId}
          onStartCombat={startCombatMatch}
        />
      )}

      {screen === 'combat' && snapshot && (
        <CombatHUD
          snapshot={snapshot}
          callouts={callouts}
          gameMode={gameMode}
          onlineRole={onlineRole}
          matchRunId={matchRunId}
          onAction={(action: CombatActionType) =>
            engineRef.current?.triggerPlayerAction(localCombatSlot, action)
          }
          onTechnique={(techId: WrestlingTechniqueId) =>
            engineRef.current?.triggerWrestlingTechnique(localCombatSlot, techId)
          }
          onJoystick={(x, y) => engineRef.current?.setVirtualJoystick(x, y)}
          onTogglePause={() => engineRef.current?.togglePaused()}
          onRestart={startCombatMatch}
          onExitToMenu={() => {
            engineRef.current?.setPaused(false);
            if (gameMode === 'online') {
              void cleanupOnlineSession();
            }
            setScreen('title');
          }}
        />
      )}

      {screen === 'training' && (
        <TrainingScreen
          soundEnabled={save.settings.soundEnabled}
          callouts={callouts}
          onToggleSound={handleToggleSound}
          onTriggerDemo={(demoId: TrainingDemoId) => {
            engineRef.current?.triggerTrainingDemo(demoId);
          }}
          onResetPositions={() => engineRef.current?.resetTrainingPositions()}
          onSpeedChange={(scale) => engineRef.current?.setTrainingSpeed(scale)}
          onBack={() => {
            engineRef.current?.setTrainingSpeed(1);
            setScreen('title');
          }}
        />
      )}

      {screen === 'tournament' && (
        <TournamentScreen
          coins={save.coins}
          gems={save.gems}
          soundEnabled={save.settings.soundEnabled}
          tournament={tournament}
          onToggleSound={handleToggleSound}
          onBack={() => setScreen('title')}
          onStartNextMatch={handleStartTournamentMatch}
          onRestartTournament={() => setTournament(buildInitialTournament(save.selectedFighterId))}
        />
      )}

      {screen === 'result' && lastResult && (
        <ResultScreen
          result={lastResult}
          gameMode={gameMode}
          onlineRole={onlineRole}
          onRematch={() => {
            if (gameMode === 'online') {
              void cleanupOnlineSession();
              setScreen('online_lobby');
            } else {
              setScreen('vs');
            }
          }}
          onContinueTournament={() => setScreen('tournament')}
          onMainMenu={() => {
            if (gameMode === 'online') {
              void cleanupOnlineSession();
            }
            setScreen('title');
          }}
        />
      )}

      {screen === 'profile' && (
        <ProfileScreen
          save={save}
          activeTab={profileTab}
          onChangeTab={setProfileTab}
          onBack={() => setScreen('title')}
          onToggleSound={handleToggleSound}
          onBuyOutfit={handleBuyOutfit}
          onEquipOutfit={(outfitId) =>
            updateSave((prev) => ({ ...prev, equippedOutfitId: outfitId }))
          }
          onClaimAchievement={handleClaimAchievement}
          onUpdateSettings={(patch) =>
            updateSave((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
          }
          onResetSave={() => {
            const fresh = resetSaveData();
            setSave(fresh);
          }}
        />
      )}
    </main>
  );
}
