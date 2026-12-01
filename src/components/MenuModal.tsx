import React from 'react';
import { X, Trophy, Medal, User, Gift, Globe, Swords, Crown, Infinity as InfinityIcon, Clock, Gauge, Volume2, VolumeX, Box, Play, Music, Cloud, CloudUpload, LogOut, ShieldCheck } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { bgMusicController, DEFAULT_BG_MUSIC_TITLE } from '../game/music';
import { PerformanceMode } from '../game/rules';
import type { RenderDimensionMode } from '../game/engine';
import type { AccountUiState } from '../game/accountSync';

interface MenuModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLeaderboard?: () => void;
  onOpenAchievements?: () => void;
  onOpenProfile: () => void;
  onOpenSupplyCrates?: () => void;
  onOpenGlobalEvents?: () => void;
  onStartEndless?: () => void;
  onStartBossRush?: () => void;
  onOpenCyberDuel?: () => void;
  onOpenOnlineDuel?: () => void;
  unclaimedEventsCount?: number;
  freeSupplyKeysCount?: number;
  endlessBestWave?: number;
  bossRushBestStage?: number;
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

export const MenuModal: React.FC<MenuModalProps> = ({
  isOpen,
  onClose,
  onOpenLeaderboard,
  onOpenAchievements,
  onOpenProfile,
  onOpenSupplyCrates,
  onOpenGlobalEvents,
  onStartEndless,
  onStartBossRush,
  onOpenCyberDuel,
  onOpenOnlineDuel,
  unclaimedEventsCount = 0,
  freeSupplyKeysCount = 0,
  endlessBestWave = 0,
  bossRushBestStage = 0,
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
  const [isMuted, setIsMuted] = React.useState(soundEngine.getMuted());
  const [bgMusicEnabled, setBgMusicEnabled] = React.useState(() => bgMusicController.isEnabled());
  const [bgMusicVolume, setBgMusicVolume] = React.useState(() => bgMusicController.getVolume());

  React.useEffect(() => {
    return bgMusicController.subscribe(() => {
      setBgMusicEnabled(bgMusicController.isEnabled());
      setBgMusicVolume(bgMusicController.getVolume());
    });
  }, []);

  if (!isOpen) return null;

  const handleToggleMute = () => {
    const muted = soundEngine.toggleMute();
    setIsMuted(muted);
  };

  const handleToggleBgMusic = () => {
    bgMusicController.toggle();
  };

  const isAccountSignedIn = accountState?.status === 'signed_in' && Boolean(accountState.account);
  const isAccountLoading = accountState?.status === 'loading';
  const savedAccount = accountState?.account;

  return (
    <div className="absolute inset-0 z-50 bg-[#030712]/88 flex items-center justify-center p-4 select-none pointer-events-auto">
      <div className="relative w-full max-w-lg bg-[#071318]/98 border-2 border-cyan-400 rounded-2xl p-6 shadow-[0_0_50px_rgba(0,243,255,0.4)] text-left flex flex-col max-h-[90dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-cyan-500/30">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_10px_rgba(0,243,255,0.8)]" />
            <h2 className="text-xl font-black text-white tracking-widest font-mono">CYBER COMMAND MENU</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-white border border-slate-700 hover:border-cyan-400 transition-colors cursor-pointer"
            aria-label="Close Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Facebook Login & Cloud Account Save Card */}
        <div
          data-testid="menu-facebook-account-card"
          className="mb-4 p-3.5 rounded-xl bg-gradient-to-br from-[#0b1b36]/95 via-slate-900/95 to-[#071318] border-2 border-[#1877F2]/60 shadow-[0_0_24px_rgba(24,119,242,0.22)] flex flex-col gap-2.5"
        >
          {isAccountSignedIn && savedAccount ? (
            <>
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {savedAccount.photoUrl ? (
                    <img
                      src={savedAccount.photoUrl}
                      alt={savedAccount.displayName}
                      className="w-10 h-10 rounded-lg border border-sky-400/60 object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-[#1877F2]/25 border border-[#1877F2]/70 flex items-center justify-center text-sm font-black text-sky-200 shrink-0">
                      {savedAccount.displayName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-white truncate flex items-center gap-1.5">
                      <span className="truncate">{savedAccount.displayName}</span>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    </div>
                    <div className="text-[10px] font-mono text-sky-200/85 truncate">
                      ID: {savedAccount.callsign} · Lvl {savedAccount.highestLevelUnlocked} · Best {savedAccount.bestScore.toLocaleString()}
                    </div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-[9px] font-mono font-bold text-emerald-300 uppercase shrink-0">
                  SAVED
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                <div className="text-[10px] font-mono text-slate-300 flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-sky-400" />
                  <span>
                    {accountState?.notice ||
                      (accountState?.lastSavedAt
                        ? `Last synced ${new Date(accountState.lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : 'Cloud account active')}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {onSaveAccount && (
                    <button
                      type="button"
                      data-testid="menu-save-account-btn"
                      disabled={accountState?.saving}
                      onClick={onSaveAccount}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/60 text-emerald-200 font-bold text-[10px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <CloudUpload className="w-3.5 h-3.5" />
                      <span>{accountState?.saving ? 'SAVING...' : 'SAVE ACCOUNT'}</span>
                    </button>
                  )}
                  {onFacebookLogout && (
                    <button
                      type="button"
                      data-testid="menu-logout-btn"
                      onClick={onFacebookLogout}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white font-bold text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>LOGOUT</span>
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black text-white tracking-wider uppercase flex items-center gap-1.5">
                  <Cloud className="w-4 h-4 text-[#4c9aff] shrink-0" />
                  <span>FACEBOOK ACCOUNT &amp; CLOUD SAVE</span>
                </div>
                <div className="text-[10px] text-slate-300 font-mono mt-0.5 leading-snug">
                  Create &amp; save your progress (coins, diamonds, levels &amp; gear) across sessions.
                </div>
              </div>
              {onFacebookLogin && (
                <button
                  type="button"
                  data-testid="menu-facebook-login-btn"
                  disabled={isAccountLoading}
                  onClick={onFacebookLogin}
                  className="px-3.5 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-60 text-white font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_18px_rgba(24,119,242,0.45)] transition-all cursor-pointer shrink-0"
                >
                  <svg className="w-4 h-4 fill-white shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M22.675 0h-21.35C.597 0 0 .597 0 1.326v21.348C0 23.403.597 24 1.326 24h11.495v-9.294H9.691v-3.622h3.13V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116C23.403 24 24 23.403 24 22.674V1.326C24 .597 23.403 0 22.675 0z" />
                  </svg>
                  <span>{isAccountLoading ? 'CONNECTING...' : 'LOGIN WITH FACEBOOK'}</span>
                </button>
              )}
            </div>
          )}

          {accountState?.error && (
            <div
              data-testid="menu-facebook-error"
              className="px-2.5 py-1.5 rounded-lg bg-amber-950/75 border border-amber-400/50 text-[10px] font-mono text-amber-200 leading-snug"
            >
              {accountState.error}
            </div>
          )}
        </div>

        {/* Featured 3D Version Launcher & 2D/3D Dimension Switcher */}
        <div
          data-testid="menu-3d-version-card"
          className="mb-4 p-3.5 rounded-xl bg-gradient-to-br from-sky-950/90 via-slate-900/95 to-fuchsia-950/75 border-2 border-sky-400/60 shadow-[0_0_24px_rgba(56,189,248,0.28)] flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-sky-500/20 border border-sky-400/60 flex items-center justify-center shrink-0">
                <Box className="w-5 h-5 text-sky-300" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black text-white tracking-wider uppercase flex items-center gap-1.5">
                  <span>3D VERSION</span>
                  <span className="px-1.5 py-0.5 rounded bg-sky-400/20 border border-sky-300/40 text-[9px] font-mono text-sky-200">
                    WEBGL 3D
                  </span>
                </div>
                <div className="text-[10px] text-sky-200/85 font-mono truncate">
                  {renderDimension === '3d'
                    ? 'Active Mode: 3D Arena (Action / Chase / Top Cam)'
                    : 'Default Mode: Classic 2D · Switch or Launch 3D'}
                </div>
              </div>
            </div>

            {onPlay3DVersion && (
              <button
                type="button"
                data-testid="menu-play-3d-btn"
                onClick={() => {
                  onClose();
                  onPlay3DVersion();
                }}
                className="px-3 py-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-[11px] uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_18px_rgba(56,189,248,0.55)] transition-all cursor-pointer shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-slate-950" />
                <span>PLAY 3D</span>
              </button>
            )}
          </div>

          {onChangeRenderDimension && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="menu-mode-2d-btn"
                onClick={() => onChangeRenderDimension('2d')}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer ${
                  renderDimension === '2d'
                    ? 'bg-cyan-400/20 border-cyan-300 text-cyan-200 shadow-[0_0_12px_rgba(0,243,255,0.3)]'
                    : 'bg-slate-900/80 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                2D CLASSIC {renderDimension === '2d' ? '✓' : ''}
              </button>
              <button
                type="button"
                data-testid="menu-mode-3d-btn"
                onClick={() => onChangeRenderDimension('3d')}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer ${
                  renderDimension === '3d'
                    ? 'bg-sky-400/25 border-sky-300 text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.35)]'
                    : 'bg-slate-900/80 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                3D VERSION {renderDimension === '3d' ? '✓' : ''}
              </button>
            </div>
          )}
        </div>

        {/* Menu Options Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          {onStartEndless && (
            <button
              onClick={() => {
                onClose();
                onStartEndless();
              }}
              className="p-3 rounded-xl bg-gradient-to-r from-fuchsia-950/80 to-purple-900/80 hover:from-fuchsia-900 hover:to-purple-800 border border-fuchsia-500/50 text-fuchsia-200 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all cursor-pointer shadow-[0_0_15px_rgba(217,70,239,0.25)]"
            >
              <InfinityIcon className="w-5 h-5 text-fuchsia-400 shrink-0" />
              <div className="text-left min-w-0">
                <div className="text-white font-black truncate">ENDLESS OVERDRIVE</div>
                <div className="text-[10px] text-fuchsia-300 font-mono">
                  {endlessBestWave > 0 ? `Best Wave: ${endlessBestWave}` : 'Survive Infinite Swarms'}
                </div>
              </div>
            </button>
          )}

          {onStartBossRush && (
            <button
              onClick={() => {
                onClose();
                onStartBossRush();
              }}
              className="p-3 rounded-xl bg-gradient-to-r from-amber-950/80 to-orange-900/80 hover:from-amber-900 hover:to-orange-800 border border-amber-500/50 text-amber-200 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all cursor-pointer shadow-[0_0_15px_rgba(245,158,11,0.25)]"
            >
              <Crown className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="text-left min-w-0">
                <div className="text-white font-black truncate">BOSS RUSH (6 TITANS)</div>
                <div className="text-[10px] text-amber-300 font-mono">
                  {bossRushBestStage > 0 ? `Stage ${bossRushBestStage}/6 Cleared` : 'Conquer All Titans'}
                </div>
              </div>
            </button>
          )}

          {onOpenCyberDuel && (
            <button
              onClick={() => {
                onClose();
                onOpenCyberDuel();
              }}
              className="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-pink-500/40 text-pink-300 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all cursor-pointer"
            >
              <Swords className="w-5 h-5 text-pink-400 shrink-0" />
              <div className="text-left min-w-0">
                <div className="text-white font-black truncate">2-MIN CYBER DUEL</div>
                <div className="text-[10px] text-pink-300 font-mono">Local 1v1 Arena Clash</div>
              </div>
            </button>
          )}

          {onOpenOnlineDuel && (
            <button
              onClick={() => {
                onClose();
                onOpenOnlineDuel();
              }}
              className="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all cursor-pointer"
            >
              <Globe className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="text-left min-w-0">
                <div className="text-white font-black truncate">ONLINE PVP &amp; CO-OP</div>
                <div className="text-[10px] text-emerald-300 font-mono">Multiplayer Rooms</div>
              </div>
            </button>
          )}

          {onOpenSupplyCrates && (
            <button
              onClick={() => {
                onClose();
                onOpenSupplyCrates();
              }}
              className="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-amber-500/40 text-amber-300 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all cursor-pointer"
            >
              <Gift className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="text-left min-w-0">
                <div className="text-white font-black truncate">SUPPLY CRATES</div>
                <div className="text-[10px] text-amber-300 font-mono">
                  {freeSupplyKeysCount > 0 ? `${freeSupplyKeysCount} Free Keys Ready!` : 'Open Vault Drops'}
                </div>
              </div>
            </button>
          )}

          {onOpenGlobalEvents && (
            <button
              onClick={() => {
                onClose();
                onOpenGlobalEvents();
              }}
              className="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/40 text-cyan-300 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all cursor-pointer"
            >
              <Clock className="w-5 h-5 text-cyan-400 shrink-0" />
              <div className="text-left min-w-0">
                <div className="text-white font-black truncate">48H GLOBAL EVENTS</div>
                <div className="text-[10px] text-cyan-300 font-mono flex items-center gap-1">
                  <span>Limited Rewards</span>
                  {unclaimedEventsCount > 0 && <span className="text-emerald-400 font-bold">({unclaimedEventsCount} Claim)</span>}
                </div>
              </div>
            </button>
          )}

          {onOpenLeaderboard && (
            <button
              onClick={() => {
                onClose();
                onOpenLeaderboard();
              }}
              className="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all cursor-pointer"
            >
              <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="text-left min-w-0">
                <div className="text-white font-black truncate">LEADERBOARD</div>
                <div className="text-[10px] text-slate-400 font-mono">Global High Scores</div>
              </div>
            </button>
          )}

          {onOpenAchievements && (
            <button
              onClick={() => {
                onClose();
                onOpenAchievements();
              }}
              className="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all cursor-pointer"
            >
              <Medal className="w-5 h-5 text-yellow-400 shrink-0" />
              <div className="text-left min-w-0">
                <div className="text-white font-black truncate">MEDALS &amp; AWARDS</div>
                <div className="text-[10px] text-slate-400 font-mono">Hardened Combat Badges</div>
              </div>
            </button>
          )}

          <button
            onClick={() => {
              onClose();
              onOpenProfile();
            }}
            className="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all cursor-pointer"
          >
            <User className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="text-left min-w-0">
              <div className="text-white font-black truncate">COMMANDER PROFILE</div>
              <div className="text-[10px] text-emerald-300 font-mono">Stats &amp; Callsign</div>
            </div>
          </button>
        </div>

        {/* System & Audio Settings */}
        <div className="pt-4 border-t border-slate-800 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-slate-900/90 border border-fuchsia-500/35">
            <div className="flex items-center gap-2.5 min-w-0">
              <Music className={`w-4 h-4 shrink-0 ${bgMusicEnabled ? 'text-fuchsia-400' : 'text-slate-500'}`} />
              <div className="min-w-0">
                <div className="text-[11px] font-black text-white uppercase tracking-wider truncate">
                  BG MUSIC · {DEFAULT_BG_MUSIC_TITLE}
                </div>
                <div className="text-[10px] font-mono text-slate-400">
                  {bgMusicEnabled ? `Playing across all screens (${bgMusicVolume}%)` : 'Music turned off in settings'}
                </div>
              </div>
            </div>
            <button
              type="button"
              data-testid="menu-music-toggle"
              onClick={handleToggleBgMusic}
              className={`px-3 py-1.5 rounded-lg border font-mono font-black text-[11px] uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
                bgMusicEnabled
                  ? 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-200 hover:bg-fuchsia-500/35'
                  : 'bg-slate-800 border-slate-600 text-slate-300 hover:text-white'
              }`}
            >
              {bgMusicEnabled ? 'MUSIC: ON' : 'MUSIC: OFF'}
            </button>
          </div>

          {bgMusicEnabled && (
            <div className="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-slate-900/60 border border-slate-800">
              <label htmlFor="menu-music-volume" className="text-[10px] font-mono uppercase tracking-wider text-slate-300 shrink-0">
                Music Vol
              </label>
              <input
                id="menu-music-volume"
                data-testid="menu-music-volume"
                type="range"
                min={0}
                max={100}
                value={bgMusicVolume}
                onChange={(e) => bgMusicController.setVolume(Number(e.target.value))}
                className="w-full accent-fuchsia-400 cursor-pointer"
              />
              <span className="text-[10px] font-mono text-fuchsia-300 w-8 text-right">{bgMusicVolume}%</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            {onCyclePerformanceMode && (
              <button
                onClick={onCyclePerformanceMode}
                className="px-3 py-2 rounded-lg bg-slate-900 border border-cyan-500/40 text-cyan-300 font-bold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
              >
                <Gauge className="w-4 h-4" />
                <span>FPS Mode: {performanceMode.toUpperCase()}</span>
              </button>
            )}

            <button
              onClick={handleToggleMute}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white font-bold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-cyan-400" />}
              <span>SFX Audio: {isMuted ? 'Muted' : 'Active'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
