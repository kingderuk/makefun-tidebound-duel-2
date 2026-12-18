// TIDEBOUND table controller: owns the live game, translates clicks and keys
// into engine moves, animates the Admiral's turn one decision at a time, and
// stages deterministic boards for screenshots (?shot=title|play|late|win).

import { CARD_BY_ID } from './cards.js';
import {
  attack, concede, makeRng, needsTarget, newGame, playCard, startTurn, useHeroPower,
} from './engine.js';
import { aiStep } from './ai.js';
import { endHtml, helpHtml, render, titleHtml } from './render.js';
import { isMuted, sounds, toggleMute } from './audio.js';

const els = {
  stage: document.getElementById('stage'),
  turnLabel: document.getElementById('turn-label'),
  message: document.getElementById('message'),
  aiHero: document.getElementById('ai-hero'),
  aiBoard: document.getElementById('ai-board'),
  playerBoard: document.getElementById('player-board'),
  playerPanel: document.getElementById('player-panel'),
  hand: document.getElementById('hand'),
  powerBtn: document.getElementById('power-btn'),
  endTurn: document.getElementById('end-turn'),
  scoreBox: document.getElementById('score-box'),
  log: document.getElementById('log'),
  status: document.getElementById('status'),
  titleOverlay: document.getElementById('title-overlay'),
  endOverlay: document.getElementById('end-overlay'),
  helpOverlay: document.getElementById('help-overlay'),
  soundBtn: document.getElementById('sound-btn'),
};

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed')) || 7;

let difficulty = 'admiral';
let game = newGame({ seed: shot ? seed : Date.now(), difficulty });
const ui = {
  mode: 'idle', // idle | attacking | targeting
  selectedHand: null,
  selectedAttacker: null,
  pendingCard: null,
  pendingHandIndex: null,
  justPlayed: null,
  message: 'The tide is coming in.',
};
let aiTimer = null;

function draw() {
  render(game, ui, els);
}

function say(text) {
  ui.message = text;
}

function resetSelection() {
  ui.mode = 'idle';
  ui.selectedHand = null;
  ui.selectedAttacker = null;
  ui.pendingCard = null;
  ui.pendingHandIndex = null;
}

function heroHealths() {
  return [game.sides.player.hero.health, game.sides.ai.hero.health];
}

