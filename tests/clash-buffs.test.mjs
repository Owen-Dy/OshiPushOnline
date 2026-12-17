// Regression tests: buffs provided during a clash end when that clash finishes
// and we move to the next platform in the clash phase, while Content-phase
// "this round" buffs persist across the round.
// Run: node tests/clash-buffs.test.mjs
import assert from 'assert';
import { mk, test, finish, persona, PIPPA, NASA } from './harness.mjs';
import { CARDS } from '../cards.js';
import { sideInf, starsOf } from '../game.js';

const RINKOU = persona('Rinkou Ashelia');
const SAKANA = persona('Sakana');
const CAMILLE = persona('Captain Camille');
const VANILLA = 'POGCHAMP';
const flip = (t, id, c) => { t.turn(id); t.as(id, 'flipCard', c.id); };

test('Hype / Closed Beta / Sweet Combo on the clashing platform end after the clash resolves', () => {
  const t = mk({ at0: 0, at1: 2 });
  const c0 = t.put('0', 0, 'Closed Beta'); // 7 inf
  t.put('0', 1, VANILLA);
  t.clash();
  t.bits('0', 20);
  t.play('0', 'Hype', 0);
  t.pick('0', 'Closed Beta'); // +5 from Hype, +3 from Closed Beta trigger
  t.turn('0');
  t.play('0', 'Sweet Combo', 0); // +3 to Content on platform 0 (+3 more from Closed Beta)
  assert.equal(starsOf(t.G(), 0, '0', t.G().platforms[0].cards['0'][0]), 7 + 5 + 3 + 3 + 3);
  assert.equal(t.G().platforms[0].mods['0'], 0);

  t.passBoth(); // finish clash 0, move to platform 1
  assert.equal(t.G().clashIndex, 1);
  assert.equal(starsOf(t.G(), 0, '0', t.G().platforms[0].cards['0'][0]), 7, 'Content card buff ended');
  assert.equal(t.G().platforms[0].mods['0'], 0, 'Sweet Combo card buff ended');
});

test('Content buffs targeting ANOTHER platform during a clash (Brother Lover, Take a Shot, Cage Chat) end when moving to the next platform', () => {
  const t = mk({ p0: RINKOU, at0: 0, at1: 2 });
  const target = t.put('0', 1, 'NPC Carry'); // 17 inf on platform 1
  const oppTarget = t.put('1', 2, 'NPC Carry'); // 17 inf on platform 2
  t.clash();
  t.bits('0', 30);

  // During clash 0 (platform 0), buff a card on platform 1 with Brother Lover & Take a Shot,
  // and debuff a card on platform 2 with Cage Chat.
  t.play('0', 'Brother Lover', 0);
  t.pick('0', t.ch().options.find((o) => o.platform === 1 && o.owner === '0').key);
  t.turn('0');
  t.play('0', 'Take a Shot', 0);
  t.pick('0', t.ch().options.find((o) => o.platform === 1 && o.owner === '0').key);
  t.turn('0');
  t.play('0', 'Cage Chat', 0);
  t.pick('0', t.ch().options.find((o) => o.platform === 2 && o.owner === '1').key);

  assert.equal(starsOf(t.G(), 1, '0', t.G().platforms[1].cards['0'][0]), 17 + 17 + 6);
  assert.equal(starsOf(t.G(), 2, '1', t.G().platforms[2].cards['1'][0]), 17 - 4);

  t.passBoth(); // finish clash 0, move to platform 1
  assert.equal(t.G().clashIndex, 1);
  assert.equal(starsOf(t.G(), 1, '0', t.G().platforms[1].cards['0'][0]), 17, 'Brother Lover + Take a Shot buffs on platform 1 ended');
  assert.equal(starsOf(t.G(), 2, '1', t.G().platforms[2].cards['1'][0]), 17, 'Cage Chat debuff on platform 2 ended');
});

test('Persona buff played during a clash while Persona is on ANOTHER platform ends after the clash finishes', () => {
  const t = mk({ p0: PIPPA, at0: 1, at1: 2 }); // Player 0 Persona is on platform 1
  t.clash(); // clashing on platform 0 first
  t.bits('0', 20);
  const baseAt1 = sideInf(t.G(), 1, '0');

  t.play('0', 'Instant Replay', 0); // +10 ⭐ played on platform 0 while Persona is on platform 1
  assert.equal(sideInf(t.G(), 1, '0'), baseAt1 + 10);

  t.passBoth(); // finish clash 0, move to platform 1
  assert.equal(t.G().clashIndex, 1);
  assert.equal(sideInf(t.G(), 1, '0'), baseAt1, 'Instant Replay buff from clash 0 does not carry into clash 1');
});

