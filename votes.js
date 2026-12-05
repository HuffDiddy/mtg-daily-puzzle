// Vote client: posts to the owner's Apps Script web app (config.js VOTE_URL) and reads the split back.
import { escapeText } from './app.js';

function visitorId(store) {
  try {
    let v = store.getItem('mtg-puzzle-visitor');
    if (!v) { v = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); store.setItem('mtg-puzzle-visitor', v); }
    return v;
  } catch { return 'anon-' + Date.now(); }
}

export function voteApi(config) {
  const url = config.VOTE_URL || '';
  return {
    async send(puzzle, option, reason, nick, store) {
      if (!url) return { ok: false, local: true };
      try {
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ puzzle, option, reason, nick, visitor: visitorId(store) }) });
        return await r.json();
      } catch { return { ok: false }; }
    },
    async split(puzzle, store) {
      if (!url) return null;
      try {
        const v = store ? visitorId(store) : '';
        const r = await fetch(`${url}?puzzle=${encodeURIComponent(puzzle)}&visitor=${encodeURIComponent(v)}`);
        return r.ok ? await r.json() : null;
      } catch { return null; }
    },
    render(p, split) {
      if (!split) return '<p class="note">Vote saved. Results and everyone\'s reasons show here once votes are counted; the simulation\'s answer comes tomorrow morning.</p>';
      const counts = split.counts || {};
      const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
      const own = 'ABCD'[p.options.length];
      const rows = [...p.options, ...(own && counts[own] ? [{ key: own, text: 'Other (their lines are in the reasons)' }] : [])].map(o => {
        const pct = Math.round(100 * (counts[o.key] || 0) / total);
        return `<tr><td><b>${escapeText(o.key)}</b> ${escapeText(o.text)}</td><td><div class="bar v"><span style="width:${pct}%"></span></div>${pct}% <small>(${counts[o.key] || 0})</small></td></tr>`;
      }).join('');
      const reasons = (split.reasons || []).map(x => `<li><b>${escapeText(x.option)}</b> ${escapeText(x.reason)}</li>`).join('');
      return `<h3>How people voted</h3><table class="results"><tbody>${rows}</tbody></table>${reasons ? `<h4>Why</h4><ul class="reasons">${reasons}</ul>` : ''}<p class="note">Every option gets simulated tonight; the answer shows tomorrow.</p>`;
    },
  };
}
