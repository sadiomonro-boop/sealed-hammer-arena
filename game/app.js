// app.js — Sealed Hammer Arena screens, all driven by the real engine.
//
// Five tabs: Arena (live duel), Replay (from seed, with the why-panel),
// Leaderboard (round-robin), Version compare (X vs Y, same opponents
// and seeds) and Developer (bot interface + duel-log export/import).
// ?shot=arena|replay|leaderboard|compare pins a deterministic state
// for screenshots; normal use starts on the arena.

import { BOT_SIGNATURE } from './bot-interface.js';
import { runDuel } from './duel-engine.js';
import { duelLogHash, exportDuelLog, importDuelLog } from './duel-log.js';
import { REFERENCE_BOTS, BOT_FAMILIES, botByName } from './reference-bots.js';
import { roundRobin, LEAGUE_SEEDS } from './leaderboard.js';
import { compareVersions, COMPARE_SEEDS } from './version-compare.js';

const screen = document.getElementById('screen');
const esc = (text) => String(text).replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- shared pieces ----------

// Large seed + log-hash banner: the determinism proof, readable at a
// glance and in a shrunk screenshot.
function seedBanner(duel, note) {
  return `<div class="seed-banner">
    <span class="lbl">SEED</span><span class="big">${duel.seed}</span>
    <span class="lbl">DUEL-LOG HASH</span><span class="big hash">${duelLogHash(duel)}</span>
    <span class="note">${note}</span></div>`;
}

// Segmented capacity bar: 24 units, spent ones go dark.
function capacityBar(capacity, colour) {
  let segs = '';
  for (let i = 0; i < 24; i++) {
    segs += `<i class="${i < capacity ? 'on' : ''}"></i>`;
  }
  return `<div class="cap-row" style="color:${colour}">
    <div class="cap-segs">${segs}</div>
    <span class="cap-num">${capacity}<small style="color:var(--muted)">/24</small></span></div>`;
}

// Timeline of the 30 orders of one playing, coloured by winner.
function timeline(duel, playingIndex, currentOrder) {
  const playing = duel.playings[playingIndex];
  const colourOf = (name) =>
    (REFERENCE_BOTS.find((b) => b.name === name) || {}).colour || '#8fa3bf';
  let pips = '';
  playing.events.forEach((event, i) => {
    let cls = 'pip';
    let style = '';
    if (i < currentOrder) {
      cls += ' done';
      if (event.winner === 'A') style = `background:${colourOf(playing.seatA)}`;
      else if (event.winner === 'B') style = `background:${colourOf(playing.seatB)}`;
      else cls += ' nobody';
    }
    if (i === currentOrder - 1) cls += ' now';
    pips += `<span class="${cls}" style="${style}" title="Order ${i + 1}">${i + 1}</span>`;
  });
  return `<div class="timeline"><span class="tl-lbl">ORDERS</span>${pips}</div>`;
}

// Plain-words explanation of one settled order: lower bid, tie seat
// priority, invalid reasons, pass, and the profit arithmetic.
function explainOrder(playing, event) {
  const nameA = playing.seatA;
  const nameB = playing.seatB;
  const bidText = (bid, valid, reason) =>
    bid === null ? 'passes' : `bids ${bid}${valid ? '' : ` (invalid: ${reason})`}`;
  const head = `${nameA} ${bidText(event.bidA, event.validA, event.reasonA)} · ` +
    `${nameB} ${bidText(event.bidB, event.validB, event.reasonB)}.`;
  if (!event.winner) {
    return `${head} <b>Nobody wins order ${event.order}</b> — ${event.why}. ` +
      `Cost is ${event.cost} (3 × ${event.size} units), ceiling ${event.ceiling}.`;
  }
  const winnerName = event.winner === 'A' ? nameA : nameB;
  const winBid = event.winner === 'A' ? event.bidA : event.bidB;
  const profit = winBid - event.cost;
  let reason;
  if (event.why === 'lower bid wins') {
    const loseBid = event.winner === 'A' ? event.bidB : event.bidA;
    reason = `bid ${winBid} &lt; ${loseBid}, lowest valid bid wins`;
  } else if (event.why.includes('equal')) {
    reason = `equal bids ${winBid} = ${winBid}, fixed seat priority: Seat A wins ties`;
  } else {
    reason = 'the only valid bid';
  }
  return `${head} <b>${winnerName} wins order ${event.order}</b>: ${reason}. ` +
    `Profit ${winBid} − ${event.cost} cost = <b>+${profit}</b>, ` +
    `spends ${event.size} capacity.`;
}

