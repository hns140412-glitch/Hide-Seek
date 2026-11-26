(() => {
'use strict';
if(window.HideKoreanExpressionV1)return;
// 국어 표현 어휘 연습 (rev 2026-11-26). 초1~초2 국어에서 아이들이 자주 막히는 표현 말을
// Hide의 네 학습 방법(TRACE / LINK / CORE / RECALL) 안에서 연습한다. 새 모드나 카드 엔진을 만들지 않는다.
//  - 주제: 흉내 내는 말, 꾸며 주는 말, 마음을 나타내는 말(+ 사실과 느낌), 이어 주는 말, 끝말잇기
//  - TRACE  = 보고 읽은 뒤 가리고 떠올리기 (알았어 / 아직이야, 아직은 같은 판에서 한 번 더)
//  - LINK   = 관계 잇기 (귀로 들려? 눈으로 보여? / 어울리는 짝 / 사실과 느낌 / 앞뒤 문장 사이)
//  - CORE   = 문장 빈칸에 알맞은 말 고르기, 어색한 말은 스스로 가려내기
//  - RECALL = 보기 없이 떠올리기 (가리고 확인 + 스스로 확인; 음성 답·음성 채점은 보류, GPT G4)
//  - 끝말잇기는 CORE / RECALL에서만 (GPT G2: 어휘 인출 연습, 철자 정오로 숙달 판정 금지)
// 소리는 아이가 누를 때만 (읽어 주기, 말로 답하기). 탐험대원 힌트는 생각할 실마리만, 답은 말하지 않는다.
// 기록은 연습 전용(grade_authority NONE_REFERENCE_PRACTICE_ONLY), 중앙 증거로 내보내지 않는다. S.koreanPractice.
const DATA='./data/hide-korean-expression-practice-v1.json',MODES=['TRACE','LINK','CORE','RECALL'],PART=5,AGAIN_MAX=2,REVIEW_MAX=10;
const KO={TRACE:'처음 찾기',LINK:'연결의 길',CORE:'글자 조각',RECALL:'숨은 단어'};
const DESC={TRACE:'보고 읽은 뒤 가리고 떠올리기',LINK:'말과 뜻·문장 잇기',CORE:'문장에 알맞은 말 고르기',RECALL:'보기 없이 떠올리기'};
const KIND={SOUND:'귀로 들리는 소리',SHAPE:'눈으로 보이는 모양·움직임'};
const FF={FACT:'사실',FEELING:'느낌'};
let D=null,mode='TRACE',scope={kind:'THEME',theme:'MIMIC',part:0},queue=[],pos=0,step='VIEW',again={},round=null;
let started=0,wrong=0,hints=0,done=false,revealed=false,gen=0,termOnce=false,curQ=null;
const q=s=>document.querySelector(s);
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const persist=()=>{try{if(typeof save==='function')save()}catch{}};
function stopSound(){try{window.HideSpeak?.stop?window.HideSpeak.stop():speechSynthesis?.cancel?.()}catch{}}
// 읽어 주기: 아이가 버튼을 눌렀을 때만 기기 TTS로 문장을 읽는다.
function readAloud(text){
 // One Hide sound path (Taky 2026-11-26): device TTS through window.HideSpeak; local TTS only when the module runs alone.
 if(window.HideSpeak?.say)return !!window.HideSpeak.say(text,{lang:'ko-KR',rate:.85});
 if(!('speechSynthesis' in window)||typeof SpeechSynthesisUtterance!=='function')return false;
 try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='ko-KR';u.rate=.85;speechSynthesis.speak(u);return true}catch{return false}
}
async function load(){
 if(D)return;
 const r=await fetch(DATA,{cache:'no-cache'});if(!r.ok)throw Error('국어 표현 연습 자료를 읽지 못했습니다');
 const d=await r.json();
 if(d.schema!=='TAKY_HIDE_KOREAN_EXPRESSION_PRACTICE_V1'||d.grade_authority!=='NONE_REFERENCE_PRACTICE_ONLY')throw Error('국어 표현 연습 자료의 출처·권한을 확인하지 못했습니다');
 const ok=x=>x&&typeof x.id==='string';
 d.mimic=(d.mimic||[]).filter(x=>ok(x)&&x.word&&KIND[x.kind]&&String(x.sentence).includes('{}'));
 d.modifier=(d.modifier||[]).filter(x=>ok(x)&&x.word&&x.noun&&String(x.sentence).includes('{}'));
 d.feeling=(d.feeling||[]).filter(x=>ok(x)&&x.word&&x.situation);
 d.fact_feeling=(d.fact_feeling||[]).filter(x=>ok(x)&&x.text&&FF[x.kind]);
 d.connect=(d.connect||[]).filter(x=>ok(x)&&x.a&&x.b&&d.connect_relations?.[x.rel]);
 d.chain=(d.chain||[]).filter(x=>ok(x)&&x.word&&Array.isArray(x.next)&&x.next.length);
 if(d.mimic.length<4||d.modifier.length<4||d.feeling.length<4||d.connect.length<4||d.chain.length<4)throw Error('확인된 국어 연습 문항이 부족합니다');
 D=d;
}
const themes=()=>D.themes.filter(t=>pool(t.id,'CORE').length);
const theme=id=>D.themes.find(t=>t.id===id);
const allows=(id,m)=>(theme(id)?.modes||[]).includes(m);
// LINK in 마음을 나타내는 말 = 사실과 느낌 가르기 (separate sentence pool)
function pool(id,m){
 if(id==='MIMIC')return D.mimic;
 if(id==='MODIFIER')return D.modifier;
 if(id==='FEELING')return m==='LINK'?D.fact_feeling:D.feeling;
 if(id==='CONNECT')return D.connect;
 if(id==='CHAIN')return D.chain;
 return [];
}
const themeOf=id=>id.startsWith('mi-')?'MIMIC':id.startsWith('mo-')?'MODIFIER':id.startsWith('fe-')||id.startsWith('ff-')?'FEELING':id.startsWith('co-')?'CONNECT':'CHAIN';
const findItem=id=>pool(themeOf(id),id.startsWith('ff-')?'LINK':'CORE').find(x=>x.id===id)||null;
const parts=(id,m)=>Math.ceil(pool(id,m).length/PART);
const partRows=(id,m,n)=>pool(id,m).slice(n*PART,n*PART+PART);
function book(){
 if(typeof S!=='object'||!S)return {records:[],themes:{},wrongLog:{},recovered:0};
 const h=S.koreanPractice=S.koreanPractice||{records:[]};
 if(!Array.isArray(h.records))h.records=[];
 if(!h.themes||typeof h.themes!=='object')h.themes={};
 if(!h.wrongLog||typeof h.wrongLog!=='object')h.wrongLog={};
 if(!h.last||typeof h.last!=='object')h.last={theme:'MIMIC',part:0};
 h.recovered=Math.max(0,h.recovered|0);
 return h;
}
function partState(id,m,n){const h=book(),t=h.themes[id]=h.themes[id]||{},k=m+':'+n;const p=t[k]=t[k]||{};return p}
// 다시 만날 말: missed items that the current mode can ask
function reviewPool(m){
 // a missed 사실/느낌 sentence only comes back in LINK; a missed 마음 말 only outside LINK
 const log=book().wrongLog;
 return Object.keys(log).filter(id=>(log[id]|0)>0).map(findItem).filter(Boolean).filter(x=>{
  const t=themeOf(x.id);if(!allows(t,m))return false;
  if(x.id.startsWith('ff-'))return m==='LINK';
  if(t==='FEELING')return m!=='LINK';
  return true;
 }).sort((a,b)=>(log[b.id]|0)-(log[a.id]|0));
}
function scopeLabel(){
 if(scope.kind==='REVIEW')return '다시 만날 말';
 const t=theme(scope.theme),n=parts(scope.theme,mode);
 return (t?.label||'')+(n>1?' '+(scope.part+1)+'/'+n:'')+(scope.theme==='FEELING'&&mode==='LINK'?' · 사실과 느낌':'');
}
function startRound(){
 if(scope.kind==='REVIEW'){queue=reviewPool(mode).slice(0,REVIEW_MAX);if(!queue.length)scope={kind:'THEME',...book().last}}
 if(scope.kind==='THEME'){
  if(!allows(scope.theme,mode))scope.theme=themes().find(t=>allows(t.id,mode))?.id||'MIMIC';
  scope.part=Math.min(Math.max(0,scope.part|0),parts(scope.theme,mode)-1);
  book().last={theme:scope.theme,part:scope.part};
  queue=partRows(scope.theme,mode,scope.part);
 }
 queue=queue.slice();pos=0;again={};
 step=mode==='TRACE'&&scope.kind==='THEME'?'VIEW':'ASK';
 round={total:queue.length,first:0,firstSeen:new Set(),missed:new Set(),known:0,recovered:0};
 persist();render();
}
function shuffledFrom(list,seed){const a=list.slice(),n=a.length;if(n<2)return a;const k=(seed%n+n)%n;return a.slice(k).concat(a.slice(0,k))}
function gradeNow(){try{const g=window.HideLearningTermLoaderV1?.resolveGradeContext?.(window.HideLearningTermLoaderV1?.context?.()||{});return g?.state==='RESOLVED'?g.grade:null}catch{return null}}
function record(item,result,more){
 const g=window.HideLearningTermLoaderV1?.resolveGradeContext?.(window.HideLearningTermLoaderV1?.context?.()||{})||{state:'NO_GRADE_CONTEXT'};
 const h=book();
 const entry={at:new Date().toISOString(),subject:'KOREAN',mode,theme:themeOf(item.id),item_id:item.id,word:item.word||item.text||null,result,hintLevel:hints,wrongAttempts:wrong,evidence:EVIDENCE[result]||'CHOICE',help:{hints,answer_shown:revealed||result==='EXPOSED'},correctness:CORRECTNESS[result]??null,self_report:SELF[result]||null,counts_as_independent_recall:false,responseLatencyMs:Date.now()-started,practice_only:true,grade_authority:'NONE_REFERENCE_PRACTICE_ONLY',source_ref:D.created_from?.source_id||null,grade:g.state==='RESOLVED'?g.grade:null,scope:scope.kind,...(more||{})};
 h.records=[...h.records,entry].slice(-300);
 // No canonical evidence: this is reference practice, not a verified grade task (same rule as Hanja practice).
 persist();
}
// Result vocabulary (GPT G4): choices are checked, self-marks are only what the child says, nothing counts as independent recall.
const EVIDENCE={EXPOSED:'EXPOSURE',SELF_REPORTED_KNOWN:'SELF_REPORTED',SELF_REPORTED_NOT_YET:'SELF_REPORTED'};
const CORRECTNESS={CORRECT:'CORRECT',HINT_USED:'CORRECT_WITH_HINT',WRONG:'CORRECT_AFTER_WRONG',PASS:'NOT_ANSWERED'};
const SELF={SELF_REPORTED_KNOWN:'KNOWN',SELF_REPORTED_NOT_YET:'NOT_YET'};
function comeBack(item){const n=again[item.id]|0;if(n>=AGAIN_MAX)return false;again[item.id]=n+1;queue.push(item);return true}
// ---- what each theme shows ----
const fill=(s,w)=>e(s).replace('{}','<mark class="hs-ko-fill">'+e(w)+'</mark>');
const blank=s=>e(s).replace('{}','<span class="hs-ko-blank" aria-label="빈칸">&nbsp;</span>');
function answerOf(item){
 const t=themeOf(item.id);
 if(item.id.startsWith('ff-'))return FF[item.kind];
 if(t==='CONNECT')return item.word;
 if(t==='CHAIN')return item.next.join(', ');
 return item.word;
}
function viewBlock(item){
 const t=themeOf(item.id);
 if(t==='MIMIC')return '<p class="hs-ko-tag">'+e(KIND[item.kind])+'</p><p class="hs-ko-sentence">'+fill(item.sentence,item.word)+'</p><p class="hs-ko-sub">'+e(item.scene)+'</p>';
 if(t==='MODIFIER')return '<p class="hs-ko-phrase"><mark class="hs-ko-fill">'+e(item.word)+'</mark> '+e(item.noun)+'</p><p class="hs-ko-sub">'+e(item.meaning)+'</p><p class="hs-ko-sentence">'+fill(item.sentence,item.word)+'</p>';
 if(t==='FEELING')return '<p class="hs-ko-situation">'+e(item.situation)+'</p><p class="hs-ko-phrase"><mark class="hs-ko-fill">'+e(item.word)+'</mark></p><p class="hs-ko-sentence">'+e(item.sentence)+'</p>';
 if(t==='CONNECT')return '<p class="hs-ko-sentence">'+e(item.a)+'</p><p class="hs-ko-phrase"><mark class="hs-ko-fill">'+e(item.word)+'</mark></p><p class="hs-ko-sentence">'+e(item.b)+'</p><p class="hs-ko-tag">'+e(D.connect_relations[item.rel].label)+'</p>';
 return '';
}
function coverBlock(item,forRecall){
 const t=themeOf(item.id);
 if(t==='MIMIC')return (forRecall?'':'<p class="hs-ko-tag">'+e(KIND[item.kind])+'</p>')+'<p class="hs-ko-sub">'+e(item.scene)+'</p><p class="hs-ko-sentence">'+blank(item.sentence)+'</p>';
 if(t==='MODIFIER')return forRecall?'<p class="hs-ko-sentence">'+blank(item.sentence)+'</p><p class="hs-ko-sub">'+e(josa(item.noun,EUL))+' 꾸며 주는 말을 떠올려 봐</p>':'<p class="hs-ko-sub">'+e(item.meaning)+'</p><p class="hs-ko-phrase"><span class="hs-ko-blank" aria-label="빈칸">&nbsp;</span> '+e(item.noun)+'</p>';
 if(t==='FEELING')return '<p class="hs-ko-situation">'+e(item.situation)+'</p><p class="hs-ko-sub">이럴 때 많은 친구들은 어떤 마음일까?</p>';
 if(t==='CONNECT')return '<p class="hs-ko-sentence">'+e(item.a)+'</p><p class="hs-ko-phrase"><span class="hs-ko-blank" aria-label="빈칸">&nbsp;</span></p><p class="hs-ko-sentence">'+e(item.b)+'</p>';
 if(t==='CHAIN')return '<p class="hs-ko-phrase">'+e(item.word)+'</p><p class="hs-ko-sub">끝 글자 <b class="hs-ko-last">'+e(lastSyl(item.word))+'</b>'+e(josa(lastSyl(item.word),EURO).slice(1))+' 시작하는 말을 떠올려 봐</p>';
 return '';
}
const lastSyl=w=>[...String(w)].slice(-1)[0]||'';
// 받침에 맞춰 조사를 붙인다 (을/를, 은/는, 과/와, 으로/로). Hangul syllables only; others keep the plain form.
function jong(w){const c=lastSyl(w).charCodeAt(0);return c>=0xAC00&&c<=0xD7A3?(c-0xAC00)%28:-1}
function josa(w,pair){const j=jong(w);if(j<0)return w+pair[1];if(pair[0]==='으로')return w+(j===0||j===8?'로':'으로');return w+(j>0?pair[0]:pair[1])}
// 뜻 단서: the meaning with its noun covered, so the clue points at one noun without naming it.
const clue=item=>String(item.meaning||'').replace(new RegExp(item.noun+'$'),'○○');
const EUL=['을','를'],EUN=['은','는'],GWA=['과','와'],EURO=['으로','로'];
// LINK / CORE questions: {prompt, options:[{key,label}], answer}
function question(item,seed){
 const t=themeOf(item.id);
 if(mode==='LINK'){
  if(t==='MIMIC')return {prompt:'<p class="hs-ko-sentence">'+fill(item.sentence,item.word)+'</p><p class="hs-ko-ask">'+e(josa(item.word,EUN))+' 어떻게 알 수 있는 말일까?</p>',options:[{key:'SOUND',label:'귀로 들려요'},{key:'SHAPE',label:'눈으로 보여요'}],answer:item.kind};
  if(t==='MODIFIER')return {prompt:'<p class="hs-ko-phrase"><mark class="hs-ko-fill">'+e(item.word)+'</mark> <span class="hs-ko-blank" aria-label="빈칸">&nbsp;</span></p><p class="hs-ko-sub">뜻 단서: '+e(clue(item))+'</p><p class="hs-ko-ask">뜻 단서에 가장 잘 어울리는 말은?</p>',options:shuffledFrom([item.noun,...item.wrong_nouns],seed).map(x=>({key:x,label:x})),answer:item.noun};
  if(item.id.startsWith('ff-'))return {prompt:'<p class="hs-ko-sentence">'+e(item.text)+'</p><p class="hs-ko-ask">누구나 확인할 수 있는 일일까, 내 마음일까?</p>',options:[{key:'FACT',label:'사실'},{key:'FEELING',label:'느낌'}],answer:item.kind};
  if(t==='CONNECT')return {prompt:'<p class="hs-ko-sentence">'+e(item.a)+'</p><p class="hs-ko-sentence">'+e(item.b)+'</p><p class="hs-ko-ask">뒤 문장은 앞 문장과 어떤 사이일까?</p>',options:shuffledFrom(Object.keys(D.connect_relations),seed).map(k=>({key:k,label:D.connect_relations[k].label})),answer:item.rel};
 }
 if(t==='MIMIC'||t==='MODIFIER')return {prompt:'<p class="hs-ko-sentence">'+blank(item.sentence)+'</p><p class="hs-ko-ask">빈칸에 가장 잘 어울리는 말은?</p>',options:shuffledFrom([item.word,...item.wrong],seed).map(x=>({key:x,label:x})),answer:item.word,fit:x=>fill(item.sentence,x)};
 if(t==='FEELING')return {prompt:'<p class="hs-ko-situation">'+e(item.situation)+'</p><p class="hs-ko-ask">이럴 때 많은 친구들이 느낄 만한 마음은?</p>',options:shuffledFrom([item.word,...item.wrong],seed).map(x=>({key:x,label:x})),answer:item.word};
 if(t==='CONNECT'){const words=['그리고','그러나','그래서','왜냐하면'];return {prompt:'<p class="hs-ko-sentence">'+e(item.a)+'</p><p class="hs-ko-phrase"><span class="hs-ko-blank" aria-label="빈칸">&nbsp;</span></p><p class="hs-ko-sentence">'+e(item.b)+'</p><p class="hs-ko-ask">앞뒤 사이를 가장 잘 드러내는 말은?</p>',options:shuffledFrom(words,seed).map(x=>({key:x,label:x})),answer:item.word}}
 if(t==='CHAIN'){const pick=item.next[seed%item.next.length];return {prompt:'<p class="hs-ko-phrase">'+e(item.word)+'</p><p class="hs-ko-ask">끝 글자 <b class="hs-ko-last">'+e(lastSyl(item.word))+'</b>'+e(josa(lastSyl(item.word),EURO).slice(1))+' 시작해서 이어지는 말은?</p>',options:shuffledFrom([pick,...item.wrong],seed).map(x=>({key:x,label:x})),answer:pick}}
 return null;
}
// 생각을 여는 단추: hints never name the answer.
function hintFor(item){
 const t=themeOf(item.id);
 if(mode==='LINK'&&t==='MIMIC')return ['눈을 감고도 알 수 있을까? 그러면 귀로 들리는 말이야.','소리가 안 나도 보이는 모습이면 눈으로 보이는 말이야.'];
 if(item.id.startsWith('ff-'))return ['다른 사람이 봐도 똑같이 맞다고 할까?','좋다, 싫다, 귀엽다처럼 내 마음이 들어 있는지 찾아봐.'];
 if(t==='CONNECT')return ['앞 문장과 뒤 문장을 소리 내어 차례로 읽어 봐.','뒤 문장이 반대 이야기인지, 결과인지, 까닭인지 생각해 봐.'];
 if(t==='CHAIN')return [item.hint||'주변에 있는 물건을 떠올려 봐.','끝 글자를 소리 내어 길게 말해 보면 떠오를 거야.'];
 if(t==='FEELING')return ['내가 그 일을 겪었다고 생각해 봐. 마음이 어때?','기쁜 쪽일까, 슬픈 쪽일까 먼저 생각해 봐.'];
 if(t==='MODIFIER')return ['보기를 하나씩 넣어서 소리 내어 읽어 봐. 이상한 말이 있지?','그 말이 어떤 모습인지 머릿속에 그려 봐.'];
 return ['보기를 하나씩 문장에 넣어서 읽어 봐.','그 모습이나 소리를 머릿속에 떠올려 봐.'];
}
function trail(){return '<ol class="hs-hanja-trail" aria-label="이번 판 진행">'+queue.map((x,i)=>'<li class="'+(i<pos?'met':i===pos?'now':'')+'" aria-hidden="true"></li>').join('')+'</ol>'}
function shell(inner,extraClass,withTrail){
 return '<section class="learning-shell hs-hanja-learning hs-ko-learning'+(extraClass?' '+extraClass:'')+'" data-ko-mode="'+mode+'" data-ko-scope="'+e(scope.kind==='THEME'?scope.theme:'REVIEW')+'">'+
  '<div class="hs-hanja-campbar"><button class="hs-hanja-mapbtn" id="koMap" type="button" aria-label="국어 표현 지도 열기">지도</button><span class="hs-hanja-camplabel">'+e(scopeLabel())+'</span>'+(withTrail?trail():'')+'</div>'+
  inner+'<p class="hs-hanja-authority">국어 표현 말 참고 연습 · 교과 성취 점수와 별도</p><button class="btn secondary" id="koExit" type="button">학습 방법으로 돌아가기</button></section>';
}
function keepInView(sel){
 requestAnimationFrame(()=>{
  const el=document.querySelector(sel);if(!el||el.hidden||!el.getClientRects().length)return;
  const bar=document.getElementById('partnerBar'),nav=document.getElementById('bottomNav');
  const tops=[innerHeight];for(const b of [bar,nav]){const r=b?.getBoundingClientRect();if(r&&r.height&&r.top>innerHeight*.4)tops.push(r.top)}
  const limit=Math.min(...tops)-10,r=el.getBoundingClientRect();
  if(r.bottom>limit)window.scrollBy({top:Math.min(r.bottom-limit,Math.max(0,r.top-70)),behavior:'smooth'});
 });
}
function bindShell(){
 q('#koExit').onclick=()=>{stopSound();if(typeof currentTab!=='undefined')currentTab='home';if(typeof renderHome==='function')renderHome()};
 q('#koMap').onclick=()=>{stopSound();renderMap()};
}
function readText(item){
 const t=themeOf(item.id);
 if(t==='MIMIC'||t==='MODIFIER')return item.sentence.replace('{}',item.word);
 if(t==='FEELING')return item.situation+' '+item.sentence;
 if(t==='CONNECT')return item.a+' '+item.word+' '+item.b;
 return item.word;
}
// What the cover shows after it opens. Expected words are examples, not the only right answer (GPT G4).
function others(item){return (item.accept||[]).filter(x=>x!==item.word&&x.length>=2&&!/[^가-힣]/.test(x)).slice(0,4)}
function revealHtml(item){
 const t=themeOf(item.id),ex=others(item),alt=ex.length&&(t==='MIMIC'||t==='MODIFIER')?'<span class="hs-ko-sub">이런 말도 돼: '+ex.map(e).join(' · ')+'</span>':'';
 if(t==='MIMIC'||t==='MODIFIER')return '<span class="hs-ko-tag">예시</span><span class="hs-ko-sentence">'+fill(item.sentence,item.word)+'</span>'+alt;
 if(t==='FEELING')return '<span class="hs-ko-tag">예시</span><span class="hs-ko-phrase">'+e(item.word)+'</span><span class="hs-ko-sub">'+e(item.sentence)+'</span><span class="hs-ko-sub">다른 마음이 들 수도 있어. 그것도 괜찮아.</span>';
 if(t==='CONNECT'){const r=D.connect_relations[item.rel];return '<span class="hs-ko-phrase">'+e(item.word)+'</span><span class="hs-ko-sub">'+e(r.label)+' · '+e(r.why||'')+'</span>'}
 return '<span class="hs-ko-tag">예시</span><span class="hs-ko-phrase">'+item.next.map(e).join(' · ')+'</span><span class="hs-ko-sub">다른 말도 '+e(josa(lastSyl(item.word),EURO))+' 시작하면 돼</span>';
}
// After a choice: why it fits, and that other fitting words are not wrong.
function afterNote(item){
 const t=themeOf(item.id);
 if(t==='CONNECT'){const r=D.connect_relations[item.rel];return '<span class="hs-ko-sub">'+e(r.why||'')+(item.rel!=='AND'?' 그리고를 넣어도 말은 이어지지만, 이 말이 앞뒤 사이를 더 잘 보여 줘.':'')+'</span>'}
 if(t==='MODIFIER'||t==='FEELING'||t==='MIMIC'){const ex=others(item);return mode==='CORE'?'<span class="hs-ko-sub">'+(ex.length&&t!=='FEELING'?'이런 말도 어울려: '+ex.map(e).join(' · ')+'. ':'')+(t==='FEELING'?'다른 마음이 들 수도 있어.':'다른 알맞은 말도 있을 수 있어.')+'</span>':''}
 return '';
}
// A wrong pick that still makes sense gets a kinder reason (connect words, chain rule).
function wrongNote(item,key,qn){
 const t=themeOf(item.id);
 if(t==='CONNECT'&&mode==='CORE'&&key==='그리고')return '그리고를 넣어도 말은 이어져. 그런데 앞뒤 사이를 더 잘 보여 주는 말이 있어. 남은 보기도 넣어 봐.';
 if(t==='CHAIN')return e(josa(key,EUN))+' 끝 글자 <b class="hs-ko-last">'+e(lastSyl(item.word))+'</b>'+e(josa(lastSyl(item.word),EURO).slice(1))+' 시작하지 않아. 남은 보기를 살펴봐.';
 return '';
}
function render(){
 if(pos>=queue.length){
  if(mode==='TRACE'&&step==='VIEW'){partState(scope.theme,mode,scope.part).seen=true;persist();step='COVER';queue=partRows(scope.theme,mode,scope.part).slice();pos=0;again={};round.firstSeen=new Set()}
  else return renderSummary();
 }
 stopSound();const item=queue[pos],myGen=++gen;started=Date.now();wrong=0;hints=0;done=false;revealed=false;
 const comeback=round.firstSeen.has(item.id),t=themeOf(item.id);
 const title=mode==='TRACE'?(step==='VIEW'?'보고 읽기':'가리고 떠올리기'):DESC[mode];
 const head='<div class="learn-head"><div><span class="phase-chip">'+mode+'</span><h2>'+e(title)+'</h2></div><b>'+(pos+1)+'/'+queue.length+'</b></div>';
 let body;
 if(mode==='TRACE'&&step==='VIEW'){
  body='<div class="hs-ko-card">'+viewBlock(item)+'</div><p id="koFeedback" role="status" aria-live="polite"></p><div class="btn-row"><button class="btn secondary" id="koRead" type="button">읽어 주기</button><button class="btn primary" id="koNext" type="button">다음</button></div>';
 }else if(mode==='TRACE'||mode==='RECALL'){
  body=(comeback?'<p class="hs-hanja-again">다시 만난 말</p>':'')+'<div class="hs-ko-card">'+coverBlock(item,mode==='RECALL')+'</div>'+
   '<button class="hs-hanja-cover" id="koReveal" type="button">'+(t==='CHAIN'?'떠올려 보고 눌러서 이어지는 말 보기':'떠올려 보고 눌러서 확인')+'</button>'+
   '<p id="koFeedback" role="status" aria-live="polite"></p>'+
   '<div class="btn-row"><button class="btn gold" id="koHint" type="button">힌트</button></div>'+
   '<div class="btn-row hs-hanja-selfmark" hidden><button class="btn secondary" id="koNotYet" type="button">아직이야</button><button class="btn primary" id="koKnow" type="button">떠올렸어</button></div>';
 }else{
  const qn=question(item,pos+item.id.length);
  body=(comeback?'<p class="hs-hanja-again">다시 만난 말</p>':'')+'<div class="hs-ko-card">'+qn.prompt+'</div><p id="koFeedback" role="status" aria-live="polite"></p><div class="choice-grid hs-ko-options">'+qn.options.map(o=>'<button class="choice" type="button" data-ko-answer="'+e(o.key)+'">'+e(o.label)+'</button>').join('')+'</div>'+
   '<div class="btn-row"><button class="btn gold" id="koHint" type="button">힌트</button><button class="btn secondary" id="koPass" type="button">모르겠어</button><button class="btn primary" id="koNext" type="button" disabled>다음</button></div>';
  curQ=qn;
 }
 q('#view').innerHTML=shell(head+'<section class="card word-card">'+body+'</section>','',true);
 bindShell();
 if(pos===0&&!comeback)window.scrollTo({top:0});
 if(mode==='TRACE'&&step==='VIEW'){
  q('#koRead').onclick=()=>{if(!readAloud(readText(item)))q('#koFeedback').textContent='이 기기에서는 읽어 주기를 할 수 없어. 천천히 소리 내어 읽어 봐.'};
  q('#koNext').onclick=()=>{record(item,'EXPOSED');pos++;render()};keepInView('#koNext');return;
 }
 const hintBtn=q('#koHint'),hl=hintFor(item);
 hintBtn.onclick=()=>{if(done||revealed&&mode!=='LINK'&&mode!=='CORE')return;hints++;q('#koFeedback').textContent=hl[Math.min(hints,hl.length)-1];if(hints>=hl.length)hintBtn.disabled=true;keepInView('#koHint')};
 if(mode==='TRACE'||mode==='RECALL'){
  const reveal=()=>{
   if(revealed)return;revealed=true;
   const b=q('#koReveal');b.classList.add('open');b.disabled=true;
   b.innerHTML=revealHtml(item);
   hintBtn.disabled=true;q('.hs-hanja-selfmark').hidden=false;
   // 스스로 확인: the child says whether it came to mind; nothing here checks the answer (GPT G4).
   q('#koFeedback').textContent=t==='CHAIN'?'내가 떠올린 말이 끝 글자로 시작했니? 진짜 있는 말인지 어른과 함께 확인해도 좋아.':'가리기 전에 떠올린 말과 비슷했니? 다른 알맞은 말이었어도 괜찮아.';
   keepInView('.hs-hanja-selfmark');
  };
  q('#koReveal').onclick=reveal;
  const mark=know=>{
   if(!revealed||done||myGen!==gen)return;done=true;
   const h=book(),inReview=scope.kind==='REVIEW'&&(h.wrongLog[item.id]|0)>0;
   // The answer is always shown before a self-mark, so a review word leaves the pile only when no hint was used.
   const clears=know&&inReview&&!hints;
   record(item,know?'SELF_REPORTED_KNOWN':'SELF_REPORTED_NOT_YET',inReview?{review_cleared:clears,cleared_by:clears?'SELF_REPORTED_NO_HINT':null}:null);
   const first=!round.firstSeen.has(item.id);round.firstSeen.add(item.id);
   if(know){if(first&&!hints)round.known++;if(clears){delete h.wrongLog[item.id];h.recovered++;round.recovered++}}
   else{h.wrongLog[item.id]=(h.wrongLog[item.id]|0)+1;round.missed.add(item.id);comeBack(item)}
   persist();pos++;render();
  };
  q('#koKnow').onclick=()=>mark(true);
  q('#koNotYet').onclick=()=>mark(false);
  keepInView('#koReveal');
  return;
 }
 const qn=curQ;
 const finish=result=>{
  done=true;
  const h=book(),first=!round.firstSeen.has(item.id),inReview=scope.kind==='REVIEW'&&(h.wrongLog[item.id]|0)>0;round.firstSeen.add(item.id);
  record(item,result,inReview?{review_cleared:result==='CORRECT',cleared_by:result==='CORRECT'?'CHOICE_FIRST_TRY_NO_HINT':null}:null);
  let note='';
  if(result==='CORRECT'){if(first)round.first++;if(scope.kind==='REVIEW'&&(h.wrongLog[item.id]|0)>0){delete h.wrongLog[item.id];h.recovered++;round.recovered++;note=' · 다시 만날 말에서 빠졌어'}}
  else{h.wrongLog[item.id]=(h.wrongLog[item.id]|0)+1;round.missed.add(item.id);if(comeBack(item))note=' · 조금 뒤에 다시 만나'}
  persist();
  const shown=qn.options.find(o=>o.key===qn.answer)?.label||'';
  const full=qn.fit?qn.fit(qn.answer):'';
  q('#koFeedback').innerHTML=(result==='CORRECT'?'찾았어! ':'다시 찾을 수 있어! ')+(full?'<span class="hs-ko-sentence">'+full+'</span>':e(shown))+e(note)+afterNote(item);
  document.querySelectorAll('[data-ko-answer]').forEach(b=>{b.disabled=true;if(b.dataset.koAnswer===qn.answer)b.classList.add('correct')});
  hintBtn.disabled=true;q('#koPass').disabled=true;q('#koNext').disabled=false;keepInView('#koNext');
 };
 q('#koNext').onclick=()=>{pos++;render()};
 q('#koPass').onclick=()=>{if(!done)finish('PASS')};
 document.querySelectorAll('[data-ko-answer]').forEach(b=>b.onclick=()=>{
  if(done||b.disabled)return;
  if(b.dataset.koAnswer!==qn.answer){
   wrong++;b.disabled=true;b.classList.add('wrong');
   // CORE: show the odd sentence so the child hears why it does not fit (evidence, not a red X)
   q('#koFeedback').innerHTML=wrongNote(item,b.dataset.koAnswer,qn)||(qn.fit?'<span class="hs-ko-sentence">'+qn.fit(b.dataset.koAnswer)+'</span> · 읽어 보니 어때? 남은 보기도 넣어 봐.':'아직 아니야. 남은 보기를 비교해 볼까?');
   return;
  }
  finish(wrong?'WRONG':hints?'HINT_USED':'CORRECT');
 });
 keepInView('.hs-ko-options');
}
function renderSummary(){
 const h=book(),total=round.total,met=queue.filter((x,i,a)=>a.indexOf(x)===i);
 const good=mode==='TRACE'||mode==='RECALL'?round.known:round.first;
 if(scope.kind==='THEME'){const p=partState(scope.theme,mode,scope.part);p.seen=true;p.best=Math.max(p.best|0,good);p.total=total;persist()}
 const nextPart=scope.kind==='THEME'&&scope.part<parts(scope.theme,mode)-1,rp=reviewPool(mode);
 const self=mode==='TRACE'||mode==='RECALL',line=(self?'힌트 없이 떠올렸다고 한 말 ':'힌트 없이 한 번에 찾은 말 ')+good+'/'+total;
 const label=x=>x.word||x.text;
 const inner='<div class="learn-head"><div><span class="phase-chip">'+mode+'</span><h2>'+e(scope.kind==='REVIEW'?'다시 만나기 끝':scopeLabel()+' 끝')+'</h2></div></div>'+
  '<section class="card word-card hs-hanja-summary"><p class="hs-hanja-score">'+e(line)+'</p>'+
  '<ul class="hs-hanja-chars hs-ko-words">'+met.map(x=>'<li class="'+(round.missed.has(x.id)?'miss':'ok')+'"><b>'+e(label(x))+'</b><small>'+e(x.id.startsWith('ff-')?FF[x.kind]:themeOf(x.id)==='CONNECT'?x.word:themeOf(x.id)==='MIMIC'?KIND[x.kind]:themeOf(x.id)==='MODIFIER'?x.noun:themeOf(x.id)==='CHAIN'?josa(lastSyl(x.word),EURO):'')+'</small></li>').join('')+'</ul>'+
  (round.missed.size?'<p class="hs-hanja-note">다시 만날 말에 넣어 뒀어.</p>':'<p class="hs-hanja-note">이번에 놓친 말은 없어.</p>')+
  (round.recovered?'<p class="hs-hanja-note">'+round.recovered+'개를 되찾았어.</p>':'')+
  (self?'<p class="hs-hanja-note">내가 스스로 확인한 기록이야. 맞고 틀림을 매기지 않아.</p>':'')+
  '<div class="btn-row hs-hanja-next"><button class="btn secondary" id="koAgain" type="button">한 번 더</button>'+
  (nextPart?'<button class="btn primary" id="koNextPart" type="button">다음 '+partRows(scope.theme,mode,scope.part+1).length+'개</button>':'')+
  (rp.length?'<button class="btn gold" id="koReviewGo" type="button">다시 만날 말 '+rp.length+'개</button>':'')+
  '</div></section>';
 q('#view').innerHTML=shell(inner,'hs-hanja-done');
 bindShell();window.scrollTo({top:0});keepInView('.hs-hanja-next');
 q('#koAgain').onclick=()=>startRound();
 if(nextPart)q('#koNextPart').onclick=()=>{scope={kind:'THEME',theme:scope.theme,part:scope.part+1};startRound()};
 if(rp.length)q('#koReviewGo').onclick=()=>{scope={kind:'REVIEW'};startRound()};
}
function themeLine(id){
 const n=parts(id,mode),t=book().themes[id]||{},bits=[];
 for(let i=0;i<n;i++){const p=t[mode+':'+i];if(p?.seen)bits.push((i+1)+'번 '+(p.best|0)+'/'+(p.total||partRows(id,mode,i).length))}
 return bits.length?bits.join(' · '):'아직 안 가 봤어';
}
function renderMap(){
 stopSound();
 const g=gradeNow();
 const rp=reviewPool(mode);
 const tabs='<div class="hs-hanja-modes" role="group" aria-label="학습 방법">'+MODES.map(m=>'<button type="button" class="'+(m===mode?'on':'')+'" data-ko-switch="'+m+'" aria-pressed="'+(m===mode)+'"><b>'+KO[m]+'</b><small>'+m+'</small></button>').join('')+'</div>';
 const list='<ol class="hs-hanja-camps hs-ko-themes">'+themes().map((t,i)=>{
  const ok=allows(t.id,mode),n=ok?parts(t.id,mode):0;
  return '<li><button type="button" data-ko-theme="'+t.id+'" '+(ok?'':'disabled')+'><span class="no">'+(i+1)+'</span><span class="chars">'+e(t.label)+(t.id==='FEELING'&&mode==='LINK'?' · 사실과 느낌':'')+'</span><small>'+(ok?e(themeLine(t.id))+(n>1?' · '+n+'번까지':''):'글자 조각·숨은 단어에서 할 수 있어')+'</small></button>'+
   (ok&&n>1?'<div class="hs-ko-parts">'+Array.from({length:n},(_,k)=>'<button type="button" data-ko-part="'+t.id+':'+k+'">'+(k+1)+'번</button>').join('')+'</div>':'')+'</li>'}).join('')+'</ol>';
 const more='<div class="hs-hanja-gather"><button type="button" data-ko-review '+(rp.length?'':'disabled')+'><b>다시 만날 말</b><small>'+(rp.length?rp.slice(0,6).map(x=>e(x.word||x.text.slice(0,8))).join(' · ')+(rp.length>6?' …':'')+' · '+rp.length+'개':'아직 없어')+'</small></button>'+
  (window.HideLearningTermLoaderV1&&window.HideTermDecoderV1?'<button type="button" data-ko-term><b>학년 교과 어휘</b><small>'+(g?e(g)+'학년 국어 낱말 · 학년 과제 길':'학년이 확인되면 그 학년 국어 낱말로 연습해')+'</small></button>':'')+'</div>';
 // Scope line (GPT G4): who this practice is for, and that it stays apart from Ready grade tasks.
 const scopeLine='<p class="hs-ko-scope">'+e(String(D.intended_band||'').replace(/\s*\(.*\)\s*$/,''))+' · 참고 연습 · 학년 과제와 따로 기록돼'+(g?' · 확인된 학년 '+e(g)+'학년':'')+'</p>';
 const inner='<div class="learn-head"><div><span class="phase-chip">MAP</span><h2>국어 표현 지도</h2></div><b>'+e(KO[mode])+'</b></div>'+scopeLine+tabs+list+more;
 q('#view').innerHTML=shell(inner,'hs-hanja-mapview hs-ko-mapview');
 bindShell();window.scrollTo({top:0});q('.hs-hanja-campbar').hidden=true;
 document.querySelectorAll('[data-ko-switch]').forEach(b=>b.onclick=()=>{mode=b.dataset.koSwitch;renderMap()});
 document.querySelectorAll('[data-ko-theme]').forEach(b=>b.onclick=()=>{if(b.disabled)return;const id=b.dataset.koTheme,last=book().last;scope={kind:'THEME',theme:id,part:last.theme===id?last.part:0};startRound()});
 document.querySelectorAll('[data-ko-part]').forEach(b=>b.onclick=()=>{const [id,k]=b.dataset.koPart.split(':');scope={kind:'THEME',theme:id,part:+k|0};startRound()});
 const rv=q('[data-ko-review]');if(rv)rv.onclick=()=>{if(rv.disabled)return;scope={kind:'REVIEW'};startRound()};
 const tb=q('[data-ko-term]');if(tb)tb.onclick=()=>{termOnce=true;if(typeof startHomeMode==='function')startHomeMode(mode)};
}
// app.js startHomeMode asks this before its 학년 교과 path: true = open 국어 표현 연습.
// "학년 교과 어휘" on the map sets a one-shot pass-through so the existing grade path runs unchanged.
function wants(){if(termOnce){termOnce=false;return false}return true}
async function open(raw){
 const chosen=String(raw||'').toUpperCase();if(!MODES.includes(chosen))return {state:'BAD_MODE'};
 try{
  await load();mode=chosen;
  // The map is the entry: the child picks a theme for the chosen way of learning.
  renderMap();return {state:'READY',mode,themes:themes().length,grade_authority:D.grade_authority};
 }catch(ex){if(typeof hsShowNotice==='function')hsShowNotice('국어 표현 연습 연결 실패: '+String(ex.message||ex));return {state:'BLOCKED',reason:String(ex.message||ex)}}
}
window.HideKoreanExpressionV1=Object.freeze({version:'2026.11.26-korean-expression',open,wants,
 // test hook (read only): which item is on screen and, for LINK/CORE, the key of the fitting option
 peek:()=>({mode,scope:{...scope},item:queue[pos]?.id||null,step,answer:mode==='LINK'||mode==='CORE'?curQ?.answer??null:null,pos,len:queue.length}),
 status:()=>({state:D?'LOADED':'NOT_LOADED',counts:D?{mimic:D.mimic.length,modifier:D.modifier.length,feeling:D.feeling.length,fact_feeling:D.fact_feeling.length,connect:D.connect.length,chain:D.chain.length}:null,review:D?Object.keys(book().wrongLog).length:0})});
})();
