(() => {
'use strict';
// Read the existing Ready & Set *confirmed family Planner snapshot*, rather
// than copying a second assignment engine into Hide & Seek. This consumer
// never reads a different browser origin's storage, never trusts URL titles,
// and never turns a plan/photo into verified vocabulary or mastery evidence.
if(window.HideReadyPlannerConsumerV1)return;
const VERSION='HIDE_READY_PLANNER_CONSUMER_V1';
const TYPE='PLANNER_SNAPSHOT', RECORD_ID='ready-planner-current-v1';
const ID=/^[\p{L}\p{N}._:-]{1,128}$/u;
const DAY=/^\d{4}-\d{2}-\d{2}$/;
const clean=x=>typeof x==='string'?x.trim():'';
const inbound=()=>{
  const p=new URLSearchParams(location.search);
  if(p.get('from_app')!=='ready-set')return null;
  return {
    session_id:clean(p.get('session_id')),
    task_id:clean(p.get('task_id')),
    member_id:clean(p.get('child_id')),
    planner_id:clean(p.get('ready_planner_id')),
    planner_date:clean(p.get('ready_planner_date')),
    contract:clean(p.get('ready_input_contract'))
  };
};
function findExactPlannerTask(record,scope){
  if(record?.record_type!==TYPE||record?.record_id!==RECORD_ID||
    record?.source_app!=='ready-set'||record?.status!=='CONFIRMED'||
    record?.family_id!==scope.family_id||record?.member_id!==scope.member_id)
    return {ok:false,reason:'CONFIRMED_READY_PLANNER_REQUIRED'};
  const days=record.payload?.planner?.days;
  if(!days||typeof days!=='object'||Array.isArray(days))
    return {ok:false,reason:'READY_PLANNER_DAYS_MISSING'};
  const row=days[scope.planner_date];
  if(!row||!Array.isArray(row.tasks))
    return {ok:false,reason:'READY_PLANNER_DAY_NOT_SYNCED'};
  const candidates=row.tasks.filter(t=>t&&typeof t==='object'&&
    String(t.id??t.task_id??'')===scope.planner_id);
  if(candidates.length!==1)return {ok:false,reason:'EXACT_READY_TASK_NOT_FOUND'};
  const source=candidates[0],title=clean(source.title),volume=clean(source.volume);
  if(!title||title.length>180||volume.length>220)
    return {ok:false,reason:'READY_TASK_CONTENT_INVALID'};
  return {ok:true,
    task:Object.freeze({
      id:scope.planner_id,
      day:scope.planner_date,
      title,volume,
      subject:clean(source.subject).slice(0,70),
      status:clean(source.status).slice(0,32),
      sourceType:clean(source.sourceType||source.source).slice(0,65),
      // This is a human/planner input, not an OCR reconstruction or an
      // automatically validated set of English-Korean answer pairs.
      content_authority:'READY_PLANNER_INPUT_ONLY',
      original_media_transferred:false,
      verified_learning_outcome:false
    })
  };
}
let current={state:'NOT_OPENED',task:null,reason:null},inFlight=null,generation=0;
const held=reason=>({state:'HOLD',reason,task:null});
const active=(seq,auth,scope)=>{
  if(seq!==generation||auth!==window.TAKY_FAMILY_RUNTIME)return false;
  const profile=window.HideMemberProfileConsumerV1?.status?.();
  if(window.HideMemberProfileConsumerV1&&
    (profile?.state!=='BOUND'||profile.member_id!==scope.member_id))return false;
  return inbound()?.member_id===scope.member_id&&
    inbound()?.planner_id===scope.planner_id&&
    inbound()?.planner_date===scope.planner_date;
};
const invalidate=reason=>{
  generation++;
  inFlight=null;
  current=held(reason);
  view(current);
};
function view(result){
  const params=inbound();
  if(!params||!document.createElement||!document.querySelector)return;
  const parent=document.querySelector('#app'),anchor=document.querySelector('main#view');
  if(!parent||!anchor)return;
  let bar=document.getElementById('readyAssignmentHandoff');
  if(!bar){
    bar=document.createElement('section');
    bar.id='readyAssignmentHandoff';
    bar.setAttribute('role','status');
    bar.setAttribute('aria-live','polite');
    bar.style.cssText='margin:4px 14px 9px;padding:10px 12px;border-radius:16px;background:#f3f5e9;border:1px solid #d5e1ce;font:600 13px/1.4 system-ui;color:#344d43';
    parent.insertBefore(bar,anchor);
  }
  bar.replaceChildren();
  const label=document.createElement('span');
  label.textContent=result.state==='BOUND'
    ?'Ready & Set에서 입력한 과제'
    :result.state==='LOADING'
      ?'Ready & Set 과제 연결 중'
      :'Ready & Set 과제 연결 대기';
  label.style.fontWeight='800';bar.appendChild(label);
  const summary=document.createElement('p');
  summary.style.cssText='margin:4px 0 0;overflow-wrap:anywhere;font-size:12px';
  summary.textContent=result.state==='BOUND'
    ?[result.task.title,result.task.volume].filter(Boolean).join(' · ')
    :result.reason==='NO_SYNCED_TASK'
      ?'Ready에 저장된 숙제가 아직 이 학습자 서버 기록에서 확인되지 않았습니다.'
      :'가족 로그인 및 선택 과제의 서버 저장 상태를 확인해야 합니다.';
  bar.appendChild(summary);
  if(result.state==='BOUND'){
    const info=document.createElement('small');
    info.textContent='숙제 제목·범위 연결 완료 · 사진 원본/확정 단어 목록은 별도 확인 필요';
    info.style.cssText='display:block;margin-top:4px;color:#607067';
    bar.appendChild(info);
  }
  const action=document.createElement('button');
  action.type='button';action.textContent='사진 · 직접 입력 확인';
  action.style.cssText='display:block;margin-top:7px;border:0;border-radius:10px;background:#e5edda;color:#294b3b;padding:8px 11px;font:750 12px system-ui';
  action.disabled=typeof window.renderSheets!=='function';
  action.onclick=()=>window.renderSheets?.();
  bar.appendChild(action);
}
async function load(){
  const inb=inbound();
  if(!inb)return {state:'NOT_READY_HANDOFF'};
  if(inFlight)return inFlight;
  const seq=generation,originAuth=window.TAKY_FAMILY_RUNTIME;
  const work=(async()=>{
    if(!ID.test(inb.planner_id)||!DAY.test(inb.planner_date)||
      !ID.test(inb.member_id)||!clean(inb.task_id)||!clean(inb.session_id)||
      inb.contract!=='PLANNER_SNAPSHOT_V1'){
      current={state:'HOLD',reason:'READY_HANDOFF_SCOPE_REQUIRED',task:null};
      view(current);return current;
    }
    const r=window.TAKY_FAMILY_RUNTIME;
    if(!r||typeof r.currentSession!=='function'||
      typeof r.getToken!=='function'||typeof r.getFamilyId!=='function'||!clean(r.apiBaseUrl)){
      current={state:'HOLD',reason:'CENTRAL_FAMILY_AUTH_NOT_READY',task:null};
      view(current);return current;
    }
    const memberProfile=window.HideMemberProfileConsumerV1?.status?.();
    if(window.HideMemberProfileConsumerV1 &&
      (memberProfile?.state!=='BOUND'||memberProfile.member_id!==inb.member_id)){
      current={state:'HOLD',reason:'VERIFIED_PROFILE_MATCH_REQUIRED',task:null};
      view(current);return current;
    }
    current={state:'LOADING',reason:null,task:null};view(current);
    try{
      const session=await r.currentSession(),family_id=clean(await r.getFamilyId());
      if(!active(seq,originAuth,inb))return held('STALE_AUTH_RESPONSE_ABORTED');
      if(!family_id||family_id!==session?.family_id||
        !Array.isArray(session.authorized_member_ids)||
        !session.authorized_member_ids.includes(inb.member_id)){
        current={state:'HOLD',reason:'FAMILY_MEMBER_NOT_AUTHORIZED',task:null};
        view(current);return current;
      }
      const token=clean(await r.getToken());
      if(!active(seq,originAuth,inb))return held('STALE_AUTH_RESPONSE_ABORTED');
      if(token.length<16)throw Error('VERIFIED_BEARER_REQUIRED');
      const base=new URL(r.apiBaseUrl,location.href);
      const local=['localhost','127.0.0.1'].includes(base.hostname);
      if(!local&&base.protocol!=='https:')throw Error('HTTPS_CENTRAL_REQUIRED');
      const target=new URL('/api/family/user-data',base);
      target.search=new URLSearchParams({
        family_id,member_id:inb.member_id,
        record_type:TYPE,record_id:RECORD_ID}).toString();
      const transport=r.fetchImpl||window.fetch;
      const response=await transport.call(window,target.href,{
        method:'GET',headers:{authorization:'Bearer '+token},
        cache:'no-store',credentials:'omit'
      });
      if(!active(seq,originAuth,inb))return held('STALE_AUTH_RESPONSE_ABORTED');
      if(response.status===404){
        current={state:'HOLD',reason:'NO_SYNCED_TASK',task:null};
        view(current);return current;
      }
      const body=await response.json();
      if(!active(seq,originAuth,inb))return held('STALE_AUTH_RESPONSE_ABORTED');
      if(!response.ok||body?.ok!==true||!clean(body.etag))
        throw Error('DURABLE_READY_PLANNER_READ_FAILED');
      const match=findExactPlannerTask(body.record,{
        ...inb,family_id,member_id:inb.member_id});
      current=match.ok
        ?{state:'BOUND',reason:null,task:match.task,etag:body.etag}
        :{state:'HOLD',reason:match.reason,task:null};
      view(current);
      return current;
    }catch{
      if(!active(seq,originAuth,inb))return held('STALE_AUTH_RESPONSE_ABORTED');
      // A failed fetch must never promote a guessed task or a past learner's
      // previously bound content. Keep the original Hide input available.
      current={state:'HOLD',reason:'READY_SYNC_RETRY_REQUIRED',task:null};
      view(current);return current;
    }
  })();
  inFlight=work;
  try{return await work}finally{if(inFlight===work)inFlight=null}
}
window.HideReadyPlannerConsumerV1=Object.freeze({
  version:VERSION,inbound,findExactPlannerTask,load,
  status:()=>({state:current.state,reason:current.reason,task:current.task})
});
window.addEventListener('taky-central-auth-ready',()=>{
  invalidate('AUTH_REBIND_IN_PROGRESS');
  void load();
});
window.addEventListener('taky-hide-member-profile-bound',()=>{
  invalidate('VERIFIED_MEMBER_SWITCH');
  void load();
});
window.addEventListener('taky-central-auth-cleared',()=>invalidate('FAMILY_AUTH_REQUIRED'));
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>void load(),{once:true});
else void load();
})();