test('Action lock (Chew on Cables / Wardrobe Malfunction) ends after the clash finishes', () => {
  // Chew on Cables
  const t = mk({ p0: PIPPA, at0: 0, at1: 0 });
  t.clash();
  t.bits('0', 20);
  t.bits('1', 20);
  t.play('0', 'Chew on Cables', 0);
  assert.equal(t.G().actionLock['1'], true);
  assert.equal(sideInf(t.G(), 0, '1'), 0);

  // Opponent cannot play Instant Replay during clash 0
  const blocked = t.give('1', 'Instant Replay');
  t.turn('1');
  t.as('1', 'playCard', blocked.id, 0);
  assert.ok(t.G().players['1'].hand.some((c) => c.id === blocked.id), 'locked during clash 0');

  t.passBoth(); // finish clash 0, move to platform 1
  assert.equal(t.G().clashIndex, 1);
  assert.equal(t.G().actionLock['1'], false, 'actionLock cleared for clash 1');
  t.turn('1');
  t.as('1', 'playCard', blocked.id, 1);
  assert.ok(!t.G().players['1'].hand.some((c) => c.id === blocked.id), 'opponent can play Actions in clash 1');

  // Wardrobe Malfunction
  const u = mk({ at0: 0, at1: 0 });
  const down = u.give('0', 'Wardrobe Malfunction');
  u.bits('0', 20);
  u.turn('0');
  u.as('0', 'playCard', down.id, 0);
  u.put('0', 0, 'NPC Carry');
  u.clash();
  flip(u, '0', u.G().platforms[0].cards['0'].find((c) => c.id === down.id));
  assert.equal(u.G().actionLock['1'], true);
  u.passBoth();
  assert.equal(u.G().actionLock['1'], false, 'Wardrobe Malfunction lock cleared for next platform');
});

test('Identity Theft Clash Reward lasts only for the current clash, while I\'ll Crush You! lasts the round', () => {
  // Identity Theft
  const t = mk({ p0: PIPPA, at0: 1, at1: 2 }); // Persona on platform 1, loses/ties nothing on 0
  t.clash(); // clash 0 at platform 0
  t.bits('0', 20);
  t.play('0', 'Identity Theft', 0);
  assert.equal(t.G().roundRewards['0'].length, 1);
  t.passBoth(); // clash 0 finishes -> move to platform 1
  assert.equal(t.G().clashIndex, 1);
  assert.equal(t.G().roundRewards['0'].length, 0, 'Identity Theft ended after clash 0');

  // I'll Crush You!
  const u = mk({ p0: NASA, at0: 1, at1: 2 });
  u.bits('0', 20);
  u.play('0', "I'll Crush You!", 0);
  u.clash();
  u.passBoth(); // clash 0 finishes -> move to platform 1
  assert.equal(u.G().clashIndex, 1);
  assert.equal(u.G().roundRewards['0'].length, 1, "I'll Crush You! persists for the round");
});

test('Content-phase "this round" buffs survive clash 0, and clash buffs stacked on top end after clash 0', () => {
  const t = mk({ p0: SAKANA, at0: 1, at1: 2 });
  const c1 = t.put('0', 1, VANILLA); // 3 inf on platform 1
  t.bits('0', 30);

  // Content phase: Confessional Stream (+4 this round to c1 on platform 1) & Sakana Activate (+5 this round on platform 1)
  t.play('0', 'Confessional Stream', 1);
  t.pick('0', t.ch().options.find((o) => o.platform === 1 && o.name === c1.name).key);
  t.turn('0');
  t.as('0', 'activate'); // Sakana +5 on platform 1

  const c1RoundStars = starsOf(t.G(), 1, '0', t.G().platforms[1].cards['0'].find((c) => c.id === c1.id));
  const cs = t.G().platforms[1].cards['0'].find((c) => c.name === 'Confessional Stream');
  const sakanaRoundInf = sideInf(t.G(), 1, '0');
  assert.equal(c1RoundStars, c1.inf + 4);
  assert.equal(sakanaRoundInf, (CARDS.find((c) => c.name === 'Sakana').inf) + 5 + c1RoundStars + cs.inf);

  // Enter Clash 0 (platform 0) and apply clash buffs to platform 1's card and Persona
  t.clash();
  t.play('0', 'Take a Shot', 0);
  t.pick('0', t.ch().options.find((o) => o.platform === 1 && o.name === c1.name).key);
  t.turn('0');
  t.play('0', 'Instant Replay', 0);

  assert.equal(starsOf(t.G(), 1, '0', t.G().platforms[1].cards['0'].find((c) => c.id === c1.id)), c1RoundStars + 6);
  assert.equal(sideInf(t.G(), 1, '0'), sakanaRoundInf + 6 + 10);

  // Finish clash 0 and move to platform 1: clash buffs end, Content-phase round buffs remain!
  t.passBoth();
  assert.equal(t.G().clashIndex, 1);
  assert.equal(starsOf(t.G(), 1, '0', t.G().platforms[1].cards['0'].find((c) => c.id === c1.id)), c1RoundStars, 'Content-phase +4 survived, Take a Shot +6 ended');
  assert.equal(sideInf(t.G(), 1, '0'), sakanaRoundInf, 'Sakana Content-phase +5 survived, Instant Replay +10 ended');
});

