import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAccountPayload,
  formatFirebaseAuthError,
  resolveLoginAccountState,
  sanitizeCraftList,
  sanitizeWeaponList,
  type LocalProgressSnapshot,
} from './accountSync';

const BASE_LOCAL: LocalProgressSnapshot = {
  displayName: 'Commander NaBil',
  callsign: 'NABIL-01',
  coins: 500,
  diamonds: 0,
  bestScore: 0,
  highestLevelUnlocked: 1,
  activeWeapon: 'pulse',
  activeCraft: 'vanguard_alpha',
  unlockedWeapons: ['pulse'],
  unlockedCrafts: ['vanguard_alpha'],
  totalBattles: 0,
  totalPurges: 0,
  endlessBestWave: 0,
  bossRushBestStage: 0,
};

test('buildAccountPayload clamps numbers, bounds strings, and preserves required fields', () => {
  const payload = buildAccountPayload({
    uid: 'fb_user_123',
    provider: 'facebook.com',
    displayName: '  Md Nabil Hossain  ',
    photoUrl: 'https://graph.facebook.com/123/picture',
    local: {
      ...BASE_LOCAL,
      coins: -50,
      diamonds: 99999999,
      highestLevelUnlocked: 250,
      unlockedWeapons: ['pulse', 'beam', 'not_a_weapon' as any],
      activeWeapon: 'beam',
    },
  });

  assert.equal(payload.ownerUid, 'fb_user_123');
  assert.equal(payload.provider, 'facebook.com');
  assert.equal(payload.displayName, 'Md Nabil Hossain');
  assert.equal(payload.coins, 0);
  assert.equal(payload.diamonds, 10_000_000);
  assert.equal(payload.highestLevelUnlocked, 100);
  assert.deepEqual(payload.unlockedWeapons, ['pulse', 'beam']);
  assert.equal(payload.activeWeapon, 'beam');
});

test('sanitizeWeaponList and sanitizeCraftList always retain starter unlocks and drop invalid IDs', () => {
  assert.deepEqual(sanitizeWeaponList(['bogus', 'scatter']), ['pulse', 'scatter']);
  assert.deepEqual(sanitizeCraftList(['invalid_ship', 'cyber_falcon']), ['vanguard_alpha', 'cyber_falcon']);
});

test('resolveLoginAccountState restores cloud wallet and merges unlocks when cloud account has progress', () => {
  const merged = resolveLoginAccountState(
    {
      coins: 4200,
      diamonds: 75,
      bestScore: 95000,
      highestLevelUnlocked: 14,
      unlockedWeapons: ['pulse', 'beam', 'leviathan'],
      unlockedCrafts: ['vanguard_alpha', 'solar_phoenix'],
      activeWeapon: 'leviathan',
      activeCraft: 'solar_phoenix',
      totalBattles: 18,
      totalPurges: 620,
      endlessBestWave: 9,
      bossRushBestStage: 4,
    },
    {
      ...BASE_LOCAL,
      coins: 500,
      diamonds: 0,
      unlockedWeapons: ['pulse', 'scatter'],
      highestLevelUnlocked: 2,
    },
    {
      uid: 'fb_999',
      provider: 'facebook.com',
      displayName: 'Nabil FB',
      photoUrl: 'https://example.com/avatar.png',
    }
  );

  assert.equal(merged.coins, 4200);
  assert.equal(merged.diamonds, 75);
  assert.equal(merged.highestLevelUnlocked, 14);
  assert.equal(merged.bestScore, 95000);
  assert.ok(merged.unlockedWeapons.includes('scatter'));
  assert.ok(merged.unlockedWeapons.includes('leviathan'));
  assert.equal(merged.activeWeapon, 'leviathan');
  assert.equal(merged.activeCraft, 'solar_phoenix');
});

test('formatFirebaseAuthError maps Facebook provider config errors clearly', () => {
  const notEnabled = formatFirebaseAuthError({ code: 'auth/operation-not-allowed' });
  assert.match(notEnabled, /Firebase Console/i);
  const closed = formatFirebaseAuthError({ code: 'auth/popup-closed-by-user' });
  assert.match(closed, /closed/i);
});
