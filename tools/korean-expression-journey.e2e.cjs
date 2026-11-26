// 국어 표현 연습 journey with real touch taps: every theme x every learning way, wrong-then-right,
// "아직이야" come-back, review pile, tap-only sound, and (in the real app) button sizes.
// HIDE_KO_URL=http://127.0.0.1:42xx/index.html  HIDE_KO_ENTRY=harness|app  node tools/korean-expression-journey.e2e.cjs
'use strict';
// Base PC: HIDE_PW="D:/Git PWA/Play Camp/node_modules/playwright-core" HIDE_CHANNEL=chrome HIDE_KO_ENTRY=app HIDE_KO_ROOT=<repo> (spawns the TAKY static host)
const {chromium,devices}=require(process.env.HIDE_PW||'playwright');
const assert=require('assert');
const URL=process.env.HIDE_KO_URL||'http://127.0.0.1:42611/index.html';
// Defaults run the real app from this repo (self-hosted), so a plain `node tools/...` in the full suite works.
// HIDE_KO_URL keeps the old external-harness mode.
const ENTRY=process.env.HIDE_KO_ENTRY||(process.env.HIDE_KO_URL?'harness':'app');
if(!process.env.HIDE_KO_URL&&!process.env.HIDE_KO_ROOT)process.env.HIDE_KO_ROOT=require('node:path').resolve(__dirname,'..');
const SIZES=(process.env.HIDE_KO_SIZES||'small,phone,tablet').split(',');
const VIEWPORTS={phone:{...devices['iPhone 13'],viewport:{width:390,height:844}},small:{...devices['iPhone SE'],viewport:{width:375,height:667}},tablet:{viewport:{width:1180,height:820},hasTouch:true,isMobile:true,deviceScaleFactor:1}};
const MODES=['TRACE','LINK','CORE','RECALL'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function tap(page,sel){const el=page.locator(sel).first();await el.waitFor({state:'visible',timeout:5000});await el.scrollIntoViewIfNeeded();await el.tap();await sleep(40)}
async function peek(page){return page.evaluate(()=>window.HideKoreanExpressionV1.peek())}
async function enter(page,mode){
 if(ENTRY==='harness'){await page.evaluate(m=>window.HideKoreanExpressionV1.open(m),mode);return}
 // Real app: EXPLORE tab -> 국어 -> learning way, all with touch taps.
 await page.evaluate(()=>{S.onboardingDone=true;S.settings.partnerVoice=false;currentTab='explore';hsHomeSubject=null;render()});
 await tap(page,'[data-hs-subject=KOREAN]');
 await tap(page,'[data-mode='+mode.toLowerCase()+']');
}
async function playRound(page,stats){
 // returns when the summary is on screen
 for(let guard=0;guard<80;guard++){
  if(await page.locator('.hs-hanja-done').count())return;
  const p=await peek(page);
  if(p.mode==='TRACE'&&p.step==='VIEW'){
   if(!stats.readTapped){const before=await page.evaluate(()=>window.__spoken.length);await tap(page,'#koRead');const after=await page.evaluate(()=>window.__spoken.length);assert.ok(after===before+1||after===before,'읽어 주기 speaks once at most');stats.readTapped=true;stats.readSpoken=after-before}
   await tap(page,'#koNext');continue;
  }
  if(p.mode==='TRACE'||p.mode==='RECALL'){
   if(!stats.hintSeen){await tap(page,'#koHint');const t=await page.locator('#koFeedback').textContent();assert.ok(t&&t.length>4,'hint text shown');stats.hintSeen=true}
   await tap(page,'#koReveal');
   await page.locator('.hs-hanja-selfmark').waitFor({state:'visible'});
   const key=p.mode+':'+p.item;
   if(!stats.notYet.has(key)&&p.pos===0){stats.notYet.add(key);await tap(page,'#koNotYet');stats.comeBacks++}
   else await tap(page,'#koKnow');
   continue;
  }
  // LINK / CORE
  assert.ok(p.answer,'answer key known for '+p.item);
  const opts=await page.$$eval('[data-ko-answer]',bs=>bs.map(b=>b.dataset.koAnswer));
  assert.ok(opts.includes(p.answer),'fitting option is on screen '+p.item);
  assert.strictEqual(new Set(opts).size,opts.length,'options are distinct '+p.item);
  const wrongKey=opts.find(o=>o!==p.answer);
  if(p.pos===0&&!stats.wrongTried.has(p.mode+':'+p.item)){
   stats.wrongTried.add(p.mode+':'+p.item);
   await tap(page,'[data-ko-answer="'+wrongKey+'"]');
   assert.ok(await page.locator('[data-ko-answer="'+wrongKey+'"]').isDisabled(),'wrong option gets set aside');
   assert.ok(await page.locator('#koNext').isDisabled(),'next waits for the fitting answer');
  }
  await tap(page,'[data-ko-answer="'+p.answer+'"]');
  assert.ok(!(await page.locator('#koNext').isDisabled()),'next opens after the fitting answer');
  await tap(page,'#koNext');
 }
 throw Error('round did not end');
}
async function checkSizes(page,label,stats){
 if(ENTRY!=='app')return;
 const small=await page.$$eval('.hs-ko-learning button:not([hidden])',bs=>bs.filter(b=>b.getClientRects().length&&getComputedStyle(b).display!=='none').map(b=>{const r=b.getBoundingClientRect();return {t:(b.textContent||'').trim().slice(0,14),w:Math.round(r.width),h:Math.round(r.height)}}).filter(x=>x.h<44||x.w<44));
 if(small.length)stats.small.push(label+': '+JSON.stringify(small.slice(0,4)));
 const over=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 if(over>2)stats.overflow.push(label+': +'+over+'px');
}
async function run(size){
 const browser=await chromium.launch(process.env.HIDE_CHANNEL?{channel:process.env.HIDE_CHANNEL}:{});
 const ctx=await browser.newContext({...VIEWPORTS[size],locale:'ko-KR',serviceWorkers:'block'});
 await ctx.addInitScript(()=>{
  window.__spoken=[];
  try{if(window.speechSynthesis){speechSynthesis.speak=u=>{window.__spoken.push(String(u&&u.text||''))}}}catch{}
  const A=window.Audio;window.__audioPlays=0;
  if(A){window.Audio=function(...a){const x=new A(...a);const p=x.play.bind(x);x.play=()=>{window.__audioPlays++;return Promise.resolve()};return x};window.Audio.prototype=A.prototype}
 });
 const page=await ctx.newPage();const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(URL_NOW,{waitUntil:'load'});
 await page.waitForFunction(()=>window.HideKoreanExpressionV1,null,{timeout:15000});
 const stats={readTapped:false,readSpoken:0,hintSeen:false,notYet:new Set(),wrongTried:new Set(),comeBacks:0,rounds:0,small:[],overflow:[]};
 for(const mode of MODES){
  await enter(page,mode);
  await page.locator('.hs-ko-mapview').waitFor({state:'visible',timeout:8000});
  const spokenAtMap=await page.evaluate(()=>window.__spoken.length);
  await checkSizes(page,size+' map '+mode,stats);
  const themes=await page.$$eval('[data-ko-theme]',bs=>bs.map(b=>({id:b.dataset.koTheme,disabled:b.disabled})));
  assert.strictEqual(themes.length,5,'five themes on the map');
  for(const t of themes){
   const chainOnly=t.id==='CHAIN'&&(mode==='TRACE'||mode==='LINK');
   assert.strictEqual(t.disabled,chainOnly,'theme '+t.id+' enabled state in '+mode);
   if(t.disabled)continue;
   const partBtns=await page.$$eval('[data-ko-part^="'+t.id+':"]',bs=>bs.map(b=>b.dataset.koPart));
   const targets=partBtns.length?partBtns:[null];
   for(const part of targets){
    if(part)await tap(page,'[data-ko-part="'+part+'"]');else await tap(page,'[data-ko-theme="'+t.id+'"]');
    const p0=await peek(page);
    assert.strictEqual(p0.mode,mode);assert.strictEqual(p0.scope.theme,t.id);
    if(stats.rounds<3)await checkSizes(page,size+' '+mode+' '+t.id,stats);
    await playRound(page,stats);stats.rounds++;
    await checkSizes(page,size+' summary',stats);
    await tap(page,'#koMap');
    await page.locator('.hs-ko-mapview').waitFor({state:'visible'});
   }
  }
  const spokenNow=await page.evaluate(()=>window.__spoken.length);
  assert.ok(spokenNow-spokenAtMap<=(mode==='TRACE'?1:0),'no sound the child did not tap for ('+mode+')');
 }
 // review pile: misses gathered across modes come back in CORE and clear on a first-try answer
 await enter(page,'CORE');await page.locator('.hs-ko-mapview').waitFor({state:'visible'});
 const rv=page.locator('[data-ko-review]');
 assert.ok(!(await rv.isDisabled()),'다시 만날 말 has items after misses');
 const before=await page.evaluate(()=>Object.keys(S.koreanPractice.wrongLog).length);
 await tap(page,'[data-ko-review]');
 const pr=await peek(page);assert.strictEqual(pr.scope.kind,'REVIEW');
 for(let i=0;i<20&&!(await page.locator('.hs-hanja-done').count());i++){const p=await peek(page);await tap(page,'[data-ko-answer="'+p.answer+'"]');await tap(page,'#koNext')}
 const after=await page.evaluate(()=>Object.keys(S.koreanPractice.wrongLog).length);
 assert.ok(after<before,'first-try answers take words off 다시 만날 말 ('+before+' -> '+after+')');
 const recs=await page.evaluate(()=>S.koreanPractice.records);
 assert.ok(recs.length>100,'records kept ('+recs.length+')');
 assert.ok(recs.every(r=>r.practice_only===true&&r.grade_authority==='NONE_REFERENCE_PRACTICE_ONLY'&&r.subject==='KOREAN'),'records are practice-only');
 const audio=await page.evaluate(()=>window.__audioPlays);
 assert.strictEqual(audio,0,'no recorded clip played without a tap');
 assert.deepStrictEqual(errors,[],'no page errors');
 await browser.close();
 return {size,rounds:stats.rounds,comeBacks:stats.comeBacks,wrongTried:stats.wrongTried.size,readSpoken:stats.readSpoken,records:recs.length,small:stats.small,overflow:stats.overflow};
}
let URL_NOW=URL;
(async()=>{
 const out=[];let srv=null;
 if(process.env.HIDE_KO_ROOT){
  const {spawn}=require('node:child_process');const port=47000+Math.floor(Math.random()*900);
  srv=spawn(process.execPath,[process.env.HIDE_KO_HOST||'D:/Git PWA/TAKY/ENFORCEMENT/family_qa_local_static_host.cjs',process.env.HIDE_KO_ROOT,String(port)],{stdio:['ignore','pipe','inherit'],windowsHide:true});
  await new Promise((ok,no)=>{srv.stdout.on('data',v=>String(v).includes('READY')&&ok());srv.on('exit',()=>no(Error('host stopped')));setTimeout(()=>no(Error('host timeout')),12000)});
  URL_NOW='http://127.0.0.1:'+port+'/index.html';
 }
 try{for(const s of SIZES)out.push(await run(s))}finally{if(srv)srv.kill()}
 console.log(JSON.stringify(out,null,1));
 const bad=out.filter(o=>o.small.length||o.overflow.length);
 if(bad.length){console.error('LAYOUT ISSUES');process.exit(2)}
 console.log('KOREAN EXPRESSION JOURNEY PASS');
})().catch(e=>{console.error(e);process.exit(1)});
