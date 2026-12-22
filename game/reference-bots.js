// reference-bots.js — the built-in deterministic bots.
//
// Six strategies ship with the arena. Each is a defineBot() whose
// decide(state) sees only its visible state; none reads the clock or
// Math.random, so every duel replays exactly from its seed. Three of
// them also ship as tunable families (v1 / v2) for version comparison.

import { defineBot } from './bot-interface.js';

// Clamp a wanted bid into the legal window, or pass when the window
// is empty (ceiling at or below cost, or not enough capacity left).
function legalBid(state, wanted) {
  if (state.capacity < state.size) return null;
  const bid = Math.round(wanted);
  if (bid <= state.cost || bid > state.ceiling) return null;
  return bid;
}

// Sprint: bids just above cost and wins on volume. Thin profit per
// order, but it takes almost every order nobody else wants cheaply.
export function makeSprint(margin) {
  return defineBot('Sprint', 'low bids, wins on volume', '#ffb020', (state) => {
    const extra = state.size >= 4 ? margin + 1 : margin;
    return legalBid(state, state.cost + extra);
  });
}

// Marge: prices for margin, bidding a fixed share of the ceiling.
// It loses cheap orders on purpose and banks the rich ones.
export function makeMarge(share) {
  return defineBot('Marge', 'margin first, rich orders only', '#37d67a', (state) => {
    return legalBid(state, Math.max(state.cost + 2, state.ceiling * share));
  });
}

// Taktik: adapts to capacity and orders left. Rich in capacity late
// in the playing it bids low to convert; scarce early it bids high
// and saves units for better ceilings.
export function makeTaktik(aggression) {
  return defineBot('Taktik', 'adapts to capacity and orders left', '#4da3ff', (state) => {
    const capacityPerOrder = state.capacity / Math.max(1, state.ordersLeft);
    const headroom = state.ceiling - state.cost;
    if (headroom <= 1) return legalBid(state, state.cost + 1);
    let share = 0.62 - aggression * 0.18;
    if (capacityPerOrder > 1.1) share -= 0.22; // plenty left: convert now
    if (capacityPerOrder < 0.45) share += 0.2; // scarce: make them pay
    if (state.ordersLeft <= 4 && state.capacity >= state.size) share = 0.08;
    return legalBid(state, state.cost + Math.max(1, headroom * share));
  });
}

// Dicefix: seeded pseudo-random bids between cost and ceiling. The
// stream comes from the duel seed, so "random" here still replays
// bit for bit — the fixed dice the brief asks for.
export const dicefix = defineBot('Dicefix', 'seeded dice, fixed by the duel seed', '#ff5d8f', (state) => {
  if (state.capacity < state.size) return null;
  const span = state.ceiling - state.cost;
  if (span < 1) return null;
  if (state.rng() < 0.12) return null; // sometimes sits an order out
  return legalBid(state, state.cost + 1 + Math.floor(state.rng() * span));
});

// Sniper: ignores small ceilings, strikes low only when the ceiling
// is rich enough that even a low winning bid pays well.
export const sniper = defineBot('Sniper', 'waits for rich ceilings, strikes low', '#b78bff', (state) => {
  if (state.ceiling < 17) return null;
  return legalBid(state, state.cost + 2);
});

// Vault: hoards capacity through the first half, then spends it all
// down the stretch when rivals are running dry.
export const vault = defineBot('Vault', 'hoards early, spends late', '#2dd4d4', (state) => {
  if (state.orderIndex < 13 && state.ceiling < 21) return null;
  const late = state.ordersLeft <= 9;
  return legalBid(state, state.cost + (late ? 1 : 4));
});

// The six bots seated by the arena, replay and leaderboard screens.
export const REFERENCE_BOTS = [
  makeSprint(2),
  makeMarge(0.58),
  makeTaktik(0.5),
  dicefix,
  sniper,
  vault,
];

// Tunable families for the version-comparison screen: two tunings of
// one strategy, named X (older) and Y (newer) in the UI.
export const BOT_FAMILIES = [
  {
    family: 'Taktik',
    versions: [
      { label: 'Taktik v1', bot: named(makeTaktik(0.85), 'Taktik v1') },
      { label: 'Taktik v2', bot: named(makeTaktik(0.55), 'Taktik v2') },
    ],
  },
  {
    family: 'Sprint',
    versions: [
      { label: 'Sprint v1', bot: named(makeSprint(1), 'Sprint v1') },
      { label: 'Sprint v2', bot: named(makeSprint(4), 'Sprint v2') },
    ],
  },
  {
    family: 'Marge',
    versions: [
      { label: 'Marge v1', bot: named(makeMarge(0.45), 'Marge v1') },
      { label: 'Marge v2', bot: named(makeMarge(0.72), 'Marge v2') },
    ],
  },
];

// Same strategy, versioned name (the log records the version seated).
function named(bot, name) {
  return { ...bot, name };
}

// Look a built-in bot up by name for replay-from-seed.
export function botByName(name) {
  const found = REFERENCE_BOTS.find((bot) => bot.name === name);
  if (!found) throw new Error('unknown bot: ' + name);
  return found;
}
