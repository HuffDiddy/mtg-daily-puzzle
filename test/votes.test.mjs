import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { voteApi } from '../votes.js';

const gs = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../apps_script/votes.gs', import.meta.url), 'utf8'), gs);

test('clean cuts a long reason to 280 and the nickname to 24, dropping control characters', () => {
  const c = gs.clean('x'.repeat(2000) + '\u0007', 'n'.repeat(40));
  assert.equal(c.reason.length, 280);
  assert.equal(c.nick.length, 24);
  assert.ok(!/[\u0000-\u001f]/.test(gs.clean('a\u0007b\nc', '').reason.replace(/\n/g, '')));
});

test('only options A-D are allowed', () => {
  assert.equal(gs.allowed('B'), true);
  assert.equal(gs.allowed('E'), false);
  assert.equal(gs.allowed('<b>'), false);
});

test('a second vote by the same visitor replaces the first', () => {
  const rows = [];
  gs.upsert(rows, { puzzle: 'p', visitor: 'v1', option: 'A', reason: '', nick: '' });
  gs.upsert(rows, { puzzle: 'p', visitor: 'v1', option: 'B', reason: 'changed', nick: '' });
  gs.upsert(rows, { puzzle: 'p', visitor: 'v2', option: 'B', reason: '', nick: '' });
  const t = gs.tally(rows, 'p', 'v1');
  assert.equal(t.counts.A || 0, 0);
  assert.equal(t.counts.B, 2);
});

test('reasons are withheld from a visitor who has not voted', () => {
  const rows = [];
  gs.upsert(rows, { puzzle: 'p', visitor: 'v1', option: 'A', reason: 'tempo', nick: 'R' });
  assert.equal(gs.tally(rows, 'p', 'v9').reasons, undefined);
  assert.equal(gs.tally(rows, 'p', 'v1').reasons[0].reason, 'tempo');
});

test('the page shows the split and escapes reasons', () => {
  const api = voteApi({});
  const html = api.render({ options: [{ key: 'A', text: 'x' }, { key: 'B', text: 'y' }] },
                          { counts: { A: 3, B: 1 }, reasons: [{ option: 'A', nick: '<i>', reason: '<script>x</script>' }] });
  assert.ok(html.includes('75%'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('without a vote URL the page still works and says votes stay local', () => {
  const html = voteApi({}).render({ options: [{ key: 'A', text: 'x' }] }, null);
  assert.ok(/saved/i.test(html));
});

test('nicknames never leave the sheet: the split carries reasons without them', () => {
  const rows = [];
  gs.upsert(rows, { puzzle: 'p', visitor: 'v1', option: 'A', reason: 'tempo', nick: 'Ryan' });
  const t = gs.tally(rows, 'p', 'v1');
  assert.equal(JSON.stringify(t).includes('Ryan'), false);
});
