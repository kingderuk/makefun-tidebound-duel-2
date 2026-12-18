// TIDEBOUND rules engine. Pure state transitions with no rendering: the UI
// and the Admiral both drive the same functions, so a move the AI makes is
// legal for exactly the same reason a move the player makes is.

import { CARD_BY_ID, HEROES, HOLLOW_DECK, MEND_AMOUNT, SPARK_DAMAGE, TIDE_DECK } from './cards.js';

export const BOARD_LIMIT = 5;
export const HAND_LIMIT = 8;
export const STARTING_HEALTH = 30;
export const MAX_MANA = 10;

let nextInstance = 1;

// A tiny seeded generator so screenshot staging and tests can reproduce a
// shuffle exactly, while ordinary games seed from the clock.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 100000) / 100000;
  };
}

function shuffled(ids, rng) {
  const deck = [...ids];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function freshSide(owner, deckIds, rng, health) {
  return {
    owner,
    hero: { ...HEROES[owner], health, maxHealth: health },
    deck: shuffled(deckIds, rng),
    hand: [],
    board: [],
    mana: 0,
    manaCrystals: 0,
    fatigue: 0,
    powerUsed: false,
  };
}

export function newGame({ seed = Date.now(), difficulty = 'admiral' } = {}) {
  const rng = makeRng(seed);
  const aiHealth = difficulty === 'story' ? 24 : STARTING_HEALTH;
  const game = {
    phase: 'title',
    turn: 0,
    active: 'player',
    difficulty,
    seed,
    sides: {
      player: freshSide('player', TIDE_DECK, rng, STARTING_HEALTH),
      ai: freshSide('ai', HOLLOW_DECK, rng, aiHealth),
    },
    log: [],
    stats: { playerDamage: 0, aiDamage: 0, cardsPlayed: 0, creaturesLost: 0 },
    winner: null,
  };
  drawCards(game, 'player', 4);
  drawCards(game, 'ai', 4);
  return game;
}

export function opponentOf(owner) {
  return owner === 'player' ? 'ai' : 'player';
}

export function logLine(game, text) {
  game.log.push(text);
  if (game.log.length > 40) game.log.shift();
}

export function drawCards(game, owner, count) {
  const side = game.sides[owner];
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (side.deck.length === 0) {
      side.fatigue += 1;
      damageHero(game, owner, side.fatigue, 'the empty sea');
      logLine(game, `${side.hero.name} draws from an empty deck and takes ${side.fatigue}.`);
      continue;
    }
    const cardId = side.deck.pop();
    if (side.hand.length >= HAND_LIMIT) {
      logLine(game, `${CARD_BY_ID[cardId].name} is lost to a full hand.`);
      continue;
    }
    side.hand.push(cardId);
    drawn.push(cardId);
  }
  return drawn;
}

export function startTurn(game, owner) {
  const side = game.sides[owner];
  game.active = owner;
  if (owner === 'player') game.turn += 1;
  side.manaCrystals = Math.min(MAX_MANA, side.manaCrystals + 1);
  side.mana = side.manaCrystals;
  side.powerUsed = false;
  for (const creature of side.board) creature.ready = true;
  drawCards(game, owner, 1);
}

export function canAfford(game, owner, cardId) {
  return game.sides[owner].mana >= CARD_BY_ID[cardId].cost;
}

function summon(game, owner, card) {
  const creature = {
    uid: nextInstance++,
    cardId: card.id,
    name: card.name,
    attack: card.attack,
    health: card.health,
    maxHealth: card.health,
    keywords: [...card.keywords],
    wardUp: card.keywords.includes('ward'),
    ready: card.keywords.includes('swift'),
    glyph: card.glyph,
    hue: card.hue,
    court: card.court,
  };
  game.sides[owner].board.push(creature);
  if (card.keywords.includes('spark')) {
    damageHero(game, opponentOf(owner), SPARK_DAMAGE, card.name);
  }
  if (card.keywords.includes('mend')) {
    healHero(game, owner, MEND_AMOUNT);
  }
  return creature;
}

// Plays a card from hand. Targeted spells take a target descriptor:
// { kind: 'hero', owner } or { kind: 'creature', owner, uid }.
export function playCard(game, owner, handIndex, target = null) {
  const side = game.sides[owner];
  const cardId = side.hand[handIndex];
  if (!cardId) return { ok: false, reason: 'no such card' };
  const card = CARD_BY_ID[cardId];
  if (side.mana < card.cost) return { ok: false, reason: 'not enough mana' };
  if (card.kind === 'creature' && side.board.length >= BOARD_LIMIT) {
    return { ok: false, reason: 'the board is full' };
  }
  if (needsTarget(card) && !target) return { ok: false, reason: 'choose a target' };

  side.mana -= card.cost;
  side.hand.splice(handIndex, 1);
  if (owner === 'player') game.stats.cardsPlayed += 1;

  if (card.kind === 'creature') {
    const creature = summon(game, owner, card);
    logLine(game, `${side.hero.name} plays ${card.name} (${card.attack}/${card.health}).`);
    return { ok: true, creature };
  }

  logLine(game, `${side.hero.name} casts ${card.name}.`);
  if (card.effect === 'damage') damageTarget(game, target, card.amount, card.name);
  if (card.effect === 'heal') healHero(game, owner, card.amount);
  if (card.effect === 'draw') drawCards(game, owner, card.amount);
  if (card.effect === 'buff') {
    const creature = findCreature(game, target);
    if (creature) {
      creature.attack += card.amount;
      creature.health += card.amount;
      creature.maxHealth += card.amount;
    }
  }
  if (card.effect === 'sweep') {
    for (const creature of [...game.sides[opponentOf(owner)].board]) {
      damageCreature(game, opponentOf(owner), creature, card.amount, card.name);
    }
  }
  sweepDead(game);
  return { ok: true };
}

