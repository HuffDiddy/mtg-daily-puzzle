import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardHtml, boardLayout, canSeeAnswers, resultRows, escapeText, markVoted } from '../app.js';

const memory = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };

test('cardHtml escapes a hostile name', () => {
  const h = cardHtml({ name: '<script>alert(1)</script>', img: null });
  assert.ok(!h.includes('<script>'));
  assert.ok(h.includes('&lt;script&gt;'));
});

test('a token without an image is a text frame with power/toughness', () => {
  const h = cardHtml({ name: 'Worm', token: true, img: null, power: 2, toughness: 2 });
  assert.ok(h.includes('class="card text'));
  assert.ok(h.includes('2/2'));
  assert.ok(h.includes('Token'));
});

test('tapped cards get the tapped class; images use the Scryfall URL', () => {
  const h = cardHtml({ name: 'Island', img: 'https://cards.scryfall.io/normal/front/x.jpg', tapped: true });
  assert.ok(h.includes('tapped'));
  assert.ok(h.includes('src="https://cards.scryfall.io/normal/front/x.jpg"'));
});

test('answers stay hidden until this browser has voted', () => {
  const s = memory();
  assert.equal(canSeeAnswers('2026-12-05', s), false);
  markVoted('2026-12-05', 'B', s);
  assert.equal(canSeeAnswers('2026-12-05', s), true);
  assert.equal(canSeeAnswers('2026-12-06', s), false);
});

test('results are pending when the file is missing or has no playouts', () => {
  assert.deepEqual(resultRows(null), { pending: true });
  assert.deepEqual(resultRows({ options: [{ key: 'A', n: 0 }] }), { pending: true });
  const rows = resultRows({ options: [{ key: 'A', text: 'x', win: 30, n: 50, lo: 0.47, hi: 0.73, votes: 3 }, { key: 'B', text: 'y', win: 20, n: 50, lo: 0.27, hi: 0.53, votes: 1 }] });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].pct, 60);
  assert.equal(rows[0].votePct, 75);
});

test('the layout never carries an opponent hand list', () => {
  const p = { hero: 'A', board: { players: { A: { hand: [{ name: 'Opt' }], battlefield: [], graveyard: [], exile: [] },
                                             B: { hand: [{ name: 'Shock' }], hand_size: 1, battlefield: [], graveyard: [], exile: [] } } } };
  const L = boardLayout(p);
  assert.equal(L.them.hand, undefined);
  assert.equal(L.them.handSize, 1);
  assert.equal(L.us.hand.length, 1);
});

test('escapeText covers quotes and ampersands', () => {
  assert.equal(escapeText(`a&b"c'<`), 'a&amp;b&quot;c&#39;&lt;');
});

// ------------------------------------------------------------------ 2026-12-05 clarity (owner's circled screenshot)
import { contextOf, phaseBar, momentText, titleText, optionHtml, manaLine, writeInHtml, writeInKey, writeInReason } from '../app.js';

const P = {
  turn: 8, phase: 'MAIN1', decks: { us: 'Dimir', them: 'Boros' }, hero: 'A',
  board: { turn: 8, phase: 'MAIN1', active: 'A', stack: [], players: { A: { lands_played: 0 } } },
};

test('the turn reads as your own turn, with the game turn and play/draw', () => {
  const c = contextOf(P);
  assert.deepEqual([c.your_turn, c.game_turn, c.on_play], [4, 8, false]);
  assert.equal(titleText(P), 'Your turn 4 (game turn 8), Main 1: Dimir vs Boros');
});

test('a context the builder wrote wins over the fallback', () => {
  assert.equal(contextOf({ ...P, context: { your_turn: 9, game_turn: 17, on_play: true, phase: 'Main 2', land_played: true, combat: 'done', stack: [] } }).your_turn, 9);
});

test('the phase bar lights the current phase and dims the ones passed', () => {
  const h = phaseBar(contextOf(P));
  for (const ph of ['Upkeep', 'Draw', 'Main 1', 'Combat', 'Main 2', 'End']) assert.ok(h.includes(ph));
  assert.match(h, /class="ph on"[^>]*>Main 1/);
  assert.match(h, /class="ph past"[^>]*>Draw/);
  assert.match(h, /class="ph"[^>]*>Combat/);
});

test('the moment is one plain sentence (owner: "beginning of first main phase")', () => {
  assert.equal(momentText(contextOf(P)), 'Beginning of your first main phase · you are on the draw');
  assert.equal(momentText({ ...contextOf(P), land_played: true }), 'Your first main phase, land already played · you are on the draw');
  assert.equal(momentText({ ...contextOf(P), phase: 'Main 2', combat: 'done', on_play: true }), 'Your second main phase, after combat · you are on the play');
  assert.equal(momentText({ ...contextOf(P), stack: ['Shock<b>'] }), 'Beginning of your first main phase · you are on the draw · on the stack: Shock&lt;b&gt;');
});

