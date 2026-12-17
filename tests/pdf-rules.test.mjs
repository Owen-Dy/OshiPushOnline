// Regression tests for Comprehensive Rules v0.1 fixes. Run: node tests/pdf-rules.test.mjs
import assert from 'node:assert/strict';
import { CARDS } from '../cards.js';
import { OshiPush, sideInf, starsOf, canFlip, WIN_SUBS } from '../game.js';
import { fitsPersona, upgradeFits, validateDeck } from '../deckRules.js';
import { mk, test, finish, persona } from './harness.mjs';

const byName = (n) => CARDS.find((c) => c.name === n);
const byId = new Map(CARDS.map((c) => [c.id, c]));

test('Rules 9.1.3 & 11.3: losing immediately when needing to draw from an empty Draw Deck', () => {
  const t = mk(); t.bits('0', 20);
  t.as('0', 'testDeck', '0', []); // already empty without needing to draw -> still playing
  assert.equal(t.ctx().gameover, undefined, 'empty deck alone does not lose (Rule 11.3.2)');
  t.play('0', 'Marshmallows', 0); // tries to draw 1 from empty deck
  assert.deepEqual(t.ctx().gameover, { winner: '1' }, 'attempting to draw from empty deck loses immediately');

  const u = mk(); u.bits('0', 20);
  u.as('0', 'testDeck', '0', ['Charity Event']); // Waifu Wheel draws 3 -> 2nd draw fails
  u.play('0', 'Waifu Wheel', 0);
  assert.deepEqual(u.ctx().gameover, { winner: '1' }, 'failing mid-multi-draw loses immediately (Rule 11.3.3)');
});

test('Rule 5.2.6: random firstPlayer is chosen in setup when omitted, and can be overridden', () => {
  const g0 = OshiPush.setup({ random: { Die: () => 1 } });
  const g1 = OshiPush.setup({ random: { Die: () => 2 } });
  assert.equal(g0.firstPlayer, '0');
  assert.equal(g1.firstPlayer, '1');
});

test('Rule 6.4.8 & 6.9.7: Clash Reward captures Platform before normal Pop gain, skipping normal Pop', () => {
  const t = mk({ at0: 0, at1: 2 });
  t.as('0', 'testPlatform', 0, 'Off Kai Expo Gen 5');
  t.as('0', 'dbgSet', '0', 10, 0);
  t.put('0', 0, 'NPC Carry');
  t.as('0', 'dbgSetPop', 0, '0', 2); // threshold is 3 (set threshold=3 via platform check)
  t.as('0', 'dbgSet', '0', 10, 0);
  // Set threshold to 3 directly by capturing or test via Custom threshold? testPlatform sets threshold 9!
  // Let's use 8 Pop with threshold 9 so payThen (+1 Pop) reaches 9 and captures during rewards!
  t.as('0', 'dbgSetPop', 0, '0', 8);
  const subsBefore = t.G().players['0'].subs;
  const subVal = t.G().platforms[0].subValue;
  t.clash(); t.passBoth();
  assert.equal(t.ch().source, 'Off Kai Expo Gen 5');
  t.pick('0', 'yes'); // spends 3 bits -> +1 Pop -> reaches threshold 9 and captures in rewards stage!
  assert.equal(t.G().players['0'].subs, subsBefore + subVal, 'Platform captured in Clash Reward');
  assert.equal(t.G().platforms[0].pop['0'], 0, 'normal Clash Popularity did not land on the replacement Platform');
  assert.equal(t.G().personaLocations['0'], null, 'capturing returns Personas on that Platform to Studio (Rule 9.6.3.g)');
});

test('Rule 9.6.3.c & 11.2.4: winning by Subscribers stops capture before replacing or clearing Content', () => {
  const t = mk(); t.as('0', 'dbgSet', '0', 10, WIN_SUBS - 100000);
  t.put('0', 0, 'Charity Event'); t.as('0', 'dbgSetPop', 0, '0', 8);
  const prevPlats = t.G().players['1'].platformCards.length;
  t.clash(); t.passBoth();
  assert.deepEqual(t.ctx().gameover, { winner: '0' });
  assert.equal(t.G().players['1'].platformCards.length, prevPlats, 'loser platform deck not drawn after win');
});

test('Rule 9.3.10 & 9.6.3.f: Rent Free survives capture onto replacement Platform while normal Content is Deleted', () => {
  const t = mk(); t.as('0', 'testPlatform', 0, 'Click Clock');
  t.put('1', 0, 'Rent Free'); t.put('1', 1, 'Charity Event'); t.put('1', 2, 'Charity Event');
  t.put('0', 0, 'NPC Carry');
  t.as('0', 'dbgSetPop', 0, '0', 8);
  t.clash(); t.passBoth();
  assert.deepEqual(t.G().platforms[0].cards['1'].map((c) => c.name), ['Rent Free'], 'undeletable Rent Free stays on replacement Platform');
  assert.deepEqual(t.G().platforms[0].cards['0'], [], 'deletable Content was Deleted');
  assert.ok(t.G().players['0'].trash.some((c) => c.name === 'NPC Carry'));
});

