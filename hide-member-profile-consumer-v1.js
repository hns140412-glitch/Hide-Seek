(() => {
'use strict';
/**
 * Read-only consumer of TAKY confirmed family member profiles. No new
 * profile author, no auto-import of unowned legacy study data.
 */
if(window.HideMemberProfileConsumerV1)return;
const VERSION='HIDE_MEMBER_PROFILE_CONSUMER_V1';
const clean=v=>typeof v==='string'?v.trim():'';
const ID=/^[\p{L}\p{N}._:-]{1,128}$/u;
const SCHOOL=/^(?:PRESCHOOL|E[1-6]|M[1-3]|OTHER)$/;
const FLAG='hide_seek_member_scope_ever_bound_v1';
const GUEST='hide_seek_state_guest_v1';
let singleChild=false;
let generation=0,current={state:'UNBOUND',family_id:null,member_id:null,profile:null,reason:null};
const inbound=()=>clean(new URLSearchParams(location.search).get('child_id'));
// Soft holds: the shared profile is simply not there yet (or unreachable) on a device that was never bound.
const SOFT=new Set(['CONFIRMED_PROFILE_MISSING','CENTRAL_MEMBER_PROFILE_UNAVAILABLE','FAMILY_AUTH_REQUIRED']);
function isScoped(){
  if(localStorage.getItem(FLAG)||inbound())return true;
  if(current.state==='BOUND'||current.state==='CHOICE_REQUIRED')return true;
  return current.state==='HOLD'&&!SOFT.has(current.reason);
}
function status(){return {state:current.state,family_id:current.family_id,member_id:current.member_id,
  profile:current.profile,reason:current.reason,scoped:isScoped()}}
function ui(){
  if(!document.querySelector||!document.createElement||!document.getElementById)return;
  const showing=current.state!=='UNBOUND'&&(inbound()||localStorage.getItem(FLAG)||current.state==='CHOICE_REQUIRED');
  let root=document.getElementById('hideCentralProfileStatus');
  if(!showing){if(root)root.hidden=true;return}
  if(!root){
    const app=document.querySelector('#app'),main=document.querySelector('main#view');
    if(!app||!main)return;
    root=document.createElement('section');root.id='hideCentralProfileStatus';
    root.setAttribute('role','status');root.setAttribute('aria-live','polite');
    root.style.cssText='margin:5px 14px;padding:9px 12px;background:#eaf3eb;border:1px solid #cfe4d4;border-radius:14px;font:600 12px/1.45 system-ui;color:#28543c';
    app.insertBefore(root,main);
  }
  root.hidden=false;root.replaceChildren();root.dataset.state=current.state;
  const title=document.createElement('b');
  title.textContent=current.state==='BOUND'?'가족 학습자 프로필 연결됨':
    current.state==='CHOICE_REQUIRED'?'학습할 자녀 선택':'가족 프로필 확인 필요';
  root.appendChild(title);
  const body=document.createElement('p');body.style.cssText='margin:3px 0 0';
  body.textContent=current.state==='BOUND'?
    current.profile.displayName+' · '+current.profile.gradeLabel+' · 자녀별 학습 기록 분리':
    current.state==='CHOICE_REQUIRED'?
    '같은 가족의 학습자가 여러 명입니다. 학습할 아이를 선택해 주세요.':
    '로그인한 가족의 확정 프로필을 확인하기 전에는 다른 자녀의 기록을 불러오지 않습니다.';
  root.appendChild(body);
  if(current.state==='BOUND'&&localStorage.getItem(BASE_STORAGE_KEY)){
    const note=document.createElement('small');
    note.textContent='기존 기기의 미분류 기록은 보존했으며 다른 자녀에게 자동 이전하지 않습니다.';
    root.appendChild(note);
    if(canImportLegacy()){
      const review=document.createElement('button');
      review.type='button';review.textContent='이전 학습 기록 확인';
      review.style.cssText='display:block;margin-top:6px;padding:7px 11px;border:0;border-radius:10px;background:#d6ebd5;color:#204b35;font-weight:700';
      review.onclick=()=>{
        review.disabled=true;
        const info=legacySummary();
        if(!info.ok){note.textContent='이전 기록을 읽을 수 없어 원본을 보존했습니다.';return}
        const prompt=document.createElement('p');
        prompt.textContent='기존 이름: '+info.name+' · 직접 입력한 단어장 '+info.sheets+'개 · 학습 흔적 '+info.progress+'회. 이 기록이 현재 선택한 '+current.profile.displayName+'의 것인지 확인해 주세요.';
        root.appendChild(prompt);
        const confirm=document.createElement('button');
        confirm.type='button';confirm.textContent='이 아이의 기록으로 확인하고 가져오기';
        confirm.style.cssText=review.style.cssText;
        confirm.onclick=()=>{
          const outcome=importLegacy({ownerConfirmed:true});
          note.textContent=outcome.ok?'이전 기록을 이 아이에게 복원했습니다. 원본도 보존했습니다.':'가져오기를 중단하고 원본을 보존했습니다.';
          confirm.disabled=true;
        };
        root.appendChild(confirm);
      };
      root.appendChild(review);
    }
  }
  if(current.state==='CHOICE_REQUIRED'&&Array.isArray(current.candidates)){
    for(const c of current.candidates){
      const button=document.createElement('button');button.type='button';
      button.textContent=c.label;
      button.style.cssText='margin:7px 7px 0 0;padding:8px 11px;border:0;border-radius:10px;background:#d0e9db;color:#17402b;font:700 12px system-ui';
      button.onclick=()=>void selectMember(c.id);
      root.appendChild(button);
    }
  }
}
function canImportLegacy(){
  // Offered only when the family has exactly one authorized child, and only after an explicit tap + confirm.
  return singleChild&&current.state==='BOUND'&&!!localStorage.getItem(BASE_STORAGE_KEY)&&
    !S.profile?.legacyImportConfirmedAt&&Number(S.xp||0)===0&&
    (!Array.isArray(S.sessions)||S.sessions.length===0)&&
    Array.isArray(S.sheets)&&S.sheets.every(sh=>sh.sourceType==='sample'||sh.sourceType==='ready-planner');
}
function legacySummary(){
  const raw=localStorage.getItem(BASE_STORAGE_KEY);
  if(!raw||raw.length>4_000_000)return {ok:false};
  try{
    const obj=JSON.parse(raw);
    if(!obj||typeof obj!=='object'||Array.isArray(obj))return {ok:false};
    const sheets=Array.isArray(obj.sheets)?obj.sheets.filter(s=>s?.sourceType!=='sample').length:0;
    return {ok:true,name:clean(obj.profile?.displayName).slice(0,50)||'미지정',
      sheets,progress:Array.isArray(obj.sessions)?obj.sessions.length:0};
  }catch{return {ok:false}}
}
function importLegacy({ownerConfirmed=false}={}){
  if(ownerConfirmed!==true||!canImportLegacy())
    return {ok:false,reason:'OWNER_CONFIRMATION_AND_EMPTY_MEMBER_STATE_REQUIRED'};
  const summary=legacySummary();
  if(!summary.ok)return {ok:false,reason:'LEGACY_RECORD_INVALID'};
  try{
    const old=migrate(JSON.parse(localStorage.getItem(BASE_STORAGE_KEY)));
    if(!Array.isArray(old.sheets)||old.sheets.length>90||
       old.sheets.reduce((n,sh)=>n+(sh.items?.length||0),0)>3000)
      return {ok:false,reason:'LEGACY_SIZE_REVIEW_REQUIRED'};
    const official={...S.profile,legacyImportConfirmedAt:new Date().toISOString(),
      legacyEvidenceAuthority:'LOCAL_UNVERIFIED_NOT_CENTRAL'};
    // Keep the whole earlier study state (word sheets, hanja camps, cycles, memory),
    // but take identity, Ready session and onboarding from the confirmed member.
    const sid=sh=>sh?.sheetId||sh?.id;
    const readySheets=(S.sheets||[]).filter(sh=>sh.sourceType==='ready-planner'&&!old.sheets.some(o=>sid(o)===sid(sh)));
    const approvedData={
      ...old,profile:official,
      sharedLearningContext:S.sharedLearningContext,onboardingDone:S.onboardingDone,onboardingStep:S.onboardingStep,
      sheets:[...old.sheets,...readySheets],
      activeSheetId:readySheets.some(sh=>sid(sh)===S.activeSheetId)?S.activeSheetId:old.activeSheetId,
      sessions:Array.isArray(old.sessions)?old.sessions.slice(-1000):[],
      xp:Number.isFinite(old.xp)?Math.max(0,old.xp):0,
      streak:Number.isFinite(old.streak)?Math.max(0,old.streak):0,
      ocrDraft:null
    };
    // Never copy old URL session, auth token, child ID, original avatar,
    // browser-bound outbox or any unconfirmed server learning outcomes.
    const prior=S;S=approvedData;
    try{save()}catch(error){S=prior;return {ok:false,reason:'SCOPED_IMPORT_SAVE_FAILED'}}
    try{render()}catch{}
    return {ok:true,source:'EXPLICIT_LEGACY_OWNER_CONFIRMATION',sheets:summary.sheets};
  }catch{return {ok:false,reason:'LEGACY_IMPORT_VALIDATION_FAILED'}}
}
function publish(next){
  current=next;
  if(document.documentElement?.dataset)document.documentElement.dataset.hideMemberProfile=next.state;
  ui();try{window.dispatchEvent(new CustomEvent('hide-confirmed-member-context-changed'));void 0}catch{}return status();
}
function resetGuest(){
  globalThis.HideProfileBindingInProgress=true;
  try{
    STORAGE_KEY=GUEST;
    if(typeof viewStack!=='undefined')viewStack=[];if(typeof currentTab!=='undefined')currentTab='home';
    if(typeof load==='function'&&typeof S!=='undefined')S=load();
    window.HideSeekBridge?.resetProfileBaseline?.();
  }finally{globalThis.HideProfileBindingInProgress=false}
  try{render()}catch{}
}
function clear(){
  generation++;
  if(localStorage.getItem(FLAG))resetGuest();
  return publish({state:'UNBOUND',family_id:null,member_id:null,profile:null,reason:null});
}
function hold(reason,family_id=null){
  if(localStorage.getItem(FLAG))resetGuest();
  return publish({state:'HOLD',reason,family_id,member_id:null,profile:null});
}
async function getProfile(runtime,family_id,member_id){
  const token=clean(await runtime.getToken());
  if(token.length<16)throw Error('VERIFIED_TOKEN_REQUIRED');
  const base=new URL(runtime.apiBaseUrl,location.href);
  if(base.protocol!=='https:'&&!['127.0.0.1','localhost'].includes(base.hostname))
    throw Error('HTTPS_REQUIRED');
  const response=await (runtime.fetchImpl||fetch)(new URL('/api/family/member-profile',base).href,{
    method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+token},
    body:JSON.stringify({action:'GET',family_id,member_id}),cache:'no-store',credentials:'omit'
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok||result.ok!==true)throw Error('MEMBER_PROFILE_FETCH_FAILED');
  if(result.found!==true||!clean(result.etag)||!result.projection)return null;
  const p=result.projection;
  if(p.member_id!==member_id||p.status!=='CONFIRMED'||!Number.isInteger(p.profile_version)||
    p.profile_version<1||!clean(p.display_name)||!SCHOOL.test(p.school_stage||''))
    throw Error('UNCONFIRMED_MEMBER_PROFILE');
  const name=p.share_name_mode==='NICKNAME_ONLY'?clean(p.nickname)||clean(p.display_name):
    p.share_name_mode==='NAME_ONLY'?clean(p.legal_name)||clean(p.display_name):
    clean(p.display_name);
  return {displayName:name.slice(0,80),schoolStage:p.school_stage,version:p.profile_version,
    gradeLabel:p.school_stage==='PRESCHOOL'?'미취학':
    /^E[1-6]$/.test(p.school_stage)?'초등 '+p.school_stage.slice(1)+'학년':p.school_stage};
}
function apply(family_id,member_id,profile){
  if(typeof STORAGE_KEY==='undefined'||typeof S==='undefined'||typeof load!=='function')
    throw Error('EXISTING_HIDE_STATE_REQUIRED');
  const key='hide_seek_state_member_v1:'+encodeURIComponent(family_id)+':'+encodeURIComponent(member_id);
  const changing=STORAGE_KEY!==key;
  globalThis.HideProfileBindingInProgress=true;
  try{
    if(changing){
      save();
      STORAGE_KEY=key;
      localStorage.setItem(FLAG,'1');
      S=load(); // Never fall back from a scoped member to legacy data.
      const fromReady=window.HideSeekBridge?.context?.();
      if(fromReady?.child_id===member_id&&fromReady?.session_id)
        S.sharedLearningContext={...fromReady};
    }
    S.profile={...(S.profile||{}),
      memberId:member_id,centralFamilyId:family_id,displayName:profile.displayName,
      school_grade:/^E[1-6]$/.test(profile.schoolStage)?Number(profile.schoolStage.slice(1)):/^M[1-3]$/.test(profile.schoolStage)?6+Number(profile.schoolStage.slice(1)):'',
      school_stage:profile.schoolStage==='PRESCHOOL'?'preschool':
        /^E[1-6]$/.test(profile.schoolStage)?'elementary':/^M[1-3]$/.test(profile.schoolStage)?'middle':'',
      centralSchoolStage:profile.schoolStage,centralProfileVersion:profile.version,
      centralProfileSource:'TAKY_CONFIRMED_MEMBER',
      updatedAt:new Date().toISOString()};
    if(!S.onboardingDone){S.onboardingDone=true;S.onboardingStep=4}
    save();window.HideSeekBridge?.resetProfileBaseline?.();
  }finally{globalThis.HideProfileBindingInProgress=false}
  try{render()}catch{}
}
async function authContext(){
  const runtime=window.TAKY_FAMILY_RUNTIME;
  if(!runtime?.apiBaseUrl||typeof runtime.currentSession!=='function'||
    typeof runtime.getFamilyId!=='function'||typeof runtime.getToken!=='function')
    return {ok:false,reason:'FAMILY_AUTH_REQUIRED'};
  const session=await runtime.currentSession();
  const family_id=clean(await runtime.getFamilyId());
  if(!family_id||family_id!==session?.family_id)return {ok:false,reason:'FAMILY_MISMATCH'};
  const allowed=new Set([clean(session.self_member_id),
    ...(Array.isArray(session.authorized_member_ids)?session.authorized_member_ids:[])
  ].map(clean).filter(Boolean));
  return {ok:true,runtime,session,family_id,allowed};
}
async function bind(id,context,seq){
  if(!ID.test(id)||!context.allowed.has(id))return hold('MEMBER_NOT_AUTHORIZED',context.family_id);
  if(current.state==='BOUND'&&(current.family_id!==context.family_id||current.member_id!==id)){
    resetGuest();publish({state:'HOLD',family_id:context.family_id,member_id:null,profile:null,reason:'MEMBER_SWITCH_PENDING'});
  }
  let profile;
  try{profile=await getProfile(context.runtime,context.family_id,id)}
  catch{return seq===generation?hold('CENTRAL_MEMBER_PROFILE_UNAVAILABLE',context.family_id):status()}
  if(seq!==generation||context.runtime!==window.TAKY_FAMILY_RUNTIME)return status();
  if(!profile)return hold('CONFIRMED_PROFILE_MISSING',context.family_id);
  try{apply(context.family_id,id,profile)}
  catch{return hold('SCOPED_MEMBER_STATE_ERROR',context.family_id)}
  const result=publish({state:'BOUND',family_id:context.family_id,member_id:id,profile,reason:null});
  try{window.dispatchEvent(new CustomEvent('taky-hide-member-profile-bound',{detail:{family_id:context.family_id,member_id:id}}))}catch{}
  try{void window.HideSeekBridge?.syncFamilyCharacterProfile?.()}catch{}
  return result;
}
async function start(override=''){
  const seq=++generation;
  let context;
  try{context=await authContext()}catch{return seq===generation?hold('FAMILY_AUTH_FAILED'):status()}
  if(seq!==generation)return status();
  if(!context.ok){if(!window.TAKY_FAMILY_RUNTIME&&!localStorage.getItem(FLAG)&&!inbound())return publish({state:'UNBOUND',family_id:null,member_id:null,profile:null,reason:null});return hold(context.reason)}
  const requested=inbound();
  if(requested&&!context.allowed.has(requested))return hold('INBOUND_MEMBER_UNAUTHORIZED',context.family_id);
  const children=[...context.allowed].filter(x=>x!==clean(context.session.self_member_id));
  singleChild=children.length===1;
  const member=clean(override)||requested;
  if(member)return bind(member,context,seq);
  if(children.length===1)return bind(children[0],context,seq);
  if(children.length===0)return hold('NO_AUTHORIZED_CHILD',context.family_id);
  if(current.state==='BOUND')resetGuest();
  const candidates=[];
  for(let i=0;i<children.length;i++){
    if(seq!==generation)return status();
    let label='학습자 '+(i+1);
    try{
      const found=await getProfile(context.runtime,context.family_id,children[i]);
      if(found?.displayName)label=found.displayName+' · '+found.gradeLabel;
    }catch{}
    candidates.push({id:children[i],label});
  }
  if(seq!==generation)return status();
  return publish({state:'CHOICE_REQUIRED',family_id:context.family_id,member_id:null,
    reason:'CHILD_SELECTION_REQUIRED',profile:null,candidates});
}
async function selectMember(id){
  if(inbound()&&inbound()!==id)return hold('READY_CHILD_SCOPE_LOCKED');
  return start(id);
}
window.HideMemberProfileConsumerV1=Object.freeze({
  version:VERSION,load:start,selectMember,importLegacy,clear,status
});
window.addEventListener('taky-central-auth-ready',()=>void start());
window.addEventListener('taky-central-auth-cleared',clear);
if(document.readyState==='loading')
  document.addEventListener('DOMContentLoaded',()=>void start(),{once:true});
else void start();
})();