function floatOver(owner, text, colour) {
  const portrait = els.stage.querySelector(`[data-hero="${owner}"]`);
  if (!portrait) return;
  const stageRect = els.stage.getBoundingClientRect();
  const rect = portrait.getBoundingClientRect();
  const scale = stageRect.width / 1280;
  const el = document.createElement('div');
  el.className = 'float-text';
  el.textContent = text;
  el.style.color = colour;
  el.style.left = `${(rect.left - stageRect.left) / scale + 6}px`;
  el.style.top = `${(rect.top - stageRect.top) / scale - 8}px`;
  els.stage.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

function showHealthChanges(before) {
  const after = heroHealths();
  const owners = ['player', 'ai'];
  after.forEach((health, i) => {
    const delta = health - before[i];
    if (delta < 0) {
      floatOver(owners[i], `${delta}`, '#ff8a7a');
      els.stage.classList.remove('shake');
      void els.stage.offsetWidth;
      els.stage.classList.add('shake');
    }
    if (delta > 0) floatOver(owners[i], `+${delta}`, '#6fe3a5');
  });
}

function checkEnded() {
  if (game.phase !== 'ended') return false;
  resetSelection();
  els.endOverlay.innerHTML = endHtml(game);
  els.endOverlay.classList.remove('hidden');
  document.getElementById('again-btn').addEventListener('click', () => startDuel());
  if (!shot) (game.winner === 'player' ? sounds.victory : sounds.defeat)();
  say(game.winner === 'player' ? 'The lantern holds.' : 'The tide takes all.');
  draw();
  return true;
}

function beginPlayerTurn(first = false) {
  startTurn(game, 'player');
  resetSelection();
  say(first
    ? 'Your move. Play a card, then end your turn.'
    : `Turn ${game.turn}. The lantern is yours to defend.`);
  if (!first) sounds.turn();
  draw();
  checkEnded();
}

function runAiTurn() {
  const rng = makeRng(Date.now() % 100000);
  say('The Hollow Admiral strikes!');
  draw();
  const step = () => {
    if (game.phase === 'ended') { checkEnded(); return; }
    const before = heroHealths();
    const move = aiStep(game, rng);
    showHealthChanges(before);
    if (!move) {
      aiTimer = null;
      beginPlayerTurn();
      return;
    }
    if (move.kind === 'attack') sounds.attack();
    else if (move.kind === 'play') sounds.summon();
    else sounds.spell();
    ui.justPlayed = null;
    draw();
    if (checkEnded()) return;
    aiTimer = setTimeout(step, 430);
  };
  aiTimer = setTimeout(step, 380);
}

function endPlayerTurn() {
  if (game.phase !== 'playing' || game.active !== 'player') return;
  resetSelection();
  startTurn(game, 'ai');
  sounds.bell();
  draw();
  if (!checkEnded()) runAiTurn();
}

function startDuel() {
  if (aiTimer) clearTimeout(aiTimer);
  game = newGame({ seed: Date.now(), difficulty });
  game.phase = 'playing';
  els.titleOverlay.classList.add('hidden');
  els.endOverlay.classList.add('hidden');
  game.log = ['The Hollow Fleet slides into the harbour mouth.', 'Light the lanterns. Hold the wall.'];
  beginPlayerTurn(true);
}

function tryPlayHand(index) {
  if (game.phase !== 'playing' || game.active !== 'player') return;
  const cardId = game.sides.player.hand[index];
  if (!cardId) return;
  const card = CARD_BY_ID[cardId];
  if (game.sides.player.mana < card.cost) {
    say(`${card.name} costs ${card.cost} mana — you have ${game.sides.player.mana}.`);
    draw();
    return;
  }
  if (needsTarget(card)) {
    ui.mode = 'targeting';
    ui.selectedHand = index;
    ui.pendingCard = cardId;
    ui.pendingHandIndex = index;
    ui.selectedAttacker = null;
    say(card.effect === 'buff'
      ? `Choose a friendly creature for ${card.name}.`
      : `Choose a target for ${card.name} — a creature or the Admiral.`);
    draw();
    return;
  }
  const before = heroHealths();
  const result = playCard(game, 'player', index);
  if (!result.ok) {
    say(`Cannot play ${card.name}: ${result.reason}.`);
  } else {
    ui.justPlayed = result.creature ? result.creature.uid : null;
    if (card.kind === 'creature') sounds.summon();
    else if (card.effect === 'heal') sounds.heal();
    else if (card.effect === 'draw') sounds.draw();
    else sounds.spell();
    say(`${card.name} joins the duel.`);
  }
  resetSelection();
  showHealthChanges(before);
  draw();
  checkEnded();
}

function tryTarget(target) {
  const before = heroHealths();
  if (ui.mode === 'attacking' && ui.selectedAttacker !== null) {
    const result = attack(game, 'player', ui.selectedAttacker, target);
    if (result.ok) {
      sounds.attack();
      say('Steel meets tidewater.');
    } else {
      say(result.reason === 'a Guard blocks that attack'
        ? 'A Guard blocks that attack — answer the Guard first.'
        : 'That creature cannot attack.');
    }
  } else if (ui.mode === 'targeting' && ui.pendingHandIndex !== null) {
    const card = CARD_BY_ID[ui.pendingCard];
    const result = playCard(game, 'player', ui.pendingHandIndex, target);
    if (result.ok) {
      sounds.spell();
      say(`${card.name} finds its mark.`);
    } else {
      say(`Cannot cast ${card.name}: ${result.reason}.`);
    }
  } else {
    return;
  }
  resetSelection();
  ui.justPlayed = null;
  showHealthChanges(before);
  draw();
  checkEnded();
}

function onTableClick(event) {
  if (game.phase !== 'playing' || game.active !== 'player') return;
  const handEl = event.target.closest('[data-hand]');
  if (handEl) {
    const index = Number(handEl.dataset.hand);
    if (ui.selectedHand === index && ui.mode === 'targeting') {
      resetSelection();
      say('Your move.');
      draw();
      return;
    }
    tryPlayHand(index);
    return;
  }
  const boardEl = event.target.closest('[data-board]');
  if (boardEl) {
    const [owner, uidText] = boardEl.dataset.board.split(':');
    const uid = Number(uidText);
    if (ui.mode === 'attacking' || ui.mode === 'targeting') {
      tryTarget({ kind: 'creature', owner, uid });
      return;
    }
    if (owner === 'player') {
      const creature = game.sides.player.board.find((c) => c.uid === uid);
      if (creature && creature.ready && creature.attack > 0) {
        ui.mode = 'attacking';
        ui.selectedAttacker = uid;
        say(`${creature.name} is ready — choose what it strikes.`);
      } else if (creature) {
        say(`${creature.name} must wait until your next turn to attack.`);
      }
      draw();
    }
    return;
  }
  const heroEl = event.target.closest('[data-hero]');
  if (heroEl && (ui.mode === 'attacking' || ui.mode === 'targeting')) {
    tryTarget({ kind: 'hero', owner: heroEl.dataset.hero });
    return;
  }
  if (ui.mode !== 'idle') {
    resetSelection();
    say('Your move.');
    draw();
  }
}

els.stage.addEventListener('click', onTableClick);
els.endTurn.addEventListener('click', endPlayerTurn);
els.powerBtn.addEventListener('click', () => {
  if (game.phase !== 'playing' || game.active !== 'player') return;
  const before = heroHealths();
  const result = useHeroPower(game, 'player');
  if (result.ok) {
    sounds.heal();
    say('Tidecall: the sea stings the Admiral and mends you.');
  } else {
    say(`Tidecall is not ready: ${result.reason}.`);
  }
  showHealthChanges(before);
  draw();
  checkEnded();
});
document.getElementById('concede-btn').addEventListener('click', () => {
  if (game.phase !== 'playing') return;
  concede(game, 'player');
  sounds.bell();
  checkEnded();
});
document.getElementById('restart-btn').addEventListener('click', () => {
  if (aiTimer) clearTimeout(aiTimer);
  els.endOverlay.classList.add('hidden');
  showTitle();
});
document.getElementById('help-btn').addEventListener('click', () => {
  els.helpOverlay.innerHTML = helpHtml();
  els.helpOverlay.classList.remove('hidden');
  document.getElementById('help-close').addEventListener('click', () => {
    els.helpOverlay.classList.add('hidden');
  });
});
els.soundBtn.addEventListener('click', () => {
  els.soundBtn.textContent = toggleMute() ? 'Sound off' : 'Sound on';
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    els.helpOverlay.classList.add('hidden');
    resetSelection();
    say('Your move.');
    draw();
  } else if (event.key === ' ' || event.key === 'Enter') {
    if (game.phase === 'title') startDuel();
    else endPlayerTurn();
    event.preventDefault();
  } else if (event.key >= '1' && event.key <= '8') {
    tryPlayHand(Number(event.key) - 1);
  } else if (event.key.toLowerCase() === 'h') {
    document.getElementById('help-btn').click();
  } else if (event.key.toLowerCase() === 'm') {
    els.soundBtn.click();
  }
});

