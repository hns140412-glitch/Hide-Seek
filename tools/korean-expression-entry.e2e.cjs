'use strict';
// 국어 entry with real taps: a grade-4 child keeps the grade vocabulary on the learning ways AND reaches
// 국어 표현 연습 from its own button; a child with no grade gets the practice map from the learning ways.
const {chromium}=require('D:/Git PWA/Play Camp/node_modules/playwright-core'),{spawn}=require('node:child_process'),path=require('node:path');
const root=path.resolve(__dirname,'..'),host='D:/Git PWA/TAKY/ENFORCEMENT/family_qa_local_static_host.cjs',port=43100+Math.floor(Math.random()*300);
const fails=[];const check=(v,l)=>{if(!v)fails.push(l)};
(async()=>{
 const srv=spawn(process.execPath,[host,root,String(port)],{stdio:['ignore','pipe','pipe'],windowsHide:true});
 await new Promise((yes,no)=>{srv.stdout.on('data',b=>String(b).includes('READY')&&yes());srv.on('exit',()=>no(Error('host stopped')));setTimeout(()=>no(Error('host timeout')),9000)});
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const [name,vp] of [['phone',{width:390,height:844}],['small-phone',{width:375,height:667}],['tablet',{width:1180,height:820}]]){
   for(const grade of ['4','']){
    const ctx=await browser.newContext({viewport:vp,hasTouch:true,isMobile:vp.width<700,serviceWorkers:'block'});
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    const tap=async s=>{await page.locator(s).first().tap();await page.waitForTimeout(150)};
    await page.goto('http://127.0.0.1:'+port+'/index.html',{waitUntil:'load'});
    await page.waitForSelector('#profileName');
    await page.fill('#profileName','test');
    if(grade)await page.selectOption('#profileGrade',grade);
    await page.click('#nextProfileName');
    await page.evaluate(()=>{S.onboardingDone=true;S.settings.partnerVoice=false;currentTab='explore';hsHomeSubject=null;viewStack=[];render()});
    await tap('[data-hs-subject=KOREAN]');
    const btn=await page.evaluate(()=>{const b=document.querySelector('#hsKoPractice');if(!b)return null;const r=b.getBoundingClientRect();const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);const hits=[...document.querySelectorAll('.hs-mode-sign,.hs-home-top,.hs-subject-context')].filter(o=>{const q=o.getBoundingClientRect();return q.width>2&&q.height>2&&!(q.right<=r.left||q.left>=r.right||q.bottom<=r.top||q.top>=r.bottom)}).length;return {w:r.width,h:r.height,over:document.documentElement.scrollWidth-innerWidth,inView:r.bottom<=innerHeight-70&&r.top>=0,top:!!hit&&b.contains(hit),overlaps:hits}});
    check(btn&&btn.h>=44&&btn.w>=140&&btn.over<=2&&btn.inView&&btn.top&&!btn.overlaps,name+'/g'+(grade||'none')+' practice button on 국어 '+JSON.stringify(btn));
    await tap('#hsKoPractice');
    check(await page.locator('.hs-ko-mapview').isVisible(),name+'/g'+(grade||'none')+' practice button opens the map');
    await page.evaluate(()=>{currentTab='explore';viewStack=[];render()});
    await tap('[data-mode=trace]');
    if(grade){await page.waitForSelector('.term-decoder-shell',{timeout:15000}).catch(()=>{});check(await page.locator('.term-decoder-shell').isVisible(),name+' grade 4 learning way keeps the grade vocabulary')}
    else{await page.waitForSelector('.hs-ko-mapview',{timeout:8000}).catch(()=>{});check(await page.locator('.hs-ko-mapview').isVisible(),name+' no grade learning way opens the practice map')}
    const spoken=await page.evaluate(()=>window.speechSynthesis?.speaking||false);
    check(!spoken,name+' no sound without a tap');
    check(!errors.length,name+' page errors '+errors.join('; '));
    await ctx.close();
   }
  }
 }finally{await browser.close();srv.kill()}
 if(fails.length){console.error('KOREAN_ENTRY_FAIL\n'+fails.join('\n'));process.exit(1)}
 console.log('KOREAN_ENTRY PASS: grade 4 keeps grade path + practice button; no grade opens practice map (phone+tablet, touch)');
})().catch(e=>{console.error(e);process.exit(1)});
