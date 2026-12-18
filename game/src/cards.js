// TIDEBOUND card pool. Two courts share one sea: the Tidewardens who keep the
// lanterns lit, and the Hollow Fleet that sails under them. Every card is an
// original invention for this game: a cost in mana, and for creatures an
// attack and a health value, plus at most two keywords.
//
// Keywords:
//   guard  - enemies must attack this creature before anything behind it
//   swift  - may attack on the turn it is played
//   drain  - damage it deals also heals its hero
//   ward   - ignores the first damage it would take, then the ward breaks
//   spark  - deals its spark damage to the enemy hero when played
//   mend   - heals its hero for its mend amount when played

export const KEYWORDS = {
  guard: { label: 'Guard', blurb: 'Enemies must attack this first.' },
  swift: { label: 'Swift', blurb: 'Can attack the turn it is played.' },
  drain: { label: 'Drain', blurb: 'Its damage heals your hero.' },
  ward: { label: 'Ward', blurb: 'Ignores the first damage it takes.' },
  spark: { label: 'Spark', blurb: 'Burns the enemy hero when played.' },
  mend: { label: 'Mend', blurb: 'Heals your hero when played.' },
};

function creature(id, name, court, cost, attack, health, keywords, text, glyph, hue) {
  return { id, name, court, kind: 'creature', cost, attack, health, keywords, text, glyph, hue };
}

function spell(id, name, court, cost, effect, amount, text, glyph, hue) {
  return { id, name, court, kind: 'spell', cost, effect, amount, keywords: [], text, glyph, hue };
}

export const CARDS = [
  // ---- The Tidewardens (the player's court) ----
  creature('lantern-eel', 'Lantern Eel', 'tide', 1, 2, 1, ['swift'],
    'It swims toward every light it sees, including yours.', '≋', 174),
  creature('reef-squire', 'Reef Squire', 'tide', 1, 1, 3, ['guard'],
    'First to the wall, last to leave it.', '◆', 196),
  creature('gull-corsair', 'Gull Corsair', 'tide', 2, 3, 2, [],
    'Steals chips, hats and occasionally whole ships.', '✦', 205),
  creature('kelp-shaman', 'Kelp Shaman', 'tide', 2, 2, 3, ['mend'],
    'Mend 3. The tide provides, eventually.', '❧', 152),
  creature('brine-knight', 'Brine Knight', 'tide', 3, 3, 4, ['guard'],
    'Her armour is rust, salt and stubbornness.', '♜', 214),
  creature('storm-petrel', 'Storm Petrel', 'tide', 3, 4, 2, ['swift'],
    'Arrives with the weather. Leaves before the bill.', '➤', 226),
  creature('pearl-golem', 'Pearl Golem', 'tide', 4, 3, 7, ['ward'],
    'A century of oysters, standing up at once.', '●', 268),
  creature('tide-archer', 'Tide Archer', 'tide', 4, 4, 4, ['spark'],
    'Spark 2. She aims at the horizon and hits it.', '➶', 188),
  creature('captain-sella', 'Captain Sella', 'tide', 5, 5, 5, ['drain'],
    'Every wound she deals closes one of her own.', '⚓', 160),
  creature('leviathan-pup', 'Leviathan Pup', 'tide', 6, 7, 6, [],
    'Still growing. The harbour has been notified.', '♞', 232),
  creature('mother-of-tides', 'Mother of Tides', 'tide', 8, 8, 9, ['guard', 'drain'],
    'The sea does not knock. It simply comes in.', '♛', 246),
  spell('riptide', 'Riptide', 'tide', 2, 'damage', 3,
    'Deal 3 damage to any creature or hero.', '↯', 199),
  spell('mending-rain', 'Mending Rain', 'tide', 2, 'heal', 6,
    'Restore 6 health to your hero.', '☂', 158),
  spell('undertow', 'Undertow', 'tide', 3, 'sweep', 2,
    'Deal 2 damage to every enemy creature.', '≈', 218),
  spell('second-wind', 'Second Wind', 'tide', 1, 'draw', 2,
    'Draw 2 cards. Breathe. Continue.', '✿', 140),
  spell('foam-blessing', 'Blessing of Foam', 'tide', 2, 'buff', 2,
    'Give a friendly creature +2/+2.', '✧', 282),

  // ---- The Hollow Fleet (the Admiral's court) ----
  creature('drowned-thrall', 'Drowned Thrall', 'hollow', 1, 2, 1, [],
    'It remembers drowning. It holds a grudge.', '☠', 96),
  creature('barnacle-brute', 'Barnacle Brute', 'hollow', 2, 2, 4, ['guard'],
    'Half sailor, half reef, all in the way.', '⬣', 84),
  creature('wraith-sailor', 'Wraith Sailor', 'hollow', 2, 3, 2, ['swift'],
    'The rigging moves when there is no wind.', '☾', 262),
  creature('cannon-ghoul', 'Cannon Ghoul', 'hollow', 3, 3, 3, ['spark'],
    'Spark 2. He fires himself, eventually.', '✸', 24),
  creature('hull-widow', 'Hull Widow', 'hollow', 3, 2, 5, ['drain'],
    'She collects what the sea returns.', '♟', 300),
  creature('admiral-revenant', "Admiral's Revenant", 'hollow', 5, 6, 5, [],
    'Still taking orders from a drowned man.', '♝', 276),
  creature('sunken-bell', 'Sunken Bell', 'hollow', 4, 2, 8, ['guard', 'ward'],
    'It tolls for ships that have not sunk yet.', '♩', 44),
  creature('kraken-kin', 'Kraken Kin', 'hollow', 7, 8, 8, [],
    'One arm for each of your plans.', '✺', 318),
  spell('grave-current', 'Grave Current', 'hollow', 2, 'damage', 3,
    'Deal 3 damage to any creature or hero.', '↯', 96),
  spell('black-squall', 'Black Squall', 'hollow', 4, 'sweep', 3,
    'Deal 3 damage to every enemy creature.', '☁', 252),
  spell('salvage', 'Salvage', 'hollow', 2, 'draw', 2,
    'Draw 2 cards from the wreckage.', '⚒', 36),
];

