'use strict';
// Hide badges end to end at 390x844 with the REAL TAKY badge handler (TAKY-MOBILE PR #16) on loopback:
// 숨은 단어 찾기 with real taps (wrong try then fix only the wrong letter, erase a wrong letter, PASS, wrong twice
// then keep going) -> reports wait until the family session exists -> join -> server awards 30/31/36 -> 다시 찾기 ->
// "이 단어만 다시 찾기" (27) -> found again (28) -> 마지막 기억 찾기 typed a word missed on an earlier day (54)
// -> 새 배지 cards -> 보물함 > 배지 도감 shows 6/60. Exact server tuples only, no time/score report.
// Run: TAKY_MOBILE=<TAKY-MOBILE checkout on tweb/family-badges-20261130> node tools/hide-badges.e2e.cjs [shotsDir]
const { chromium } = require(process.env.PW_CORE || 'D:/Git PWA/Play Camp/node_modules/playwright-core');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const host = process.env.STATIC_HOST || 'D:/Git PWA/TAKY/ENFORCEMENT/family_qa_local_static_host.cjs';
const badgeServer = process.env.BADGE_SERVER || 'D:/Git PWA/TAKY_AI_WORKBENCH/40_AI_COLLAB/CLAUDE/tools/badge_local_server.mjs';
const mobile = process.env.TAKY_MOBILE;
const shots = process.argv[2] || '';
if (!mobile) { console.error('set TAKY_MOBILE'); process.exit(2); }
const P = 42000 + Math.floor(Math.random() * 1500), Q = P + 1600;
const failures = []; const check = (ok, msg) => { if (!ok) failures.push(msg); };
const ready = (proc, word) => new Promise((res, rej) => { proc.stdout.on('data', d => String(d).includes(word) && res()); proc.on('exit', c => rej(new Error('exited ' + c))); setTimeout(() => rej(new Error('timeout')), 10000); });

