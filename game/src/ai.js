// The Hollow Admiral's brain. It plays the same legal moves the player can,
// choosing by simple, legible heuristics: take lethal when it is there, trade
// up when a trade is profitable, remove the scariest creature with spells,
// and otherwise push damage at the hero. On Story difficulty it sometimes
// picks the second-best line, which reads as mercy rather than randomness.

import { CARD_BY_ID } from './cards.js';
import {
  attack, attackTargets, canAfford, findCreature, needsTarget,
  opponentOf, playCard, useHeroPower,
} from './engine.js';

function creatureValue(creature) {
  let value = creature.attack * 2 + creature.health;
  if (creature.keywords.includes('guard')) value += 3;
  if (creature.keywords.includes('drain')) value += 3;
  if (creature.wardUp) value += 2;
  if (creature.ready) value += creature.attack;
  return value;
}

function boardPower(game, owner) {
  return game.sides[owner].board.reduce((sum, c) => sum + creatureValue(c), 0);
}

// One decision at a time, so the UI can animate the Admiral's turn move by
// move instead of resolving it invisibly. Returns a description of the move
// it made, or null when the Admiral is done.
export function aiStep(game, rng) {
  const side = game.sides.ai;
  const foe = opponentOf('ai');
  const sloppy = game.difficulty === 'story' && rng() < 0.35;

  // 1. Lethal: every ready attacker plus burn spells against the hero.
  const readyAttack = side.board
    .filter((c) => c.ready)
    .reduce((sum, c) => sum + c.attack, 0);
  const burn = side.hand
    .map((id) => CARD_BY_ID[id])
    .filter((card) => card.effect === 'damage' && canAfford(game, 'ai', card.id))
    .reduce((sum, card) => sum + card.amount, 0);
  const heroTargets = attackTargets(game, 'ai').some((t) => t.kind === 'hero');
  if (heroTargets && readyAttack + burn >= game.sides[foe].hero.health) {
    const attacker = side.board.find((c) => c.ready && c.attack > 0);
    if (attacker) {
      attack(game, 'ai', attacker.uid, { kind: 'hero', owner: foe });
      return { kind: 'attack', uid: attacker.uid };
    }
    const index = side.hand.findIndex(
      (id) => CARD_BY_ID[id].effect === 'damage' && canAfford(game, 'ai', id),
    );
    if (index >= 0) {
      playCard(game, 'ai', index, { kind: 'hero', owner: foe });
      return { kind: 'spell' };
    }
  }

  // 2. Removal: spend a damage spell on a creature worth more than the spell,
  //    preferring one it kills outright.
  for (let i = 0; i < side.hand.length; i++) {
    const card = CARD_BY_ID[side.hand[i]];
    if (card.effect !== 'damage' || !canAfford(game, 'ai', card.id)) continue;
    const prey = [...game.sides[foe].board]
      .filter((c) => !c.wardUp && creatureValue(c) >= 6)
      .sort((a, b) => creatureValue(b) - creatureValue(a))[0];
    if (prey && (prey.health <= card.amount || sloppy)) {
      playCard(game, 'ai', i, { kind: 'creature', owner: foe, uid: prey.uid });
      return { kind: 'spell' };
    }
  }

  // 3. Sweep when the player's board is wide and ahead.
  const sweepIndex = side.hand.findIndex(
    (id) => CARD_BY_ID[id].effect === 'sweep' && canAfford(game, 'ai', id),
  );
  if (
    sweepIndex >= 0 &&
    game.sides[foe].board.length >= 3 &&
    boardPower(game, foe) > boardPower(game, 'ai') + 2
  ) {
    playCard(game, 'ai', sweepIndex);
    return { kind: 'spell' };
  }

  // 4. Develop: play the most expensive affordable creature, then utility.
  const playable = side.hand
    .map((id, index) => ({ card: CARD_BY_ID[id], index }))
    .filter(({ card }) => canAfford(game, 'ai', card.id));
  const creatures = playable
    .filter(({ card }) => card.kind === 'creature')
    .sort((a, b) => (b.card.cost - a.card.cost) || ((b.card.attack || 0) - (a.card.attack || 0)));
  if (creatures.length > 0 && side.board.length < 5) {
    const pick = sloppy && creatures.length > 1 ? creatures[1] : creatures[0];
    playCard(game, 'ai', pick.index);
    return { kind: 'play', cardId: pick.card.id };
  }
  const drawIndex = playable.find(({ card }) => card.effect === 'draw');
  if (drawIndex) {
    playCard(game, 'ai', drawIndex.index);
    return { kind: 'spell' };
  }
  const healIndex = playable.find(({ card }) => card.effect === 'heal');
  if (healIndex && side.hero.health <= 10) {
    playCard(game, 'ai', healIndex.index);
    return { kind: 'spell' };
  }
  const buffIndex = playable.find(({ card }) => card.effect === 'buff');
  if (buffIndex && side.board.length > 0) {
    const best = [...side.board].sort((a, b) => creatureValue(b) - creatureValue(a))[0];
    playCard(game, 'ai', buffIndex.index, { kind: 'creature', owner: 'ai', uid: best.uid });
    return { kind: 'spell' };
  }

  // 5. Attack: favourable trades first (kill and survive, or trade up),
  //    otherwise send the damage at the hero.
  const attackers = side.board.filter((c) => c.ready && c.attack > 0);
  if (attackers.length > 0) {
    const targets = attackTargets(game, 'ai');
    let best = null;
    for (const attacker of attackers) {
      for (const target of targets) {
        let score = 0;
        if (target.kind === 'hero') {
          // Aggressive: face damage is the Admiral's favourite currency,
          // and it smells blood when the Warden is low.
          score = attacker.attack * 2.3;
          if (game.sides[foe].hero.health <= 14) score += attacker.attack * 1.2;
        } else {
          const defender = findCreature(game, target);
          if (!defender) continue;
          const kills = !defender.wardUp && attacker.attack >= defender.health;
          const dies = defender.attack >= attacker.health && !attacker.wardUp;
          score = (kills ? creatureValue(defender) : attacker.attack)
            - (dies ? creatureValue(attacker) * 0.8 : 0);
          if (defender.keywords.includes('guard')) score += 2;
        }
        if (!best || score > best.score) best = { attacker, target, score };
      }
    }
    if (best && best.score > 0) {
      attack(game, 'ai', best.attacker.uid, best.target);
      return { kind: 'attack', uid: best.attacker.uid };
    }
    // Nothing profitable: still swing at the hero if the way is open.
    const heroOpen = targets.some((t) => t.kind === 'hero');
    if (heroOpen) {
      attack(game, 'ai', attackers[0].uid, { kind: 'hero', owner: foe });
      return { kind: 'attack', uid: attackers[0].uid };
    }
    // A Guard blocks everything: throw the smallest attacker at it.
    const guard = targets
      .map((t) => findCreature(game, t))
      .filter(Boolean)
      .sort((a, b) => a.health - b.health)[0];
    if (guard) {
      const smallest = [...attackers].sort((a, b) => a.attack - b.attack)[0];
      attack(game, 'ai', smallest.uid, { kind: 'creature', owner: foe, uid: guard.uid });
      return { kind: 'attack', uid: smallest.uid };
    }
  }

  // 6. Hero power with leftover mana, then end the turn.
  if (!side.powerUsed && side.mana >= side.hero.powerCost && !sloppy) {
    useHeroPower(game, 'ai');
    return { kind: 'power' };
  }
  return null;
}

export function aiWantsTarget(card) {
  return needsTarget(card);
}
