'use strict';
/**
 * Real TAKY family HTTP/user-data store + the browser Hide & Seek Ready-input
 * consumer. Synthetic principals/tasks ONLY; no user data or public services.
 */
const assert=require('node:assert/strict'),fs=require('node:fs');
const path=require('node:path'),vm=require('node:vm'),os=require('node:os');
const fsa=require('node:fs/promises'),http=require('node:http');
const T=path.resolve(__dirname,'../TAKY/LEARNING/transport');
const {LocalJsonStrongStore}=require(path.join(T,'local-json-strong-store'));
const Host=require(path.join(T,'central-learning-production-host'));
const Data=require(path.join(T,'family-user-data-store'));
const F='FAMILY_TEST_ONLY',M='CHILD_TEST_ONLY',OTHER='OTHER_CHILD';
const DAY='2026-11-24',TASK='p-english-20261124',TOKEN='TEST_ONLY_SIGNIN_TOKEN_123456';
const epoch=Math.floor(Date.now()/1000);
const oauth2Client={verifyIdToken:async({idToken,audience})=>{
 if(idToken!==TOKEN)throw Error('UNVERIFIED_TOKEN');
 assert.deepEqual(audience,['TEST_ONLY_CLIENT']);
 return {getPayload:()=>({iss:'https://accounts.google.com',aud:'TEST_ONLY_CLIENT',
   sub:'TEST_ONLY_USER',iat:epoch-30,exp:epoch+400})};
}};
const lookupMemberships=async()=>[{status:'ACTIVE',family_id:F,
 self_member_id:'PARENT',role:'PARENT',
 learning_evidence_submit_member_ids:[M,OTHER],permissions:[]}];
