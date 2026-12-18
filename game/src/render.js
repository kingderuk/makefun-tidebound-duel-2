// TIDEBOUND rendering. The whole table is redrawn from engine state after
// every move; cards are DOM elements so their names, costs and numbers stay
// crisp at any size. Selection state lives in the UI object main.js owns.

import { CARD_BY_ID, KEYWORDS } from './cards.js';
import { attackTargets } from './engine.js';

function esc(text) {
  return String(text).replace(/[&<>"]/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
  }[ch]));
}

function artStyle(hue) {
  return `background: linear-gradient(160deg, hsl(${hue} 78% 56%), hsl(${(hue + 38) % 360} 82% 34%));`;
}

function keywordLine(keywords) {
  return keywords.map((k) => `<span class="kw">${KEYWORDS[k].label}</span>`).join(' ');
}

export function handCardHtml(card, index, ui, playable) {
  const classes = ['card', 'hand-card'];
  if (playable) classes.push('playable');
  else classes.push('unaffordable');
  if (ui.selectedHand === index) classes.push('selected');
  const stats = card.kind === 'creature'
    ? `<div class="stat atk">${card.attack}</div><div class="stat hp">${card.health}</div>`
    : '';
  return `<div class="${classes.join(' ')}" data-hand="${index}" title="${esc(card.text)}">
    <div class="cost-gem">${card.cost}</div>
    <div class="key-hint">${index + 1}</div>
    <div class="art" style="${artStyle(card.hue)}">${card.glyph}</div>
    <div class="name">${esc(card.name)}</div>
    <div class="keywords">${keywordLine(card.keywords) || (card.kind === 'spell' ? 'Spell' : '')}</div>
    <div class="text">${esc(card.text)}</div>
    ${stats}
  </div>`;
}

export function boardCardHtml(creature, owner, ui, game) {
  const classes = ['card', 'board-card'];
  const mine = owner === 'player';
  const myTurn = game.phase === 'playing' && game.active === 'player';
  if (mine && myTurn && creature.ready && creature.attack > 0 && ui.mode === 'idle') {
    classes.push('ready');
  }
  if (mine && !creature.ready) classes.push('sleeping');
  if (ui.selectedAttacker === creature.uid) classes.push('selected');
  if (ui.mode === 'attacking' && !mine) {
    const legal = attackTargets(game, 'player');
    if (legal.some((t) => t.kind === 'creature' && t.uid === creature.uid)) {
      classes.push('targetable');
    }
  }
  if (ui.mode === 'targeting' && ui.pendingCard) {
    const card = CARD_BY_ID[ui.pendingCard];
    if (card.effect === 'damage' && !mine) classes.push('targetable');
    if (card.effect === 'buff' && mine) classes.push('friendly-target');
  }
  if (ui.justPlayed === creature.uid) classes.push('just-played');
  const wounded = creature.health < creature.maxHealth ? ' wounded' : '';
  const ward = creature.wardUp ? '<div class="ward-ring" title="Ward up">✦</div>' : '';
  return `<div class="${classes.join(' ')}" data-board="${owner}:${creature.uid}"
      title="${esc(creature.name)} — ${esc(keywordLine(creature.keywords))}">
    ${ward}
    <div class="art" style="${artStyle(creature.hue)}">${creature.glyph}</div>
    <div class="name">${esc(creature.name)}</div>
    <div class="keywords">${keywordLine(creature.keywords)}</div>
    <div class="stat atk">${creature.attack}</div>
    <div class="stat hp${wounded}">${creature.health}</div>
  </div>`;
}

function manaHtml(side) {
  let gems = '';
  for (let i = 0; i < side.manaCrystals; i++) {
    gems += `<div class="gem${i < side.mana ? '' : ' spent'}"></div>`;
  }
  return `<div class="mana-row"><span class="mana-text">${side.mana}/${side.manaCrystals}</span>${gems}</div>`;
}

