// Deck rules shared by the deck builder, the client and the game server.
// A deck is { name, persona: cardId, platforms: [cardId x5], main: [cardId x40] } (46 cards in total).
export const RULES = { MAIN: 40, PLATFORMS: 5, MAX_COPIES: 3, MAX_PLATFORM_COPIES: 1 };

// Cards that are limited to fewer copies than the default (RULES.MAX_COPIES). Add one line per card: 'Exact Card Name': number.
// (Names are compared ignoring case and punctuation.)  Example:  'Eat a Spider': 1,
export const COPY_LIMITS = {
  'Encore Performance': 1,
  'Tenma Maemi, 30ma': 1,
  'Halloween Special': 1
};
let limitByName; // built on first use (nameKey is defined further down)
export const copyLimit = (card) => {
  limitByName ||= new Map(Object.entries(COPY_LIMITS).map(([n, v]) => [nameKey(n), v]));
  return Math.min(RULES.MAX_COPIES, limitByName.get(nameKey(card?.name)) ?? RULES.MAX_COPIES);
};

// Names are compared ignoring case, punctuation and word order ("Pippa Pipkin" = "Pipkin Pippa").
export const nameKey = (s = '') => s.toLowerCase().split(/\W+/).filter(Boolean).sort().join(' ');
// Gen 2 Upgrades that do not carry "<Persona>, <Subtitle>" in their card name.
export const UPGRADE_PERSONA = {
  'Edenia Euclase': 'Eden',
  'Fluffy Crystal Dragon': 'Eden',
  'Not a Vampire': 'Captain Camille',
  'Retired Captain': 'Captain Camille',
  'Jowol the Caretaker': 'Porcelain Maid',
  'Damiya The Maternal': 'Porcelain Maid',
  'Dad That Stepped Up': 'Porcelain Maid',
  'Scuff Cat': 'Raelice',
  'Lore Cat': 'Raelice',
  'Sweaty Tomboy': 'La Avispa Nectarina',
  'Timeline B': 'La Avispa Nectarina',
  'The Bottom Line': 'LineChu',
  'Femboy Princess': 'LineChu',
  'Bepis Addict': 'LineChu',
};
// An Upgrade named "Pipkin Pippa, Filippa" or mapped in UPGRADE_PERSONA belongs to that Persona and no other.
export const upgradeFits = (card, persona) =>
  !!persona && card.type === 'Upgrade' && Boolean(
    nameKey(card.name.split(',')[0]) === nameKey(persona.name) ||
    (UPGRADE_PERSONA[card.name] && nameKey(UPGRADE_PERSONA[card.name]) === nameKey(persona.name)) ||
    (card.playOnly?.persona && nameKey(card.playOnly.persona) === nameKey(persona.name))
  );

// A main deck card must share the persona's type (Genre) or color (Style). Platforms have neither, so they are exempt.
const key = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, ''); // "⬤︎ Purple" -> "purple", "💬 Zatsudan" -> "zatsudan"
export const normKey = key;
// "[Name]'s deck only" cards belong to that persona's deck and no other (written as a deckOnly effect).
export const personaOnly = (card, persona) => {
  if (!persona) return false;
  return !platformFits(card, persona);
};
// Which persona a restricted card belongs to, for messages.
export const personaOnlyName = (card) => (card.effects || []).find((fx) => fx.type === 'deckOnly')?.persona || card.playOnly?.persona || '';
export const fitsPersona = (card, persona) => {
  if (personaOnly(card, persona)) return false; // "[Name]'s deck only" (5.1.8)
  if (!persona) return true;
  // Rule 5.1.5 & 5.1.6: must match Persona's color or genre; missing color/genre cannot match.
  // Upgrades that do not correspond to your Persona may still be included if they match color or genre (5.1.7).
  return (!!key(card.style) && !!key(persona.style) && key(card.style) === key(persona.style)) ||
    (!!key(card.genre) && !!key(persona.genre) && key(card.genre) === key(persona.genre));
};

// "X's deck only" Platforms (Pippa's Quarters, Nasa's Dream ... and Phase Warehouse: "Phase Connect deck only").
// The rule is written on the card's data as { type: 'deckOnly', persona } or { type: 'deckOnly', affiliation: 'Phase Connect' }.
// Sakana is counted as Phase Connect here: remove it from this list if that is wrong.
export const PHASE_CONNECT = ['Pipkin Pippa', 'Utatane Nasa', 'Hakushika Iori', 'Shisui Michiru', 'Fujikura Uruka', 'Rinkou Ashelia', 'Tenma Maemi', 'Sakana'];
export const platformFits = (card, persona) => {
  const rule = (card.effects || []).find((fx) => fx.type === 'deckOnly');
  if (!rule || !persona) return true; // no restriction, or no persona chosen yet
  if (rule.persona) return nameKey(persona.name) === nameKey(rule.persona);
  if (rule.affiliation === 'Phase Connect') return PHASE_CONNECT.some((n) => nameKey(n) === nameKey(persona.name));
  return true;
};

