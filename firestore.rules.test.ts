import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildLeaderboardDocId,
  buildLeaderboardPayload,
  buildUserProfilePayload,
  computeOverallScore,
  sanitizeDisplayName,
  sanitizeHexColor,
  sanitizeMetric,
} from './src/game/cloudSync';

test('Firestore rules enforce strict Eight Pillars security controls', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /email_verified == true/);
  assert.match(rules, /hasAll\(/);
  assert.match(rules, /hasOnly\(/);
  assert.match(rules, /request\.time/);
  assert.match(rules, /resource\.data\.createdAt/);
  assert.match(rules, /resource\.data\.ownerId == request\.auth\.uid/);
  assert.match(rules, /match \/adminAccess\/\{userId\}/);
  assert.match(rules, /isValidId\(userId\) && isOwner\(userId\) && isAuthorizedAdminEmail\(\)/);
  const adminSysSrc = fs.readFileSync('src/game/adminSystem.ts', 'utf8');
  assert.doesNotMatch(adminSysSrc, /@gmail\.com/i);
  assert.match(rules, /hyperdriver_x14/);
  assert.match(rules, /motohyper/);
  assert.match(rules, /helicopter/);
  assert.match(rules, /nasa_x43/);
  assert.match(rules, /super_human/);
  assert.match(rules, /sam_set/);
  assert.match(rules, /endless_cave/);
  assert.match(rules, /cosmic_frontier/);
  assert.match(rules, /super_optimized/);
  assert.match(rules, /1200000000/);
  assert.match(rules, /lightSpeedUnlocked/);
  assert.match(rules, /customAvatarDataUrl/);
  assert.match(rules, /request\.query\.limit <= 100/);
  assert.match(rules, /unlockedVehicles\.size\(\) <= 16/);
  assert.match(rules, /ownedShopItems\.size\(\) <= 50/);
  assert.match(rules, /allow read, write: if false;/);
});

