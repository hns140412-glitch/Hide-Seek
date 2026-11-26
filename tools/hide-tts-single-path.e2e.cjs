'use strict';
// Taky 2026-11-26: "소리는 일단 TTS로 진행하고 향후 업데이트 하자".
// Every Hide sound goes through window.HideSpeak (device TTS). A tap on 발음 듣기 in Hanja says 훈음 in ko-KR,
// the crew guide line and the crew greeting use TTS too, and no recorded clip (HTMLMediaElement.play) starts.
const {chromium}=require('D:/Git PWA/Play Camp/node_modules/playwright-core');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const TYPES={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',webp:'image/webp',mp3:'audio/mpeg',webmanifest:'application/manifest+json',svg:'image/svg+xml'};
const server=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith(path.sep))f=path.join(f,'index.html');
 fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':TYPES[f.split('.').pop()]||'application/octet-stream'});r.end(d)})});
const fails=[];const check=(v,l)=>{if(!v)fails.push(l)};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
 const browser=await chromium.launch({headless:true});
 try{
  for(const [name,viewport] of [['phone',{width:390,height:844}],['tablet',{width:1180,height:820}]]){
   const ctx=await browser.newContext({viewport,hasTouch:true,isMobile:viewport.width<700,serviceWorkers:'block'});
   await ctx.addInitScript(()=>{
    window.__said=[];window.__clips=0;
    const P=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__clips++;return Promise.resolve()};
    const fake={speak(u){window.__said.push({text:u.text,lang:u.lang})},cancel(){},pause(){},resume(){},getVoices:()=>[],speaking:false,pending:false};
    Object.defineProperty(window,'speechSynthesis',{value:fake,configurable:true});
   });
   const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const tap=async sel=>{await page.locator(sel).first().tap();await page.waitForTimeout(150)};
   await page.goto('http://127.0.0.1:'+port+'/index.html',{waitUntil:'load'});
   const mode=await page.evaluate(()=>window.HideSpeak?.mode);
   check(mode==='TTS',name+' HideSpeak mode '+mode);
   // Hanja: open TRACE, tap 발음 듣기
   await page.evaluate(()=>{S.onboardingDone=true;S.settings.partnerVoice=false;delete S.hanjaPractice;currentTab='explore';hsHomeSubject=null;render()});
   await tap('[data-hs-subject=HANJA]');await tap('[data-mode=trace]');
   await page.waitForSelector('.hs-hanja-learning .hs-hanja-camplabel',{timeout:15000});
   const before=await page.evaluate(()=>window.__said.length);
   check(before===0,name+' sound before any tap '+before);
   const hearSel=await page.evaluate(()=>{const b=[...document.querySelectorAll('.hs-hanja-learning button')].find(x=>/듣기/.test(x.textContent));if(b&&!b.id)b.id='qaHear';return b?'#'+b.id:null});
   check(!!hearSel,name+' Hanja listen button missing');
   if(hearSel){await tap(hearSel);
    const said=await page.evaluate(()=>window.__said.at(-1));
    check(said&&said.lang==='ko-KR'&&/\S+\s\S+/.test(said.text),name+' Hanja 훈음 TTS '+JSON.stringify(said));}
   // Crew guide line through partnerSpeak, with voice on
   await page.evaluate(()=>{S.settings.partnerVoice=true;S.guide.voice=true;partnerSpeak('같이 찾아보자')});
   const guide=await page.evaluate(()=>window.__said.at(-1));
   check(guide&&guide.text==='같이 찾아보자'&&guide.lang==='ko-KR',name+' guide line TTS '+JSON.stringify(guide));
   // English word
   await page.evaluate(()=>speakWord('apple'));
   const word=await page.evaluate(()=>window.__said.at(-1));
   check(word&&word.text==='apple'&&word.lang==='en-US',name+' English word TTS '+JSON.stringify(word));
   const clips=await page.evaluate(()=>window.__clips);
   check(clips===0,name+' recorded clips started: '+clips);
   check(errors.length===0,name+' page errors '+errors.join(' | '));
   await ctx.close();
  }
 }catch(e){fails.push('crash '+(e&&e.message||e))}
 await browser.close();server.close();
 if(fails.length){console.log('HIDE_TTS_SINGLE_PATH FAIL\n- '+fails.join('\n- '));process.exit(1)}
 console.log('HIDE_TTS_SINGLE_PATH PASS (phone+tablet, touch)');
})();