export const CARD_BY_ID = Object.fromEntries(CARDS.map((card) => [card.id, card]));

// Decks are lists of card ids. Both courts run 26 cards with a curve that
// rewards holding a Guard in front of something worth protecting.
export const TIDE_DECK = [
  'lantern-eel', 'lantern-eel', 'reef-squire', 'reef-squire', 'second-wind',
  'gull-corsair', 'gull-corsair', 'kelp-shaman', 'kelp-shaman', 'riptide',
  'riptide', 'brine-knight', 'brine-knight', 'storm-petrel', 'storm-petrel',
  'foam-blessing', 'pearl-golem', 'tide-archer', 'tide-archer', 'undertow',
  'mending-rain', 'captain-sella', 'captain-sella', 'leviathan-pup',
  'leviathan-pup', 'mother-of-tides',
];

export const HOLLOW_DECK = [
  'drowned-thrall', 'drowned-thrall', 'drowned-thrall', 'barnacle-brute',
  'barnacle-brute', 'wraith-sailor', 'wraith-sailor', 'salvage', 'salvage',
  'grave-current', 'grave-current', 'cannon-ghoul', 'cannon-ghoul',
  'hull-widow', 'hull-widow', 'sunken-bell', 'sunken-bell', 'black-squall',
  'admiral-revenant', 'admiral-revenant', 'admiral-revenant', 'kraken-kin',
  'kraken-kin', 'barnacle-brute', 'wraith-sailor', 'grave-current',
];

export const HEROES = {
  player: {
    name: 'Warden of the Low Tide',
    title: 'Keeper of the last lantern',
    powerName: 'Tidecall',
    powerText: 'Deal 1 damage to the enemy hero and restore 1 health to yours.',
    powerCost: 2,
    glyph: '⚓',
  },
  ai: {
    name: 'The Hollow Admiral',
    title: 'Commander of the drowned fleet',
    powerName: 'Dead Calm',
    powerText: 'Deal 1 damage to the enemy hero and restore 1 health to yours.',
    powerCost: 2,
    glyph: '☠',
  },
};

export const SPARK_DAMAGE = 2;
export const MEND_AMOUNT = 3;
