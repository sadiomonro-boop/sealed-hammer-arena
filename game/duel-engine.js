// duel-engine.js — the sealed-bid duel engine.
//
// One duel = one seeded sequence of 30 orders, played twice: first with
// bot X in Seat A and bot Y in Seat B, then with the seats swapped on
// the identical sequence. Higher combined profit wins; equal is a draw.
// Everything is deterministic: the same seed and the same two bots
// always produce the identical duel log.

import { RULES, orderCost, visibleState, validateBid } from './bot-interface.js';

// Small fast seeded PRNG (mulberry32-style, written for this arena).
// Same seed in, same stream out, on every machine and every run.
export function seededRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Mix a duel seed with a label so each bot and each playing gets its
// own independent but reproducible random stream.
export function streamSeed(seed, label) {
  let h = (seed >>> 0) ^ 0x9e3779b9;
  for (let i = 0; i < label.length; i++) {
    h = Math.imul(h ^ label.charCodeAt(i), 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// The 30 orders of a duel, drawn only from the seed: size 1-5 units,
// ceiling 8-28 points. Some orders cannot pay (ceiling at or below
// cost); those go to nobody, exactly as the rules say.
export function ordersForSeed(seed) {
  const rng = seededRng(streamSeed(seed, 'orders'));
  const orders = [];
  for (let i = 0; i < RULES.ordersPerPlaying; i++) {
    const size = RULES.minOrderSize +
      Math.floor(rng() * (RULES.maxOrderSize - RULES.minOrderSize + 1));
    const ceiling = RULES.minCeiling +
      Math.floor(rng() * (RULES.maxCeiling - RULES.minCeiling + 1));
    orders.push({ size, ceiling });
  }
  return orders;
}

// Settle one order from the two sealed bids. Lowest valid bid wins;
// equal valid bids go to Seat A (fixed seat priority, shown in the UI).
// The winner spends the order's capacity and earns bid minus cost.
export function settleOrder(order, bidA, bidB, capacityA, capacityB) {
  const checkA = validateBid(bidA, order, capacityA);
  const checkB = validateBid(bidB, order, capacityB);
  let winner = null;
  let why = '';
  if (checkA.valid && checkB.valid) {
    if (bidA < bidB) {
      winner = 'A';
      why = 'lower bid wins';
    } else if (bidB < bidA) {
      winner = 'B';
      why = 'lower bid wins';
    } else {
      winner = RULES.seatPriority;
      why = 'equal bids — Seat A wins ties';
    }
  } else if (checkA.valid) {
    winner = 'A';
    why = 'only valid bid';
  } else if (checkB.valid) {
    winner = 'B';
    why = 'only valid bid';
  } else {
    why = 'no valid bid — order goes to nobody';
  }
  const cost = orderCost(order.size);
  return {
    winner,
    why,
    checkA,
    checkB,
    profitA: winner === 'A' ? bidA - cost : 0,
    profitB: winner === 'B' ? bidB - cost : 0,
    spentA: winner === 'A' ? order.size : 0,
    spentB: winner === 'B' ? order.size : 0,
  };
}

// Play the 30 orders once with botA in Seat A and botB in Seat B.
// Each bot starts with 24 capacity; bids are collected sealed, then
// revealed and settled order by order into the event list.
export function runPlaying(botA, botB, orders, seed, playingNumber) {
  const rngA = seededRng(streamSeed(seed, 'bot:' + botA.name + ':p' + playingNumber));
  const rngB = seededRng(streamSeed(seed, 'bot:' + botB.name + ':p' + playingNumber));
  let capacityA = RULES.startCapacity;
  let capacityB = RULES.startCapacity;
  let scoreA = 0;
  let scoreB = 0;
  const events = [];
  for (let i = 0; i < orders.length; i++) {
    const order = orders[i];
    const bidA = botA.decide(visibleState({
      orderIndex: i, order, capacity: capacityA, score: scoreA, seat: 'A', rng: rngA,
    }));
    const bidB = botB.decide(visibleState({
      orderIndex: i, order, capacity: capacityB, score: scoreB, seat: 'B', rng: rngB,
    }));
    const settled = settleOrder(order, bidA, bidB, capacityA, capacityB);
    capacityA -= settled.spentA;
    capacityB -= settled.spentB;
    scoreA += settled.profitA;
    scoreB += settled.profitB;
    events.push({
      order: i + 1,
      size: order.size,
      ceiling: order.ceiling,
      cost: orderCost(order.size),
      bidA: bidA === undefined ? null : bidA,
      bidB: bidB === undefined ? null : bidB,
      validA: settled.checkA.valid,
      validB: settled.checkB.valid,
      reasonA: settled.checkA.reason,
      reasonB: settled.checkB.reason,
      winner: settled.winner,
      why: settled.why,
      profitA: settled.profitA,
      profitB: settled.profitB,
      capacityA,
      capacityB,
      scoreA,
      scoreB,
    });
  }
  return { seatA: botA.name, seatB: botB.name, events, scoreA, scoreB, capacityA, capacityB };
}

// Run a full duel: same 30 orders twice, seats swapped for playing 2.
// Totals are per bot across both playings; higher total wins the duel.
export function runDuel(botX, botY, seed) {
  seed = Math.trunc(Number(seed)) || 0; // seeds are integers, always
  const orders = ordersForSeed(seed);
  const first = runPlaying(botX, botY, orders, seed, 1);
  const second = runPlaying(botY, botX, orders, seed, 2);
  const totalX = first.scoreA + second.scoreB;
  const totalY = first.scoreB + second.scoreA;
  return {
    seed,
    botX: botX.name,
    botY: botY.name,
    orders,
    playings: [first, second],
    totalX,
    totalY,
    winner: totalX > totalY ? botX.name : totalY > totalX ? botY.name : null,
  };
}