test('an option with phases lists each phase in order, escaped', () => {
  const h = optionHtml({ key: 'A', text: 'x', phases: [{ phase: 'Main 1', do: 'play Watery Grave' }, { phase: 'Combat', do: 'attack with <Siren>' }] });
  assert.ok(h.indexOf('Main 1') < h.indexOf('Combat'));
  assert.ok(h.includes('&lt;Siren&gt;'));
  assert.ok(optionHtml({ key: 'B', text: 'plain text' }).includes('plain text'));
});

test('the mana line counts untapped lands once each', () => {
  assert.equal(manaLine({ U: 3, B: 3, sources: 3, lands: 3 }), 'Untapped: 3 lands (each makes U or B)');
  assert.equal(manaLine({ U: 3, B: 1, sources: 3, lands: 3 }), 'Untapped: 3 lands (U from 3, B from 1)');
  assert.equal(manaLine({ U: 0, sources: 0, lands: 0 }), 'Untapped: no mana');
});

test('lands carry no caption; a tapped land is turned sideways', () => {
  const h = cardHtml({ name: 'Watery Grave', type: 'Land — Island Swamp', img: 'https://cards.scryfall.io/x.jpg', tapped: true });
  assert.ok(!h.includes('class="cap"'));
  assert.ok(h.includes('tapped') && h.includes('title="Watery Grave (tapped)"'));
});

test('the write-in takes the next letter and has a field per phase', () => {
  const p = { options: [{ key: 'A' }, { key: 'B' }] };
  assert.equal(writeInKey(p), 'C');
  const h = writeInHtml(p);
  for (const ph of ['Main 1', 'Combat', 'Main 2', 'Their turn']) assert.ok(h.includes(ph));
  assert.ok(h.includes('value="C"'));
});

test('a write-in is sent as one reason: the phases, then why, at most 280 characters', () => {
  assert.equal(writeInReason({ 'Main 1': 'play Island', Combat: 'no attack, Siren blocks', 'Main 2': '', 'Their turn': '' }, 'they have a 2-drop payoff'),
    'Main 1: play Island · Combat: no attack, Siren blocks — why: they have a 2-drop payoff');
  assert.equal(writeInReason({ 'Main 1': 'x'.repeat(400) }, '').length, 280);
  assert.equal(writeInReason({}, ''), '');
});

test('Other is labelled as such and its votes are noted under the results', async () => {
  const { writeInHtml: w, otherNote } = await import('../app.js');
  assert.ok(w({ options: [{ key: 'A' }, { key: 'B' }] }).includes('Other: your own line'));
  assert.equal(otherNote({ other_votes: 3 }), '3 people chose Other. Their lines are reviewed and the playable ones are tested in a second pass.');
  assert.equal(otherNote({ other_votes: 0 }), '');
});

test('the primer says where we are in the match', async () => {
  const { scenarioText } = await import('../app.js');
  assert.equal(scenarioText({ game: 1, match: '0-0', round: 1, record: '0-0' }), 'Game 1 · Round 1 of the event, no matches played yet');
  assert.equal(scenarioText({ game: 2, match: '0-1', round: 3, record: '1-1' }), 'Game 2, you lost game 1 · Round 3, you are 1-1');
  assert.equal(scenarioText({ game: 2, match: '1-0', round: 2, record: '1-0' }), 'Game 2, you won game 1 · Round 2, you are 1-0');
  assert.equal(scenarioText({ game: 3, match: '1-1', round: 4, record: '2-1' }), 'Game 3, the match is 1-1 · Round 4, you are 2-1');
  assert.equal(scenarioText({}), '');
});

test('the primer lists the deck by group with counts, escaped, and the plan', async () => {
  const { primerHtml } = await import('../app.js');
  const h = primerHtml({ decks: { us: 'Dimir', them: 'Boros' }, primer: { count: 6, plan: 'Fliers <and> counters.',
    scenario: { game: 1, match: '0-0', round: 1, record: '0-0' },
    deck: [{ group: 'Creatures', cards: [{ n: 4, name: 'Spyglass Siren', img: null }] }, { group: 'Lands', cards: [{ n: 2, name: 'Island' }] }],
    sideboard: [{ n: 3, name: 'Duress' }] } });
  assert.ok(h.includes('Creatures') && h.includes('4') && h.includes('Spyglass Siren') && h.includes('Lands'));
  assert.ok(h.includes('Fliers &lt;and&gt; counters.'));
  assert.ok(h.includes('Game 1') && h.includes('Boros') && h.includes('Duress'));
  assert.ok(h.includes('id="start"'));
  assert.equal(primerHtml({ decks: {} }), '');
});