(async () => {
  const srv = spawn(process.execPath, [host, root, String(P)], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  const api = spawn(process.execPath, [badgeServer, mobile, String(Q), `http://127.0.0.1:${P}`], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  let browser;
  try {
    await Promise.all([ready(srv, 'READY'), ready(api, 'READY')]);
    if (shots) fs.mkdirSync(shots, { recursive: true });
    browser = await chromium.launch({ headless: true, channel: 'chrome', timeout: 15000 });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    const sent = [];
    page.on('request', r => { if (r.url().endsWith('/api/family/badges') && r.method() === 'POST') { const b = JSON.parse(r.postData() || '{}'); if (b.action === 'OBSERVE') sent.push(...b.observations); } });
    const shot = async n => { if (shots) await page.screenshot({ path: path.join(shots, n + '.png') }); };
    await page.goto(`http://127.0.0.1:${P}/index.html`, { waitUntil: 'load' });
    await page.evaluate(() => {
      S.onboardingDone = true; S.settings.pressureReduced = true;
      const src = S.sheets[0], id = 'qa-badges-english';
      S.sheets = [{ ...src, sheetId: id, title: '확인된 모의 영어 단어', sourceType: 'manual', recognitionMeta: { reviewedAt: nowISO(), count: src.items.length },
        items: src.items.map(w => ({ ...w, wrong: 0, pass: 0, hint: 0, needsReview: false, manuallyEdited: true, reviewResolution: 'USER_CORRECTED' })) }];
      S.activeSheetId = id; save(); startCodeRed(false);
    });
    await page.waitForSelector('#codeHint');
    const W = () => page.evaluate(() => ({ id: codeSession.word.id, n: codeSession.blankIdx.length, idx: S.codeRed.index }));
    const keyFor = (slot, right) => page.evaluate(([slot, right]) => {
      const need = codeSession.word.eng[codeSession.blankIdx[slot]].toLowerCase();
      return (codeSession.keys.find(k => !k.used && (right ? k.ch === need : (!k.real && k.ch !== need))) || {}).id || null;
    }, [slot, right]);
    const put = async (slot, right) => { const k = await keyFor(slot, right); check(!!k, 'key for slot ' + slot); if (!k) return; await page.locator(`[data-key="${k}"]`).tap(); await page.locator(`[data-slot="${slot}"]`).tap(); };
    const settle = () => page.waitForTimeout(320);
    const undoAll = async n => { for (let i = 0; i < n; i++) await page.locator('#undoCode').tap(); };
    const nextWord = async before => { await page.waitForFunction(i => S.codeRed.index > i || S.learning.phase !== 'code', before, { timeout: 5000 }); await page.waitForTimeout(120); };

    const plans = ['culprit', 'erase', 'pass', 'persist'];
    let total = await page.evaluate(() => codeTargets().length);
    for (let i = 0; i < total; i++) {
      const w = await W(); const plan = plans[0];
      if (plan === 'culprit' && w.n >= 2) { // wrong letter in slot 0 only, then change only that slot
        await put(0, false); for (let s = 1; s < w.n; s++) await put(s, true); await settle();
        const k = await keyFor(0, true); await page.locator(`[data-key="${k}"]`).tap(); await page.locator('[data-slot="0"]').tap(); plans.shift();
      } else if (plan === 'erase') { // a wrong letter, 되돌리기 before checking, then the word
        await put(0, false); await page.locator('#undoCode').tap(); for (let s = 0; s < w.n; s++) await put(s, true); plans.shift();
      } else if (plan === 'pass') { await page.locator('#passCode').tap(); plans.shift(); }
      else if (plan === 'persist' && w.n >= 1) { // every letter wrong, twice, then keep going without hint
        for (let r = 0; r < 2; r++) { for (let s = 0; s < w.n; s++) await put(s, false); await settle(); await undoAll(w.n); }
        for (let s = 0; s < w.n; s++) await put(s, true); plans.shift();
      } else { for (let s = 0; s < w.n; s++) await put(s, true); }
      await nextWord(w.idx);
    }
    check(plans.length === 0, 'plans left ' + plans.join(','));
    await page.waitForSelector('#retryCode');
    const first = await page.evaluate(() => Object.values(S.codeRed.results).map(r => r.type));
    check(first.filter(t => t === 'PASS').length === 1 && first.filter(t => t === 'WRONG').length === 2, 'first run results ' + first.join(','));
    // not joined yet: the reports wait on this device
    const waiting = await page.evaluate(() => HideBadgesV1.pending());
    check(waiting === 3, 'pending before join = ' + waiting);
    check(sent.length === 0, 'sent before join');
    check(await page.locator('.tkb-card').count() === 0, 'no card before join');
    await shot('01-retrace-before-join');
    // join the family: TAKY_FAMILY_RUNTIME as the shared sign-in installs it
    await page.evaluate(api => {
      window.TAKY_FAMILY_RUNTIME = { apiBaseUrl: api, getToken: async () => 'tok-kid1-' + 'x'.repeat(24), getFamilyId: async () => 'fam1',
        currentSession: async () => ({ family_id: 'fam1', self_member_id: 'kid1', authorized_member_ids: ['kid1'] }) };
      window.dispatchEvent(new CustomEvent('taky-central-auth-ready'));
    }, `http://127.0.0.1:${Q}/`);
    await page.waitForSelector('.tkb-card.new', { timeout: 6000 });
    await page.waitForTimeout(800); await shot('02-new-badge-card');
    const box = await page.locator('.tkb-card').boundingBox(); check(box && box.y >= 0 && box.y + box.height <= 844, 'card fits 390x844 ' + JSON.stringify(box));
    check(await page.evaluate(() => { const i = document.querySelector('.tkb-card img'); return i.complete && i.naturalWidth > 0; }), 'badge art loaded');
    const titles = [];
    for (let i = 0; i < 8 && await page.locator('.tkb-card').count(); i++) { titles.push(await page.locator('.tkb-card h3').innerText()); await page.locator('.tkb-btn').tap(); await page.waitForTimeout(150); }
    check(titles.slice().sort().join('|') === ['범인은 3번째 줄', '퍼즐은 마지막에 웃는다', '지우개는 퇴각하지 않는다'].sort().join('|'), 'first cards: ' + titles.join('|'));
    check(await page.evaluate(() => HideBadgesV1.pending()) === 0, 'queue empty after join');

    // 다시 찾기: the child chooses to look at the missed words again, then finds them
    await page.locator('#retryCode').tap(); await page.waitForSelector('#codeHint');
    total = await page.evaluate(() => codeTargets().length); check(total === 3, 'retry targets ' + total);
    for (let i = 0; i < total; i++) { const w = await W(); for (let s = 0; s < w.n; s++) await put(s, true); await nextWord(w.idx); }
    await page.waitForSelector('#memoryCheck');
    await page.waitForSelector('.tkb-card.new', { timeout: 6000 });
    const titles2 = [];
    for (let i = 0; i < 8 && await page.locator('.tkb-card').count(); i++) { titles2.push((await page.locator('.tkb-card small').innerText()) + ':' + await page.locator('.tkb-card h3').innerText()); await page.locator('.tkb-btn').tap(); await page.waitForTimeout(150); }
    check(titles2.join('|') === '새 배지를 받았어요!:실수 청소부|새 배지를 받았어요!:수정이 나를 키웠다|별이 하나 더 빛나요!:수정이 나를 키웠다|별이 하나 더 빛나요!:수정이 나를 키웠다', 'retry cards: ' + titles2.join('|'));

    // 마지막 기억 찾기: this word was missed two days ago (earlier record), now typed exactly
    const old = await page.evaluate(() => { const o = validWords().find(w => weakScore(w) > 0) || validWords()[0];
      S.codeRed.history.unshift({ wordId: o.id, type: 'WRONG', at: new Date(Date.now() - 2 * 864e5).toISOString() }); save(); return o.eng; });
    await page.locator('#memoryAnswer').fill(old); await page.locator('#memoryCheck').tap();
    await page.waitForSelector('.tkb-card.new', { timeout: 6000 });
    check((await page.locator('.tkb-card h3').innerText()) === '어제의 나와 재회', 'memory card');
    await shot('03-improvement-card'); await page.locator('.tkb-btn').tap();

    // 보물함 > 배지 도감
    await page.locator('#backHome').tap(); await page.locator('#hsMenuBtn').tap(); await page.locator('[data-hs-menu="records"]').tap();
    await page.locator('#hsBadgeCodex').scrollIntoViewIfNeeded(); await shot('03b-catch-codex-entry'); await page.locator('#hsBadgeCodex').tap();
    await page.waitForSelector('.tkb-grid .tkb-b');
    check(await page.locator('.tkb-b').count() === 60, 'codex 60');
    check(await page.locator('.tkb-b.on').count() === 6, 'earned 6: ' + await page.locator('.tkb-b.on').count());
    check((await page.locator('.tkb-prog b').innerText()) === '6', 'progress 6');
    await page.waitForTimeout(500); await shot('04-codex');
    check(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), 'no sideways overflow');
    await page.locator('.tkb-seg [data-only="EARNED"]').tap(); check(await page.locator('.tkb-b').count() === 6, 'earned filter');
    await page.locator('.tkb-b.on').first().tap(); await page.waitForSelector('.tkb-dim .tkb-card'); await shot('05-earned-detail');
    check(/번 받았어요/.test(await page.locator('.tkb-dim .tkb-card').innerText()), 'earned detail count');
    await page.locator('.tkb-dim .tkb-card .tkb-btn').tap();
    await page.locator('.tkb-seg [data-only="LOCKED"]').tap(); check(await page.locator('.tkb-b').count() === 54, 'locked filter');
    await page.locator('.tkb-b').first().tap(); check((await page.locator('.tkb-dim .tkb-card h3').innerText()) === '아직 숨겨진 배지', 'locked detail');
    check(/에서 찾을 수 있어요/.test(await page.locator('.tkb-how').innerText()), 'where to find'); await shot('06-locked-detail');

    // what Hide sent: only its six tuples, explicit, observation-only, no score/time fields
    const slots = [...new Set(sent.map(o => +o.event_id.split(':b').pop()))].sort((a, b) => a - b);
    check(JSON.stringify(slots) === '[27,28,30,31,36,54]', 'sent slots ' + slots);
    check(sent.every(o => o.app_id === 'HIDE_SEEK' && o.explicit_child_action === true && o.disposition === 'OBSERVATION_ONLY' && o.badge_award_authorized === false
      && !('score' in o) && !('elapsed_ms' in o)), 'observation contract');
    const keys = await (await fetch(`http://127.0.0.1:${Q}/__badges`)).json();
    const bySlot = {}; for (const k of keys.sort()) { const s = k.split('/')[3]; bySlot[s] = (bySlot[s] || 0) + 1; }
    check(JSON.stringify(bySlot) === JSON.stringify({ '027': 1, '028': 3, '030': 1, '031': 1, '036': 1, '054': 1 }), 'server awards ' + JSON.stringify(bySlot));
    check(errors.length === 0, 'page errors: ' + errors.join(' | '));
    if (shots) fs.writeFileSync(path.join(shots, 'hide-badges-report.json'), JSON.stringify({ viewport: '390x844', sent: sent.map(o => o.event_id), awards: bySlot, failures }, null, 1));
    await ctx.close();
  } catch (e) { failures.push('harness error: ' + e.stack); }
  finally { await browser?.close().catch(() => {}); srv.kill(); api.kill(); }
  if (failures.length) { console.error('HIDE_BADGES_E2E FAIL\n - ' + failures.join('\n - ')); process.exit(1); }
  console.log('HIDE_BADGES_E2E PASS 390x844: real badge handler awarded 27/28x3/30/31/36/54, cards, codex 6/60, queue waited for join');
})();