function heroStripHtml(game, owner, ui) {
  const side = game.sides[owner];
  const court = owner === 'player' ? 'tide' : 'hollow';
  const low = side.hero.health <= 10 ? ' low' : '';
  const targetable = owner === 'ai' && (
    (ui.mode === 'attacking' && attackTargets(game, 'player').some((t) => t.kind === 'hero'))
    || (ui.mode === 'targeting' && ui.pendingCard && CARD_BY_ID[ui.pendingCard].effect === 'damage')
  );
  const backs = owner === 'ai'
    ? `<div class="hand-backs">${side.hand.map(() => '<div class="card-back">☾</div>').join('')}</div>`
    : '';
  return `<div class="portrait ${court}" data-hero="${owner}">${side.hero.glyph}</div>
    <div>
      <div class="hero-name">${esc(side.hero.name)}</div>
      <div class="hero-title">${esc(side.hero.title)}</div>
    </div>
    <div class="hp-badge${low}"><span class="heart">♥</span><span class="hp">${side.hero.health}</span></div>
    ${manaHtml(side)}
    ${backs}
    <div class="deck-count"><b>${side.deck.length}</b>cards in deck</div>`;
}

export function render(game, ui, els) {
  const player = game.sides.player;
  const ai = game.sides.ai;

  els.turnLabel.innerHTML = game.phase === 'playing'
    ? `Turn <b>${game.turn}</b> · ${game.active === 'player' ? 'your move' : 'the Admiral moves'} · ${game.difficulty === 'story' ? 'Story' : 'Admiral'} difficulty`
    : '';
  els.message.textContent = ui.message;

  els.aiHero.className = `hero-strip${ui.mode !== 'idle' && attackTargets(game, 'player').some((t) => t.kind === 'hero') ? ' targetable' : ''}`;
  els.aiHero.innerHTML = heroStripHtml(game, 'ai', ui);
  els.playerPanel.innerHTML = `<div class="hero-strip" style="height:auto">
      <div class="portrait tide" data-hero="player">${player.hero.glyph}</div>
      <div>
        <div class="hero-name" style="font-size:16px">${esc(player.hero.name)}</div>
        <div class="hp-badge${player.hero.health <= 10 ? ' low' : ''}" style="margin:4px 0 0">
          <span class="heart">♥</span><span class="hp">${player.hero.health}</span>
        </div>
      </div>
    </div>
    <div style="margin-top:6px">${manaHtml(player)}</div>
    <div style="color:var(--dim);font-size:12.5px;margin-top:4px">Deck: ${player.deck.length} cards · Hand: ${player.hand.length}</div>`;

  els.aiBoard.innerHTML = ai.board.length
    ? ai.board.map((c) => boardCardHtml(c, 'ai', ui, game)).join('')
    : '<div class="board-empty">— the Hollow Fleet gathers beyond the lantern light —</div>';
  els.playerBoard.innerHTML = player.board.length
    ? player.board.map((c) => boardCardHtml(c, 'player', ui, game)).join('')
    : '<div class="board-empty">— your creatures will hold this line —</div>';

  const myTurn = game.phase === 'playing' && game.active === 'player';
  els.hand.innerHTML = player.hand
    .map((cardId, index) => handCardHtml(
      CARD_BY_ID[cardId], index, ui,
      myTurn && player.mana >= CARD_BY_ID[cardId].cost,
    ))
    .join('');

  const power = player.hero;
  els.powerBtn.disabled = !myTurn || player.powerUsed || player.mana < power.powerCost;
  els.powerBtn.innerHTML = `<span class="power-name">${esc(power.powerName)}</span>
    <span class="power-cost">◆ ${power.powerCost}</span>
    <div class="power-text">${esc(power.powerText)}${player.powerUsed ? ' (used this turn)' : ''}</div>`;
  els.endTurn.disabled = !myTurn;
  els.endTurn.textContent = game.active === 'ai' && game.phase === 'playing'
    ? 'ADMIRAL MOVES…' : 'END TURN';

  els.scoreBox.innerHTML = `
    <div class="score-line"><span>Your health</span><b>${player.hero.health} / ${player.hero.maxHealth}</b></div>
    <div class="score-line"><span>Admiral's health</span><b>${ai.hero.health} / ${ai.hero.maxHealth}</b></div>
    <div class="score-line"><span>Damage dealt</span><b>${game.stats.playerDamage}</b></div>
    <div class="score-line"><span>Cards played</span><b>${game.stats.cardsPlayed}</b></div>`;
  els.log.innerHTML = game.log.map((line) => `<div>${esc(line)}</div>`).join('');
  els.log.scrollTop = els.log.scrollHeight;
  els.status.textContent = ui.message;
}

