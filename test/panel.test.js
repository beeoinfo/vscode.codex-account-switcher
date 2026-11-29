const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('panel script parses', () => {
  const html = fs.readFileSync('src/panel.html', 'utf8');
  const script = html.match(/<script nonce="codex-panel">([\s\S]*?)<\/script>/);
  assert.ok(script);
  assert.doesNotThrow(() => new Function(script[1]));
});
