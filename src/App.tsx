import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { ArenaSelectScreen } from './components/ArenaSelectScreen';
import { CombatHUD } from './components/CombatHUD';
import { FighterSelectScreen } from './components/FighterSelectScreen';
import { LandscapeGate } from './components/LandscapeGate';
import { ModeSelectScreen } from './components/ModeSelectScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { ResultScreen } from './components/ResultScreen';
import { TitleScreen } from './components/TitleScreen';
import { TournamentScreen } from './components/TournamentScreen';
import { VsScreen } from './components/VsScreen';
import { ACHIEVEMENTS, FIGHTERS, getFighterById, OUTFITS } from './data/gameData';
import {
  clearCustomGLBCharacter,
  GLOBAL_GLB_KEY,
  hydratePersistedCustomGLBs,
  importGLBCharacterBuffer,
  loadGLBCharacterFromUrl,
} from './three/characterPipeline';
import { deletePersistedGLB, savePersistedGLB } from './utils/glbStorage';
import { KuresEngine } from './three/combatEngine';
import {
  ArenaId,
  CombatActionType,
  CombatCallout,
  CombatSnapshot,
  GameMode,
  MatchResult,
  ProfileTab,
  SaveData,
  ScreenId,
  TournamentMatch,
  TournamentState,
  WrestlingTechniqueId,
} from './types/game';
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

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<ScreenId>('title');
  const [fighterBackScreen, setFighterBackScreen] = useState<'title' | 'mode'>('title');
  const [profileTab, setProfileTab] = useState<ProfileTab>('profil');
  const [gameMode, setGameMode] = useState<GameMode>('ai');
  const [p2FighterId, setP2FighterId] = useState<string>('bolat');
  const [tournament, setTournament] = useState<TournamentState>(() =>
    buildInitialTournament(loadSaveData().selectedFighterId),
  );
  const [lastResult, setLastResult] = useState<MatchResult | null>(null);

  const [snapshot, setSnapshot] = useState<CombatSnapshot | null>(null);
  const [callouts, setCallouts] = useState<CombatCallout[]>([]);
  const [matchRunId, setMatchRunId] = useState<number>(0);
  const [glbVersion, setGlbVersion] = useState<number>(0);

  // Keep refs to current state for engine callbacks without tearing down WebGL
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;

  const saveRef = useRef(save);
  saveRef.current = save;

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
    const img = new Image();
    img.src = '/assets/aistudio/_________________21____________________cf991b3c.png';
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  }, []);

  const handleMatchEnd = useCallback(
    (result: MatchResult) => {
      setLastResult(result);
      const playerWon = result.winnerSlot === 1;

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
          // Resolve player's match & simulate AI matches in this round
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

          // Advance winners to next round slots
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
    };
  }, [handleMatchEnd]);

  // Restore any user-uploaded .glb characters saved in IndexedDB across refreshes
  useEffect(() => {
    let cancelled = false;
    hydratePersistedCustomGLBs()
      .then((restoredCount) => {
        if (cancelled || restoredCount === 0) return;
        setGlbVersion((v) => v + 1);
        const engine = engineRef.current;
        if (!engine || screenRef.current === 'combat') return;
        const s = saveRef.current;
        engine.setShowcaseFighters(s.selectedFighterId, p2FighterIdRef.current, s.equippedOutfitId);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep 3D camera mode synced with active UI screen
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (screen === 'title' || screen === 'mode' || screen === 'tournament' || screen === 'profile') {
      engine.setArena(save.selectedArenaId);
      engine.setShowcaseFighters(save.selectedFighterId, p2FighterId, save.equippedOutfitId);
      engine.setCameraMode('title');
    } else if (screen === 'fighters') {
      engine.setShowcaseFighters(save.selectedFighterId, p2FighterId, save.equippedOutfitId);
      engine.setCameraMode('pedestal');
    } else if (screen === 'arenas') {
      engine.setArena(save.selectedArenaId);
      engine.setCameraMode('arena_preview');
    } else if (screen === 'vs') {
      engine.setArena(save.selectedArenaId);
      engine.setShowcaseFighters(save.selectedFighterId, p2FighterId, save.equippedOutfitId);
      engine.setCameraMode('vs');
    } else if (screen === 'result') {
      engine.setCameraMode('result');
    }
  }, [screen, save.selectedFighterId, save.selectedArenaId, save.equippedOutfitId, p2FighterId]);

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
        } else if (cur !== 'title' && cur !== 'vs') {
          setScreen('title');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const startCombatMatch = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const s = saveRef.current;
    soundEngine.preloadToasty();
    setMatchRunId((id) => id + 1);
    engine.startMatch({
      p1Id: s.selectedFighterId,
      p2Id: p2FighterId,
      equippedOutfitId: s.equippedOutfitId,
      arenaId: s.selectedArenaId,
      gameMode: gameModeRef.current,
      difficulty: s.settings.difficulty,
      roundSeconds: s.settings.roundSeconds,
    });
    setScreen('combat');
  }, [p2FighterId]);

  const handleToggleSound = () => {
    updateSave((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        soundEnabled: !prev.settings.soundEnabled,
      },
    }));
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

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#080c16]">
      {/* Isolated Persistent 3D WebGL Viewport */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />
      <LandscapeGate />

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
            } else {
              // Pick a distinct opponent automatically for AI mode
              const alt = FIGHTERS.find((f) => f.id !== save.selectedFighterId)?.id ?? 'bolat';
              setP2FighterId(alt);
              setFighterBackScreen('mode');
              setScreen('fighters');
            }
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
                // Preview locked fighter on pedestal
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
          p1Id={save.selectedFighterId}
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
          matchRunId={matchRunId}
          onAction={(action: CombatActionType) => engineRef.current?.triggerPlayerAction(1, action)}
          onTechnique={(techId: WrestlingTechniqueId) =>
            engineRef.current?.triggerWrestlingTechnique(1, techId)
          }
          onJoystick={(x, y) => engineRef.current?.setVirtualJoystick(x, y)}
          onTogglePause={() => engineRef.current?.togglePaused()}
          onRestart={startCombatMatch}
          onExitToMenu={() => {
            engineRef.current?.setPaused(false);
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
          onRematch={() => setScreen('vs')}
          onContinueTournament={() => setScreen('tournament')}
          onMainMenu={() => setScreen('title')}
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
