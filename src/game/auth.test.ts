import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_NUMERIC_ID,
  generateRandomNumericPlayerId,
  isValidNumericPlayerId,
  resolveAdminStateForUser,
  resolveNumericPlayerId,
  shouldResetDataOnAccountSwitch,
} from './adminSystem';
import {
  formatEmailAuthError,
  formatGoogleAuthError,
  formatPasswordUpdateError,
  isValidEmailFormat,
} from './cloudSync';

// 10 Dedicated Gmail Registration / Login Tests (v2.4.1 Beta)

test('[Gmail Test 1/10] Valid Gmail and email format validation blocks fake/malformed inputs', () => {
  assert.equal(isValidEmailFormat('player@gmail.com'), true);
  assert.equal(isValidEmailFormat('  hyper.driver+1@gmail.com  '), true);
  assert.equal(isValidEmailFormat('owner.driver@gmail.com'), true);
  assert.equal(isValidEmailFormat(''), false);
  assert.equal(isValidEmailFormat('not-an-email'), false);
  assert.equal(isValidEmailFormat('a@b'), false);
  assert.equal(isValidEmailFormat('a b@gmail.com'), false);
  assert.equal(isValidEmailFormat('user@.com'), false);
});

test('[Gmail Test 2/10] Duplicate Gmail signup error guides user to login or reset password', () => {
  const msg = formatEmailAuthError({ code: 'auth/email-already-in-use' });
  assert.match(msg, /đã được đăng ký/i);
  assert.match(msg, /Đăng nhập/i);
  assert.match(msg, /Quên mật khẩu/i);
});

test('[Gmail Test 3/10] Wrong password or missing account error returns clear Vietnamese message', () => {
  const invalidCred = formatEmailAuthError({ code: 'auth/invalid-credential' });
  const wrongPw = formatEmailAuthError({ code: 'auth/wrong-password' });
  const notFound = formatEmailAuthError({ code: 'auth/user-not-found' });
  assert.match(invalidCred, /chưa đúng/i);
  assert.match(wrongPw, /chưa đúng/i);
  assert.match(notFound, /chưa đúng/i);
});

test('[Gmail Test 4/10] Weak password and missing password validation errors work cleanly', () => {
  assert.match(formatEmailAuthError({ code: 'auth/weak-password' }), /6 ký tự/i);
  assert.match(formatEmailAuthError({ code: 'auth/missing-password' }), /mật khẩu/i);
});

test('[Gmail Test 5/10] Rate-limit and network failure errors during Gmail login/verification are clear', () => {
  assert.match(formatEmailAuthError({ code: 'auth/too-many-requests' }), /Quá nhiều lần/i);
  assert.match(formatEmailAuthError({ code: 'auth/network-request-failed' }), /kết nối mạng/i);
  assert.match(formatEmailAuthError({ code: 'auth/user-disabled' }), /tạm khóa/i);
});

test('[Gmail Test 6/10] Firebase operation-not-allowed and unknown error codes are surfaced accurately', () => {
  assert.match(formatEmailAuthError({ code: 'auth/operation-not-allowed' }), /Email\/Password/i);
  assert.match(formatEmailAuthError({ code: 'auth/invalid-email' }), /không hợp lệ/i);
  assert.match(formatEmailAuthError({ code: 'auth/custom-weird-code' }), /auth\/custom-weird-code/);
});

test('[Gmail Test 7/10] Only Firebase-verified owner admin flag unlocks admin privileges', () => {
  const base = {
    unlocked: false,
    enabled: false,
    adminEmail: null,
    powerBoosted: false,
    speedTier: 'admin' as const,
    superHumanHpStacks: 1,
  };
  const unverifiedOwner = resolveAdminStateForUser(base, false, 'owner@example.com', false);
  assert.equal(unverifiedOwner.unlocked, false);

  const verifiedOwner = resolveAdminStateForUser(base, true, 'OWNER@EXAMPLE.COM ', false);
  assert.equal(verifiedOwner.unlocked, true);
  assert.equal(verifiedOwner.adminEmail, 'owner@example.com');

  const regularVerified = resolveAdminStateForUser(base, false, 'racer@example.com', false);
  assert.equal(regularVerified.unlocked, false);
});

test('[Gmail Test 8/10] Granted revocable admin flag works without exposing owner emails in client bundle', () => {
  const base = {
    unlocked: false,
    enabled: false,
    adminEmail: null,
    powerBoosted: false,
    speedTier: 'admin' as const,
    superHumanHpStacks: 1,
  };
  const granted = resolveAdminStateForUser(base, false, 'helper@example.com', true);
  assert.equal(granted.unlocked, true);
  assert.equal(granted.adminEmail, 'granted-admin');

  const revoked = resolveAdminStateForUser(granted, false, 'helper@example.com', false);
  assert.equal(revoked.unlocked, false);
  assert.equal(revoked.adminEmail, null);
});

test('[Gmail Test 9/10] Password link/update error mapping covers all profile password flows', () => {
  assert.match(formatPasswordUpdateError({ code: 'auth/weak-password' }), /6 ký tự/i);
  assert.match(formatPasswordUpdateError({ code: 'auth/wrong-password' }), /chưa chính xác/i);
  assert.match(formatPasswordUpdateError({ code: 'auth/requires-recent-login' }), /đăng xuất/i);
  assert.match(formatPasswordUpdateError({ code: 'auth/provider-already-linked' }), /liên kết/i);
  assert.match(formatPasswordUpdateError({ code: 'auth/operation-not-allowed' }), /Email\/Password/i);
});

test('[Gmail Test 10/10] 10-digit numeric IDs (Admin=1234567890, unique players) and Admin->Regular switch reset work', () => {
  assert.equal(ADMIN_NUMERIC_ID, '1234567890');
  assert.equal(isValidNumericPlayerId(ADMIN_NUMERIC_ID), true);
  assert.equal(resolveNumericPlayerId(true, null), '1234567890');
  assert.equal(resolveNumericPlayerId(true, '5555555555'), '1234567890');

  const seen = new Set<string>([ADMIN_NUMERIC_ID]);
  for (let i = 0; i < 200; i++) {
    const id = generateRandomNumericPlayerId(seen);
    assert.equal(isValidNumericPlayerId(id), true);
    assert.notEqual(id, ADMIN_NUMERIC_ID);
    assert.equal(seen.has(id), false);
    seen.add(id);
  }
  // Regular user trying to keep admin ID gets regenerated random 10-digit ID
  const nonAdminId = resolveNumericPlayerId(false, ADMIN_NUMERIC_ID);
  assert.equal(isValidNumericPlayerId(nonAdminId), true);
  assert.notEqual(nonAdminId, ADMIN_NUMERIC_ID);

  // Account switching policy
  assert.equal(shouldResetDataOnAccountSwitch(true, false), true);
  assert.equal(shouldResetDataOnAccountSwitch(true, true), false);
  assert.equal(shouldResetDataOnAccountSwitch(false, false), false);
  assert.equal(shouldResetDataOnAccountSwitch(false, true), false);
});

// Legacy Google error helper regression test
test('formatGoogleAuthError explains APK WebView invalid action error clearly', () => {
  const fromInvalidAction = formatGoogleAuthError(new Error('The requested action is invalid.'));
  assert.match(fromInvalidAction, /APK WebView/i);
  assert.match(fromInvalidAction, /Email & Mật khẩu/i);
  assert.equal(formatGoogleAuthError({ code: 'auth/popup-closed-by-user' }), 'popup-closed-by-user');
});
