// Hide & Seek -> TAKY central badges (Taky 2026-11-30 "2": 실제 획득까지). TAKY_WEB_QUEUE B13.
// Hide reports only what the child explicitly did in 숨은 단어 찾기 (Code Red), 다시 찾기 (Retrace) and
// 마지막 기억 찾기, each with a verified outcome (the exact spelling built / typed). The TAKY central server decides
// the award. Six Hide badges (TAKY BADGE matcher matrix V2, HIDE_SEEK rows + 054 bridge contract):
//   27 실수 청소부            the child opened 다시 찾기 and chose "이 단어만 다시 찾기" for the words it missed
//   28 수정이 나를 키웠다      in that 다시 찾기, a word missed before is now found exactly, no hint
//   30 범인은 3번째 줄         after a wrong try, the child changed only the wrong letter(s), kept the right ones, no hint
//   31 퍼즐은 마지막에 웃는다   wrong twice or more, no hint and no PASS, kept going and found the word
//   36 지우개는 퇴각하지 않는다 before any wrong check, the child itself erased a wrong letter (되돌리기 / 바꾸기) and found the word
//   54 어제의 나와 재회        마지막 기억 찾기: typed the exact word it had missed on an earlier day
(function (root) {
  'use strict';
  const M = {
    27: ['ERROR_DISCOVERY', 'ERROR_REVIEW', 'HIDE_EXPLICIT_RETRACE_REVIEW_V1'],
    28: ['ERROR_CORRECTION', 'ERROR_CORRECTED_COMPLETE', 'HIDE_RETRACE_CORRECTION_V1'],
    30: ['ERROR_ANALYSIS', 'ROOT_CAUSE_FOUND', 'HIDE_ERROR_ARTIFACT_ROOT_CAUSE_V1'],
    31: ['BREAKTHROUGH', 'PERSISTENT_BREAKTHROUGH', 'HIDE_BLOCKED_CONTINUE_SOLVE_V1'],
    36: ['ERROR_CORRECTION', 'CORRECTION_COURAGE', 'HIDE_RETRACE_CORRECTION_COURAGE_V1'],
    54: ['IMPROVEMENT', 'IMPROVEMENT', 'HIDE_VERIFIED_SAME_TARGET_IMPROVEMENT_V1'],
  };
  const MISSED = ['WRONG', 'PASS', 'TIMEOUT', 'HINT_USED'];
  const FOUND = ['CORRECT', 'WRONG', 'HINT_USED']; // the word was built exactly (WRONG = after wrong tries)
  const day = iso => String(iso || '').slice(0, 10);

  // ---- what the child did inside one Code Red word (kept on the live code session) ----
  const chOf = (s, slot) => (s.keys.find(k => k.id === s.answers[slot]) || {}).ch || '';
  const needOf = (s, slot) => String(s.word.eng[s.blankIdx[slot]] || '').toLowerCase();
  // the child takes a letter back (되돌리기) or puts another key on a filled slot
  function noteErase(s, slot) {
    if (!s || s.answers[slot] == null) return;
    if (chOf(s, slot) !== needOf(s, slot)) s.badgeFixedWrong = (s.badgeFixedWrong || 0) + 1;
  }
  // every slot filled but not the word: remember what was there
  function noteWrong(s) {
    if (!s) return;
    s.badgeLastWrong = s.blankIdx.map((_, slot) => chOf(s, slot));
  }

  // Pure: which slots does this finished Code Red word give evidence for?
  //   r = { type, hintLevel, wrongAttempts, fixedWrong, lastWrong[], final[], need[], retryOnly, prior }
  function slotsForCode(r) {
    const out = [];
    if (!r || !FOUND.includes(r.type)) return out;                 // PASS / TIMEOUT never count
    const noHint = !r.hintLevel;
    if (r.retryOnly && r.type === 'CORRECT' && MISSED.includes(r.prior && r.prior.type)) out.push(28);
    if (noHint && r.wrongAttempts >= 1 && Array.isArray(r.lastWrong) && r.lastWrong.length >= 2) {
      const wrongSlots = r.need.map((c, i) => r.lastWrong[i] !== c ? i : -1).filter(i => i >= 0);
      const changed = r.final.map((c, i) => c !== r.lastWrong[i] ? i : -1).filter(i => i >= 0);
      if (wrongSlots.length && wrongSlots.length < r.need.length && changed.length === wrongSlots.length
        && changed.every((x, i) => x === wrongSlots[i])) out.push(30);
    }
    if (noHint && r.wrongAttempts >= 2) out.push(31);
    if ((r.fixedWrong || 0) >= 1 && !r.wrongAttempts) out.push(36);          // noticed it itself, before any wrong check
    return out.sort((a, b) => a - b);
  }
  // Pure: 마지막 기억 찾기 typed exactly a word that was missed on an earlier day
  function improvedSince(wordId, result, history, at) {
    if (result !== 'CORRECT') return false;
    const today = day(at);
    return (history || []).some(e => e && e.wordId === wordId && day(e.at) && day(e.at) < today
      && ['WRONG', 'PASS', 'TIMEOUT', 'HINT_USED', 'UNSURE', 'WRONG_ATTEMPT'].includes(e.result || e.type));
  }

  let client = null;
  function C() {
    if (!client && root.TakyBadgesClientV1) client = root.TakyBadgesClientV1.create({ appId: 'HIDE_SEEK', queueKey: 'hide:badgeq:v1' });
    return client;
  }
  const obs = (slot, id, ref, at) => C() && C().observation(M[slot], `${id}:b${slot}`, ref, at);
  function enqueue(list) { const c = C(); if (c) c.enqueue(list.filter(Boolean)); }

  function onCodeResult({ type, session, prior, retryOnly, runId, sheetId, at } = {}) {
    if (!session || !session.word) return [];
    const n = session.blankIdx.length;
    const slots = slotsForCode({ type, hintLevel: session.hintLevel, wrongAttempts: session.wrongAttempts, fixedWrong: session.badgeFixedWrong,
      lastWrong: session.badgeLastWrong, final: Array.from({ length: n }, (_, i) => chOf(session, i)),
      need: Array.from({ length: n }, (_, i) => needOf(session, i)), retryOnly: !!retryOnly, prior });
    const run = runId || 'code-' + day(at), w = session.word.id, phase = retryOnly ? 'retry' : 'first';
    enqueue(slots.map(s => obs(s, `${run}:${phase}:${w}`, `hide:code:${sheetId || 'sheet'}:${w}:${at}`, at)));
    return slots;
  }
  function onRetraceReview({ runId, sheetId, wordIds, at } = {}) {
    if (!Array.isArray(wordIds) || !wordIds.length) return [];
    const t = at || new Date().toISOString();
    enqueue([obs(27, `${runId || 'code-' + day(t)}:retrace`, `hide:retrace:${sheetId || 'sheet'}:${wordIds.length}`, t)]);
    return [27];
  }
  function onDelayedRecall({ word, result, history, at } = {}) {
    if (!word || !improvedSince(word.id, result, history, at)) return [];
    enqueue([obs(54, `${word.id}:${day(at)}`, `hide:memory:${word.id}:${at}`, at)]);
    return [54];
  }
  function flushAndShow() { const c = C(); return c ? c.report([]).catch(() => []) : Promise.resolve([]); }
  function openCodex() { const c = C(); return c && c.openCodex(); }
  function pending() { const c = C(); return c ? c.pending() : 0; }

  const api = Object.freeze({ M, slotsForCode, improvedSince, noteErase, noteWrong, onCodeResult, onRetraceReview, onDelayedRecall, flushAndShow, openCodex, pending });
  root.HideBadgesV1 = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