test('Moving a Persona or Content card during a clash keeps its temporary buff until the clash ends', () => {
  const t = mk({ p0: SAKANA, at0: 0, at1: 2 });
  const c0 = t.put('0', 0, VANILLA);
  t.bits('0', 30);

  // Content-phase buffs on platform 0
  t.play('0', 'Confessional Stream', 0);
  t.pick('0', t.ch().options.find((o) => o.platform === 0 && o.name === c0.name).key);
  t.turn('0');
  t.as('0', 'activate'); // Sakana +5 on platform 0

  // Clash 0: add clash buffs on platform 0, then move card to platform 1 and Persona to platform 1
  t.clash();
  t.play('0', 'Hype', 0);
  t.pick('0', t.ch().options.find((o) => o.platform === 0 && o.name === c0.name).key);
  t.turn('0');
  t.play('0', 'Instant Replay', 0);
  t.turn('0');
  t.play('0', 'No Prep, No Problem', 0); // move c0 from 0 to 1
  t.pick('0', t.ch().options.find((o) => o.platform === 0 && o.name === c0.name).key);
  t.pick('0', '1');
  t.turn('0');
  t.play('0', 'Potion', 0);
  t.pick('0', 'Sakana');
  t.pick('0', '1');

  const movedCard = t.G().platforms[1].cards['0'].find((c) => c.id === c0.id);
  assert.equal(starsOf(t.G(), 1, '0', movedCard), c0.inf + 4 + 5, 'card kept both Content-phase +4 and Hype +5 while still in clash 0');
  assert.equal(t.G().personaLocations['0'], 1);
  assert.equal(t.G().platforms[1].pmods['0'], 5 + 10, 'Persona moved with both Content-phase +5 and Instant Replay +10 while still in clash 0');

  // Also test moving Persona TO the clashing platform via Spooky Town after buffing it
  const u = mk({ p0: PIPPA, at0: 1, at1: 2 });
  u.clash(); // clash 0 at platform 0
  u.bits('0', 20);
  u.play('0', 'Instant Replay', 0); // +10 on Persona currently at platform 1
  const spooky = u.give('0', 'Spooky Town');
  u.turn('0');
  u.as('0', 'discardAbility', spooky.id); // move Persona from 1 to clashing platform 0
  assert.equal(u.G().personaLocations['0'], 0);
  assert.equal(u.G().platforms[0].pmods['0'], 10, 'temporary clash buff moved with Persona onto platform 0');
  assert.equal(sideInf(u.G(), 0, '0'), CARDS.find((c) => c.name === 'Pipkin Pippa').inf + 10);

  // Finish clash 0 and move to platform 1: temporary clash buffs end!
  t.passBoth();
  assert.equal(t.G().clashIndex, 1);
  assert.equal(starsOf(t.G(), 1, '0', t.G().platforms[1].cards['0'].find((c) => c.id === c0.id)), c0.inf + 4, 'Hype +5 ended after clash 0, Content-phase +4 remained');
  assert.equal(t.G().platforms[1].pmods['0'], 5, 'Instant Replay +10 ended after clash 0, Sakana Content-phase +5 remained');

  u.passBoth();
  assert.equal(u.G().clashIndex, 1);
  assert.equal(u.G().platforms[0].pmods['0'], 0, 'moved clash buff ended after clash 0');
});

test('Clash Reward playing Menhara Club onto a later platform keeps its "this round" buff', () => {
  const t = mk({ p0: NASA, at0: 0, at1: 2 });
  t.put('0', 0, 'NPC Carry'); // win clash 0
  t.as('0', 'testDeck', '0', ['Menhara Club', VANILLA, VANILLA, VANILLA]);
  t.bits('0', 30);
  t.play('0', "I'll Crush You!", 0);
  t.clash();
  t.passBoth(); // clash 0 resolves -> I'll Crush You! triggers
  // Choose Menhara Club, order remaining, play onto platform 2
  const mcOpt = t.ch().options.find((o) => o.name === 'Menhara Club');
  t.as('0', 'makeChoice', [mcOpt.key]);
  t.as('0', 'makeChoice', [t.ch().options[0].key]); // order remaining
  t.as('0', 'makeChoice', ['2']); // play Menhara Club onto platform 2

  const mc = t.G().platforms[2].cards['0'].find((c) => c.name === 'Menhara Club');
  assert.equal(starsOf(t.G(), 2, '0', mc), 12, 'Menhara Club has 2 + 10 = 12');

  t.passBoth(); // finish clash 1 -> move to platform 2
  assert.equal(t.G().clashIndex, 2);
  assert.equal(starsOf(t.G(), 2, '0', t.G().platforms[2].cards['0'].find((c) => c.name === 'Menhara Club')), 12, 'Menhara Club keeps its +10 this round on platform 2');
});

finish();
