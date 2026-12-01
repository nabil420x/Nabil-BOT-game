import React, { useState, useMemo, useEffect } from 'react';
import { Volume2, VolumeX, Play, Lock, ShoppingBag, Target, Menu as MenuIcon, MapPin, ChevronLeft, ChevronRight, Music } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { bgMusicController } from '../game/music';
import { LEVELS } from '../game/levels';
import { PerformanceMode } from '../game/rules';
import type { RenderDimensionMode } from '../game/engine';
import type { AccountUiState } from '../game/accountSync';
import { MenuModal } from './MenuModal';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  onStart: (startingLevel?: number) => void;
  onStartEndless?: () => void;
  onStartBossRush?: () => void;
  onOpenCyberDuel?: () => void;
  onOpenOnlineDuel?: () => void;
  onOpenMap: () => void;
  onOpenStore: () => void;
  onOpenSupplyCrates?: () => void;
  onOpenProfile: () => void;
  onOpenDailyMissions?: () => void;
  onOpenGlobalEvents?: () => void;
  onOpenLeaderboard?: () => void;
  onOpenAchievements?: () => void;
  unclaimedMissionsCount?: number;
  unclaimedEventsCount?: number;
  freeSupplyKeysCount?: number;
  endlessBestWave?: number;
  bossRushBestStage?: number;
  bestScore: number;
  highestLevelUnlocked?: number;
  coins?: number;
  diamonds?: number;
  performanceMode?: PerformanceMode;
  onCyclePerformanceMode?: () => void;
  renderDimension?: RenderDimensionMode;
  onChangeRenderDimension?: (mode: RenderDimensionMode) => void;
  onPlay3DVersion?: () => void;
  accountState?: AccountUiState;
  onFacebookLogin?: () => void;
  onSaveAccount?: () => void;
  onFacebookLogout?: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStart,
  onStartEndless,
  onStartBossRush,
  onOpenCyberDuel,
  onOpenOnlineDuel,
  onOpenMap,
  onOpenStore,
  onOpenSupplyCrates,
  onOpenProfile,
  onOpenDailyMissions,
  onOpenGlobalEvents,
  onOpenLeaderboard,
  onOpenAchievements,
  unclaimedMissionsCount = 0,
  unclaimedEventsCount = 0,
  freeSupplyKeysCount = 0,
  endlessBestWave = 0,
  bossRushBestStage = 0,
  bestScore,
  highestLevelUnlocked = 1,
  coins = 0,
  diamonds = 0,
  performanceMode = 'auto',
  onCyclePerformanceMode,
  renderDimension = '2d',
  onChangeRenderDimension,
  onPlay3DVersion,
  accountState,
  onFacebookLogin,
  onSaveAccount,
  onFacebookLogout,
}) => {
  const [isMuted, setIsMuted] = useState(soundEngine.getMuted());
  const [bgMusicEnabled, setBgMusicEnabled] = useState(() => bgMusicController.isEnabled());
  const [selectedLevel, setSelectedLevel] = useState(1);
  const [currentPage, setCurrentPage] = useState(1); // 10 levels per page (10 pages total for 100 levels)
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useEffect(() => {
    return bgMusicController.subscribe(() => {
      setBgMusicEnabled(bgMusicController.isEnabled());
    });
  }, []);

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const muted = soundEngine.toggleMute();
    setIsMuted(muted);
  };

  const handleToggleBgMusic = (e: React.MouseEvent) => {
    e.stopPropagation();
    bgMusicController.toggle();
  };

  const selectedDef = LEVELS[selectedLevel - 1] || LEVELS[0];
  const totalPages = 10; // 100 levels / 10 levels per page

  // Compute 10 winding nodes for the current page + smooth cubic Bezier conduit path
  const pageNodes = useMemo(() => {
    const startLvl = (currentPage - 1) * 10 + 1;
    const endLvl = Math.min(100, currentPage * 10);
    const nodes: Array<{ level: number; topNum: number; leftNum: number; top: string; left: string }> = [];

    const count = endLvl - startLvl + 1;
    for (let i = 0; i < count; i++) {
      const lvlNum = startLvl + i;
      const progress = count === 1 ? 0.5 : i / (count - 1); // 0 to 1 across the 10 items
      // Winding snake layout inside full-screen map (76% bottom up to 32% top, clearing title + HUD & bottom deploy bar)
      const topNum = 76 - progress * 44;
      const leftNum = 50 + 28 * Math.sin(i * 0.95); // Smooth winding curve across 22% to 78%
      nodes.push({
        level: lvlNum,
        topNum,
        leftNum,
        top: `${topNum.toFixed(1)}%`,
        left: `${leftNum.toFixed(1)}%`,
      });
    }
    return nodes;
  }, [currentPage]);

  const smoothConduitPath = useMemo(() => {
    if (pageNodes.length < 2) return '';
    let d = `M ${pageNodes[0].leftNum.toFixed(1)} ${pageNodes[0].topNum.toFixed(1)}`;
    for (let i = 0; i < pageNodes.length - 1; i++) {
      const curr = pageNodes[i];
      const next = pageNodes[i + 1];
      const midY = ((curr.topNum + next.topNum) / 2).toFixed(1);
      d += ` C ${curr.leftNum.toFixed(1)} ${midY}, ${next.leftNum.toFixed(1)} ${midY}, ${next.leftNum.toFixed(1)} ${next.topNum.toFixed(1)}`;
    }
    return d;
  }, [pageNodes]);

  return (
    <div className="absolute inset-0 z-30 pointer-events-auto overflow-hidden flex flex-col justify-between select-none bg-[#05060a]">
      {/* Top Header: MENU, DAILY MISSION, STORE, Wallet & Audio (Always single line above game title) */}
      <div className="relative z-40 w-full flex flex-nowrap justify-between items-center gap-1 sm:gap-1.5 lg:gap-2 px-2 py-2 sm:px-3 sm:py-2.5 lg:px-4 lg:py-3 bg-gradient-to-b from-[#05060a]/88 via-[#05060a]/50 to-transparent overflow-x-auto pointer-events-auto">
        <div className="flex items-center gap-1 lg:gap-2 flex-nowrap shrink-0 whitespace-nowrap">
          {/* Menu Button */}
          <button
            onClick={() => setIsMenuOpen(true)}
            className="px-2 py-1.5 lg:px-3.5 lg:py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-400 font-black text-[10px] lg:text-xs uppercase tracking-wider shadow-[0_0_15px_rgba(0,243,255,0.35)] flex items-center gap-1 lg:gap-1.5 transition-all cursor-pointer shrink-0"
          >
            <MenuIcon className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-cyan-300" />
            <span>MENU</span>
          </button>

          {/* Daily Missions Button */}
          {onOpenDailyMissions && (
            <button
              onClick={onOpenDailyMissions}
              className="px-2 py-1.5 lg:px-3.5 lg:py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-amber-300 hover:text-amber-200 border border-amber-500/50 hover:border-amber-400 font-bold text-[10px] lg:text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 lg:gap-1.5 shadow-[0_0_12px_rgba(255,180,0,0.2)] shrink-0"
            >
              <Target className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-amber-400" />
              <span>DAILY MISSION</span>
              {unclaimedMissionsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] animate-pulse">
                  {unclaimedMissionsCount}
                </span>
              )}
            </button>
          )}

          {/* Store Button */}
          <button
            onClick={onOpenStore}
            className="px-2 py-1.5 lg:px-3.5 lg:py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-amber-300 hover:text-amber-200 border border-amber-500/50 hover:border-amber-400 font-bold text-[10px] lg:text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 lg:gap-1.5 shadow-[0_0_12px_rgba(255,180,0,0.2)] shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-amber-400" />
            <span>STORE</span>
          </button>

          {/* Maps Button */}
          <button
            onClick={onOpenMap}
            className="px-2 py-1.5 lg:px-3 lg:py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-cyan-300 border border-cyan-500/40 font-bold text-[10px] lg:text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 lg:gap-1.5 shrink-0"
          >
            <MapPin className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-cyan-400" />
            <span>ALL MAPS ({LEVELS.length})</span>
          </button>
        </div>

        {/* Right: Wallet (Coins & Diamonds), PWA, Audio */}
        <div className="flex items-center gap-1 lg:gap-2 flex-nowrap shrink-0 whitespace-nowrap">
          <div
            onClick={onOpenStore}
            className="flex items-center gap-1 px-1.5 py-1 lg:gap-1.5 lg:px-2.5 lg:py-1.5 bg-slate-900/95 border border-amber-500/50 rounded-xl cursor-pointer shadow-[0_0_12px_rgba(255,180,0,0.25)] shrink-0"
          >
            <span className="text-xs lg:text-sm">🪙</span>
            <div className="flex flex-col text-left leading-tight">
              <span className="text-[7px] lg:text-[8px] text-amber-300 font-bold tracking-wider uppercase font-mono">COINS</span>
              <span className="text-[10px] lg:text-xs font-bold font-mono-numbers text-amber-400">{coins.toLocaleString()}</span>
            </div>
          </div>

          <div
            onClick={onOpenStore}
            className="flex items-center gap-1 px-1.5 py-1 lg:gap-1.5 lg:px-2.5 lg:py-1.5 bg-slate-900/95 border border-cyan-500/50 rounded-xl cursor-pointer shadow-[0_0_12px_rgba(0,243,255,0.25)] shrink-0"
          >
            <span className="text-xs lg:text-sm">💎</span>
            <div className="flex flex-col text-left leading-tight">
              <span className="text-[7px] lg:text-[8px] text-cyan-300 font-bold tracking-wider uppercase font-mono">DIAMONDS</span>
              <span className="text-[10px] lg:text-xs font-black font-mono-numbers text-cyan-300">{diamonds.toLocaleString()}</span>
            </div>
          </div>

          <PWAInstallButton variant="compact" label="DOWNLOAD" />

          <button
            type="button"
            data-testid="title-music-toggle"
            onClick={handleToggleBgMusic}
            className={`px-2 py-1.5 lg:px-2.5 lg:py-2 rounded-xl border transition-colors cursor-pointer flex items-center gap-1 text-[10px] lg:text-[11px] font-mono font-bold shrink-0 whitespace-nowrap ${
              bgMusicEnabled
                ? 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/60 hover:border-fuchsia-300'
                : 'bg-slate-900/95 text-slate-400 border-slate-700 hover:text-slate-200'
            }`}
            title={bgMusicEnabled ? 'Background Music: ON (Click to turn off)' : 'Background Music: OFF (Click to turn on)'}
            aria-label={bgMusicEnabled ? 'Turn Off Background Music' : 'Turn On Background Music'}
          >
            <Music className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">{bgMusicEnabled ? 'MUSIC' : 'OFF'}</span>
          </button>

          <button
            onClick={handleToggleMute}
            className="p-1.5 lg:p-2.5 rounded-xl bg-slate-900/95 text-cyan-400 border border-cyan-500/40 hover:border-cyan-400 transition-colors cursor-pointer shrink-0"
            title={isMuted ? 'Unmute SFX' : 'Mute SFX'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Centerpiece: Full-Screen Cyber Circuit Background with Paged Winding Path (10 levels per page) */}
      <div className="absolute inset-0 w-full h-full z-10 flex flex-col items-center">
        {/* Stylish NaBil-BOT Title + Episode Switcher Stack */}
        <div className="absolute top-[58px] sm:top-[64px] z-40 flex flex-col items-center gap-1.5 sm:gap-2 w-[92%] max-w-md pointer-events-none">
          <div className="flex flex-col items-center text-center select-none drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)]">
            <h1 className="text-3xl sm:text-5xl font-black italic tracking-[0.08em] leading-none bg-gradient-to-r from-cyan-300 via-white to-fuchsia-400 bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(0,243,255,0.85)]">
              NaBil-BOT
            </h1>
            <div className="mt-1 h-[2px] w-32 sm:w-44 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_12px_rgba(0,243,255,0.9)]" />
            <span className="mt-0.5 text-[9px] sm:text-[11px] font-mono font-bold tracking-[0.38em] text-cyan-300/95 uppercase">
              CYBER PROTOCOL
            </span>
          </div>

          <div className="bg-[#071318]/92 border-2 border-cyan-400 px-4 py-1.5 sm:px-5 sm:py-2 rounded-2xl shadow-[0_0_35px_rgba(0,243,255,0.65)] flex items-center justify-between gap-4 backdrop-blur-md w-full pointer-events-auto">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1 rounded-lg bg-slate-900 text-cyan-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed border border-cyan-500/40 cursor-pointer"
              title="Previous Page (Levels)"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="text-center">
              <div className="text-xs font-black text-white tracking-wider font-mono">
                EPISODE PAGE {currentPage} / {totalPages}
              </div>
              <div className="text-[10px] text-cyan-300 font-mono">
                LEVELS {(currentPage - 1) * 10 + 1} - {Math.min(100, currentPage * 10)}
              </div>
            </div>

            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1 rounded-lg bg-slate-900 text-cyan-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed border border-cyan-500/40 cursor-pointer"
              title="Next Page (Levels)"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Full-Screen Circuit Image Container with 10 Levels per Page */}
        <div
          className="absolute inset-0 w-full h-full overflow-hidden bg-slate-950 flex items-center justify-center"
          style={{
            backgroundImage: 'url(/assets/aistudio/image_7f90b82_5dbd7a2c.jpg)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          {/* Semi-transparent dark overlay */}
          <div className="absolute inset-0 bg-slate-950/30 z-0 pointer-events-none" />

          {/* Glowing Smooth Neon Conduit Path connecting the 10 episode nodes */}
          <svg
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <path
              fill="none"
              stroke="rgba(217, 70, 239, 0.42)"
              strokeWidth="2.1"
              strokeLinecap="round"
              d={smoothConduitPath}
            />
            <path
              fill="none"
              stroke="rgba(250, 232, 255, 0.72)"
              strokeWidth="0.5"
              strokeLinecap="round"
              d={smoothConduitPath}
            />
          </svg>

          {/* Machined Metallic 4-Segment Neon Ring Level Buttons matching reference image */}
          {pageNodes.map((node) => {
            const lvlNum = node.level;
            const isUnlocked = lvlNum <= highestLevelUnlocked;
            const isSelected = lvlNum === selectedLevel;
            const gradId = `bezel-${lvlNum}`;
            const hubId = `hub-${lvlNum}`;
            // Keep the iconic vivid pink/magenta glowing 4-segment arc from the reference pic on unlocked/selected nodes
            const arcGlowColor = isUnlocked ? '#ec48ff' : '#6f428c';
            const arcCoreColor = isUnlocked ? '#fff2ff' : '#9c6eb8';

            return (
              <button
                key={lvlNum}
                disabled={!isUnlocked}
                onClick={() => setSelectedLevel(lvlNum)}
                style={{ top: node.top, left: node.left }}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 w-16 h-16 sm:w-[76px] sm:h-[76px] rounded-full flex items-center justify-center transition-all cursor-pointer z-30 focus:outline-none ${
                  isSelected
                    ? 'scale-115 z-40 drop-shadow-[0_0_24px_rgba(236,72,255,0.95)]'
                    : isUnlocked
                    ? 'hover:scale-110 drop-shadow-[0_0_16px_rgba(236,72,255,0.8)]'
                    : 'cursor-not-allowed opacity-90 drop-shadow-[0_6px_12px_rgba(0,0,0,0.9)]'
                }`}
                title={isUnlocked ? `Select Level ${lvlNum}` : `Locked (Beat Level ${lvlNum - 1})`}
                aria-label={isUnlocked ? `Level ${lvlNum}` : `Level ${lvlNum} Locked`}
              >
                {/* Crisp outer selection pulse ring so selected level stands out without losing the pink hardware ring */}
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute -inset-1.5 rounded-full border-2 border-cyan-300/90 shadow-[0_0_18px_rgba(0,243,255,0.85)] animate-pulse pointer-events-none"
                  />
                )}

                {/* Detailed Machined Bezel + 4-Segment Neon Arc SVG */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 100 100"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <defs>
                    <linearGradient id={gradId} x1="18%" y1="12%" x2="84%" y2="88%">
                      <stop offset="0%" stopColor="#9c80ad" />
                      <stop offset="48%" stopColor="#4f3961" />
                      <stop offset="100%" stopColor="#231530" />
                    </linearGradient>
                    <radialGradient id={hubId} cx="42%" cy="38%" r="60%">
                      <stop offset="0%" stopColor="#45285b" />
                      <stop offset="100%" stopColor="#1b0c29" />
                    </radialGradient>
                  </defs>

                  {/* Outer dark bevel */}
                  <circle cx="50" cy="50" r="48.5" fill="#0d0614" />
                  {/* Brushed metallic purple-steel bezel */}
                  <circle
                    cx="50"
                    cy="50"
                    r="46"
                    fill={`url(#${gradId})`}
                    stroke="#b894cf"
                    strokeOpacity={isUnlocked ? 0.6 : 0.35}
                    strokeWidth="1.3"
                  />

                  {/* Machined perimeter bolt / rivet recesses matching Screenshot_2026-11-29_110512_c65d7524.png */}
                  {[0, 50, 92, 145, 258, 312].map((deg) => {
                    const rad = ((deg - 90) * Math.PI) / 180;
                    const rx = 50 + 40.5 * Math.cos(rad);
                    const ry = 50 + 40.5 * Math.sin(rad);
                    return (
                      <g key={deg} transform={`translate(${rx.toFixed(1)}, ${ry.toFixed(1)}) rotate(${deg})`}>
                        <rect
                          x="-3.6"
                          y="-1.9"
                          width="7.2"
                          height="3.8"
                          rx="1.8"
                          fill="#180d22"
                          stroke="#b894cf"
                          strokeOpacity="0.4"
                          strokeWidth="0.6"
                        />
                        <circle cx="-1.4" cy="0" r="0.85" fill="#7c5d94" />
                        <circle cx="1.4" cy="0" r="0.85" fill="#7c5d94" />
                      </g>
                    );
                  })}

                  {/* Inner metallic separator ring */}
                  <circle cx="50" cy="50" r="35" fill="#170726" stroke="#090310" strokeWidth="2.2" />

                  {/* Ambient inner magenta glow ring */}
                  <circle
                    cx="50"
                    cy="50"
                    r="27.8"
                    fill="none"
                    stroke={arcGlowColor}
                    strokeOpacity={isUnlocked ? 0.52 : 0.18}
                    strokeWidth="10.5"
                  />

                  {/* 4 Segmented Glowing Neon Arcs (Top-Right, Bottom-Right, Bottom-Left, Top-Left) */}
                  {[
                    'M 55 22.2 A 28.2 28.2 0 0 1 77.8 45',
                    'M 77.8 55 A 28.2 28.2 0 0 1 55 77.8',
                    'M 45 77.8 A 28.2 28.2 0 0 1 22.2 55',
                    'M 22.2 45 A 28.2 28.2 0 0 1 45 22.2',
                  ].map((d, idx) => (
                    <g key={idx}>
                      <path
                        d={d}
                        fill="none"
                        stroke={arcGlowColor}
                        strokeWidth="6.4"
                        strokeLinecap="butt"
                        strokeOpacity={isUnlocked ? 0.95 : 0.42}
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={arcCoreColor}
                        strokeWidth="3"
                        strokeLinecap="butt"
                        strokeOpacity={isUnlocked ? 1 : 0.35}
                      />
                    </g>
                  ))}

                  {/* Center metallic hub disc */}
                  <circle
                    cx="50"
                    cy="50"
                    r="20.5"
                    fill={`url(#${hubId})`}
                    stroke={isUnlocked ? '#f0abfc' : '#583b70'}
                    strokeOpacity={isUnlocked ? 0.75 : 0.45}
                    strokeWidth="1.5"
                  />
                </svg>

                {/* Center Hub Label */}
                {!isUnlocked ? (
                  <div className="relative z-10 flex flex-col items-center justify-center leading-none">
                    <Lock className="w-3 h-3 text-fuchsia-200/75 mb-0.5" />
                    <span className="text-[10px] font-black font-mono-numbers text-fuchsia-200/80">
                      {lvlNum}
                    </span>
                  </div>
                ) : (
                  <span
                    className={`relative z-10 font-black font-mono-numbers tracking-tight leading-none ${
                      lvlNum >= 100 ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
                    } text-white drop-shadow-[0_0_10px_rgba(240,171,252,1)]`}
                  >
                    {lvlNum}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Sticky Deploy Action & Info Bar */}
      <div className="relative z-40 w-full px-3 pb-1 sm:pb-1.5 flex flex-col items-center gap-1 pointer-events-none">
        <div className="w-full max-w-xl bg-[#071318]/92 backdrop-blur-md border-2 border-cyan-500/50 rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-[0_0_30px_rgba(0,243,255,0.3)] flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 pointer-events-auto">
          <div className="text-left min-w-0">
            <div className="text-[10px] text-cyan-400 uppercase font-bold tracking-wider font-mono">SELECTED SECTOR:</div>
            <div className="text-sm sm:text-base font-black text-white truncate font-mono">
              LEVEL {selectedDef.level} · {selectedDef.name}
            </div>
            <div className="text-[11px] text-slate-300 font-mono">
              {selectedDef.difficultyLabel}
              {bestScore > 0 && (
                <span className="ml-2 text-amber-400 font-bold font-mono-numbers">
                  · BEST: {bestScore.toLocaleString()} PTS
                </span>
              )}
            </div>
          </div>

          <button
            onClick={() => onStart(selectedLevel)}
            className="w-full sm:w-auto px-6 py-2.5 sm:py-3 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs sm:text-sm tracking-widest uppercase rounded-xl shadow-[0_0_25px_rgba(0,243,255,0.6)] transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0 animate-pulse"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>PLAY</span>
          </button>
        </div>
      </div>

      {/* Menu Modal Drawer */}
      <MenuModal
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        onOpenLeaderboard={onOpenLeaderboard}
        onOpenAchievements={onOpenAchievements}
        onOpenProfile={onOpenProfile}
        onOpenSupplyCrates={onOpenSupplyCrates}
        onOpenGlobalEvents={onOpenGlobalEvents}
        onStartEndless={onStartEndless}
        onStartBossRush={onStartBossRush}
        onOpenCyberDuel={onOpenCyberDuel}
        onOpenOnlineDuel={onOpenOnlineDuel}
        unclaimedEventsCount={unclaimedEventsCount}
        freeSupplyKeysCount={freeSupplyKeysCount}
        endlessBestWave={endlessBestWave}
        bossRushBestStage={bossRushBestStage}
        performanceMode={performanceMode}
        onCyclePerformanceMode={onCyclePerformanceMode}
        renderDimension={renderDimension}
        onChangeRenderDimension={onChangeRenderDimension}
        onPlay3DVersion={onPlay3DVersion}
        accountState={accountState}
        onFacebookLogin={onFacebookLogin}
        onSaveAccount={onSaveAccount}
        onFacebookLogout={onFacebookLogout}
      />
    </div>
  );
};
