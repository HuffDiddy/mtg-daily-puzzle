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