const tally = (cards) => cards.reduce((m, c) => ((m[c.name] = (m[c.name] || 0) + 1), m), {});
const tooMany = (cards, max) => Object.entries(tally(cards)).filter(([, n]) => n > max).map(([name]) => name);
// Main deck: each card has its own limit (the default, or lower if listed in COPY_LIMITS).
const overLimit = (cards) => Object.entries(tally(cards)).filter(([name, n]) => n > copyLimit(cards.find((c) => c.name === name))).map(([name]) => `${name} (max ${copyLimit(cards.find((c) => c.name === name))})`);

// byId is a Map of card id -> card. Returns a list of problems (empty means the deck is legal).
export function validateDeck(deck, byId) {
  if (!deck || typeof deck !== 'object') return ['No deck'];
  const errors = [];
  const list = (v) => (Array.isArray(v) && v.length <= 200 ? v.map((id) => byId.get(id)) : null);
  const persona = byId.get(deck.persona);
  const plats = list(deck.platforms), main = list(deck.main);

  if (!persona || persona.type !== 'Persona') errors.push('Choose 1 Persona');

  if (!plats || plats.some((c) => !c || c.type !== 'Platform')) errors.push('Platform list has an unknown or non-Platform card');
  else {
    if (plats.length !== RULES.PLATFORMS) errors.push(`Need ${RULES.PLATFORMS} Platform cards (have ${plats.length})`);
    const dup = tooMany(plats, RULES.MAX_PLATFORM_COPIES);
    if (dup.length) errors.push(`Platform copy limit is ${RULES.MAX_PLATFORM_COPIES}: ${dup.join(', ')}`);
    const wrong = persona ? [...new Set(plats.filter((c) => !platformFits(c, persona)).map((c) => c.name))] : [];
    if (wrong.length) errors.push(`Platforms that are for another deck: ${wrong.join(', ')}`);
  }

  if (!main || main.some((c) => !c || c.type === 'Persona' || c.type === 'Platform')) errors.push('Main deck has an unknown card, a Persona or a Platform');
  else {
    if (main.length !== RULES.MAIN) errors.push(`Need ${RULES.MAIN} main deck cards (have ${main.length})`);
    const dup = overLimit(main);
    if (dup.length) errors.push(`Too many copies of: ${dup.join(', ')}`);
    const only = persona ? [...new Set(main.filter((c) => personaOnly(c, persona)).map((c) => c.name))] : [];
    if (only.length) errors.push(`Cards for another persona's deck only: ${only.slice(0, 3).join(', ')}${only.length > 3 ? ` and ${only.length - 3} more` : ''}`);
    const off = persona ? [...new Set(main.filter((c) => !personaOnly(c, persona) && !fitsPersona(c, persona)).map((c) => c.name))] : [];
    if (off.length) errors.push(`Not ${persona.name}'s type or color: ${off.slice(0, 4).join(', ')}${off.length > 4 ? ` and ${off.length - 4} more` : ''}`);
  }
  return errors;
}

// A random legal deck from the Content and Action cards that fit the persona. `shuffle` takes and returns an array.
// Pass personaId to build the deck for a specific persona; otherwise a random persona is picked.
export function randomDeck(cards, shuffle, personaId) {
  const ofType = (t) => shuffle(cards.filter((c) => c.type === t));
  const persona = personaId ? cards.find((c) => c.id === personaId) : ofType('Persona')[0];
  const pool = shuffle(cards.filter((c) => (c.type === 'Content' || c.type === 'Action' || c.type === 'Cameo') && (!c.playOnly?.persona || !persona || nameKey(c.playOnly.persona) === nameKey(persona.name)) && fitsPersona(c, persona)));
  const main = [], copies = {};
  for (let pass = 1; pass <= RULES.MAX_COPIES; pass++) {
    for (const c of pool) {
      if (main.length < RULES.MAIN && (copies[c.name] || 0) < Math.min(pass, copyLimit(c))) { main.push(c.id); copies[c.name] = pass; }
    }
  }
  return {
    name: 'Random deck',
    persona: persona?.id,
    platforms: ofType('Platform').filter((c) => platformFits(c, persona)).slice(0, RULES.PLATFORMS).map((c) => c.id),
    main,
  };
}
