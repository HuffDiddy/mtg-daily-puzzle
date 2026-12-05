// Daily MTG Decision: vote collector. Paste into Extensions > Apps Script of the owner's Google Sheet (SETUP.md).
// POST (text/plain JSON): {puzzle, option, reason, nick, visitor}; one row per (puzzle, visitor), a later vote replaces
// the earlier one. GET ?puzzle=<id>&visitor=<id>: {counts, reasons (only for a visitor who has voted)}.

var SHEET = 'votes';
var MAX_PER_MINUTE = 30;

function clean(reason, nick) {
  var strip = function (s, n) { return String(s || '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, n); };
  return { reason: strip(reason, 280), nick: strip(nick, 24) };
}

function allowed(option) { return /^[A-D]$/.test(String(option || '')); }

function upsert(rows, v) {
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].puzzle === v.puzzle && rows[i].visitor === v.visitor) { rows[i] = v; return i; }
  }
  rows.push(v);
  return rows.length - 1;
}

function tally(rows, puzzle, visitor) {
  var counts = {}, reasons = [], voted = false;
  rows.forEach(function (r) {
    if (r.puzzle !== puzzle) return;
    counts[r.option] = (counts[r.option] || 0) + 1;
    if (r.visitor === visitor) voted = true;
    if (r.reason) reasons.push({ option: r.option, reason: r.reason });   // nicknames stay in the Sheet
  });
  var out = { counts: counts };
  if (voted) out.reasons = reasons.slice(-50);
  return out;
}

// ------------------------------------------------------------------ Apps Script entry points
function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(['time', 'puzzle', 'visitor', 'option', 'reason', 'nick']);
  return sh;
}

function readRows_(sh) {
  var vals = sh.getDataRange().getValues().slice(1);
  return vals.map(function (r) { return { time: r[0], puzzle: String(r[1]), visitor: String(r[2]), option: String(r[3]), reason: String(r[4] || ''), nick: String(r[5] || '') }; });
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doPost(e) {
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get('posts') || 0);
  if (n >= MAX_PER_MINUTE) return json_({ ok: false, error: 'busy' });
  cache.put('posts', String(n + 1), 60);
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad request' }); }
  if (!allowed(body.option) || !/^[\w-]{1,40}$/.test(String(body.puzzle)) || !/^[\w-]{8,64}$/.test(String(body.visitor)))
    return json_({ ok: false, error: 'bad vote' });
  var c = clean(body.reason, body.nick);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = sheet_(), rows = readRows_(sh), before = rows.length;
    var v = { time: new Date(), puzzle: String(body.puzzle), visitor: String(body.visitor), option: body.option, reason: c.reason, nick: c.nick };
    var i = upsert(rows, v);
    var line = [v.time, v.puzzle, v.visitor, v.option, v.reason, v.nick];
    if (i < before) sh.getRange(i + 2, 1, 1, 6).setValues([line]);     // replaced an earlier vote (row 1 is the header)
    else sh.appendRow(line);
  } finally { lock.releaseLock(); }
  return json_({ ok: true });
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  return json_(tally(readRows_(sheet_()), String(p.puzzle || ''), String(p.visitor || '')));
}
