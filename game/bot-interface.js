// bot-interface.js — the contract every BotArena bot implements.
//
// A bot is a plain object made by defineBot(). Its decide(state) function
// receives only what that bot may see on one order (visibleState) and
// returns one sealed bid: an integer number of points, or null to pass.
// The engine never shows a bot the opponent's bid before both are in.

export const RULES = {
  ordersPerPlaying: 30, // exactly 30 orders in each playing
  minOrderSize: 1, // capacity units an order can ask for
  maxOrderSize: 5,
  minCeiling: 8, // price ceiling range, in points
  maxCeiling: 28,
  startCapacity: 24, // capacity units each bot starts each playing with
  costPerUnit: 3, // delivery cost: 3 points per capacity unit
  seatPriority: 'A', // fixed tie rule: Seat A wins equal valid bids
};

// Cost in points of delivering one order of the given size.
export function orderCost(size) {
  return RULES.costPerUnit * size;
}

// Wrap a strategy function into a named bot the arena can seat.
// decide(visibleState) -> integer bid in points, or null to pass.
export function defineBot(name, tagline, colour, decide) {
  if (typeof decide !== 'function') {
    throw new Error('bot ' + name + ' needs a decide(state) function');
  }
  return { name, tagline, colour, decide };
}

// The exact view one bot gets before bidding on one order.
// It sees the order, its own remaining capacity and score, how many
// orders are left, and a deterministic rng stream seeded by the duel
// seed — never the opponent's sealed bid.
export function visibleState(view) {
  return {
    orderIndex: view.orderIndex, // 0..29 inside this playing
    ordersLeft: RULES.ordersPerPlaying - view.orderIndex,
    size: view.order.size, // capacity units this order needs
    ceiling: view.order.ceiling, // highest bid the buyer accepts
    cost: orderCost(view.order.size), // break-even bid is cost + 1
    capacity: view.capacity, // own remaining capacity units
    score: view.score, // own profit so far in this playing
    seat: view.seat, // 'A' or 'B' — Seat A wins ties
    rng: view.rng, // deterministic () -> [0,1) stream for this bot
  };
}

// Judge one submitted bid against the rules. Returns {valid, reason}.
// A bid is valid only when it beats cost, stays at or under the
// ceiling, and the bot still holds enough capacity for the order.
export function validateBid(bid, order, capacity) {
  if (bid === null || bid === undefined) {
    return { valid: false, reason: 'pass' };
  }
  if (!Number.isInteger(bid)) {
    return { valid: false, reason: 'not an integer bid' };
  }
  if (capacity < order.size) {
    return { valid: false, reason: 'not enough capacity' };
  }
  if (bid <= orderCost(order.size)) {
    return { valid: false, reason: 'at or below cost ' + orderCost(order.size) };
  }
  if (bid > order.ceiling) {
    return { valid: false, reason: 'above ceiling ' + order.ceiling };
  }
  return { valid: true, reason: 'valid' };
}

// Example: defineBot('Patience', 'waits, then pounces', '#fff',
//   (state) => state.ceiling >= 20 ? state.cost + 2 : null)
//
// One-line signature shown on the developer page and in the dev strip.
export const BOT_SIGNATURE =
  'defineBot(name, tagline, colour, decide)  ·  decide(state) -> integer bid | null (pass)';
