// version-compare.js — did the new tuning actually get better?
//
// Version X and version Y of one strategy face the same three
// opponents on the same seeds. The report shows each version's score
// per opponent, the delta, and every order whose result changed
// between the two versions, so a tuning change is auditable.

import { runDuel } from './duel-engine.js';

// Fixed comparison seeds: identical orders for X and Y, every run.
// Six seeds x three opponents = 18 duels per version, seat-swapped.
export const COMPARE_SEEDS = [5, 17, 29, 43, 59, 73];

// Compare versionX against versionY over the same opponents/seeds.
// Returns per-opponent rows plus the list of changed orders.
export function compareVersions(versionX, versionY, opponents, seeds = COMPARE_SEEDS) {
  const rows = [];
  const changedOrders = [];
  for (const opponent of opponents) {
    let scoreX = 0;
    let scoreY = 0;
    let winsX = 0;
    let winsY = 0;
    for (const seed of seeds) {
      const duelX = runDuel(versionX, opponent, seed);
      const duelY = runDuel(versionY, opponent, seed);
      scoreX += duelX.totalX;
      scoreY += duelY.totalX;
      if (duelX.winner === versionX.name) winsX += 1;
      if (duelY.winner === versionY.name) winsY += 1;
      collectChanged(changedOrders, opponent.name, seed, duelX, duelY);
    }
    rows.push({
      opponent: opponent.name,
      colour: opponent.colour,
      scoreX, scoreY, winsX, winsY,
      delta: scoreY - scoreX,
    });
  }
  const totalX = rows.reduce((sum, row) => sum + row.scoreX, 0);
  const totalY = rows.reduce((sum, row) => sum + row.scoreY, 0);
  return {
    versionX: versionX.name,
    versionY: versionY.name,
    seeds,
    rows,
    totalX,
    totalY,
    totalDelta: totalY - totalX,
    changedOrders,
  };
}

// An order "changed" when the version under test won it in one duel
// and not the other, or won it at a different profit. Both playings
// are compared event by event on the identical order sequence.
function collectChanged(out, opponentName, seed, duelX, duelY) {
  for (let p = 0; p < 2; p++) {
    const eventsX = duelX.playings[p].events;
    const eventsY = duelY.playings[p].events;
    for (let i = 0; i < eventsX.length; i++) {
      const mineX = p === 0 ? eventsX[i].profitA : eventsX[i].profitB;
      const mineY = p === 0 ? eventsY[i].profitA : eventsY[i].profitB;
      const wonX = mineX > 0;
      const wonY = mineY > 0;
      if (wonX !== wonY || mineX !== mineY) {
        out.push({
          opponent: opponentName,
          seed,
          playing: p + 1,
          order: i + 1,
          size: eventsX[i].size,
          ceiling: eventsX[i].ceiling,
          profitX: mineX,
          profitY: mineY,
        });
      }
    }
  }
}
