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
import { contextOf, phaseBar, statusChips, titleText, optionHtml, manaLine } from '../app.js';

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

test('status chips say land, combat and stack in words', () => {
  const h = statusChips(contextOf(P));
  assert.ok(h.includes('On the draw'));
  assert.ok(h.includes('Land drop: not played yet'));
  assert.ok(h.includes('Combat: not yet'));
  assert.ok(h.includes('Stack: empty'));
  const h2 = statusChips({ ...contextOf(P), land_played: true, combat: 'done', stack: ['Shock<b>'] });
  assert.ok(h2.includes('Land drop: played') && h2.includes('Combat: done') && h2.includes('Shock&lt;b&gt;'));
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

test('land cards carry their name so a land row is readable', () => {
  const h = cardHtml({ name: 'Watery Grave', type: 'Land — Island Swamp', img: 'https://cards.scryfall.io/x.jpg', tapped: true });
  assert.ok(h.includes('class="cap"') && h.includes('Watery Grave') && h.includes('tapped'));
});
