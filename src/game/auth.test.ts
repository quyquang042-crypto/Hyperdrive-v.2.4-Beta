import assert from 'node:assert/strict';
import test from 'node:test';
import { isAuthorizedAdminEmail } from './adminSystem';
import {
  formatEmailAuthError,
  formatGoogleAuthError,
  formatPasswordUpdateError,
  isValidEmailFormat,
} from './cloudSync';

test('authorized admin emails include nguyenquangquy043@gmail.com', () => {
  assert.equal(isAuthorizedAdminEmail('quyquang042@gmail.com'), true);
  assert.equal(isAuthorizedAdminEmail('quyquang012@gmail.com'), true);
  assert.equal(isAuthorizedAdminEmail('nguyenquangquy043@gmail.com'), true);
  assert.equal(isAuthorizedAdminEmail('NGUYENQUANGQUY043@GMAIL.COM '), true);
  assert.equal(isAuthorizedAdminEmail('random@gmail.com'), false);
});

test('formatGoogleAuthError explains APK WebView invalid action error clearly', () => {
  const fromInvalidAction = formatGoogleAuthError(new Error('The requested action is invalid.'));
  assert.match(fromInvalidAction, /APK WebView/i);
  assert.match(fromInvalidAction, /Email & Mật khẩu/i);

  const fromBlocked = formatGoogleAuthError({ code: 'auth/apk-webview-google-blocked', message: '' });
  assert.match(fromBlocked, /The requested action is invalid/i);
  assert.match(fromBlocked, /Email & Mật khẩu/i);

  const fromCancelled = formatGoogleAuthError({ code: 'auth/popup-closed-by-user' });
  assert.equal(fromCancelled, 'popup-closed-by-user');

  const fromDisabled = formatGoogleAuthError({ code: 'auth/operation-not-allowed' });
  assert.match(fromDisabled, /Firebase Console/i);
});

test('formatEmailAuthError maps common Firebase Auth codes and preserves unknown code', () => {
  assert.match(formatEmailAuthError({ code: 'auth/invalid-email' }), /không hợp lệ/i);
  assert.match(formatEmailAuthError({ code: 'auth/missing-password' }), /mật khẩu/i);
  assert.match(formatEmailAuthError({ code: 'auth/invalid-credential' }), /chưa đúng/i);
  assert.match(formatEmailAuthError({ code: 'auth/email-already-in-use' }), /đã được đăng ký/i);
  assert.match(formatEmailAuthError({ code: 'auth/weak-password' }), /6 ký tự/i);
  assert.match(formatEmailAuthError({ code: 'auth/operation-not-allowed' }), /Email\/Password/i);
  assert.match(formatEmailAuthError({ code: 'auth/network-request-failed' }), /kết nối mạng/i);
  assert.match(formatEmailAuthError({ code: 'auth/custom-weird-code' }), /auth\/custom-weird-code/);
});

test('formatPasswordUpdateError maps password link and update errors clearly', () => {
  assert.match(formatPasswordUpdateError({ code: 'auth/weak-password' }), /6 ký tự/i);
  assert.match(formatPasswordUpdateError({ code: 'auth/wrong-password' }), /chưa chính xác/i);
  assert.match(formatPasswordUpdateError({ code: 'auth/requires-recent-login' }), /đăng xuất/i);
  assert.match(formatPasswordUpdateError({ code: 'auth/provider-already-linked' }), /liên kết/i);
  assert.match(formatPasswordUpdateError({ code: 'auth/operation-not-allowed' }), /Email\/Password/i);
});

test('isValidEmailFormat validates typical email inputs cleanly', () => {
  assert.equal(isValidEmailFormat('player@gmail.com'), true);
  assert.equal(isValidEmailFormat('  hyper.driver+1@domain.vn  '), true);
  assert.equal(isValidEmailFormat(''), false);
  assert.equal(isValidEmailFormat('not-an-email'), false);
  assert.equal(isValidEmailFormat('a@b'), false);
  assert.equal(isValidEmailFormat('a b@gmail.com'), false);
});