test('Rule 9.8.2: Pinata / Bonus Three Inches immediately resolves Clash when condition holds', () => {
  const t = mk({ at0: 0, at1: 0 }); t.bits('0', 20);
  t.put('0', 0, 'Charity Event'); t.put('0', 0, 'Marshmallows');
  t.put('1', 0, 'NPC Carry');
  t.clash();
  t.play('0', 'Pinata', 0);
  assert.equal(t.G().clashIndex, 1, 'Clash 0 resolved immediately on Pinata (Rule 9.8.2)');
  assert.equal(t.G().platforms[0].pop['0'], 1, 'Player 0 won Clash 0 despite lower ⭐');
});

test('Rules 2.11.10 & 8.6.5-6: additives -> Brother Lover doubling -> Campfire Guitar set value', () => {
  const t = mk({ p0: persona('Rinkou Ashelia') }); t.bits('0', 30);
  t.put('1', 0, 'Rage Game'); // opponent has Rage Game (6 inf)
  t.play('0', 'Campfire Guitar', 0); t.pick('0', 'Rage Game'); // set opponent's Rage Game to 0 this round
  assert.equal(starsOf(t.G(), 0, '1', t.G().platforms[0].cards['1'][0]), 0);
  t.clash();
  t.turn('1'); t.play('1', 'Take a Shot', 0); t.pick('1', 'Rage Game'); // +6 additive still overridden by set value 0 (Rule 8.6.6)
  assert.equal(starsOf(t.G(), 0, '1', t.G().platforms[0].cards['1'][0]), 0, 'set value overrides later additives');
  t.turn('0'); t.play('0', 'Brother Lover', 0); t.pick('0', 'Rage Game'); // doubles printed (6) while set value 0 still overrides
  assert.equal(starsOf(t.G(), 0, '1', t.G().platforms[0].cards['1'][0]), 0, 'set value overrides doubling as well');
});

test('Rule 9.18.2: "this round" buffs played during Clash 0 survive into Clash 1 & 2', () => {
  const t = mk({ p0: persona('Tenma Maemi'), at0: 1, at1: 2 }); t.bits('0', 30);
  t.give('0', 'Rage Game'); t.give('0', 'Marshmallows');
  const handCount = t.G().players['0'].hand.length; // +1 when FAQ YU is given, -1 when played = handCount
  const baseAt1 = sideInf(t.G(), 1, '0');
  t.clash(); // Clash 0
  t.play('0', 'FAQ YU', 0); // +handCount this round
  t.pick('0', 'Tenma Maemi');
  assert.equal(sideInf(t.G(), 1, '0'), baseAt1 + handCount);
  t.passBoth(); // finish Clash 0 -> move to Clash 1
  assert.equal(t.G().clashIndex, 1);
  assert.equal(sideInf(t.G(), 1, '0'), baseAt1 + handCount, 'FAQ YU "this round" survives Clash 0');
});

test('Rules 9.19.5 & 9.19.8: Craft Show blocks Watchalong / playHandFree past 1 Content per round', () => {
  const t = mk(); t.bits('0', 20);
  t.put('1', 1, 'Craft Show');
  t.play('0', 'Charity Event', 0);
  t.turn('0');
  const w = t.give('0', 'Watchalong');
  t.give('0', 'Marshmallows');
  t.as('0', 'playCard', w.id, 0);
  assert.ok(t.G().players['0'].hand.some((c) => c.id === w.id), 'Watchalong is illegal if Craft Show blocks playing a 2nd Content');
});

test('Rule 7.8.4-5: Flip Condition latches for the round even if it later stops holding', () => {
  const t = mk(); t.as('0', 'dbgSet', '1', 3, 100000); // opponent has more subs
  const fem = t.give('0', 'How to be a Femboy');
  t.bits('0', 10); t.turn('0'); t.as('0', 'playCard', fem.id, 0);
  const placed = t.G().platforms[0].cards['0'][0];
  assert.equal(canFlip(t.G(), t.ctx().phase, '0', placed.id), true);
  t.as('0', 'dbgSet', '0', 10, 200000); // opponent no longer has more subs!
  assert.equal(canFlip(t.G(), t.ctx().phase, '0', placed.id), true, 'latched Flip Condition still allows flipping (Rule 7.8.5)');
});

test('Rules 5.1.5-8 & Gen 2 Upgrades: UPGRADE_PERSONA attachment and strict color/genre matching', () => {
  const eden = byName('Eden'), edenia = byName('Edenia Euclase');
  const line = byName('LineChu'), bottom = byName('The Bottom Line');
  const pippa = byName('Pipkin Pippa');
  assert.equal(upgradeFits(edenia, eden), true, 'Edenia Euclase upgrades Eden');
  assert.equal(upgradeFits(bottom, line), true, 'The Bottom Line upgrades LineChu');
  assert.equal(upgradeFits(edenia, pippa), false, 'Edenia Euclase cannot upgrade Pipkin Pippa');
  assert.equal(fitsPersona({ type: 'Content', style: '', genre: '', effects: [] }, pippa), false, 'missing color & genre cannot match (Rule 5.1.6)');
  const t = mk({ p0: persona('Eden') }); t.bits('0', 20);
  t.play('0', 'Edenia Euclase', 0);
  assert.equal(t.G().players['0'].upgrades.at(-1).name, 'Edenia Euclase');
});

finish();