export function titleHtml(difficulty) {
  return `<div class="overlay-card">
    <div class="game-title">TIDEBOUND</div>
    <div class="game-subtitle">Duel of the Drowned Court</div>
    <p class="lore">The last lantern on the harbour wall is guttering, and the Hollow Fleet
      is coming in with the tide to put it out. Hold the line with reef knights, storm
      petrels and one very large puppy — or watch the dark take the port.</p>
    <div class="versus">
      <div class="duelist"><div class="glyph">⚓</div>
        <div class="who">Warden of the Low Tide</div>
        <div class="what">You. 30 health, a deck of Tidewardens, and the Tidecall hero power.</div></div>
      <div class="vs">versus</div>
      <div class="duelist"><div class="glyph">☠</div>
        <div class="who">The Hollow Admiral</div>
        <div class="what">A drowned commander who trades, sweeps and finishes with intent.</div></div>
    </div>
    <div class="howto">
      <div><b>1 · Play cards</b>Click a glowing card in your hand. Mana grows by one each turn, up to 10.</div>
      <div><b>2 · Attack</b>Click a ready creature (green ring), then its target. Guards must be answered first.</div>
      <div><b>3 · Win</b>Reduce the Admiral to 0 health before the tide does the same to you.</div>
    </div>
    <div class="difficulty-row">
      <button class="difficulty-btn${difficulty === 'story' ? ' chosen' : ''}" data-difficulty="story" type="button">Story — Admiral at 24 health</button>
      <button class="difficulty-btn${difficulty === 'admiral' ? ' chosen' : ''}" data-difficulty="admiral" type="button">Admiral — the full duel</button>
    </div>
    <button class="big-btn" id="start-btn" type="button">BEGIN THE DUEL</button>
  </div>`;
}

export function endHtml(game) {
  const won = game.winner === 'player';
  return `<div class="overlay-card">
    <div class="end-title ${won ? 'win' : 'lose'}">${won ? 'THE LANTERN HOLDS' : 'THE TIDE TAKES ALL'}</div>
    <p class="lore">${won
      ? 'The Hollow Fleet breaks against the harbour wall and slides back into the dark. Somewhere below, the Admiral is already shuffling for a rematch.'
      : 'The last lantern gutters and dies. The harbour belongs to the Hollow Fleet now — but the tide, as always, will come back in.'}</p>
    <div class="end-stats">
      <div class="stat-box"><b>${game.turn}</b><span>turns</span></div>
      <div class="stat-box"><b>${game.stats.playerDamage}</b><span>damage dealt</span></div>
      <div class="stat-box"><b>${game.stats.cardsPlayed}</b><span>cards played</span></div>
      <div class="stat-box"><b>${game.sides.player.hero.health}</b><span>health left</span></div>
      <div class="stat-box"><b>${won ? '★ VICTORY ★' : '☠ DEFEAT'}</b><span>${won ? 'the harbour is safe' : 'the fleet sails on'}</span></div>
    </div>
    <button class="big-btn" id="again-btn" type="button">DUEL AGAIN</button>
  </div>`;
}

export function helpHtml() {
  const rows = Object.values(KEYWORDS)
    .map((k) => `<div><b>${k.label}</b>${k.blurb}</div>`).join('');
  return `<div class="overlay-card">
    <div class="game-subtitle" style="margin-top:6px">How to play</div>
    <p class="lore"><b>Goal: reduce the Hollow Admiral from 30 health to 0.</b> Each turn you gain
      a mana crystal (up to 10), refill your mana and draw a card. Green-ringed creatures are
      ready: click one, then click its target. Creatures cannot attack the turn they are played
      unless Swift, and attacking a creature means taking its attack back.</p>
    <div class="howto" style="flex-wrap:wrap">${rows}</div>
    <div class="howto">
      <div><b>Mouse</b>Click a hand card to play it; targeted spells then ask for a target. Click a ready creature, then what it should hit.</div>
      <div><b>Keyboard</b>1–8 selects a hand card · Space ends the turn · Esc cancels · H help · M mute.</div>
      <div><b>Fatigue</b>An empty deck bites: each draw from nothing costs 1 more health than the last.</div>
    </div>
    <button class="big-btn" id="help-close" type="button">BACK TO THE DUEL</button>
  </div>`;
}
