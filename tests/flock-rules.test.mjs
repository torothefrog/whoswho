import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLOCK_SIZE, SPECIES, randomSpecies, inBlast, roundWon } from '../castle-hill/flock-rules-v2.mjs';
import { validFrame } from '../castle-hill/flock-room-v4.mjs';

test('all three animal choices are available with equal buckets', () => {
  assert.deepEqual(SPECIES, ['chicken', 'block-sheep', 'pig']);
  assert.deepEqual([0, .4, .999].map(value => randomSpecies(() => value)), [0, 1, 2]);
});

test('the blast includes the boundary; only a confirmed player hit wins', () => {
  assert.equal(inBlast(10, -2, 17, -2, 7), true);
  assert.equal(inBlast(10, -2, 17, -.99, 7), false);
  assert.equal(roundWon('result', 0), false);
  assert.equal(roundWon('result', 1), true);
  assert.equal(roundWon('ready', 1), false);
});

const pose = [0, 0, 0, 0, false];
const actor = species => [...pose, species];
function frame() {
  return { seq: 3, round: 1, phase: 'ready', elapsed: 0, host: pose,
    npcs: Array.from({ length: FLOCK_SIZE }, (_, index) => actor(index % 3)),
    guests: [['a'.repeat(16), actor(2), [0, 0, 0, false]]], humansHit: 0, npcsHit: 0, blasts: 0 };
}

test('host frame carries one valid species for every NPC and guest, and no disguise for the Creeper', () => {
  assert.equal(FLOCK_SIZE, 15);
  assert.equal(validFrame(frame()), true);
  const oldFrame = frame(); oldFrame.npcs = oldFrame.npcs.slice(0, 8);
  assert.equal(validFrame(oldFrame), false);
  assert.equal(validFrame({ ...frame(), host: actor(0) }), false);
  for (const invalid of [-1, 3, 'pig', null, 1.5]) {
    const a = frame(); a.npcs[0] = actor(invalid);
    assert.equal(validFrame(a), false);
    const b = frame(); b.guests[0][1] = actor(invalid);
    assert.equal(validFrame(b), false);
  }
  const missing = frame(); missing.guests[0][1] = pose;
  assert.equal(validFrame(missing), false);
});
