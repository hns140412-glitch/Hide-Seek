// Hide badge producers: only explicit child actions with a verified outcome, exact server tuples.
// Run: node tests/hide-badges.test.js   (set TAKY_MOBILE=<TAKY-MOBILE checkout> to also check the server catalog)
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const H = require('../hide-badges-v1.js');

const base = { hintLevel: 0, wrongAttempts: 0, fixedWrong: 0, lastWrong: null, final: ['a', 'b', 'c'], need: ['a', 'b', 'c'], retryOnly: false, prior: null };
const run = o => H.slotsForCode(Object.assign({}, base, o));

// a clean first find earns nothing: badges are about fixing, coming back and persisting
assert.deepEqual(run({ type: 'CORRECT' }), []);
// PASS and TIMEOUT never count, whatever else happened
assert.deepEqual(run({ type: 'PASS', fixedWrong: 2, wrongAttempts: 3 }), []);
assert.deepEqual(run({ type: 'TIMEOUT', fixedWrong: 1 }), []);
// 28: in 다시 찾기, a word missed before is found exactly without hint
assert.deepEqual(run({ type: 'CORRECT', retryOnly: true, prior: { type: 'PASS' } }), [28]);
assert.deepEqual(run({ type: 'CORRECT', retryOnly: true, prior: { type: 'CORRECT' } }), []);
assert.deepEqual(run({ type: 'HINT_USED', hintLevel: 1, retryOnly: true, prior: { type: 'WRONG' } }), []);
assert.deepEqual(run({ type: 'CORRECT', retryOnly: false, prior: { type: 'WRONG' } }), []);
// 30: after a wrong try only the wrong letter changed, right ones kept, no hint
assert.deepEqual(run({ type: 'WRONG', wrongAttempts: 1, lastWrong: ['a', 'x', 'c'] }), [30]);
assert.deepEqual(run({ type: 'WRONG', wrongAttempts: 1, lastWrong: ['a', 'x', 'c'], hintLevel: 1 }), []);
assert.deepEqual(run({ type: 'WRONG', wrongAttempts: 1, lastWrong: ['z', 'x', 'c'], final: ['a', 'b', 'c'] }), [30]); // both wrong ones fixed
assert.deepEqual(run({ type: 'WRONG', wrongAttempts: 1, lastWrong: ['x', 'y', 'z'] }), []);                          // everything wrong: no culprit found
assert.deepEqual(run({ type: 'WRONG', wrongAttempts: 1, lastWrong: ['a', 'x'], final: ['a', 'b'], need: ['a', 'b'] }), [30]);
assert.deepEqual(run({ type: 'WRONG', wrongAttempts: 1, lastWrong: ['x'], final: ['b'], need: ['b'] }), []);          // one blank: trivial
// 31: wrong twice or more, no hint, kept going and found it (the last wrong had every slot wrong -> not 30)
assert.deepEqual(run({ type: 'WRONG', wrongAttempts: 2, lastWrong: ['x', 'y', 'z'] }), [31]);
assert.deepEqual(run({ type: 'HINT_USED', hintLevel: 2, wrongAttempts: 3, lastWrong: ['x', 'y', 'z'] }), []);
// 36: the child itself erased a wrong letter and then found the word (hint allowed: fixing is the action)
assert.deepEqual(run({ type: 'CORRECT', fixedWrong: 1 }), [36]);
assert.deepEqual(run({ type: 'HINT_USED', hintLevel: 1, fixedWrong: 1 }), [36]);
// after a wrong check, fixing the letter is 30 (found the culprit), not 36: one action, one badge
assert.deepEqual(run({ type: 'WRONG', wrongAttempts: 1, fixedWrong: 1, lastWrong: ['a', 'x', 'c'] }), [30]);
// together: 다시 찾기, erased a wrong letter, no wrong check
assert.deepEqual(run({ type: 'CORRECT', fixedWrong: 1, retryOnly: true, prior: { type: 'TIMEOUT' } }), [28, 36]);

// noteErase counts only wrong letters the child takes back
const s = { word: { eng: 'cat' }, blankIdx: [0, 2], keys: [{ id: 'k1', ch: 'c' }, { id: 'k2', ch: 'x' }, { id: 'k3', ch: 't' }], answers: { 0: 'k1', 1: 'k2' } };
H.noteErase(s, 0); assert.equal(s.badgeFixedWrong, undefined);
H.noteErase(s, '1'); assert.equal(s.badgeFixedWrong, 1);
H.noteErase(s, 1); assert.equal(s.badgeFixedWrong, 2);
H.noteWrong(s); assert.deepEqual(s.badgeLastWrong, ['c', 'x']);

// 54: typed exactly a word missed on an earlier day
const hist = [{ wordId: 'w1', type: 'WRONG', at: '2026-11-28T10:00:00Z' }, { wordId: 'w2', result: 'CORRECT', at: '2026-11-28T10:00:00Z' }];
assert.equal(H.improvedSince('w1', 'CORRECT', hist, '2026-11-30T09:00:00Z'), true);
assert.equal(H.improvedSince('w1', 'WRONG', hist, '2026-11-30T09:00:00Z'), false);
assert.equal(H.improvedSince('w2', 'CORRECT', hist, '2026-11-30T09:00:00Z'), false);
assert.equal(H.improvedSince('w1', 'CORRECT', [{ wordId: 'w1', type: 'WRONG', at: '2026-11-30T08:00:00Z' }], '2026-11-30T09:00:00Z'), false); // same day

assert.deepEqual(Object.keys(H.M).map(Number).sort((a, b) => a - b), [27, 28, 30, 31, 36, 54]);

(async () => {
  if (process.env.TAKY_MOBILE) {
    const { matchObservation } = await import(pathToFileURL(path.join(process.env.TAKY_MOBILE, 'netlify/functions/_family_badges.mjs')).href);
    for (const [slot, t] of Object.entries(H.M)) {
      const m = matchObservation({ app_id: 'HIDE_SEEK', event_family: t[0], behavior_code: t[1], source_contract_id: t[2] });
      assert.deepEqual(m.map(b => b.slot), [Number(slot)], 'server catalog tuple for slot ' + slot);
    }
    console.log('server catalog: 6/6 Hide tuples match exactly one badge');
  }
  console.log('PASS hide badges: producers 27/28/30/31/36/54, PASS/TIMEOUT never count');
})().catch(e => { console.error(e); process.exit(1); });
