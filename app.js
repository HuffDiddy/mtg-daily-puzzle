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
  const data = `data-name="${name}" data-img="${escapeText(c.img || '')}"`;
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

// ------------------------------------------------------------------ page (browser only)
function zone(title, cards, cls = '') {
  return `<div class="zone ${cls}"><div class="row">${cards.map(cardHtml).join('') || '<span class="empty">—</span>'}</div></div>`;
}

function pile(label, cards) {
  return `<details class="pile"><summary>${escapeText(label)} <b>${cards.length}</b></summary><div class="row">${cards.map(cardHtml).join('') || '<span class="empty">empty</span>'}</div></details>`;
}

function mana(m) {
  const cols = Object.keys(m).filter(k => m[k] > 0);
  return cols.length ? cols.map(k => `<span class="mana m${k}">${k}${m[k] > 1 ? '×' + m[k] : ''}</span>`).join('') : '<span class="mana">none</span>';
}

export function renderBoard(p) {
  const L = boardLayout(p);
  const head = (s, who) => `<div class="pinfo"><span class="life">${escapeText(s.life ?? '?')}</span><span>${who}</span>
    <span>Hand ${escapeText(s.handSize ?? '?')}</span><span>Library ${escapeText(s.library ?? '?')}</span>
    ${pile('Graveyard', s.graveyard)}${pile('Exile', s.exile)}</div>`;
  const stack = L.stack.length ? `<div class="stack"><b>Stack</b>${L.stack.map(e => `<div>${escapeText(e.card)}: ${escapeText(e.text)}</div>`).join('')}</div>` : '';
  return `<section class="board">
    <div class="side them">${head(L.them, escapeText(p.decks?.them || 'Opponent'))}${zone('', L.them.others, 'creatures')}${zone('', L.them.lands, 'lands')}</div>
    ${stack}
    <div class="side us">${zone('', L.us.others, 'creatures')}${zone('', L.us.lands, 'lands')}
      ${head(L.us, escapeText(p.decks?.us || 'You'))}<div class="manaopen">Untapped mana sources ${mana(L.us.mana)} · lands played this turn ${escapeText(L.us.landsPlayed ?? 0)}</div></div>
    <div class="hand">${(L.us.hand || []).map(cardHtml).join('')}</div>
  </section>`;
}

async function getJson(url) {
  try { const r = await fetch(url, { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch { return null; }
}

function resultsHtml(p, result) {
  const rows = resultRows(result);
  if (rows.pending) return `<p class="pending">Forge plays every option out tonight; results show here tomorrow morning.</p>`;
  const best = rows.reduce((a, b) => (b.pct > a.pct ? b : a));
  return `<table class="results"><thead><tr><th>Play</th><th>Forge wins</th><th>Votes</th></tr></thead><tbody>${rows.map(r => `
    <tr class="${r === best ? 'best' : ''}"><td><b>${escapeText(r.key)}</b> ${escapeText(r.text)}</td>
    <td><div class="bar"><span style="width:${r.pct}%"></span></div>${r.pct}% <small>(${r.lo}-${r.hi}%, ${r.n} games)</small></td>
    <td><div class="bar v"><span style="width:${r.votePct}%"></span></div>${r.votePct}% <small>(${r.votes})</small></td></tr>`).join('')}</tbody></table>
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
  doc.getElementById("title").textContent = `Turn ${p.turn}, your main phase: ${p.decks.us} vs ${p.decks.them}`;
  main.innerHTML = `${renderBoard(p)}
    <form id="vote" class="options"><h3>Your play?</h3>${p.options.map(o => `
      <label><input type="radio" name="opt" value="${escapeText(o.key)}" required> <b>${escapeText(o.key)}</b> ${escapeText(o.text)}</label>`).join('')}
      <textarea name="why" maxlength="280" placeholder="Why? (optional, 280 characters)"></textarea>
      <input name="nick" maxlength="24" placeholder="Nickname (optional)">
      <button type="submit">Lock it in</button></form><div id="after"></div>`;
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
    if (voteApi) await voteApi.send(p.id, opt, String(f.get('why') || ''), String(f.get('nick') || ''), store);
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
    const c = ev.target.closest && ev.target.closest('.card');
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