function showTitle() {
  game.phase = 'title';
  els.titleOverlay.innerHTML = titleHtml(difficulty);
  els.titleOverlay.classList.remove('hidden');
  els.titleOverlay.querySelectorAll('[data-difficulty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      difficulty = btn.dataset.difficulty;
      showTitle();
    });
  });
  document.getElementById('start-btn').addEventListener('click', startDuel);
  draw();
}

// ---- Screenshot staging: real engine moves into a mid-duel position, so
// every screenshot is the game itself, never a mock-up. ----
function stageBoard({ turn, playerBoard, aiBoard, playerHand, aiHandCount, mana, crystals, playerHp, aiHp, log, message, stats }) {
  game.phase = 'playing';
  game.turn = turn;
  game.active = 'player';
  const put = (owner, cardId, ready, health) => {
    const side = game.sides[owner];
    side.mana = 99;
    side.hand = [cardId];
    const result = playCard(game, owner, 0);
    if (result.creature) {
      result.creature.ready = ready;
      if (health) result.creature.health = health;
    }
  };
  playerBoard.forEach(([id, ready, health]) => put('player', id, ready, health));
  aiBoard.forEach(([id, ready, health]) => put('ai', id, ready, health));
  game.sides.player.hand = [...playerHand];
  game.sides.ai.hand = game.sides.ai.deck.splice(0, aiHandCount);
  game.sides.player.manaCrystals = crystals;
  game.sides.player.mana = mana;
  game.sides.ai.manaCrystals = crystals;
  game.sides.ai.mana = 0;
  game.sides.player.hero.health = playerHp;
  game.sides.ai.hero.health = aiHp;
  game.sides.player.deck = game.sides.player.deck.slice(0, 15);
  game.sides.ai.deck = game.sides.ai.deck.slice(0, 14);
  game.log = log;
  game.stats = stats;
  say(message);
}

