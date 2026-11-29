const crypto = require('crypto');

function readIdentity(raw) {
  const auth = JSON.parse(raw);
  const tokens = auth.tokens;
  if (!tokens || typeof tokens.id_token !== 'string' || typeof tokens.refresh_token !== 'string') {
    throw new Error('This Codex session does not contain a compatible ChatGPT account.');
  }
  const parts = tokens.id_token.split('.');
  if (parts.length < 2) throw new Error('Could not read the Codex session identity.');
  const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  const email = typeof claims.email === 'string' ? claims.email : '';
  const accountId = tokens.account_id || claims['https://api.openai.com/auth']?.chatgpt_account_id || '';
  const subject = claims.sub || '';
  if (!accountId && !subject) throw new Error('Could not identify this Codex account.');
  const id = crypto.createHash('sha256').update(`${subject}\0${accountId}`).digest('hex');
  return { id, label: email || 'Codex account', accountId };
}

function validateSavedSession(raw, selectedId) {
  if (readIdentity(raw).id !== selectedId) throw new Error('The saved session does not match the selected account.');
}

module.exports = { readIdentity, validateSavedSession };