export function needsTarget(card) {
  return card.kind === 'spell' && (card.effect === 'damage' || card.effect === 'buff');
}

export function findCreature(game, target) {
  if (!target || target.kind !== 'creature') return null;
  return game.sides[target.owner].board.find((c) => c.uid === target.uid) || null;
}

// Legal attack targets for one ready creature, honouring Guard.
export function attackTargets(game, owner) {
  const enemy = game.sides[opponentOf(owner)];
  const guards = enemy.board.filter((c) => c.keywords.includes('guard'));
  const pool = guards.length > 0 ? guards : enemy.board;
  const targets = pool.map((c) => ({ kind: 'creature', owner: opponentOf(owner), uid: c.uid }));
  if (guards.length === 0) targets.push({ kind: 'hero', owner: opponentOf(owner) });
  return targets;
}

export function attack(game, owner, attackerUid, target) {
  const side = game.sides[owner];
  const attacker = side.board.find((c) => c.uid === attackerUid);
  if (!attacker || !attacker.ready || attacker.attack <= 0) {
    return { ok: false, reason: 'that creature cannot attack' };
  }
  const legal = attackTargets(game, owner);
  const allowed = legal.some(
    (t) => t.kind === target.kind && t.owner === target.owner && t.uid === target.uid,
  );
  if (!allowed) return { ok: false, reason: 'a Guard blocks that attack' };

  attacker.ready = false;
  if (target.kind === 'hero') {
    damageHero(game, target.owner, attacker.attack, attacker.name);
    if (attacker.keywords.includes('drain')) healHero(game, owner, attacker.attack);
    logLine(game, `${attacker.name} strikes ${game.sides[target.owner].hero.name} for ${attacker.attack}.`);
  } else {
    const defender = findCreature(game, target);
    if (!defender) return { ok: false, reason: 'target is gone' };
    const dealt = damageCreature(game, target.owner, defender, attacker.attack, attacker.name);
    damageCreature(game, owner, attacker, defender.attack, defender.name);
    if (attacker.keywords.includes('drain') && dealt > 0) healHero(game, owner, dealt);
    logLine(game, `${attacker.name} trades blows with ${defender.name}.`);
  }
  sweepDead(game);
  return { ok: true };
}

export function useHeroPower(game, owner) {
  const side = game.sides[owner];
  if (side.powerUsed) return { ok: false, reason: 'power already used' };
  if (side.mana < side.hero.powerCost) return { ok: false, reason: 'not enough mana' };
  side.mana -= side.hero.powerCost;
  side.powerUsed = true;
  damageHero(game, opponentOf(owner), 1, side.hero.powerName);
  healHero(game, owner, 1);
  logLine(game, `${side.hero.name} uses ${side.hero.powerName}.`);
  return { ok: true };
}

export function damageHero(game, owner, amount, source) {
  const hero = game.sides[owner].hero;
  hero.health -= amount;
  if (owner === 'ai') game.stats.playerDamage += amount;
  if (owner === 'player') game.stats.aiDamage += amount;
  if (hero.health <= 0 && !game.winner) {
    game.winner = opponentOf(owner);
    game.phase = 'ended';
    logLine(game, `${hero.name} falls to ${source}.`);
  }
  return amount;
}

export function healHero(game, owner, amount) {
  const hero = game.sides[owner].hero;
  hero.health = Math.min(hero.maxHealth, hero.health + amount);
}

export function damageCreature(game, owner, creature, amount, source) {
  if (amount <= 0) return 0;
  if (creature.wardUp) {
    creature.wardUp = false;
    logLine(game, `${creature.name}'s ward shatters, sparing it from ${source}.`);
    return 0;
  }
  creature.health -= amount;
  return amount;
}

function damageTarget(game, target, amount, source) {
  if (!target) return;
  if (target.kind === 'hero') {
    damageHero(game, target.owner, amount, source);
    return;
  }
  const creature = findCreature(game, target);
  if (creature) damageCreature(game, target.owner, creature, amount, source);
}

export function sweepDead(game) {
  for (const owner of ['player', 'ai']) {
    const side = game.sides[owner];
    const dead = side.board.filter((c) => c.health <= 0);
    for (const creature of dead) {
      logLine(game, `${creature.name} sinks beneath the tide.`);
      game.stats.creaturesLost += 1;
    }
    side.board = side.board.filter((c) => c.health > 0);
  }
}

export function concede(game, owner) {
  game.winner = opponentOf(owner);
  game.phase = 'ended';
  logLine(game, `${game.sides[owner].hero.name} strikes their colours.`);
}
