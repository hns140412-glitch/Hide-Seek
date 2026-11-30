'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),
 vm=require('node:vm'),os=require('node:os'),fsa=require('node:fs/promises'),http=require('node:http');
const T=path.resolve(__dirname,'../TAKY/LEARNING/transport');
const {LocalJsonStrongStore}=require(path.join(T,'local-json-strong-store'));
const Member=require(path.join(T,'family-member-profile-http-endpoint'));
const UserData=require(path.join(T,'family-user-data-store'));
const Host=require(path.join(T,'central-learning-production-host'));
const F='FIXTURE_FAMILY_ONE',G='FIXTURE_FAMILY_TWO';
const A='CHILD_FIXTURE_A',B='CHILD_FIXTURE_B',C='CHILD_WITHOUT_PROFILE',P='FIXTURE_PARENT';
const TOKEN='TEST_ONLY_BEARER_MEMBER_PROFILES_1234567';
const t0=Math.floor(Date.now()/1000);
const oauth2Client={verifyIdToken:async({idToken,audience})=>{
 assert.equal(idToken,TOKEN);assert.deepEqual(audience,['TEST_ONLY_CLIENT']);
 return {getPayload:()=>({iss:'https://accounts.google.com',aud:'TEST_ONLY_CLIENT',
  sub:'TEST_ONLY_PARENT',iat:t0-60,exp:t0+200})};
}};
const lookupMemberships=async()=>[
 {status:'ACTIVE',family_id:F,self_member_id:P,role:'PARENT',
  learning_evidence_submit_member_ids:[A,B,C],permissions:[]},
 {status:'ACTIVE',family_id:G,self_member_id:P,role:'PARENT',
  learning_evidence_submit_member_ids:[A],permissions:[]}
];
function profile(id,display,grade,version=1){
 return {member_id:id,profile_version:version,display_name:display,legal_name:display,
 nickname:display,family_role:'CHILD',birth_date:'2015-03-01',
 school_stage:grade,share_name_mode:'NAME_NICKNAME',status:'CONFIRMED',
 updated_at:'2026-11-24T10:00:00.000Z'};
}
const userKey='zpd_word_state';
const req=(f,id)=>Member.key(f,id);
(async()=>{
 const dir=await fsa.mkdtemp(path.join(os.tmpdir(),'taky-hide-profile-scope-'));
 let server;
 try{
  const store=await new LocalJsonStrongStore(dir).init();
  for(const [family,id,name,stage] of [
   [F,A,'ALPHA_LEARNER','E5'],[F,B,'BETA_LEARNER','E4'],
   [G,A,'GAMMA_LEARNER','E2']]){
    const p=profile(id,name,stage);
    assert.equal(Member.normalizeProjection(p).ok,true);
    await store.setJSON(req(family,id),p,{onlyIfNew:true});
  }
  const DAY='2026-11-24';
  for(const [family,id,taskId,title,grade] of [[F,A,'task_A','ALPHA_ENGLISH_WORDS','E5'],
    [F,B,'task_B','BETA_ENGLISH_WORDS','E4'],[G,A,'task_GA','GAMMA_NEW_FAMILY_WORDS','E2']]){
    const record={family_id:family,member_id:id,record_type:'PLANNER_SNAPSHOT',
      record_id:'ready-planner-current-v1',source_app:'ready-set',
      status:'CONFIRMED',recorded_at:'2026-11-24T06:00:00Z',
      payload:{planner:{days:{[DAY]:{tasks:[{id:taskId,title,subject:'영어',
        volume:grade+' 12개',status:'PLANNED'}]}}},foundation:{version:1}}};
    const normalized=UserData.normalize(record);
    assert.equal(normalized.ok,true);
    await store.setJSON(UserData.keyFor({family_id:family,member_id:id},
      'PLANNER_SNAPSHOT','ready-planner-current-v1'),normalized.record,{onlyIfNew:true});
  }
  const host=Host.create({
   clientIds:['TEST_ONLY_CLIENT'],oauth2Client,lookupMemberships,store,
   verifySpecialistEvidence:async()=>({ok:false}),
   resolveIndexedEvidence:async()=>null,
   independentIndexOwnerVerifier:()=>null,
   allowedOrigins:['https://fixture.invalid']
  });
  server=http.createServer((request,response)=>host.handler(request,response));
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const api='http://127.0.0.1:'+server.address().port;
  const local=new Map();
  const legacy=JSON.stringify({profile:{displayName:'LEGACY_UNOWNED',school_grade:6},
    xp:777,sheets:[{sheetId:'legacy',title:'LEGACY_UNOWNED_WORDS',
      items:[{id:'legacy',eng:'legacy',kor:'old'}],sourceType:'manual'}],
    activeSheetId:'legacy',onboardingDone:true});
  local.set(userKey,legacy);
  const localStorage={getItem:k=>local.get(k)||null,
   setItem:(k,v)=>local.set(k,String(v)),removeItem:k=>local.delete(k)};
  const location={search:'?from_app=ready-set&child_id='+A+'&school_stage=E1',
    href:'https://hide.fixture.invalid/?child_id='+A};
  const listeners=new Map();
  const on=(name,fn)=>{
   if(!listeners.has(name))listeners.set(name,[]);
   listeners.get(name).push(fn);
  };
  const document={readyState:'loading',documentElement:{dataset:{}},
    addEventListener:on,querySelector(){return null},getElementById(){return null},
    createElement(){return {}}};
  const context={window:null,document,location,localStorage,
   sessionStorage:{getItem:()=>null,setItem(){}},
   URL,URLSearchParams,Date,Math,JSON,console,fetch,setTimeout,clearTimeout,
   CustomEvent:class{constructor(type,params){this.type=type;this.detail=params?.detail}},
   addEventListener:on,dispatchEvent(event){for(const fn of listeners.get(event.type)||[])fn(event)},
   structuredClone,Event:class{constructor(type){this.type=type}},
   navigator:{onLine:true}};
  context.window=context;context.globalThis=context;
  vm.createContext(context);
  const appText=fs.readFileSync(path.join(__dirname,'app.js'),'utf8');
  const firstBind=appText.lastIndexOf("$('#settingsBtn').onclick=");
  assert.ok(firstBind>10000);
  vm.runInContext(appText.slice(0,firstBind),context,{filename:'app.js'});
  vm.runInContext('render=function(){};',context);
  context.HideSeekBridge={context:()=>({child_id:new URLSearchParams(location.search).get('child_id'),
    session_id:'TEST_READY_SESSION'}),resetProfileBaseline(){return true},
    async syncFamilyCharacterProfile(){return {state:'TEST_ONLY_SKIPPED'}}};
  vm.runInContext(fs.readFileSync(path.join(__dirname,'hide-member-profile-consumer-v1.js'),'utf8'),
    context,{filename:'hide-member-profile-consumer-v1.js'});
  const consumer=context.HideMemberProfileConsumerV1;
  const inspect=code=>vm.runInContext(code,context);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'hide-ready-planner-consumer-v1.js'),'utf8'),
    context,{filename:'hide-ready-planner-consumer-v1.js'});
  const planner=context.HideReadyPlannerConsumerV1;
  const setHandoff=(child,taskId)=>{
    location.search='?'+new URLSearchParams({from_app:'ready-set',child_id:child,
      session_id:'session_test',task_id:'task_test',ready_planner_id:taskId,
      ready_planner_date:'2026-11-24',ready_input_contract:'PLANNER_SNAPSHOT_V1'});
  };
  assert.equal(inspect('S.xp'),0,'Ready handoff must not display unowned legacy study');
  assert.equal(local.get(userKey),legacy,'Unowned legacy data preserved byte-for-byte');
  assert.equal((await consumer.load()).state,'HOLD','No credential must not bind');
  context.TAKY_FAMILY_RUNTIME={
    apiBaseUrl:api,fetchImpl:fetch,getToken:async()=>TOKEN,
    getFamilyId:async()=>F,currentSession:async()=>({
      family_id:F,self_member_id:P,authorized_member_ids:[P,A,B,C]
    })
  };
  const probe=await fetch(api+'/api/family/member-profile',{method:'POST',headers:{authorization:'Bearer '+TOKEN,'content-type':'application/json'},body:JSON.stringify({action:'GET',family_id:F,member_id:A})});
  const probebody=await probe.json();
  assert.equal(probe.status,200,'central profile status '+JSON.stringify(probebody));
  assert.equal(probebody.found,true,'central record seeded');
  let a=await consumer.load();
  assert.equal(a.state,'BOUND',JSON.stringify(a));
  assert.equal(a.profile.displayName,'ALPHA_LEARNER');
  assert.equal(a.profile.schoolStage,'E5');
  assert.equal(inspect('S.profile.displayName'),'ALPHA_LEARNER');
  assert.equal(inspect('S.profile.school_grade'),5);
  assert.equal(inspect('S.onboardingDone'),true,'Verified child skips reentering name and grade');
  assert.equal(inspect('S.xp'),0,'Bound child must not silently inherit legacy xp');
  assert.equal(consumer.importLegacy({ownerConfirmed:false}).ok,false,
    'No auto migration without true owner approval');
  const explicit=consumer.importLegacy({ownerConfirmed:true});
  assert.equal(explicit.ok,true,'Explicit legacy owner confirmation imports once');
  assert.equal(inspect('S.xp'),777);
  assert.equal(inspect('S.sheets[0].title'),'LEGACY_UNOWNED_WORDS');
  assert.equal(inspect('S.profile.displayName'),'ALPHA_LEARNER');
  assert.equal(inspect('S.profile.legacyEvidenceAuthority'),'LOCAL_UNVERIFIED_NOT_CENTRAL');
  assert.equal(consumer.importLegacy({ownerConfirmed:true}).ok,false,
    'Duplicate import must never overwrite existing member learning');
  assert.equal(local.get(userKey),legacy,'Raw previous owner record remains untouched');
  setHandoff(A,'task_A');
  const planA=await planner.load();
  assert.equal(planA.state,'BOUND');
  assert.equal(planA.task.title,'ALPHA_ENGLISH_WORDS');
  inspect('S.xp=41;save()');
  const aKey=inspect('STORAGE_KEY');
  assert.match(aKey,/zpd_word_state_member_v1:/);
  setHandoff(B,'task_B');
  let b=await consumer.load();
  assert.equal(b.state,'BOUND');
  assert.equal(b.profile.displayName,'BETA_LEARNER');
  assert.equal(b.profile.schoolStage,'E4');
  assert.equal(inspect('S.xp'),0,'Sibling B cannot inherit A progress');
  assert.equal(inspect('S.profile.school_grade'),4);
  const planB=await planner.load();
  assert.equal(planB.state,'BOUND');
  assert.equal(planB.task.title,'BETA_ENGLISH_WORDS');
  assert.notEqual(planB.task.title,planA.task.title);
  inspect('S.xp=19;save()');
  const bKey=inspect('STORAGE_KEY');
  assert.notEqual(aKey,bKey);
  setHandoff(A,'task_A');
  a=await consumer.load();
  assert.equal(a.state,'BOUND');
  assert.equal(inspect('S.xp'),41,'Return to A must restore A exact prior state');
  assert.equal(inspect('S.sheets[0].title'),'LEGACY_UNOWNED_WORDS');
  assert.equal(inspect('S.profile.school_grade'),5,'Trusted grade must outrank URL');
  assert.equal(local.get(userKey),legacy,'Legacy record never changed');
  // A same member ID under a different authorized family cannot read F data.
  context.TAKY_FAMILY_RUNTIME={
   ...context.TAKY_FAMILY_RUNTIME,
   getFamilyId:async()=>G,
   currentSession:async()=>({family_id:G,self_member_id:P,authorized_member_ids:[P,A]})
  };
  setHandoff(A,'task_GA');
  const g=await consumer.load();
  assert.equal(g.state,'BOUND');
  const planG=await planner.load();
  assert.equal(planG.state,'BOUND');
  assert.equal(planG.task.title,'GAMMA_NEW_FAMILY_WORDS');
  assert.equal(g.profile.displayName,'GAMMA_LEARNER');
  assert.equal(g.profile.schoolStage,'E2');
  assert.equal(inspect('S.xp'),0);
  const gKey=inspect('STORAGE_KEY');
  assert.notEqual(gKey,aKey);
  assert.notEqual(gKey,bKey);
  // Verified logout must remove prior learner's in-memory state.
  consumer.clear();
  assert.equal(planner.status().task?.title,'GAMMA_NEW_FAMILY_WORDS',
    'Standalone clear does not impersonate browser auth event');
  assert.equal((await planner.load()).reason,'VERIFIED_PROFILE_MATCH_REQUIRED');
  assert.equal(planner.status().task,null);
  assert.equal(consumer.status().state,'UNBOUND');
  assert.equal(inspect('S.xp'),0);
  assert.equal(inspect('S.profile.displayName'),'', 'Logout must not show prior child name');
  assert.equal(local.get(userKey),legacy);
  // Missing central profile must hold rather than fabricate from local data.
  context.TAKY_FAMILY_RUNTIME={
   ...context.TAKY_FAMILY_RUNTIME,getFamilyId:async()=>F,
   currentSession:async()=>({family_id:F,self_member_id:P,authorized_member_ids:[P,A,B,C]})
  };
  location.search='?from_app=ready-set&child_id='+C;
  const missing=await consumer.load();
  assert.equal(missing.state,'HOLD');
  assert.equal(missing.reason,'CONFIRMED_PROFILE_MISSING');
  assert.equal(inspect('S.profile.displayName'),'');
  location.search='?from_app=ready-set&child_id=NOT_AUTHORIZED';
  assert.equal((await consumer.load()).reason,'INBOUND_MEMBER_UNAUTHORIZED');
  // Multiple authorized children without a selected route require a choice.
  location.search='';
  const choices=await consumer.load();
  assert.equal(choices.state,'CHOICE_REQUIRED');
  assert.equal(inspect('S.profile.displayName'),'');
  assert.equal((await consumer.selectMember(B)).state,'BOUND');
  assert.equal(inspect('S.xp'),19);
  // Reader uses confirmed profile even when route lies about grade.
  location.search='?child_id='+B+'&school_stage=E5&age=15&subject=SCIENCE';
  vm.runInContext(fs.readFileSync(path.join(__dirname,'hide-learning-term-loader-v1.js'),'utf8'),
   context,{filename:'hide-learning-term-loader-v1.js'});
  const ctx=context.HideLearningTermLoaderV1.context();
  assert.equal(ctx.child_id,B);
  assert.equal(ctx.school_stage,'E4');
  assert.equal(ctx.school_grade,'E4');
  assert.equal(ctx.age,'');
  assert.equal(context.HideLearningTermLoaderV1.resolveGradeContext(ctx).grade,4);
  // Signed-in stale cache cannot grant character access to a new member.
  vm.runInContext(fs.readFileSync(path.join(__dirname,'hide-family-character-profile-adapter-v1.js'),'utf8'),
   context,{filename:'hide-family-character-profile-adapter-v1.js'});
  const avatar=context.HideFamilyCharacterProfileAdapterV1;
  let calls=0;
  avatar.registerProvider({async get(id){
    calls++;
    return {member_id:id,character_id:'CREW_'+calls,identity_version:1,
      master_asset_ref:'private:approved_'+calls,status:'CONFIRMED'}
  }});
  const charA=await avatar.resolve(A);
  const charB=await avatar.resolve(B);
  const charARepeat=await avatar.resolve(A);
  assert.equal(charA.source,'VERIFIED_PROVIDER');
  assert.equal(charB.source,'VERIFIED_PROVIDER');
  assert.equal(charARepeat.source,'VERIFIED_PROVIDER');
  assert.equal(calls,3,'Must revalidate avatar, not trust global stale member cache');
  avatar.registerProvider({async get(){throw Error('SERVER_DOWN')}});
  await assert.rejects(avatar.resolve(A),/SERVER_DOWN/,
    'Stale cache cannot replace failed central verification');
  assert.equal(local.get(userKey),legacy);
  assert.equal(inspect('S.profile.displayName'),'BETA_LEARNER');
  console.log('HIDE_REAL_PROFILE_HTTP_MEMBER_SCOPED_E2E_PASS',JSON.stringify({
    real_taky_http:true,synthetic_family_only:true,
    two_children_isolated:true,legacy_preserved:true,
    legacy_ownership_requires_explicit_confirmation:true,
    duplicate_legacy_import_blocked:true,logout_cleared:true,
    same_member_in_second_family_isolated:true,unauthorized_member_blocked:true,
    missing_confirmed_profile_blocked:true,multi_child_requires_choice:true,
    verified_grade_outranks_url:true,character_cache_provider_revalidated:true,
    prior_member_avatar_not_reused:true,
    ready_planner_followed_same_verified_child_and_family:true,
    stale_planner_cleared_after_signout:true,
    actual_user_data_modified:false,
    public_deployment:false
  }));
 }finally{
  if(server)await new Promise(done=>server.close(done));
  await fsa.rm(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1});