function stageShot(name) {
  if (name === 'play' || name === 'title') {
    stageBoard({
      turn: 5,
      playerBoard: [['brine-knight', true], ['gull-corsair', true], ['kelp-shaman', false]],
      aiBoard: [['barnacle-brute', false], ['wraith-sailor', false], ['cannon-ghoul', false]],
      playerHand: ['storm-petrel', 'riptide', 'pearl-golem', 'second-wind', 'captain-sella'],
      aiHandCount: 4, mana: 4, crystals: 5, playerHp: 26, aiHp: 24,
      log: [
        'The Hollow Fleet slides into the harbour mouth.',
        'Warden of the Low Tide plays Brine Knight (3/4).',
        "The Hollow Admiral plays Barnacle Brute (2/4).",
        'Cannon Ghoul burns the Warden for 2.',
        'Kelp Shaman mends the Warden for 3.',
      ],
      message: 'Your move — a Guard blocks the Admiral. Answer it, or strike around it.',
      stats: { playerDamage: 6, aiDamage: 4, cardsPlayed: 5, creaturesLost: 2 },
    });
  } else if (name === 'late' || name === 'win' || name === 'lose') {
    stageBoard({
      turn: 9,
      playerBoard: [['mother-of-tides', true], ['captain-sella', true, 3], ['pearl-golem', true], ['storm-petrel', true]],
      aiBoard: [['kraken-kin', false, 6], ['admiral-revenant', false], ['sunken-bell', false], ['hull-widow', false, 4]],
      playerHand: ['leviathan-pup', 'undertow', 'mending-rain'],
      aiHandCount: 3, mana: 7, crystals: 9, playerHp: 11, aiHp: 9,
      log: [
        'Mother of Tides rises over the harbour wall.',
        "Admiral's Revenant trades blows with Captain Sella.",
        "Sunken Bell's ward shatters, sparing it from Riptide.",
        'Kraken Kin strikes the Warden for 8.',
        'Captain Sella drains the Hollow Admiral.',
      ],
      message: 'Nine turns in. One good swing ends this — whose?',
      stats: { playerDamage: 21, aiDamage: 19, cardsPlayed: 14, creaturesLost: 11 },
    });
    if (name === 'win') {
      game.sides.ai.hero.health = 0;
      game.winner = 'player';
      game.phase = 'ended';
      game.stats.playerDamage = 30;
    }
    if (name === 'lose') {
      game.sides.player.hero.health = 0;
      game.winner = 'ai';
      game.phase = 'ended';
    }
  }
}

function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  els.stage.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);
fitStage();

if (shot) {
  stageShot(shot);
  if (shot === 'title') showTitle();
  else if (shot === 'win' || shot === 'lose') checkEnded();
  draw();
} else {
  stageShot('play');
  showTitle();
}
