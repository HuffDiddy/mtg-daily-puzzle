// Daily MTG decision puzzle. Pure functions are exported for the tests; the page code runs only in a browser.
// Card images: Scryfall, loaded by the visitor's browser (never stored here).

export function escapeText(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function counters(c) {
  const ct = c.counters || {};
  return Object.keys(ct).map(k => `<span class="ctr">${escapeText(k === 'P1P1' ? '+1/+1' : k.toLowerCase())} ×${escapeText(ct[k])}</span>`).join('');
}

function pt(c) {
  if (c.power == null || c.toughness == null) return c.loyalty != null ? `<span class="pt">${escapeText(c.loyalty)}</span>` : '';
  return `<span class="pt">${escapeText(c.power)}/${escapeText(c.toughness)}</span>`;
}

export function cardHtml(c) {
  const cls = ['card', c.img ? 'img' : 'text', c.tapped ? 'tapped' : '', c.sick ? 'sick' : '', c.token ? 'token' : ''].filter(Boolean).join(' ');
  const name = escapeText(c.name);
  const data = `data-name="${name}" data-img="${escapeText(c.img || '')}" title="${name}${c.tapped ? ' (tapped)' : ''}"`;
  if (c.img) {
    return `<div class="${cls}" ${data} tabindex="0"><img src="${escapeText(c.img)}" alt="${name}" loading="lazy">${counters(c)}${c.img && (c.power != null) ? pt(c) : ''}</div>`;
  }
  return `<div class="${cls}" ${data} tabindex="0"><b>${name}</b><i>${escapeText(c.cost || '')}</i><small>${escapeText(c.token ? 'Token' : (c.type || ''))}</small>${counters(c)}${pt(c)}</div>`;
}

const isLand = c => /\bLand\b/.test(c.type || '');

export function boardLayout(p) {
  const players = (p.board && p.board.players) || {};
  const hero = p.hero || (p.board && p.board.active) || 'A';
  const villain = Object.keys(players).find(k => k !== hero);
  const side = (q, mine) => {
    q = q || {};
    const bf = q.battlefield || [];
    const out = {
      life: q.life, handSize: q.hand_size ?? (q.hand || []).length, library: q.library,
      lands: bf.filter(isLand), others: bf.filter(c => !isLand(c)),
      graveyard: q.graveyard || [], exile: q.exile || [], mana: q.mana_open || {}, landsPlayed: q.lands_played,
    };
    if (mine) out.hand = q.hand || [];
    return out;
  };
  return { us: side(players[hero], true), them: side(players[villain], false), stack: (p.board && p.board.stack) || [] };
}

const key = id => `mtg-puzzle-vote-${id}`;

export function canSeeAnswers(puzzleId, storage) {
  try { return !!storage.getItem(key(puzzleId)); } catch { return false; }
}

export function markVoted(puzzleId, option, storage) {
  try { storage.setItem(key(puzzleId), option); } catch { /* private mode: answers show for this visit only */ }
}

export function resultRows(result) {
  const opts = result && Array.isArray(result.options) ? result.options : [];
  if (!opts.length || !opts.some(o => o.n > 0)) return { pending: true };
  const votes = opts.reduce((s, o) => s + (o.votes || 0), 0);
  return opts.map(o => ({
    key: o.key, text: o.text, pct: o.n ? Math.round(100 * o.win / o.n) : 0,
    lo: Math.round(100 * (o.lo || 0)), hi: Math.round(100 * (o.hi || 0)), n: o.n || 0,
    votePct: votes ? Math.round(100 * (o.votes || 0) / votes) : 0, votes: o.votes || 0,
  }));
}

// ------------------------------------------------------------------ turn context (2026-12-05, owner: be explicit)
const PHASES = ['Upkeep', 'Draw', 'Main 1', 'Combat', 'Main 2', 'End'];
const FORGE_PHASE = { UNTAP: 'Upkeep', UPKEEP: 'Upkeep', DRAW: 'Draw', MAIN1: 'Main 1', MAIN2: 'Main 2', END_OF_TURN: 'End', CLEANUP: 'End' };

export function contextOf(p) {
  if (p.context) return p.context;
  const b = p.board || {};
  const t = b.turn ?? p.turn ?? 0;
  const raw = b.phase || p.phase || 'MAIN1';
  const phase = FORGE_PHASE[raw] || (String(raw).startsWith('COMBAT') ? 'Combat' : 'Main 1');
  const me = (b.players || {})[p.hero || b.active || 'A'] || {};
  const i = PHASES.indexOf(phase);
  return {
    game_turn: t, your_turn: Math.floor((t + 1) / 2), on_play: t % 2 === 1, phase,
    land_played: !!me.lands_played, combat: i > 3 ? 'done' : (i === 3 ? 'now' : 'not yet'),
    stack: (b.stack || []).map(e => e.card),
  };
}

export function titleText(p) {
  const c = contextOf(p);
  return `Your turn ${c.your_turn} (game turn ${c.game_turn}), ${c.phase}: ${p.decks?.us ?? 'You'} vs ${p.decks?.them ?? 'Opponent'}`;
}

export function phaseBar(c) {
  const at = PHASES.indexOf(c.phase);
  return `<ol class="phases" aria-label="Turn phases">${PHASES.map((ph, i) =>
    `<li class="ph${i === at ? ' on' : (i < at ? ' past' : '')}"${i === at ? ' aria-current="step"' : ''}>${ph}</li>`).join('')}</ol>`;
}

export function momentText(c) {
  const where = {
    'Upkeep': 'Your upkeep', 'Draw': 'Your draw step', 'Combat': 'Your combat', 'End': 'Your end step',
    'Main 2': 'Your second main phase, after combat',
    'Main 1': c.land_played ? 'Your first main phase, land already played' : 'Beginning of your first main phase',
  }[c.phase] || c.phase;
  const parts = [where, c.on_play ? 'you are on the play' : 'you are on the draw'];
  if (c.stack && c.stack.length) parts.push(`on the stack: ${c.stack.join(', ')}`);
  return escapeText(parts.join(' · '));
}

export function optionHtml(o) {
  const body = Array.isArray(o.phases) && o.phases.length
    ? `<ol class="plan">${o.phases.map(x => `<li><span class="phn">${escapeText(x.phase)}</span> ${escapeText(x.do)}</li>`).join('')}</ol>`
    : ` ${escapeText(o.text)}`;
  return `<label><input type="radio" name="opt" value="${escapeText(o.key)}" required> <b>${escapeText(o.key)}</b>${body}</label>`;
}

// Write-in (owner, 2026-12-05): a line of your own, one field per phase. Votes take A-D, so it gets the next letter
// and travels in the reason field; Forge can't test it automatically.
const WRITE_PHASES = [['Main 1', 'e.g. play Island, cast nothing'], ['Combat', 'e.g. no attack, keep Siren back to block'],
  ['Main 2', 'e.g. pass with Spell Snare up'], ['Their turn', 'e.g. Snare their 2-drop']];

export function writeInKey(p) { return 'ABCD'[(p.options || []).length] || 'D'; }

export function writeInHtml(p) {
  const k = escapeText(writeInKey(p));
  return `<label class="writein"><input type="radio" name="opt" value="${k}" required> <b>${k}</b> Other: your own line
    <ol class="plan">${WRITE_PHASES.map(([ph, eg]) => `<li><span class="phn">${ph}</span> <input name="w_${ph.replace(/ /g, '_')}" maxlength="60" placeholder="${escapeText(eg)}"></li>`).join('')}</ol></label>`;
}

export function writeInReason(fields, why) {
  const plan = WRITE_PHASES.map(([ph]) => [ph, String((fields || {})[ph] || '').trim()]).filter(x => x[1]).map(([ph, v]) => `${ph}: ${v}`).join(' · ');
  if (!plan) return '';
  const w = String(why || '').trim();
  return (plan + (w ? ` — why: ${w}` : '')).slice(0, 280);
}

export function otherNote(result) {
  const n = (result && result.other_votes) || 0;
  if (!n) return '';
  return `${n} ${n === 1 ? 'person' : 'people'} chose Other. Their lines are reviewed and the playable ones are tested in a second pass.`;
}

export function manaLine(m) {
  m = m || {};
  const n = m.sources ?? Object.keys(m).filter(k => /^[WUBRGC]$/.test(k)).reduce((s, k) => Math.max(s, m[k] || 0), 0);
  if (!n) return 'Untapped: no mana';
  const what = m.lands === n ? `${n} land${n > 1 ? 's' : ''}` : `${n} mana source${n > 1 ? 's' : ''}`;
  const cols = ['W', 'U', 'B', 'R', 'G', 'C'].filter(k => m[k] > 0);
  if (cols.every(k => m[k] === n)) return `Untapped: ${what} (each makes ${cols.join(' or ')})`;
  return `Untapped: ${what} (${cols.map(k => `${k} from ${m[k]}`).join(', ')})`;
}

// ------------------------------------------------------------------ primer (owner, 2026-12-05): what you'd know before the spot
export function scenarioText(sc) {
  if (!sc || !sc.game) return '';
  const g = sc.game === 1 ? 'Game 1'
    : sc.game === 2 ? `Game 2, you ${sc.match === '1-0' ? 'won' : 'lost'} game 1`
    : `Game 3, the match is ${sc.match}`;
  const r = sc.round === 1 ? 'Round 1 of the event, no matches played yet' : `Round ${sc.round}, you are ${sc.record}`;
  return `${g} · ${r}`;
}

export function primerHtml(p) {
  const pr = p.primer;
  if (!pr) return '';
  const groups = (pr.deck || []).map(g => `<div class="dgroup"><h4>${escapeText(g.group)} <small>${g.cards.reduce((a, c) => a + c.n, 0)}</small></h4>
    <ul>${g.cards.map(c => `<li><b>${escapeText(c.n)}</b> <span class="dcard" data-img="${escapeText(c.img || '')}" data-name="${escapeText(c.name)}">${escapeText(c.name)}</span></li>`).join('')}</ul></div>`).join('');
  const side = (pr.sideboard || []).length ? `<details class="side15"><summary>Sideboard</summary><ul>${pr.sideboard.map(c => `<li><b>${escapeText(c.n)}</b> ${escapeText(c.name)}</li>`).join('')}</ul></details>` : '';
  const sc = scenarioText(pr.scenario);
  return `<section class="primer">
    <h3>Before you look: you're on ${escapeText(p.decks?.us ?? 'your deck')}, facing ${escapeText(p.decks?.them ?? 'the opponent')}</h3>
    ${sc ? `<p class="scenario">${escapeText(sc)}</p>` : ''}
    ${pr.plan ? `<p class="dplan"><b>The plan:</b> ${escapeText(pr.plan)}</p>` : ''}
    <div class="decklist">${groups}</div>${side}
    <button type="button" id="start">Show me the board</button></section>`;
}

// ------------------------------------------------------------------ page (browser only)
function zone(title, cards, cls = '') {
  return `<div class="zone ${cls}"><div class="row">${cards.map(cardHtml).join('') || '<span class="empty">—</span>'}</div></div>`;
}

function pile(label, cards) {
  return `<details class="pile"><summary>${escapeText(label)} <b>${cards.length}</b></summary><div class="row">${cards.map(cardHtml).join('') || '<span class="empty">empty</span>'}</div></details>`;
}

export function renderBoard(p) {
  const L = boardLayout(p);
  const head = (s, who) => `<div class="pinfo"><span class="life">${escapeText(s.life ?? '?')}</span><span>${who}</span>
    <span>Hand ${escapeText(s.handSize ?? '?')}</span><span>Library ${escapeText(s.library ?? '?')}</span>
    ${pile('Graveyard', s.graveyard)}${pile('Exile', s.exile)}</div>`;
  const stack = L.stack.length ? `<div class="stack"><b>Stack</b>${L.stack.map(e => `<div>${escapeText(e.card)}: ${escapeText(e.text)}</div>`).join('')}</div>` : '';
  const c = contextOf(p);
  return `${phaseBar(c)}<p class="moment">${momentText(c)}</p><section class="board">
    <div class="side them">${head(L.them, escapeText(p.decks?.them || 'Opponent'))}${zone('', L.them.others, 'creatures')}${zone('', L.them.lands, 'lands')}</div>
    ${stack}
    <div class="side us">${zone('', L.us.others, 'creatures')}${zone('', L.us.lands, 'lands')}
      ${head(L.us, escapeText(p.decks?.us || 'You'))}<div class="manaopen">${escapeText(manaLine(L.us.mana))}</div></div>
    <div class="hand">${(L.us.hand || []).map(cardHtml).join('')}</div>
  </section>`;
}

async function getJson(url) {
  try { const r = await fetch(url, { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch { return null; }
}

function resultsHtml(p, result) {
  const rows = resultRows(result);
  if (rows.pending) return `<p class="pending">Every option gets simulated tonight; results show here tomorrow morning.</p>`;
  const best = rows.reduce((a, b) => (b.pct > a.pct ? b : a));
  return `<table class="results"><thead><tr><th>Play</th><th>Wins in simulation</th><th>Votes</th></tr></thead><tbody>${rows.map(r => `
    <tr class="${r === best ? 'best' : ''}"><td><b>${escapeText(r.key)}</b> ${escapeText(r.text)}</td>
    <td><div class="bar"><span style="width:${r.pct}%"></span></div>${r.pct}% <small>(${r.lo}-${r.hi}%, ${r.n} games)</small></td>
    <td><div class="bar v"><span style="width:${r.votePct}%"></span></div>${r.votePct}% <small>(${r.votes})</small></td></tr>`).join('')}</tbody></table>
    ${otherNote(result) ? `<p class="note">${escapeText(otherNote(result))}</p>` : ''}
    ${result.close ? '<p class="note">Close call: the ranges overlap, so either play is defensible.</p>' : ''}
    ${(result.reasons || []).length ? `<h4>What people said</h4><ul class="reasons">${result.reasons.map(x => `<li><b>${escapeText(x.option)}</b> ${escapeText(x.reason)}</li>`).join('')}</ul>` : ''}`;
}

export async function boot(doc, win, voteApi) {
  const index = (await getJson('puzzles/index.json')) || [];
  const wanted = (win.location.hash || '').slice(1);
  const todayId = /^[\w-]{1,40}$/.test(wanted) ? wanted : (index[0] && index[0].id);   // #<id> opens any puzzle, e.g. #sample
  const main = doc.getElementById('puzzle');
  if (!todayId) { main.innerHTML = '<p class="pending">The first puzzle is on its way.</p>'; doc.getElementById('title').textContent = 'Daily MTG Decision'; return; }
  const p = await getJson(`puzzles/${todayId}.json`);
  if (!p) { main.innerHTML = '<p class="pending">That puzzle isn\'t up yet. Try again in a few minutes.</p>'; doc.getElementById('title').textContent = 'Daily MTG Decision'; return; }
  const yIdx = index.findIndex(x => x.id === todayId) + 1;
  const prevId = index[yIdx] && index[yIdx].id;
  doc.getElementById("title").textContent = titleText(p);
  main.innerHTML = `${primerHtml(p)}<div id="spot">${renderBoard(p)}
    <form id="vote" class="options"><h3>Your play this turn?</h3>${p.options.map(optionHtml).join('')}${writeInHtml(p)}
      <textarea name="why" maxlength="280" placeholder="Why? (optional, 280 characters)"></textarea>
      <input name="nick" maxlength="24" placeholder="Nickname (optional)">
      <button type="submit">Lock it in</button></form><div id="after"></div></div>`;
  const spot = doc.getElementById('spot'), start = doc.getElementById('start');
  if (start) {
    spot.hidden = !canSeeAnswers(p.id, win.localStorage);
    start.textContent = spot.hidden ? 'Show me the board' : 'Board below';
    start.addEventListener('click', () => { spot.hidden = false; spot.scrollIntoView({ behavior: 'smooth' }); });
  }
  const own = doc.querySelector('.writein input[type=radio]');
  doc.querySelectorAll('.writein input[name^="w_"]').forEach(i => i.addEventListener('focus', () => { own.checked = true; }));
  const store = win.localStorage;
  const showAfter = async () => {
    const after = doc.getElementById('after');
    if (!canSeeAnswers(p.id, store)) { after.innerHTML = ''; return; }
    doc.getElementById('vote').classList.add('done');
    const split = voteApi ? await voteApi.split(p.id, store) : null;
    after.innerHTML = voteApi ? voteApi.render(p, split, store) : '<p>Vote saved.</p>';
  };
  doc.getElementById('vote').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const opt = f.get('opt');
    let why = String(f.get('why') || '');
    if (opt === writeInKey(p)) {
      const fields = Object.fromEntries(WRITE_PHASES.map(([ph]) => [ph, String(f.get('w_' + ph.replace(/ /g, '_')) || '')]));
      why = writeInReason(fields, why);
      if (!why) { alert('Fill in at least one phase for your own line.'); return; }
    }
    if (voteApi) await voteApi.send(p.id, opt, why, String(f.get('nick') || ''), store);
    markVoted(p.id, opt, store);
    showAfter();
  });
  showAfter();
  const y = doc.getElementById('yesterday');
  if (prevId) {
    const [yp, yr] = await Promise.all([getJson(`puzzles/${prevId}.json`), getJson(`results/${prevId}.json`)]);
    y.innerHTML = yp ? `<h2>Yesterday's puzzle</h2><p>Turn ${escapeText(yp.turn)}: ${escapeText(yp.decks.us)} vs ${escapeText(yp.decks.them)} · <a href="#${escapeText(prevId)}">see the board</a></p>${resultsHtml(yp, yr)}` : '';
  }
  doc.addEventListener('click', ev => {
    const c = ev.target.closest && ev.target.closest('.card, .dcard');
    const z = doc.getElementById('zoom');
    if (c && c.dataset.img) {
      const im = doc.createElement('img');
      im.src = c.dataset.img; im.alt = c.dataset.name;
      z.replaceChildren(im); z.hidden = false;
    }
    else if (ev.target.closest && ev.target.closest('#zoom')) z.hidden = true;
  });
  win.addEventListener('hashchange', () => win.location.reload());
}
