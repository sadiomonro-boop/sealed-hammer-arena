// leaderboard.js — round-robin league over the built-in bots.
//
// Every pair meets on the same set of seeds, and each pairing is run
// in both seat orders (X vs Y and Y vs X), on top of the seat swap
// already inside every duel. League points: win 3, draw 1, loss 0.

import { runDuel } from './duel-engine.js';

// Fixed league seeds, so the table is identical on every load and
// anyone can re-run a pairing from the seed list shown on screen.
// Eight seeds x both seat orders = 16 duels per pairing.
export const LEAGUE_SEEDS = [11, 23, 37, 41, 53, 67, 71, 83];

// Run the full round-robin and return rows sorted by league points,
// then average score, then name — a stable, reproducible table.
export function roundRobin(bots, seeds = LEAGUE_SEEDS) {
  const table = new Map();
  for (const bot of bots) {
    table.set(bot.name, {
      name: bot.name, colour: bot.colour,
      played: 0, won: 0, drawn: 0, lost: 0,
      points: 0, scoreTotal: 0, averageScore: 0,
    });
  }
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        // Both seat orders: X seated first, then Y seated first.
        record(table, runDuel(bots[i], bots[j], seed));
        record(table, runDuel(bots[j], bots[i], seed));
      }
    }
  }
  const rows = [...table.values()];
  for (const row of rows) {
    row.averageScore = row.played ? row.scoreTotal / row.played : 0;
  }
  rows.sort((a, b) =>
    b.points - a.points || b.averageScore - a.averageScore || a.name.localeCompare(b.name));
  return rows;
}

// Fold one finished duel into the league table.
function record(table, duel) {
  const x = table.get(duel.botX);
  const y = table.get(duel.botY);
  x.played += 1;
  y.played += 1;
  x.scoreTotal += duel.totalX;
  y.scoreTotal += duel.totalY;
  if (duel.winner === duel.botX) {
    x.won += 1; y.lost += 1; x.points += 3;
  } else if (duel.winner === duel.botY) {
    y.won += 1; x.lost += 1; y.points += 3;
  } else {
    x.drawn += 1; y.drawn += 1; x.points += 1; y.points += 1;
  }
}