// One bot panel of the versus view (seat, bid chip, capacity, score).
function botPanel(duel, playing, event, seat) {
  const isA = seat === 'A';
  const name = isA ? playing.seatA : playing.seatB;
  const bot = REFERENCE_BOTS.find((b) => b.name === name) ||
    { tagline: 'version under test', colour: '#8fa3bf' };
  const bid = event ? (isA ? event.bidA : event.bidB) : null;
  const valid = event ? (isA ? event.validA : event.validB) : false;
  const reason = event ? (isA ? event.reasonA : event.reasonB) : '';
  const capacity = event ? (isA ? event.capacityA : event.capacityB) : 24;
  const score = event ? (isA ? event.scoreA : event.scoreB) : 0;
  const won = event && event.winner === seat;
  const bidShown = !event ? '🔒' : bid === null ? 'PASS' : bid;
  const tag = !event ? '<span class="lose-tag">sealed bid</span>'
    : won ? '<span class="win-tag">★ WINS ORDER</span>'
    : valid ? '<span class="lose-tag">valid, outbid</span>'
    : `<span class="lose-tag">${esc(reason)}</span>`;
  return `<section class="bot-card ${won ? 'winner' : ''}">
    <div class="seat">SEAT ${seat}${seat === 'A' ? ' · WINS TIES' : ''}</div>
    <h2 style="color:${bot.colour}">${esc(name)}</h2>
    <div class="tag">${esc(bot.tagline)}</div>
    <div class="bid-chip ${event && !valid ? 'invalid' : ''}">
      <span class="bid">${bidShown}</span>
      <span><span class="bid-lbl">SEALED BID</span><br>${tag}</span>
    </div>
    ${capacityBar(capacity, bot.colour)}
    <div class="score-row"><span>capacity left</span>
      <span>score <b>${score}</b></span></div>
  </section>`;
}

// Centre order card: size, ceiling, cost, verdict, both-playings totals.
function orderCard(duel, playingIndex, event) {
  const order = event || duel.orders[0];
  const orderNo = event ? event.order : 1;
  const verdict = !event ? 'Bids are sealed — step to reveal'
    : event.winner
      ? `${event.winner === 'A' ? duel.playings[playingIndex].seatA : duel.playings[playingIndex].seatB} takes it · ${event.why}`
      : 'Nobody takes it · no valid bid';
  return `<section class="order-card">
    <div class="of">ORDER ${orderNo} / 30</div>
    <div class="playing">Playing ${playingIndex + 1} of 2 · seats ${playingIndex === 0 ? 'as picked' : 'swapped'}, same orders</div>
    <div class="size">${order.size} <small>units</small></div>
    <div class="ceil">ceiling ${order.ceiling} pts</div>
    <div class="cost">cost ${3 * order.size} pts (3/unit) · valid bid ${3 * order.size + 1}–${order.ceiling}</div>
    <div class="verdict">${esc(verdict)}</div>
    <div class="totals">Both playings: <b>${esc(duel.botX)} ${duel.totalX}</b> — <b>${duel.totalY} ${esc(duel.botY)}</b>
      ${duel.winner ? `· ${esc(duel.winner)} wins the duel` : '· drawn duel'}</div>
  </section>`;
}

// Versus board for one moment of a duel (playing + revealed order).
function versusBoard(duel, playingIndex, revealed) {
  const playing = duel.playings[playingIndex];
  const event = revealed > 0 ? playing.events[revealed - 1] : null;
  return `<div class="versus">
    ${botPanel(duel, playing, event, 'A')}
    ${orderCard(duel, playingIndex, event)}
    ${botPanel(duel, playing, event, 'B')}
  </div>${timeline(duel, playingIndex, revealed)}`;
}

