const test = require('node:test');
const assert = require('node:assert/strict');
const { readIdentity, validateSavedSession } = require('../src/auth');

function session(email, account) {
  const payload = Buffer.from(JSON.stringify({ sub: 'user-1', email })).toString('base64url');
  return JSON.stringify({ tokens: { id_token: `header.${payload}.signature`, refresh_token: 'secret', account_id: account } });
}

test('identifies accounts and distinguishes workspaces', () => {
  const a = readIdentity(session('user@example.com', 'workspace-a'));
  const b = readIdentity(session('user@example.com', 'workspace-b'));
  assert.equal(a.label, 'user@example.com');
  assert.notEqual(a.id, b.id);
  assert.equal(a.id, readIdentity(session('user@example.com', 'workspace-a')).id);
});

test('rejects unsupported and malformed sessions', () => {
  assert.throws(() => readIdentity('{}'));
  assert.throws(() => readIdentity('{'));
});

test('refuses to restore a session belonging to another selected account', () => {
  const a = session('user@example.com', 'workspace-a');
  const b = session('user@example.com', 'workspace-b');
  assert.doesNotThrow(() => validateSavedSession(a, readIdentity(a).id));
  assert.throws(() => validateSavedSession(a, readIdentity(b).id), /does not match/);
});
