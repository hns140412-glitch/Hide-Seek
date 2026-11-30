// TAKY badges client (shared by Hide & Seek and Snap & Pop; same file in both repos).
// Taky 2026-11-30 "2" (실제 획득까지): an app reports what the child explicitly did as
// TAKY_BADGE_SOURCE_OBSERVATION_V1 and the TAKY central server (/api/family/badges, TAKY-MOBILE) matches each report
// to the 60-badge catalog by the exact tuple and keeps the awards. The app never decides an award itself and never
// reports time or score alone. Reports wait in a local queue until the family session is there; re-sending one is
// harmless because the server keys every award by its source event.
// UI: a "새 배지" card for each newly earned badge, and a 60-badge codex (받은 것은 컬러, 아직은 회색 + 어디서 찾는지).
(function (root) {
  'use strict';
  const C = 'TAKY_BADGE_SOURCE_OBSERVATION_V1';
  const MAX = 12;
  const APP_LABEL = { READY_SET: 'Ready & Set', HIDE_SEEK: 'Hide & Seek', SNAP_POP: 'Snap & Pop', PLAY_CAMP: 'Play Camp' };
  const TIER = { GREEN: '초록', BLUE: '파랑', RED: '빨강', GOLD: '금', PLATINUM: '백금' };
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function tokenExpired(t) {
    try { const p = JSON.parse(atob(String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return !!p.exp && p.exp * 1000 < Date.now() + 30000; }
    catch { return false; }
  }

  function create({ appId, queueKey, onEarned } = {}) {
    if (!appId || !queueKey) throw new Error('TAKY_BADGES_APP_AND_QUEUE_REQUIRED');
    const ls = {
      get() { try { const v = JSON.parse(root.localStorage.getItem(queueKey) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } },
      set(v) { try { root.localStorage.setItem(queueKey, JSON.stringify(v.slice(-80))); } catch { /* storage blocked */ } },
    };

    // slot tuple -> one observation. Only the app's own explicit-action producers call this.
    function observation(tuple, eventId, evidenceRef, at) {
      return { contract_version: C, event_id: String(eventId).slice(0, 160), app_id: appId, event_family: tuple[0], behavior_code: tuple[1],
        source_contract_id: tuple[2], occurred_at: at || new Date().toISOString(), evidence_ref: String(evidenceRef).slice(0, 220),
        explicit_child_action: true, disposition: 'OBSERVATION_ONLY', badge_award_authorized: false,
        economy_mutation_authorized: false, catalog_activation_allowed: false };
    }
    function enqueue(list) {
      const q = ls.get(), ids = new Set(q.map(o => o.event_id));
      ls.set(q.concat((list || []).filter(o => o && !ids.has(o.event_id) && ids.add(o.event_id))));
    }

    async function connect() {
      const rt = root.TAKY_FAMILY_RUNTIME;
      if (!rt || typeof rt.getToken !== 'function' || !rt.apiBaseUrl) return null;
      try {
        const token = String(await rt.getToken() || ''), family_id = String(await rt.getFamilyId() || '');
        const s = typeof rt.currentSession === 'function' ? await rt.currentSession() : {};
        const asked = new URLSearchParams(root.location.search).get('child_id') || '';
        const allowed = Array.isArray(s?.authorized_member_ids) ? s.authorized_member_ids.map(String) : [];
        const member_id = asked && allowed.includes(asked) ? asked : String(s?.self_member_id || '');
        if (!token || !family_id || !member_id || tokenExpired(token)) return null;
        return { token, family_id, member_id, url: new URL('/api/family/badges', rt.apiBaseUrl).href };
      } catch { return null; }
    }
    async function call(body) {
      const c = await connect(); if (!c) return { ok: false, state: 'PENDING_TAKY_SESSION' };
      try {
        const r = await root.fetch(c.url, { method: 'POST', cache: 'no-store', redirect: 'error',
          headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.token },
          body: JSON.stringify(Object.assign({ family_id: c.family_id, member_id: c.member_id }, body)) });
        const j = await r.json().catch(() => ({}));
        return r.ok && j.ok ? j : { ok: false, state: r.status === 401 ? 'SESSION_EXPIRED' : 'BADGE_SERVER_ERROR', status: r.status };
      } catch { return { ok: false, state: 'CENTRAL_UNREACHABLE' }; }
    }

    // Send everything waiting (oldest first, 12 per call). Resolves with newly earned badges (first awards and new stars).
    let flushing = null;
    function flush() {
      if (flushing) return flushing;
      flushing = (async () => {
        const got = [];
        for (;;) {
          const q = ls.get(); if (!q.length) break;
          const batch = q.slice(0, MAX), r = await call({ action: 'OBSERVE', observations: batch });
          if (!r.ok) break;
          const sent = new Set(batch.map(o => o.event_id)); ls.set(ls.get().filter(o => !sent.has(o.event_id)));
          for (const x of r.results || []) for (const b of x.matched || []) if (!b.duplicate) got.push(b);
        }
        return got;
      })();
      return flushing.finally(() => { flushing = null; });
    }
    // Queue these reports, send, and show a card for each badge the server says is new.
    async function report(list) {
      if (list && list.length) enqueue(list);
      const got = await flush();
      if (got.length) { showCards(got); try { onEarned && onEarned(got); } catch { /* host hook */ } }
      return got;
    }

    // ---------- UI (one overlay host, app-neutral styles) ----------
    function host() {
      injectCss();
      let el = document.getElementById('tkbHost');
      if (!el) { el = document.createElement('div'); el.id = 'tkbHost'; document.body.appendChild(el); }
      return el;
    }
    function close() { const el = document.getElementById('tkbHost'); if (el) el.innerHTML = ''; }
    function stars(b) { return b.earned !== false && (b.stars || b.tier) ? `<span class="tkb-stars">${TIER[b.tier] ? TIER[b.tier] + ' ' : ''}${'★'.repeat(b.stars || 0)}</span>` : ''; }
    function card(b, { fresh, locked, next }) {
      const where = locked ? `<p class="tkb-how">${esc(APP_LABEL[b.app_id] || '탐험')}에서 찾을 수 있어요</p>` : '';
      const title = locked ? '아직 숨겨진 배지' : esc(b.title);
      const head = fresh ? (b.first ? '새 배지를 받았어요!' : '별이 하나 더 빛나요!') : '';
      return `<div class="tkb-dim" data-tkb="next"><div class="tkb-card ${fresh ? 'new' : ''} ${locked ? 'locked' : ''}" role="dialog" aria-modal="true" aria-label="${title}">
        ${head ? `<small>${head}</small>` : ''}<img src="${esc(b.art_url)}" alt=""><h3>${title}</h3>${locked ? '' : `<p>${esc(b.detail)}</p>`}${where}
        ${!locked && b.count ? `<p class="tkb-meta">${stars(b) ? stars(b) + ' · ' : ''}${b.count}번 받았어요</p>` : ''}
        <button type="button" class="tkb-btn">${next}</button></div></div>`;
    }
    function showCards(list) {
      const items = list.slice(); const el = host();
      const step = () => {
        if (!items.length) { close(); return; }
        const b = items.shift();
        el.innerHTML = card(b, { fresh: true, next: items.length ? '다음 배지' : '좋아요' });
        const dim = el.querySelector('.tkb-dim');
        dim.addEventListener('click', e => { if (e.target === dim) step(); });
        el.querySelector('.tkb-btn').addEventListener('click', step);
      };
      step();
    }
    async function openCodex() {
      const el = host();
      el.innerHTML = `<div class="tkb-codex" role="dialog" aria-modal="true" aria-label="배지 도감"><header><b>배지 도감</b><button type="button" class="tkb-x" data-tkb="close" aria-label="닫기">닫기</button></header><div class="tkb-body"><p class="tkb-wait">배지를 불러오고 있어요</p></div></div>`;
      el.querySelector('[data-tkb=close]').onclick = close;
      await flush().then(got => got.length && showCards(got)).catch(() => {});
      const L = await call({ action: 'LIST' });
      const body = el.querySelector('.tkb-body'); if (!body) return;
      if (!L.ok) {
        body.innerHTML = `<div class="tkb-empty"><b>${L.state === 'PENDING_TAKY_SESSION' || L.state === 'SESSION_EXPIRED' ? '가족 탐험대에 합류하면 배지를 모을 수 있어요' : '지금은 배지를 불러오지 못했어요'}</b><span>${pending() ? `보낼 탐험 기록 ${pending()}개가 기다리고 있어요.` : '탐험 기록은 이 기기에 안전하게 남아 있어요.'}</span></div>`;
        return;
      }
      let only = 'ALL';
      const draw = () => {
        const all = L.badges || [], items = all.filter(b => only === 'ALL' || (only === 'EARNED' ? b.earned : !b.earned));
        body.innerHTML = `<div class="tkb-prog"><b>${L.earned}</b><span>/ ${L.total}</span><i style="--p:${(L.earned / Math.max(1, L.total) * 100).toFixed(1)}%"></i></div>
          <div class="tkb-seg">${[['ALL', '전체'], ['EARNED', '받은 배지'], ['LOCKED', '아직']].map(([k, l]) => `<button type="button" class="${only === k ? 'on' : ''}" data-only="${k}">${l}</button>`).join('')}</div>
          <div class="tkb-grid">${items.map(b => `<button type="button" class="tkb-b ${b.earned ? 'on' : ''}" data-slot="${b.slot}"><img src="${esc(b.art_url)}" alt="" loading="lazy"><b>${b.earned ? esc(b.title) : '???'}</b>${b.earned ? stars(b) : ''}</button>`).join('') || '<p class="tkb-wait">여기에는 아직 배지가 없어요</p>'}</div>`;
        body.querySelectorAll('[data-only]').forEach(x => x.onclick = () => { only = x.dataset.only; draw(); });
        body.querySelectorAll('[data-slot]').forEach(x => x.onclick = () => {
          const b = all.find(z => String(z.slot) === x.dataset.slot); if (!b) return;
          const layer = document.createElement('div'); layer.innerHTML = card(b, { locked: !b.earned, next: '닫기' });
          const d = layer.firstElementChild; el.appendChild(d);
          const shut = () => d.remove();
          d.addEventListener('click', e => { if (e.target === d) shut(); }); d.querySelector('.tkb-btn').onclick = shut;
        });
      };
      draw();
    }
    function pending() { return ls.get().length; }

    // a family session appearing later sends what waited
    root.addEventListener('taky-central-auth-ready', () => { report([]).catch(() => {}); });
    return Object.freeze({ appId, observation, enqueue, flush, report, list: () => call({ action: 'LIST' }), pending, openCodex, showCards, close });
  }

  let cssDone = false;
  function injectCss() {
    if (cssDone || !root.document) return; cssDone = true;
    const s = document.createElement('style'); s.id = 'tkbCss';
    s.textContent = `
#tkbHost{position:relative;z-index:2147483000}
.tkb-dim{position:fixed;inset:0;background:rgba(20,34,28,.55);display:flex;align-items:center;justify-content:center;padding:20px;z-index:2147483001}
.tkb-card{position:relative;width:min(340px,100%);max-height:calc(100dvh - 40px);overflow:auto;background:#fffdf6;border:2px solid #c9952d;border-radius:26px;padding:18px 18px 16px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px;box-shadow:0 18px 40px rgba(20,40,30,.3);color:#2f3a32;font-family:inherit}
.tkb-card small{font-weight:900;color:#d0603e;font-size:14px}
.tkb-card img{width:min(210px,58vw);aspect-ratio:1;margin:4px 0;filter:drop-shadow(0 8px 14px rgba(120,80,20,.25))}
.tkb-card.new img{animation:tkbIn .7s cubic-bezier(.2,1.4,.4,1) both}
.tkb-card.locked img{filter:grayscale(1) opacity(.45)}
.tkb-card h3{margin:0;font-size:21px;font-weight:900;color:#24452f;word-break:keep-all}
.tkb-card p{margin:0;font-size:14px;line-height:1.45;word-break:keep-all}
.tkb-meta{color:#a87a1e;font-weight:800}.tkb-how{color:#d0603e;font-weight:800}
.tkb-btn{margin-top:8px;width:100%;min-height:48px;border:0;border-radius:16px;background:#2f6b4a;color:#fff;font:inherit;font-size:16px;font-weight:900}
.tkb-codex{position:fixed;inset:0;background:#f6f1e3;display:flex;flex-direction:column;z-index:2147483000;color:#2f3a32;font-family:inherit}
.tkb-codex header{display:flex;align-items:center;justify-content:space-between;padding:max(14px,env(safe-area-inset-top)) 16px 10px;border-bottom:1px solid rgba(60,80,60,.15)}
.tkb-codex header b{font-size:20px;font-weight:900;color:#24452f}
.tkb-x{min-height:44px;min-width:64px;border-radius:14px;border:1.5px solid rgba(60,80,60,.25);background:#fffdf6;font:inherit;font-weight:800;color:#2f3a32}
.tkb-body{flex:1;overflow:auto;padding:12px 16px 24px;display:grid;gap:12px;align-content:start}
.tkb-prog{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap}.tkb-prog b{font-size:28px;font-weight:900;color:#24452f}.tkb-prog span{font-weight:800;opacity:.7}
.tkb-prog i{flex-basis:100%;height:8px;border-radius:99px;background:#e4dcc6;position:relative;overflow:hidden}
.tkb-prog i::after{content:'';position:absolute;inset:0;width:var(--p);background:linear-gradient(90deg,#c9952d,#f2c766);border-radius:inherit}
.tkb-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.tkb-seg button{min-height:44px;border-radius:14px;border:1.5px solid rgba(60,80,60,.25);background:#fffdf6;font:inherit;font-weight:800;color:#2f3a32}
.tkb-seg button.on{background:#2f6b4a;border-color:#2f6b4a;color:#fff}
.tkb-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.tkb-b{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px 10px;border-radius:18px;background:rgba(255,253,247,.75);border:1.5px solid rgba(60,80,60,.18);min-width:0;font:inherit;color:#2f3a32}
.tkb-b img{width:100%;max-width:92px;aspect-ratio:1;filter:grayscale(1) brightness(.92) opacity(.4)}
.tkb-b b{font-size:12px;font-weight:800;line-height:1.25;text-align:center;opacity:.55;word-break:keep-all}
.tkb-b.on{background:#fffdf6;border-color:#c9952d;box-shadow:0 4px 12px rgba(160,110,30,.14)}.tkb-b.on img{filter:none}.tkb-b.on b{opacity:1}
.tkb-stars{font-size:11px;letter-spacing:1px;color:#c9952d}
.tkb-empty{display:grid;gap:6px;padding:18px;border-radius:18px;background:#fffdf6;text-align:center}.tkb-empty b{font-size:16px}
.tkb-wait{text-align:center;opacity:.7}
@keyframes tkbIn{from{transform:scale(.4) rotate(-12deg);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.tkb-card.new img{animation:none}}`;
    document.head.appendChild(s);
  }

  const api = Object.freeze({ version: 'TAKY_BADGES_CLIENT_V1', create, tokenExpired });
  root.TakyBadgesClientV1 = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