function botOptions(selected) {
  return REFERENCE_BOTS.map((bot) =>
    `<option ${bot.name === selected ? 'selected' : ''}>${bot.name}</option>`).join('');
}

// Compact developer strip: interface signature + export/import buttons.
function devStrip() {
  return `<div class="dev-strip">
    <span class="dev-lbl">DEVELOPER</span>
    <code>${esc(BOT_SIGNATURE)}</code>
    <button class="ghost" data-act="export">⬇ Export duel log (JSON)</button>
    <button class="ghost" data-act="goto-dev">⬆ Import duel log</button>
  </div>`;
}

// Download the current duel log as JSON.
function downloadLog(duel) {
  const blob = new Blob([exportDuelLog(duel)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `duel-seed-${duel.seed}-${duelLogHash(duel)}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

// ---------- Arena screen ----------

const arena = { botX: 'Sprint', botY: 'Taktik', seed: 42, step: 0, timer: null, duel: null };

function renderArena() {
  arena.duel = runDuel(botByName(arena.botX), botByName(arena.botY), arena.seed);
  const playingIndex = arena.step > 30 ? 1 : 0;
  const revealed = arena.step > 30 ? arena.step - 30 : arena.step;
  screen.innerHTML = `
    <div class="controls">
      <label>BOT X (SEAT A FIRST)<select id="arena-x">${botOptions(arena.botX)}</select></label>
      <label>BOT Y (SEAT B FIRST)<select id="arena-y">${botOptions(arena.botY)}</select></label>
      <label>SEED<input id="arena-seed" type="number" value="${arena.seed}" style="width:110px"></label>
      <button class="action" data-act="arena-new">New duel</button>
      <button class="ghost" data-act="arena-random">🎲 Random seed</button>
    </div>
    ${seedBanner(arena.duel, 'same seed + same bots<br>= identical duel log')}
    ${versusBoard(arena.duel, playingIndex, revealed)}
    <div class="transport">
      <button class="ghost" data-act="arena-back" ${arena.step === 0 ? 'disabled' : ''}>⏮ Step back</button>
      <button class="action" data-act="arena-play">${arena.timer ? '⏸ Pause' : '▶ Play'}</button>
      <button class="ghost" data-act="arena-fwd" ${arena.step >= 60 ? 'disabled' : ''}>Step forward ⏭</button>
      <button class="ghost" data-act="arena-end">⏩ To final result</button>
      <span class="where">Playing ${playingIndex + 1} of 2 · order ${Math.max(revealed, 1)} of 30 revealed
        · space = play/pause, ←/→ = step</span>
    </div>`;
}

function arenaStep(delta) {
  arena.step = Math.min(60, Math.max(0, arena.step + delta));
  if (arena.step >= 60) stopArenaTimer();
  renderArena();
}
function stopArenaTimer() {
  if (arena.timer) { clearInterval(arena.timer); arena.timer = null; }
}

// ---------- Replay screen ----------

const replay = { botX: 'Taktik', botY: 'Dicefix', seed: 207, step: 15, duel: null, imported: false };

function renderReplay() {
  if (!replay.imported) {
    replay.duel = runDuel(botByName(replay.botX), botByName(replay.botY), replay.seed);
  }
  const duel = replay.duel;
  const playingIndex = replay.step > 30 ? 1 : 0;
  const revealed = replay.step > 30 ? replay.step - 30 : replay.step;
  const playing = duel.playings[playingIndex];
  const event = revealed > 0 ? playing.events[revealed - 1] : null;
  screen.innerHTML = `
    <div class="controls">
      <label>BOT X<select id="replay-x">${botOptions(replay.botX)}</select></label>
      <label>BOT Y<select id="replay-y">${botOptions(replay.botY)}</select></label>
      <label>SEED<input id="replay-seed" type="number" value="${duel.seed}" style="width:110px"></label>
      <button class="action" data-act="replay-open">↺ Open replay from seed</button>
      <span class="where" style="color:var(--muted)">${replay.imported
        ? 'Showing an imported duel log — open from seed to rebuild it live.'
        : 'Rebuilt live from the seed: identical log, identical hash.'}</span>
    </div>
    ${seedBanner(duel, `${esc(duel.botX)} ${duel.totalX} — ${duel.totalY} ${esc(duel.botY)}<br>${duel.winner ? esc(duel.winner) + ' wins' : 'draw'}`)}
    ${versusBoard(duel, playingIndex, revealed)}
    <div class="transport">
      <button class="ghost" data-act="replay-back" ${replay.step === 0 ? 'disabled' : ''}>⏮ Previous order</button>
      <button class="ghost" data-act="replay-fwd" ${replay.step >= 60 ? 'disabled' : ''}>Next order ⏭</button>
      <span class="where">Step ${replay.step} of 60 · playing ${playingIndex + 1}, order ${Math.max(revealed, 1)} of 30</span>
    </div>
    ${event ? `<div class="why"><b>WHY:</b> ${explainOrder(playing, event)}
      <div class="sub">Running score ${playing.seatA} ${event.scoreA} — ${event.scoreB} ${playing.seatB} ·
      capacity left ${event.capacityA} vs ${event.capacityB} of 24.</div></div>` : ''}`;
}

// ---------- Leaderboard screen ----------

function renderLeaderboard() {
  const rows = roundRobin(REFERENCE_BOTS);
  const duelsEach = rows[0].played;
  const body = rows.map((row, i) => `<tr class="${i === 0 ? 'champion' : ''}">
    <td>${i === 0 ? '👑 ' : ''}${i + 1}</td>
    <td><span class="dot" style="background:${row.colour}"></span>${esc(row.name)}</td>
    <td>${row.won}</td><td>${row.drawn}</td><td>${row.lost}</td>
    <td><b>${row.points}</b></td><td>${row.averageScore.toFixed(1)}</td></tr>`).join('');
  screen.innerHTML = `
    <p class="screen-note">Round-robin: <b>every pair, both seat orders</b>, on seeds
      ${LEAGUE_SEEDS.join(', ')} — ${duelsEach} duels per bot, each duel already swaps seats
      for playing 2. League points <b>win 3 · draw 1 · loss 0</b>. Deterministic: this table
      is identical on every load.</p>
    <table class="league"><thead><tr>
      <th>#</th><th>BOT</th><th>WON</th><th>DRAWN</th><th>LOST</th>
      <th>LEAGUE POINTS</th><th>AVG SCORE / DUEL</th></tr></thead>
      <tbody>${body}</tbody></table>
    <h3 class="section">The six built-in bots</h3>
    <div class="changed">${REFERENCE_BOTS.map((bot) =>
      `<div><span class="dot" style="background:${bot.colour}"></span><b>${bot.name}</b> — ${esc(bot.tagline)}</div>`).join('')}</div>`;
}

// ---------- Version compare screen ----------

const compare = { family: 'Taktik', duel: null };

function renderCompare() {
  const family = BOT_FAMILIES.find((f) => f.family === compare.family);
  const [versionX, versionY] = family.versions.map((v) => v.bot);
  const opponents = REFERENCE_BOTS.filter((b) => b.name !== family.family).slice(0, 3);
  const report = compareVersions(versionX, versionY, opponents);
  compare.duel = runDuel(versionY, opponents[0], COMPARE_SEEDS[0]);
  const rows = report.rows.map((row) => `<tr>
    <td><span class="dot" style="background:${row.colour}"></span>${esc(row.opponent)}</td>
    <td>${row.scoreX} <small style="color:var(--muted)">(${row.winsX} duel wins)</small></td>
    <td>${row.scoreY} <small style="color:var(--muted)">(${row.winsY} duel wins)</small></td>
    <td class="${row.delta >= 0 ? 'delta-up' : 'delta-down'}">${row.delta >= 0 ? '+' : ''}${row.delta}</td></tr>`).join('');
  const changed = report.changedOrders.slice(0, 6).map((c) => `<div>
    vs ${esc(c.opponent)} · seed ${c.seed} · playing ${c.playing} order ${c.order}
    (size ${c.size}, ceiling ${c.ceiling}): ${esc(report.versionX)} profit ${c.profitX}
    → ${esc(report.versionY)} profit <b>${c.profitY}</b></div>`).join('');
  screen.innerHTML = `
    <div class="controls">
      <label>BOT FAMILY<select id="compare-family">${BOT_FAMILIES.map((f) =>
        `<option ${f.family === compare.family ? 'selected' : ''}>${f.family}</option>`).join('')}</select></label>
      <span class="where" style="color:var(--muted)"><b style="color:var(--text)">${esc(report.versionX)}</b> vs
        <b style="color:var(--text)">${esc(report.versionY)}</b> against the same 3 opponents
        on the same seeds ${COMPARE_SEEDS.join(', ')}.</span>
    </div>
    <table class="league"><thead><tr><th>OPPONENT</th><th>${esc(report.versionX).toUpperCase()} SCORE</th>
      <th>${esc(report.versionY).toUpperCase()} SCORE</th><th>DELTA (Y − X)</th></tr></thead>
      <tbody>${rows}
      <tr class="champion"><td><b>Total</b></td><td><b>${report.totalX}</b></td><td><b>${report.totalY}</b></td>
      <td class="${report.totalDelta >= 0 ? 'delta-up' : 'delta-down'}">${report.totalDelta >= 0 ? '+' : ''}${report.totalDelta}</td></tr>
      </tbody></table>
    <h3 class="section">Orders where the result changed (${report.changedOrders.length} across all seeds, first 6)</h3>
    <div class="changed">${changed || '<div>No order changed between the versions.</div>'}</div>
    ${devStrip()}`;
}

// ---------- Developer screen ----------

let devMessage = '';

function renderDeveloper() {
  const duel = arena.duel || runDuel(botByName(arena.botX), botByName(arena.botY), arena.seed);
  screen.innerHTML = `
    <p class="screen-note">A bot is one JavaScript function. It receives only its
      <b>visible state</b> — never the opponent's sealed bid — and returns an integer bid
      or <b>null</b> to pass. Add a bot by writing a <code>defineBot(...)</code> in
      <code>reference-bots.js</code> and seating it in <code>REFERENCE_BOTS</code>.</p>
    <div class="two-col">
      <div>
        <h3 class="section">Bot interface</h3>
        <pre class="code">${esc(BOT_SIGNATURE)}

state = {
  orderIndex,  // 0..29 in this playing
  ordersLeft,  // orders remaining, incl. this one
  size,        // capacity units the order needs (1-5)
  ceiling,     // highest accepted bid (8-28)
  cost,        // 3 * size — bid must beat this
  capacity,    // your remaining units (start 24)
  score,       // your profit so far this playing
  seat,        // 'A' (wins ties) or 'B'
  rng,         // deterministic stream from the seed
}
// return: integer bid &gt; cost, &lt;= ceiling,
// or null to pass. Lowest valid bid wins.</pre>
      </div>
      <div>
        <h3 class="section">Duel log — export / import (JSON)</h3>
        <p class="screen-note">Current arena duel: <b>${esc(duel.botX)} vs ${esc(duel.botY)}</b>,
          seed <b>${duel.seed}</b>, hash <b>${duelLogHash(duel)}</b>. Export the full log,
          or import one below and it replays order by order.</p>
        <div class="transport" style="margin:0 0 10px">
          <button class="action" data-act="export">⬇ Export duel log (JSON)</button>
          <label class="ghost" style="padding:8px 15px;border-radius:9px;cursor:pointer">
            ⬆ Import from file<input id="import-file" type="file" accept=".json,application/json" hidden></label>
        </div>
        <textarea id="import-text" placeholder="…or paste a duel-log JSON here"></textarea>
        <div class="transport">
          <button class="ghost" data-act="import-paste">Import pasted log &amp; replay it</button>
        </div>
        <div class="msg ${devMessage.startsWith('✓') ? 'ok' : 'err'}">${esc(devMessage)}</div>
      </div>
    </div>`;
  const fileInput = document.getElementById('import-file');
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (file) file.text().then((text) => acceptImportedLog(text));
  });
}

// Validate an imported log, then hand it to the replay screen.
function acceptImportedLog(text) {
  try {
    const { duel, hash } = importDuelLog(text);
    replay.duel = duel;
    replay.imported = true;
    replay.step = 15;
    devMessage = `✓ Imported seed ${duel.seed}, hash ${hash} — replaying it now.`;
    showTab('replay');
  } catch (err) {
    devMessage = 'Import failed: ' + err.message;
    renderDeveloper();
  }
}

// ---------- tab routing + actions ----------

const renderers = {
  arena: renderArena,
  replay: renderReplay,
  leaderboard: renderLeaderboard,
  compare: renderCompare,
  developer: renderDeveloper,
};
let currentTab = 'arena';

function showTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.tab').forEach((el) =>
    el.classList.toggle('active', el.dataset.tab === tab));
  renderers[tab]();
}

document.querySelectorAll('.tab').forEach((el) =>
  el.addEventListener('click', () => showTab(el.dataset.tab)));

screen.addEventListener('click', (event) => {
  const act = event.target.dataset && event.target.dataset.act;
  if (!act) return;
  if (act === 'arena-new') {
    arena.botX = document.getElementById('arena-x').value;
    arena.botY = document.getElementById('arena-y').value;
    arena.seed = Number(document.getElementById('arena-seed').value) || 0;
    arena.step = 0; stopArenaTimer(); renderArena();
  } else if (act === 'arena-random') {
    arena.seed = Math.floor(Math.random() * 100000);
    arena.step = 0; stopArenaTimer(); renderArena();
  } else if (act === 'arena-play') {
    if (arena.timer) { stopArenaTimer(); renderArena(); }
    else {
      if (arena.step >= 60) arena.step = 0;
      arena.timer = setInterval(() => arenaStep(1), 650);
      renderArena();
    }
  } else if (act === 'arena-fwd') arenaStep(1);
  else if (act === 'arena-back') arenaStep(-1);
  else if (act === 'arena-end') { arena.step = 60; stopArenaTimer(); renderArena(); }
  else if (act === 'replay-open') {
    replay.botX = document.getElementById('replay-x').value;
    replay.botY = document.getElementById('replay-y').value;
    replay.seed = Number(document.getElementById('replay-seed').value) || 0;
    replay.imported = false; replay.step = 1; renderReplay();
  } else if (act === 'replay-fwd') { replay.step = Math.min(60, replay.step + 1); renderReplay(); }
  else if (act === 'replay-back') { replay.step = Math.max(0, replay.step - 1); renderReplay(); }
  else if (act === 'export') downloadLog(currentTab === 'compare' ? compare.duel : arena.duel);
  else if (act === 'goto-dev') showTab('developer');
  else if (act === 'import-paste') {
    acceptImportedLog(document.getElementById('import-text').value);
  }
});

screen.addEventListener('change', (event) => {
  if (event.target.id === 'compare-family') {
    compare.family = event.target.value;
    renderCompare();
  }
});

document.addEventListener('keydown', (event) => {
  if (currentTab !== 'arena') return;
  if (event.code === 'Space') { event.preventDefault(); document.querySelector('[data-act="arena-play"]').click(); }
  if (event.code === 'ArrowRight') arenaStep(1);
  if (event.code === 'ArrowLeft') arenaStep(-1);
});

// ---------- deterministic screenshot states + boot ----------

const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'arena') {
  arena.botX = 'Sprint'; arena.botY = 'Marge'; arena.seed = 111; arena.step = 17;
  showTab('arena');
} else if (shot === 'replay') {
  replay.botX = 'Taktik'; replay.botY = 'Dicefix'; replay.seed = 207; replay.step = 15;
  showTab('replay');
} else if (shot === 'leaderboard') {
  showTab('leaderboard');
} else if (shot === 'compare') {
  compare.family = 'Taktik';
  showTab('compare');
} else {
  showTab('arena');
}