const query=(id=TASK,date=DAY,member=M,other={})=>'?'+new URLSearchParams({
 from_app:'ready-set',session_id:'session-real-test',task_id:'task-test',
 child_id:member,ready_planner_id:id,ready_planner_date:date,
 ready_input_contract:'PLANNER_SNAPSHOT_V1',...other
}).toString();
(async()=>{
 const dir=await fsa.mkdtemp(path.join(os.tmpdir(),'taky-ready-input-remote-'));
 let server;
 try{
  const store=await new LocalJsonStrongStore(dir).init();
  const fixture={family_id:F,member_id:M,record_type:'PLANNER_SNAPSHOT',
    record_id:'ready-planner-current-v1',source_app:'ready-set',status:'CONFIRMED',
    recorded_at:'2026-11-24T00:00:00.000Z',
    payload:{planner:{version:1,days:{[DAY]:{
      localDate:DAY,tasks:[{
        id:TASK,subject:'영어',title:'영어 단어 암기 12개',
        volume:'단어 1–12',status:'PLANNED',sourceType:'PARENT_INPUT',
        selected:true
      }]
    }}},foundation:{version:1}}};
  const normalized=Data.normalize(fixture);
  assert.equal(normalized.ok,true,JSON.stringify(normalized));
  const key=Data.keyFor({family_id:F,member_id:M},
    'PLANNER_SNAPSHOT','ready-planner-current-v1');
  await store.setJSON(key,normalized.record,{onlyIfNew:true});
  const host=Host.create({
    clientIds:['TEST_ONLY_CLIENT'],oauth2Client,lookupMemberships,store,
    verifySpecialistEvidence:async()=>({ok:false}),
    resolveIndexedEvidence:async()=>null,independentIndexOwnerVerifier:()=>null,
    allowedOrigins:['https://fixture.invalid']
  });
  assert.ok(host.routes.includes('/api/family/user-data'));
  server=http.createServer((req,res)=>host.handler(req,res));
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const base='http://127.0.0.1:'+server.address().port;
  const listeners=new Map(),elements=new Map();
  const anchor={id:'view'},parent={
    insertBefore(element,reference){
      assert.equal(reference,anchor);
      elements.set(element.id,element);
    }
  };
  const makeElement=tag=>({
    tag,children:[],style:{},attributes:{},textContent:'',
    setAttribute(name,value){this.attributes[name]=value},
    appendChild(child){this.children.push(child)},
    replaceChildren(){this.children=[]}
  });
  const node={
    readyState:'loading',
    addEventListener(n,f){listeners.set(n,f)},
    querySelector(selector){return selector==='#app'?parent:
      selector==='main#view'?anchor:null},
    getElementById(id){return elements.get(id)||null},
    createElement:makeElement
  };
  const loc={search:query(),href:'https://hide.example'+query()};
  let openedExistingHideInput=0;
  const window={addEventListener(n,f){listeners.set(n,f)},
    renderSheets(){openedExistingHideInput++},
    TAKY_FAMILY_RUNTIME:{
      apiBaseUrl:base,getFamilyId:async()=>F,
      getToken:async()=>TOKEN,
      currentSession:async()=>({family_id:F,
        authorized_member_ids:[M,OTHER]}),fetchImpl:fetch
    }
  };
  const browser=vm.createContext({
    window,document:node,location:loc,URL,URLSearchParams,
    fetch,console
  });
  vm.runInContext(fs.readFileSync(
    path.join(__dirname,'hide-ready-planner-consumer-v1.js'),'utf8'),browser);
  const api=window.HideReadyPlannerConsumerV1;
  assert.ok(api);
  let result=await api.load();
  assert.equal(result.state,'BOUND',JSON.stringify(result));
  assert.equal(result.task.title,'영어 단어 암기 12개');
  assert.equal(result.task.volume,'단어 1–12');
  assert.equal(result.task.sourceType,'PARENT_INPUT');
  assert.equal(result.task.original_media_transferred,false);
  assert.equal(result.task.verified_learning_outcome,false);
  assert.equal(result.task.content_authority,'READY_PLANNER_INPUT_ONLY');
  assert.equal(api.status().state,'BOUND');
  const banner=elements.get('readyAssignmentHandoff');
  assert.ok(banner,'The genuine Hide UI must display Ready task provenance');
  assert.equal(banner.children[1].textContent,'영어 단어 암기 12개 · 단어 1–12');
  assert.match(banner.children[2].textContent,/사진 원본\/확정 단어 목록은 별도 확인 필요/);
  assert.equal(banner.children[3].disabled,false);
  banner.children[3].onclick();
  assert.equal(openedExistingHideInput,1,'Use existing Hide entry, not a duplicate input engine');
  // A malicious URL title never displaces the server's scoped source.
  loc.search=query(TASK,DAY,M,{title:'FORGED_TASK_TEXT'});
  assert.equal((await api.load()).task.title,'영어 단어 암기 12개');
  loc.search=query(TASK,'2026-11-23');
  assert.equal((await api.load()).reason,'READY_PLANNER_DAY_NOT_SYNCED');
  assert.equal(api.status().task,null,'Stale day must clear prior task');
  loc.search=query('wrong-task-id');
  assert.equal((await api.load()).reason,'EXACT_READY_TASK_NOT_FOUND');
  loc.search=query(TASK,DAY,'CROSS_FAMILY_CHILD');
  assert.equal((await api.load()).reason,'FAMILY_MEMBER_NOT_AUTHORIZED');
  loc.search=query(TASK,DAY,M,{ready_input_contract:'HACKED'});
  assert.equal((await api.load()).reason,'READY_HANDOFF_SCOPE_REQUIRED');
  loc.search=query(TASK);
  const before=window.TAKY_FAMILY_RUNTIME;
  window.TAKY_FAMILY_RUNTIME=null;
  assert.equal((await api.load()).reason,'CENTRAL_FAMILY_AUTH_NOT_READY');
  window.TAKY_FAMILY_RUNTIME=before;
  const unauthorized=await fetch(base+'/api/family/user-data?'+
    new URLSearchParams({family_id:F,member_id:'CROSS_FAMILY_CHILD',
      record_type:'PLANNER_SNAPSHOT',record_id:'ready-planner-current-v1'}),
      {headers:{authorization:'Bearer '+TOKEN}});
  assert.equal(unauthorized.status,403);
  const wrongBearer=await fetch(base+'/api/family/user-data?'+
    new URLSearchParams({family_id:F,member_id:M,
      record_type:'PLANNER_SNAPSHOT',record_id:'ready-planner-current-v1'}),
      {headers:{authorization:'Bearer BAD_BAD_BAD_BAD_123456'}});
  assert.equal(wrongBearer.status,401);
  // A second authorized family member must not be given this sibling's task.
  loc.search=query(TASK,DAY,OTHER);
  assert.equal((await api.load()).reason,'NO_SYNCED_TASK');
  assert.equal(api.status().task,null);
  // A response may arrive AFTER the family explicitly signs out.
  // That response must not resurrect the old child's assignment.
  loc.search=query(TASK,DAY,M);
  let signalLogoutRead,releaseLogoutRead;
  const logoutReadStarted=new Promise(resolve=>signalLogoutRead=resolve);
  const logoutBarrier=new Promise(resolve=>releaseLogoutRead=resolve);
  window.TAKY_FAMILY_RUNTIME={
    ...before,fetchImpl:async(...args)=>{
      const response=await fetch(...args);
      signalLogoutRead();
      await logoutBarrier;
      return response;
    }
  };
  const pendingAfterSignout=api.load();
  await logoutReadStarted;
  window.TAKY_FAMILY_RUNTIME=null;
  listeners.get('taky-central-auth-cleared')();
  assert.equal(api.status().task,null);
  releaseLogoutRead();
  assert.equal((await pendingAfterSignout).reason,'STALE_AUTH_RESPONSE_ABORTED');
  assert.equal(api.status().task,null,'No account data after logout, even if GET finished later');
  // The next member's task must also survive the old member's late reply.
  let signalSwitchRead,releaseSwitchRead;
  const switchStarted=new Promise(resolve=>signalSwitchRead=resolve);
  const switchBarrier=new Promise(resolve=>releaseSwitchRead=resolve);
  window.TAKY_FAMILY_RUNTIME={
    ...before,fetchImpl:async(...args)=>{
      const response=await fetch(...args);
      signalSwitchRead();await switchBarrier;return response;
    }
  };
  loc.search=query(TASK,DAY,M);
  const pendingAfterSwitch=api.load();
  await switchStarted;
  window.TAKY_FAMILY_RUNTIME=before;
  loc.search=query(TASK,DAY,OTHER);
  listeners.get('taky-hide-member-profile-bound')();
  releaseSwitchRead();
  assert.equal((await pendingAfterSwitch).reason,'STALE_AUTH_RESPONSE_ABORTED');
  assert.equal((await api.load()).reason,'NO_SYNCED_TASK');
  assert.equal(api.status().task,null);
  console.log('REAL_READY_PLANNER_TO_HIDE_CENTRAL_HTTP_E2E_PASS',JSON.stringify({
    real_server_host:true,real_family_scoped_store:true,
    synthetic_family_only:true,source_type:'PLANNER_SNAPSHOT',
    title_and_volume_received:true,original_photo_not_transferred:true,
    unverified_learning_not_promoted:true,forged_url_content_ignored:true,
    wrong_date_and_task_denied:true,member_scope_denied:true,
    wrong_token_denied:true,sibling_isolated:true,
    production_family_data_modified:false,remote_deployed:false
  }));
 }finally{
  if(server)await new Promise(done=>server.close(done));
  await fsa.rm(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1});