test('Cloud Sync payload builders neutralize Dirty Dozen adversarial inputs and enforce Light Speed telemetry', () => {
  // 1. Oversized strings & whitespace padding
  const longName = sanitizeDisplayName('   ' + 'A'.repeat(120) + '   ');
  assert.equal(longName.length, 32);
  assert.equal(sanitizeDisplayName('   '), 'HyperDriver');

  // 2. Invalid hex color injection
  assert.equal(sanitizeHexColor('javascript:alert(1)', '#ef4444'), '#ef4444');
  assert.equal(sanitizeHexColor('#FF00AA', '#ef4444'), '#ff00aa');

  // 3. Negative, NaN, and Infinity metrics clamped cleanly up to 1.2B km/h
  assert.equal(sanitizeMetric(-999), 0);
  assert.equal(sanitizeMetric(Number.NaN), 0);
  assert.equal(sanitizeMetric(Number.POSITIVE_INFINITY), 0);
  assert.equal(sanitizeMetric(1_080_000_000), 1_080_000_000);
  assert.equal(sanitizeMetric(1_500_000_000), 1_200_000_000);

  // 4. Document ID sanitization stays within [a-zA-Z0-9_-] and <= 80 chars
  const docId = buildLeaderboardDocId('uid/../evil!!' + 'x'.repeat(100), 'cosmic_frontier', false);
  assert.match(docId, /^[a-zA-Z0-9_-]{3,80}$/);

  assert.match(fs.readFileSync('firestore.rules', 'utf8'), /d\.bio\.size\(\) <= 160/);

  // 5. Enum injection sanitized on UserProfile & LeaderboardEntry
  const validSampleAvatar = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  const profile = buildUserProfilePayload('user123', {
    displayName: 'SpeedKing',
    bio: '  Hyper   speed   driver  ' + 'Z'.repeat(200),
    customAvatarDataUrl: validSampleAvatar,
    selectedVehicle: '../../hacked',
    selectedMap: 'unknown_world',
    bodyColor: '#bad',
    secondaryColor: '#38bdf8',
    graphicsPreset: 'hacker_preset',
    bestTopSpeedKmh: -50,
    totalDistanceKm: 12.3456,
    bestDriftScore: 9800.4,
    playtimeSeconds: 3650,
    achievementRank: 'Kỳ cựu',
    lightSpeedUnlocked: true,
    ownedShopItems: Array.from({ length: 30 }, (_, i) => `upg_test_${i}`),
    adminUnlocked: true,
    hyperdriverX14Unlocked: true,
  });
  assert.equal((profile.bio ?? '').length, 160);
  assert.equal(profile.customAvatarDataUrl, validSampleAvatar);
  assert.equal(profile.selectedVehicle, 'european_hypercar');
  assert.equal(profile.selectedMap, 'horizon_valley');
  assert.equal(profile.bodyColor, '#ef4444');
  assert.equal(profile.secondaryColor, '#38bdf8');
  assert.equal(profile.graphicsPreset, 'medium');
  assert.equal(profile.bestTopSpeedKmh, 0);
  assert.equal(profile.totalDistanceKm, 12.35);
  assert.equal(profile.playtimeSeconds, 3650);
  assert.equal(profile.achievementRank, 'Kỳ cựu');
  assert.equal(profile.lightSpeedUnlocked, true);
  assert.equal(profile.overallScore, computeOverallScore(0, 12.35, 3650));
  assert.equal(profile.ownedShopItems.length, 31);
  assert.equal(profile.hyperdriverX14Unlocked, true);

  // Non-admin cannot store or equip super_human, and invalid avatar data URLs are stripped
  const nonAdminAttempt = buildUserProfilePayload('user456', {
    displayName: 'MotoRider',
    customAvatarDataUrl: 'javascript:alert(1)',
    selectedVehicle: 'super_human',
    selectedMap: 'cosmic_frontier',
    bodyColor: '#0f172a',
    secondaryColor: '#38bdf8',
    graphicsPreset: 'super_optimized',
    bestTopSpeedKmh: 1_080_000_000,
    totalDistanceKm: 15,
    bestDriftScore: 300,
    gold: 10000,
    unlockedVehicles: ['motohyper', 'super_human', 'sam_set'],
    adminUnlocked: false,
    hyperdriverX14Unlocked: false,
  });
  assert.equal(nonAdminAttempt.customAvatarDataUrl, null);
  assert.equal(nonAdminAttempt.selectedVehicle, 'european_hypercar');
  assert.equal(nonAdminAttempt.selectedMap, 'cosmic_frontier');
  assert.equal(nonAdminAttempt.graphicsPreset, 'super_optimized');
  assert.equal(nonAdminAttempt.bestTopSpeedKmh, 1_080_000_000);
  assert.deepEqual(nonAdminAttempt.unlockedVehicles, ['motohyper', 'sam_set']);

  const entry = buildLeaderboardPayload('user123', {
    driverName: 'ApexPilot',
    avatarId: 'cyber_visor',
    customAvatarDataUrl: validSampleAvatar,
    vehicleId: 'sam_set',
    mapId: 'cosmic_frontier',
    topSpeedKmh: 1_080_000_000,
    bestDriftScore: 15200.2,
    totalDistanceKm: 42.199,
    playtimeSeconds: 720,
    achievementRank: 'Newbie',
    unlockedVehicles: ['european_hypercar', 'sam_set'],
    lightSpeedUnlocked: true,
    isAdminRecord: false,
  });
  assert.equal(entry.mapId, 'cosmic_frontier');
  assert.equal(entry.vehicleId, 'sam_set');
  assert.equal(entry.topSpeedKmh, 1_080_000_000);
  assert.equal(entry.bestDriftScore, 15200);
  assert.equal(entry.playtimeSeconds, 720);
  assert.equal(entry.customAvatarDataUrl, validSampleAvatar);
});
