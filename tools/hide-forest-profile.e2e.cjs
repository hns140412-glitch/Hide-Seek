'use strict';
// B11 (GPT review, 2026-11-26): moss-forest HOME + shared member profile (grade from Ready) + no emoji, at
// 375x667 / 390x844 / 402x874 / 1280x800 / 1180x820 with touch.
// A guest: HOME panel, no emoji on child screens, English + Hanja open, nav HOME/EXPLORE/CATCH.
// B signed in, Ready has not published a profile yet (soft hold): English opens, local Hide grade still used for Korean.
// C confirmed CHILD E4: bound, header grade, scoped storage, settings grade locked, single-child restore of the
//   device's earlier record only after tap + confirm (sheets + hanja camps kept, original kept).
// D profile E5 after reload: header and Korean projection follow it.  E sign-out: guest state, no child data.
// Subject (6) and mode (4) picture icons load (Codex, 2026-11-27).
// No sound without a tap, no page errors, no horizontal overflow.
const {chromium}=require('D:/Git PWA/Play Camp/node_modules/playwright-core');
const {spawn}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'..'),host='D:/Git PWA/TAKY/ENFORCEMENT/family_qa_local_static_host.cjs',port=48400+Math.floor(Math.random()*500);
const C='https://taky-mobile.example';
const fails=[];const check=(v,l)=>{if(!v)fails.push(l)};
const PICT=/\p{Extended_Pictographic}/u;
async function run(browser,name,viewport){
 const ctx=await browser.newContext({viewport,hasTouch:true,isMobile:viewport.width<700,serviceWorkers:'block'});
 await ctx.addInitScript(c=>{
  if(localStorage.getItem('__qa_rt')==='1')window.TAKY_FAMILY_RUNTIME=Object.freeze({apiBaseUrl:c+'/',getToken:async()=>'t'.repeat(40),getFamilyId:async()=>'TAKY-HOME',currentSession:async()=>({family_id:'TAKY-HOME',self_member_id:'OWNER',authorized_member_ids:['OWNER','CHILD']})});
  window.__sounds=[];HTMLMediaElement.prototype.play=function(){window.__sounds.push('media');return Promise.resolve()};if(window.speechSynthesis)window.speechSynthesis.speak=u=>window.__sounds.push('tts:'+u.text)},C);
 let profile=null;
 // generic first: Playwright tries the most recently added route first
 await ctx.route(C+'/api/**',r=>r.fulfill({status:404,contentType:'application/json',body:'{"ok":false}'}));
 await ctx.route(C+'/api/family/member-profile**',async r=>{const b=JSON.parse(r.request().postData()||'{}');
  if(!profile||b.member_id!=='CHILD')return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,found:false})});
  r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,found:true,etag:'e'+profile.v,projection:{member_id:'CHILD',status:'CONFIRMED',profile_version:profile.v,display_name:'하늘',school_stage:profile.stage}})})});
 await ctx.route(C+'/api/family/user-data**',r=>r.fulfill({status:404,contentType:'application/json',body:'{"ok":false,"reason":"USER_DATA_RECORD_NOT_FOUND"}'}));
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const base='http://127.0.0.1:'+port+'/index.html';
 const overflow=()=>page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
 const shot=n=>page.screenshot({path:path.join(root,'.local','forest-'+name+'-'+n+'.png')});
 const emojiIn=()=>page.evaluate(()=>{const t=(document.querySelector('#view')?.innerText||'')+(document.querySelector('#bottomNav')?.innerText||'');return [...t].filter(ch=>/\p{Extended_Pictographic}/u.test(ch)).join('')});
 // A guest
 await page.goto(base,{waitUntil:'load'});
 await page.evaluate(()=>{S.onboardingDone=true;currentTab='home';hsHomeSubject=null;S.profile.displayName='지우';S.profile.school_grade=4;S.profile.school_stage='elementary';
  S.sheets.push({sheetId:'mine-1',title:'내 단어장',sourceType:'photo',status:'READY',items:[{id:'m1',eng:'tiger',kor:'호랑이'},{id:'m2',eng:'lemon',kor:'레몬'}],recognitionMeta:{reviewedAt:'2026-11-20T00:00:00Z'}});
  S.hanjaPractice={...(S.hanjaPractice||{}),camp:3};S.xp=40;save();render()});
 await page.waitForTimeout(300);
 const homeA=await page.evaluate(()=>({panel:!!document.querySelector('.hs-home-start'),nav:document.querySelector('#bottomNav')?.innerText||'',bg:getComputedStyle(document.querySelector('.hs-home')).backgroundImage}));
 check(homeA.panel&&/HOME/.test(homeA.nav)&&/CATCH/.test(homeA.nav)&&/HIDE_FOREST_CONCEPT/.test(homeA.bg),name+' A home '+JSON.stringify(homeA));
 check(!(await emojiIn()),name+' A emoji on home '+await emojiIn());
 check(await overflow()<=1,name+' A overflow');
 await shot('A-home');
 await page.locator('#hsHomeSubjects').tap();await page.waitForTimeout(250);
 check(!(await emojiIn()),name+' A emoji on subjects '+await emojiIn());
 await page.waitForFunction(s=>[...document.querySelectorAll(s)].every(i=>i.complete),'.hs-subject-icon img',{timeout:4000}).catch(()=>{});
 check(await page.evaluate(([s,n])=>{const a=[...document.querySelectorAll(s)];return a.length===n&&a.every(i=>i.complete&&i.naturalWidth>0&&i.getBoundingClientRect().width>=28)},['.hs-subject-icon img',6]),name+' picture icons .hs-subject-icon img');
 await shot('A-subjects');
 await page.locator('[data-hs-subject=ENGLISH]').tap();await page.waitForTimeout(250);
 check(!(await emojiIn()),name+' A emoji on modes');
 check(await overflow()<=1,name+' A modes overflow');
 await page.waitForFunction(s=>[...document.querySelectorAll(s)].every(i=>i.complete),'.hs-mode-icon img',{timeout:4000}).catch(()=>{});
 check(await page.evaluate(([s,n])=>{const a=[...document.querySelectorAll(s)];return a.length===n&&a.every(i=>i.complete&&i.naturalWidth>0&&i.getBoundingClientRect().width>=28)},['.hs-mode-icon img',4]),name+' picture icons .hs-mode-icon img');
 await shot('A-modes');
 await page.locator('[data-mode=trace]').first().tap();await page.waitForTimeout(400);
 check(await page.evaluate(()=>!!document.querySelector('.hs-first-story')),name+' A english trace opens');
 check(!(await emojiIn()),name+' A emoji in trace '+await emojiIn());
 await page.evaluate(()=>{viewStack=[];currentTab='explore';hsHomeSubject='HANJA';render()});await page.waitForTimeout(200);
 await page.locator('[data-mode=trace]').first().tap();await page.waitForTimeout(400);
 check(await page.evaluate(()=>!!document.querySelector('.hs-hanja-learning')),name+' A hanja opens');
 await page.evaluate(()=>{viewStack=[];currentTab='catch';render()});await page.waitForTimeout(250);
 check(!(await emojiIn()),name+' A emoji in catch '+await emojiIn());
 await shot('A-catch');
 // B signed in, no confirmed profile yet
 await page.evaluate(()=>localStorage.setItem('__qa_rt','1'));
 await page.goto(base,{waitUntil:'load'});
 await page.waitForFunction(()=>HideMemberProfileConsumerV1.status().state!=='UNBOUND'||HideMemberProfileConsumerV1.status().reason,null,{timeout:8000}).catch(()=>{});
 await page.waitForTimeout(500);
 const stB=await page.evaluate(()=>HideMemberProfileConsumerV1.status());
 check(!stB.scoped&&stB.state==='HOLD'&&stB.reason==='CONFIRMED_PROFILE_MISSING',name+' B soft hold '+JSON.stringify(stB));
 const korB=await page.evaluate(async()=>(await HideLearningTermLoaderV1.projectSubject('KOREAN',{school_grade:S.profile.school_grade,school_stage:S.profile.school_stage})).state);
 check(korB==='BOUND',name+' B korean with local grade '+korB);
 await page.evaluate(()=>{viewStack=[];currentTab='explore';hsHomeSubject='ENGLISH';render()});await page.waitForTimeout(200);
 await page.locator('[data-mode=trace]').first().tap();await page.waitForTimeout(400);
 check(await page.evaluate(()=>!!document.querySelector('.hs-first-story')),name+' B english still opens');
 check(await page.evaluate(()=>S.sheets.some(x=>x.sheetId==='mine-1')),name+' B device record still there');
 // C confirmed E4
 profile={v:1,stage:'E4'};
 await page.goto(base,{waitUntil:'load'});
 await page.waitForFunction(()=>HideMemberProfileConsumerV1.status().state==='BOUND',null,{timeout:8000}).catch(()=>{});
 await page.evaluate(()=>{viewStack=[];currentTab='home';render()});await page.waitForTimeout(300);
 const c=await page.evaluate(()=>({st:HideMemberProfileConsumerV1.status(),key:STORAGE_KEY,title:document.querySelector('.hs-title-leaf')?.innerText||'',hasMine:S.sheets.some(x=>x.sheetId==='mine-1'),review:[...document.querySelectorAll('#hideCentralProfileStatus button')].map(b=>b.textContent)}));
 check(c.st.state==='BOUND'&&/초등 4학년/.test(c.title)&&/hide_seek_state_member_v1:TAKY-HOME:CHILD/.test(c.key),name+' C bound '+JSON.stringify(c));
 check(!c.hasMine,name+' C earlier record not auto-imported');
 check(c.review.includes('이전 학습 기록 확인'),name+' C single-child restore offer '+JSON.stringify(c.review));
 await shot('C-bound');
 await page.locator('#hideCentralProfileStatus button',{hasText:'이전 학습 기록 확인'}).tap();await page.waitForTimeout(200);
 await page.locator('#hideCentralProfileStatus button',{hasText:'가져오기'}).tap();await page.waitForTimeout(400);
 const imp=await page.evaluate(()=>({mine:S.sheets.some(x=>x.sheetId==='mine-1'),camp:S.hanjaPractice?.camp,xp:S.xp,name:S.profile.displayName,stage:S.profile.centralSchoolStage,orig:!!localStorage.getItem('hide_seek_state')}));
 check(imp.mine&&imp.camp===3&&imp.xp===40&&imp.name==='하늘'&&imp.stage==='E4'&&imp.orig,name+' C restore after confirm '+JSON.stringify(imp));
 const korC=await page.evaluate(async()=>{const r=await HideLearningTermLoaderV1.projectSubject('KOREAN');return {state:r.state,ctx:HideLearningTermLoaderV1.context().school_stage}});
 check(korC.state==='BOUND'&&korC.ctx==='E4',name+' C korean E4 '+JSON.stringify(korC));
 await page.evaluate(()=>openSettings());await page.waitForTimeout(200);
 check(await page.evaluate(()=>document.querySelector('#settingSchoolGrade')?.disabled===true),name+' C settings grade locked');
 await page.evaluate(()=>{document.querySelector('#modalRoot').innerHTML=''});
 // D E5 after reload
 profile={v:2,stage:'E5'};
 await page.goto(base,{waitUntil:'load'});
 await page.waitForFunction(()=>HideMemberProfileConsumerV1.status().profile?.schoolStage==='E5',null,{timeout:8000}).catch(()=>{});
 await page.evaluate(()=>{viewStack=[];currentTab='home';render()});await page.waitForTimeout(300);
 const d=await page.evaluate(async()=>({title:document.querySelector('.hs-title-leaf')?.innerText||'',kor:(await HideLearningTermLoaderV1.projectSubject('KOREAN')).state,stage:HideLearningTermLoaderV1.context().school_stage,mine:S.sheets.some(x=>x.sheetId==='mine-1')}));
 check(/초등 5학년/.test(d.title)&&d.kor==='BOUND'&&d.stage==='E5'&&d.mine,name+' D E5 '+JSON.stringify(d));
 check(await overflow()<=1,name+' D overflow');
 await shot('D-e5');
 // E sign-out
 await page.evaluate(()=>window.dispatchEvent(new Event('taky-central-auth-cleared')));await page.waitForTimeout(400);
 const e=await page.evaluate(()=>({key:STORAGE_KEY,mine:S.sheets.some(x=>x.sheetId==='mine-1'),st:HideMemberProfileConsumerV1.status().state}));
 check(e.key==='hide_seek_state_guest_v1'&&!e.mine&&e.st==='UNBOUND',name+' E signed out '+JSON.stringify(e));
 check((await page.evaluate(()=>window.__sounds.length))===0,name+' no sound without tap');
 check(!errors.length,name+' page errors '+errors.join(' | '));
 await ctx.close();return {homeA,stB:stB.reason,c:c.st.state,imp,d};
}
(async()=>{
 const srv=spawn(process.execPath,[host,root,String(port)],{stdio:['ignore','pipe','inherit'],windowsHide:true});
 await new Promise((resolve,reject)=>{srv.stdout.on('data',v=>String(v).includes('READY')&&resolve());srv.on('exit',()=>reject(Error('host stopped')));setTimeout(()=>reject(Error('host timeout')),12000)});
 let browser;const out={};
 const views={w375:{width:375,height:667},w390:{width:390,height:844},w402:{width:402,height:874},w1280:{width:1280,height:800},tablet:{width:1180,height:820}};
 try{browser=await chromium.launch({headless:true,channel:'chrome'});for(const [n,v] of Object.entries(views)){try{out[n]=await run(browser,n,v)}catch(e){fails.push(n+' crash '+e.message.split('\n')[0])}}}
 catch(e){fails.push('crash '+e.message.split('\n')[0])}
 finally{await browser?.close();srv.kill()}
 console.log(JSON.stringify(out));
 if(fails.length){console.error('FOREST_PROFILE FAIL\n'+fails.join('\n'));process.exitCode=1}
 else console.log('FOREST_PROFILE PASS: forest home, no emoji, English/Hanja open, soft hold keeps local grade, bound E4 + locked settings + confirmed single-child restore, E5 follows, sign-out guest, no sound, no overflow (375/390/402/1280/1180, touch)');
})();
