import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  facebookProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { CraftId, WeaponType } from './types';
import { CRAFTS, loadActiveCraft, loadUnlockedCrafts, saveActiveCraft, saveUnlockedCrafts } from './crafts';
import { loadDiamonds, saveDiamonds } from './diamonds';
import { loadUserProfile, saveUserProfile } from './profile';
import { WEAPON_ORDER } from './weapons';
import { loadEndlessRecord, saveEndlessRecord } from './endless';
import { BOSS_RUSH_STORAGE_KEY, loadBossRushRecord } from './bountyAndBossRush';

export interface CloudGameAccount {
  ownerUid: string;
  provider: string;
  displayName: string;
  callsign: string;
  photoUrl: string;
  coins: number;
  diamonds: number;
  bestScore: number;
  highestLevelUnlocked: number;
  activeWeapon: WeaponType;
  activeCraft: CraftId;
  unlockedWeapons: WeaponType[];
  unlockedCrafts: CraftId[];
  totalBattles: number;
  totalPurges: number;
  endlessBestWave: number;
  bossRushBestStage: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LocalProgressSnapshot {
  displayName: string;
  callsign: string;
  coins: number;
  diamonds: number;
  bestScore: number;
  highestLevelUnlocked: number;
  activeWeapon: WeaponType;
  activeCraft: CraftId;
  unlockedWeapons: WeaponType[];
  unlockedCrafts: CraftId[];
  totalBattles: number;
  totalPurges: number;
  endlessBestWave: number;
  bossRushBestStage: number;
}

export interface AccountUiState {
  status: 'signed_out' | 'loading' | 'signed_in';
  saving: boolean;
  error: string | null;
  notice: string | null;
  lastSavedAt: number | null;
  account: CloudGameAccount | null;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function sanitizeShortString(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

export function sanitizeWeaponList(list: unknown): WeaponType[] {
  const validSet = new Set<string>(WEAPON_ORDER);
  const out = new Set<WeaponType>(['pulse']);
  if (Array.isArray(list)) {
    for (const item of list) {
      if (typeof item === 'string' && validSet.has(item)) {
        out.add(item as WeaponType);
      }
      if (out.size >= 30) break;
    }
  }
  return Array.from(out);
}

export function sanitizeCraftList(list: unknown): CraftId[] {
  const validSet = new Set<string>(Object.keys(CRAFTS));
  const out = new Set<CraftId>(['vanguard_alpha']);
  if (Array.isArray(list)) {
    for (const item of list) {
      if (typeof item === 'string' && validSet.has(item)) {
        out.add(item as CraftId);
      }
      if (out.size >= 30) break;
    }
  }
  return Array.from(out);
}

export function buildAccountPayload(params: {
  uid: string;
  provider: string;
  displayName?: string | null;
  photoUrl?: string | null;
  local: LocalProgressSnapshot;
}): Omit<CloudGameAccount, 'createdAt' | 'updatedAt'> {
  const unlockedWeapons = sanitizeWeaponList(params.local.unlockedWeapons);
  const unlockedCrafts = sanitizeCraftList(params.local.unlockedCrafts);
  const activeWeapon = unlockedWeapons.includes(params.local.activeWeapon)
    ? params.local.activeWeapon
    : 'pulse';
  const activeCraft = unlockedCrafts.includes(params.local.activeCraft)
    ? params.local.activeCraft
    : 'vanguard_alpha';

  const provider =
    params.provider === 'google.com' || params.provider === 'password'
      ? params.provider
      : 'facebook.com';

  return {
    ownerUid: sanitizeShortString(params.uid, 128, 'unknown'),
    provider,
    displayName: sanitizeShortString(params.displayName || params.local.displayName, 80, 'Commander NaBil'),
    callsign: sanitizeShortString(params.local.callsign, 32, 'NABIL-01'),
    photoUrl: typeof params.photoUrl === 'string' ? params.photoUrl.trim().slice(0, 512) : '',
    coins: clampInt(params.local.coins, 0, 100_000_000, 500),
    diamonds: clampInt(params.local.diamonds, 0, 10_000_000, 0),
    bestScore: clampInt(params.local.bestScore, 0, 1_000_000_000, 0),
    highestLevelUnlocked: clampInt(params.local.highestLevelUnlocked, 1, 100, 1),
    activeWeapon,
    activeCraft,
    unlockedWeapons,
    unlockedCrafts,
    totalBattles: clampInt(params.local.totalBattles, 0, 10_000_000, 0),
    totalPurges: clampInt(params.local.totalPurges, 0, 100_000_000, 0),
    endlessBestWave: clampInt(params.local.endlessBestWave, 0, 10_000, 0),
    bossRushBestStage: clampInt(params.local.bossRushBestStage, 0, 20, 0),
  };
}

export function resolveLoginAccountState(
  cloudRaw: Partial<CloudGameAccount>,
  local: LocalProgressSnapshot,
  userMeta: { uid: string; provider: string; displayName?: string | null; photoUrl?: string | null }
): CloudGameAccount {
  const cloudWeapons = sanitizeWeaponList(cloudRaw.unlockedWeapons);
  const cloudCrafts = sanitizeCraftList(cloudRaw.unlockedCrafts);

  const mergedWeapons = Array.from(new Set<WeaponType>([...cloudWeapons, ...local.unlockedWeapons])).slice(0, 30);
  const mergedCrafts = Array.from(new Set<CraftId>([...cloudCrafts, ...local.unlockedCrafts])).slice(0, 30);

  const cloudBattles = clampInt(cloudRaw.totalBattles, 0, 10_000_000, 0);
  const cloudCoins = clampInt(cloudRaw.coins, 0, 100_000_000, 500);
  const cloudDiamonds = clampInt(cloudRaw.diamonds, 0, 10_000_000, 0);
  const cloudHasProgress = cloudBattles > 0 || cloudDiamonds > 0 || cloudCoins !== 500;

  const resolvedCoins = cloudHasProgress
    ? cloudCoins
    : Math.max(cloudCoins, clampInt(local.coins, 0, 100_000_000, 500));
  const resolvedDiamonds = cloudHasProgress
    ? cloudDiamonds
    : Math.max(cloudDiamonds, clampInt(local.diamonds, 0, 10_000_000, 0));

  const preferredWeapon =
    typeof cloudRaw.activeWeapon === 'string' && mergedWeapons.includes(cloudRaw.activeWeapon as WeaponType)
      ? (cloudRaw.activeWeapon as WeaponType)
      : local.activeWeapon;
  const preferredCraft =
    typeof cloudRaw.activeCraft === 'string' && mergedCrafts.includes(cloudRaw.activeCraft as CraftId)
      ? (cloudRaw.activeCraft as CraftId)
      : local.activeCraft;

  return {
    ownerUid: userMeta.uid,
    provider: userMeta.provider || cloudRaw.provider || 'facebook.com',
    displayName: sanitizeShortString(
      userMeta.displayName || cloudRaw.displayName || local.displayName,
      80,
      'Commander NaBil'
    ),
    callsign: sanitizeShortString(cloudRaw.callsign || local.callsign, 32, 'NABIL-01'),
    photoUrl:
      typeof (userMeta.photoUrl ?? cloudRaw.photoUrl) === 'string'
        ? String(userMeta.photoUrl ?? cloudRaw.photoUrl ?? '').trim().slice(0, 512)
        : '',
    coins: resolvedCoins,
    diamonds: resolvedDiamonds,
    bestScore: Math.max(
      clampInt(cloudRaw.bestScore, 0, 1_000_000_000, 0),
      clampInt(local.bestScore, 0, 1_000_000_000, 0)
    ),
    highestLevelUnlocked: Math.max(
      clampInt(cloudRaw.highestLevelUnlocked, 1, 100, 1),
      clampInt(local.highestLevelUnlocked, 1, 100, 1)
    ),
    activeWeapon: mergedWeapons.includes(preferredWeapon) ? preferredWeapon : 'pulse',
    activeCraft: mergedCrafts.includes(preferredCraft) ? preferredCraft : 'vanguard_alpha',
    unlockedWeapons: mergedWeapons,
    unlockedCrafts: mergedCrafts,
    totalBattles: Math.max(cloudBattles, clampInt(local.totalBattles, 0, 10_000_000, 0)),
    totalPurges: Math.max(
      clampInt(cloudRaw.totalPurges, 0, 100_000_000, 0),
      clampInt(local.totalPurges, 0, 100_000_000, 0)
    ),
    endlessBestWave: Math.max(
      clampInt(cloudRaw.endlessBestWave, 0, 10_000, 0),
      clampInt(local.endlessBestWave, 0, 10_000, 0)
    ),
    bossRushBestStage: Math.max(
      clampInt(cloudRaw.bossRushBestStage, 0, 20, 0),
      clampInt(local.bossRushBestStage, 0, 20, 0)
    ),
  };
}

export function readLocalProgressSnapshot(): LocalProgressSnapshot {
  const profile = loadUserProfile();
  const coins =
    typeof window !== 'undefined'
      ? Math.max(0, parseInt(localStorage.getItem('nabilbot_coins') || '500', 10) || 0)
      : 500;
  const diamonds = loadDiamonds();
  const bestScore =
    typeof window !== 'undefined'
      ? Math.max(0, parseInt(localStorage.getItem('neon_vanguard_best') || '0', 10) || 0)
      : 0;
  const highestLevelUnlocked =
    typeof window !== 'undefined'
      ? Math.max(1, Math.min(100, parseInt(localStorage.getItem('nabilbot_unlocked_level') || '1', 10) || 1))
      : 1;

  let unlockedWeapons: WeaponType[] = ['pulse'];
  if (typeof window !== 'undefined') {
    try {
      const parsed = JSON.parse(localStorage.getItem('nabilbot_unlocked_weapons') || '{}');
      unlockedWeapons = WEAPON_ORDER.filter((id) => id === 'pulse' || Boolean(parsed?.[id]));
    } catch {
      unlockedWeapons = ['pulse'];
    }
  }

  const activeWeaponRaw =
    typeof window !== 'undefined' ? (localStorage.getItem('nabilbot_active_weapon') as WeaponType) : 'pulse';
  const activeWeapon = unlockedWeapons.includes(activeWeaponRaw) ? activeWeaponRaw : 'pulse';

  const unlockedCraftMap = loadUnlockedCrafts();
  const unlockedCrafts = (Object.keys(unlockedCraftMap) as CraftId[]).filter(
    (id) => id === 'vanguard_alpha' || Boolean(unlockedCraftMap[id])
  );
  const activeCraft = loadActiveCraft();

  const endless = loadEndlessRecord();
  const bossRush = loadBossRushRecord();

  return {
    displayName: profile.name,
    callsign: profile.callsign,
    coins,
    diamonds,
    bestScore: Math.max(bestScore, profile.bestScore),
    highestLevelUnlocked: Math.max(highestLevelUnlocked, profile.highestLevel),
    activeWeapon,
    activeCraft,
    unlockedWeapons,
    unlockedCrafts,
    totalBattles: profile.totalBattles,
    totalPurges: profile.totalPurges,
    endlessBestWave: endless.bestWave,
    bossRushBestStage: bossRush.bestStage,
  };
}

export function applyCloudAccountToLocalStorage(account: CloudGameAccount): void {
  if (typeof window === 'undefined') return;

  localStorage.setItem('nabilbot_coins', String(account.coins));
  saveDiamonds(account.diamonds);
  localStorage.setItem('neon_vanguard_best', String(account.bestScore));
  localStorage.setItem('nabilbot_unlocked_level', String(account.highestLevelUnlocked));

  const weaponMap = Object.fromEntries(
    WEAPON_ORDER.map((id) => [id, id === 'pulse' || account.unlockedWeapons.includes(id)])
  ) as Record<WeaponType, boolean>;
  localStorage.setItem('nabilbot_unlocked_weapons', JSON.stringify(weaponMap));
  localStorage.setItem('nabilbot_active_weapon', account.activeWeapon);

  const craftKeys = Object.keys(CRAFTS) as CraftId[];
  const craftMap = Object.fromEntries(
    craftKeys.map((id) => [id, id === 'vanguard_alpha' || account.unlockedCrafts.includes(id)])
  ) as Record<CraftId, boolean>;
  saveUnlockedCrafts(craftMap);
  saveActiveCraft(account.activeCraft);

  const profile = loadUserProfile();
  saveUserProfile({
    ...profile,
    name: account.displayName || profile.name,
    callsign: account.callsign || profile.callsign,
    bestScore: Math.max(profile.bestScore, account.bestScore),
    highestLevel: Math.max(profile.highestLevel, account.highestLevelUnlocked),
    totalBattles: Math.max(profile.totalBattles, account.totalBattles),
    totalPurges: Math.max(profile.totalPurges, account.totalPurges),
    totalCoinsEarned: Math.max(profile.totalCoinsEarned, account.coins),
  });

  const currentEndless = loadEndlessRecord();
  if (account.endlessBestWave > currentEndless.bestWave) {
    saveEndlessRecord({
      ...currentEndless,
      bestWave: account.endlessBestWave,
      bestScore: Math.max(currentEndless.bestScore, account.bestScore),
    });
  }

  const currentBossRush = loadBossRushRecord();
  if (account.bossRushBestStage > currentBossRush.bestStage) {
    try {
      localStorage.setItem(
        BOSS_RUSH_STORAGE_KEY,
        JSON.stringify({
          ...currentBossRush,
          bestStage: account.bossRushBestStage,
        })
      );
    } catch {
      // ignore storage errors
    }
  }
}

export function formatFirebaseAuthError(error: unknown): string {
  const errObj = error as { code?: string; message?: string } | null;
  const code = errObj?.code || '';
  const msg = errObj?.message || '';

  if (code === 'auth/popup-closed-by-user') {
    return 'Facebook login popup was closed before finishing.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Previous login popup was superseded. Please try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup blocked by browser. Allow popups for this site to log in with Facebook.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Facebook login is not enabled yet in Firebase Console. Enable Facebook under Authentication -> Sign-in method.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This preview domain is not yet allowlisted in Firebase Console -> Authentication -> Settings -> Authorized domains.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email under another sign-in provider.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Facebook / Firebase. Check your connection and retry.';
  }
  if (msg.startsWith('{') && msg.includes('operationType')) {
    return 'Could not save account to Firestore due to permissions or connection rules.';
  }
  return msg || 'Facebook sign-in failed. Please try again.';
}

function getProviderIdForUser(user: User): string {
  const fb = user.providerData.find((p) => p?.providerId === 'facebook.com');
  return fb?.providerId || user.providerData[0]?.providerId || 'facebook.com';
}

export async function loadOrCreateCloudAccount(user: User): Promise<{
  account: CloudGameAccount;
  isNewAccount: boolean;
}> {
  const docPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const local = readLocalProgressSnapshot();
  const provider = getProviderIdForUser(user);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (snap.exists()) {
    const cloudData = snap.data() as Partial<CloudGameAccount>;
    const merged = resolveLoginAccountState(cloudData, local, {
      uid: user.uid,
      provider,
      displayName: user.displayName,
      photoUrl: user.photoURL,
    });
    applyCloudAccountToLocalStorage(merged);

    // Sync merged metadata back if local had newer progress
    const updateBody = {
      provider: merged.provider,
      displayName: merged.displayName,
      callsign: merged.callsign,
      photoUrl: merged.photoUrl,
      coins: merged.coins,
      diamonds: merged.diamonds,
      bestScore: merged.bestScore,
      highestLevelUnlocked: merged.highestLevelUnlocked,
      activeWeapon: merged.activeWeapon,
      activeCraft: merged.activeCraft,
      unlockedWeapons: merged.unlockedWeapons,
      unlockedCrafts: merged.unlockedCrafts,
      totalBattles: merged.totalBattles,
      totalPurges: merged.totalPurges,
      endlessBestWave: merged.endlessBestWave,
      bossRushBestStage: merged.bossRushBestStage,
      updatedAt: serverTimestamp(),
    };
    try {
      await updateDoc(ref, updateBody);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
    return { account: merged, isNewAccount: false };
  }

  const newAccountPayload = buildAccountPayload({
    uid: user.uid,
    provider,
    displayName: user.displayName,
    photoUrl: user.photoURL,
    local,
  });

  try {
    await setDoc(ref, {
      ...newAccountPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  applyCloudAccountToLocalStorage(newAccountPayload);
  return { account: newAccountPayload, isNewAccount: true };
}

export async function signInWithFacebookAccount(): Promise<{
  account: CloudGameAccount;
  isNewAccount: boolean;
}> {
  const credential = await signInWithPopup(auth, facebookProvider);
  return loadOrCreateCloudAccount(credential.user);
}

export async function saveCurrentProgressToCloud(user: User): Promise<CloudGameAccount> {
  const docPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const local = readLocalProgressSnapshot();
  const provider = getProviderIdForUser(user);

  const payload = buildAccountPayload({
    uid: user.uid,
    provider,
    displayName: user.displayName,
    photoUrl: user.photoURL,
    local,
  });

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(ref, {
        provider: payload.provider,
        displayName: payload.displayName,
        callsign: payload.callsign,
        photoUrl: payload.photoUrl,
        coins: payload.coins,
        diamonds: payload.diamonds,
        bestScore: payload.bestScore,
        highestLevelUnlocked: payload.highestLevelUnlocked,
        activeWeapon: payload.activeWeapon,
        activeCraft: payload.activeCraft,
        unlockedWeapons: payload.unlockedWeapons,
        unlockedCrafts: payload.unlockedCrafts,
        totalBattles: payload.totalBattles,
        totalPurges: payload.totalPurges,
        endlessBestWave: payload.endlessBestWave,
        bossRushBestStage: payload.bossRushBestStage,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  return payload;
}

export async function signOutFacebookAccount(): Promise<void> {
  await signOut(auth);
}
