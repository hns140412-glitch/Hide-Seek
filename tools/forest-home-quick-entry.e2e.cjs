'use strict';
// HOME quick entry. Updated 2026-11-26 for B11 (GPT review, Taky-accepted moss-forest concept): the old #hsHomeQuick
// shortcut was disabled before (unapproved), and HOME is now one "오늘의 탐험" panel; the 4 modes live on EXPLORE.
// Without confirmed words the panel sends the child to the word-source screen; with confirmed words it starts EXPLORE.
const {chromium}=require('D:/Git PWA/Play Camp/node_modules/playwright-core'),{spawn}=require('node:child_process'),path=require('node:path');
const root=path.resolve(__dirname,'..'),host='D:/Git PWA/TAKY/ENFORCEMENT/family_qa_local_static_host.cjs',port=42400+Math.floor(Math.random()*200);
(async()=>{
 const srv=spawn(process.execPath,[host,root,String(port)],{stdio:['ignore','pipe','pipe'],windowsHide:true});
 await new Promise((ok,no)=>{srv.stdout.on('data',b=>String(b).includes('READY')&&ok());srv.on('exit',()=>no(Error('host stopped')));setTimeout(()=>no(Error('host timeout')),9000)});
 let browser;
 try{
  browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+port+'/index.html',{waitUntil:'load'});
  await page.evaluate(()=>{S.onboardingDone=true;S.settings.partnerVoice=false;hsHomeSubject='ENGLISH';currentTab='home';render()});
  await page.waitForSelector('#hsHomeStart');
  const noSource=await page.locator('.hs-home-start').innerText();
  if(!noSource.includes('단어 자료 확인'))throw Error('no-source home entry mislabeled '+noSource);
  await page.click('#hsHomeStart');await page.waitForSelector('#cameraSheet');
  await page.evaluate(()=>{S.sheets[0].sourceType='synthetic-qa-confirmed';S.sheets[0].recognitionMeta={reviewedAt:nowISO(),qaOnly:true};currentTab='home';hsHomeSubject='ENGLISH';viewStack=[];render()});
  await page.waitForSelector('#hsHomeStart');
  await page.waitForLoadState('networkidle');
  const ready=await page.evaluate(()=>({start:document.querySelector('#hsHomeStart').textContent,state:document.querySelector('.hs-home-state').textContent,
    panel:document.querySelector('.hs-home-start').getBoundingClientRect().toJSON(),nav:document.querySelector('#bottomNav').getBoundingClientRect().toJSON(),
    overflow:document.documentElement.scrollWidth-innerWidth}));
  if(!ready.start.includes('탐험 시작')||!/학습 단어 \d+개/.test(ready.state)||ready.overflow>0)throw Error('Home entry wrong '+JSON.stringify(ready));
  if(ready.panel.bottom>ready.nav.top)throw Error('Home panel overlaps the bottom navigation');
  await page.click('#hsHomeStart');await page.waitForSelector('.hs-mode-sign');
  const next=await page.evaluate(()=>({tab:currentTab,subject:hsHomeSubject,modes:[...document.querySelectorAll('.hs-mode-sign')].map(x=>x.dataset.mode).join(',')}));
  if(next.tab!=='explore'||next.subject!=='ENGLISH'||next.modes!=='trace,link,core,recall'||errors.length)throw Error('Home->explore broken '+JSON.stringify({next,errors}));
  console.log(JSON.stringify({noSource,ready,next,errors},null,2));
 }catch(e){console.error('HOME_QUICK_UX_ERROR '+e.stack);process.exitCode=1}
 finally{await browser?.close().catch(()=>{});srv.kill()}
})();
