'use strict';
// Real Hide & Seek browser script -> actual TAKY Host HTTP -> durable evidence
// -> current term recommender -> browser live refresh. Synthetic family ONLY.
// Does NOT use 8787, GitHub, Netlify, a real child, or a real bearer token.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const fsa=require('node:fs/promises'),http=require('node:http'),vm=require('node:vm');
const dir0=__dirname,T=path.resolve(dir0,'../TAKY/LEARNING/transport');
const {LocalJsonStrongStore}=require(path.join(T,'local-json-strong-store.js'));
const Host=require(path.join(T,'central-learning-production-host.js'));
const Profile=require(path.join(T,'family-member-profile-http-endpoint.js'));
const Source=require(path.join(T,'host-grade-term-source-adapter.js'));
const catalogPath=path.join(dir0,'data/learning-term-recommendation-packs-v1.json');
const expectedSha256='873d02c5831e51ee03f6ce405ef108781afbdfb83c87db9db5ac53df1c03fc33';
const TOKEN='TEST_ONLY_FAKE_BEARER_1234567890123456',FAMILY='TEST_ONLY_FAMILY',CHILD='TEST_ONLY_CHILD';
const t=Math.floor(Date.now()/1000);
const oauth2Client={verifyIdToken:async({idToken,audience})=>{
  if(idToken!==TOKEN)throw Error('TOKEN_NOT_FIXTURE');
  assert.deepEqual(audience,['TEST_ONLY_CLIENT']);
  return {getPayload:()=>({iss:'https://accounts.google.com',aud:'TEST_ONLY_CLIENT',
    sub:'TEST_ONLY_PARENT',iat:t-60,exp:t+300})};
}};
const lookupMemberships=async()=>[{status:'ACTIVE',family_id:FAMILY,self_member_id:'PARENT',
  role:'PARENT',learning_evidence_submit_member_ids:[CHILD],permissions:[]}];
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 const scratch=await fsa.mkdtemp(path.join(os.tmpdir(),'taky-hide-client-backend-e2e-'));
 let server;
 try{
  const store=await new LocalJsonStrongStore(scratch).init();
  const memberProfile={member_id:CHILD,profile_version:1,
    display_name:'SYNTHETIC LEARNER',legal_name:'',nickname:'',
    family_role:'CHILD',birth_date:'',school_stage:'E5',
    share_name_mode:'NAME_NICKNAME',status:'CONFIRMED',
    updated_at:'2026-11-18T00:00:00Z'};
  await store.setJSON(Profile.key(FAMILY,CHILD),memberProfile,{onlyIfNew:true});
  const src=Source.create({store,catalogPath,expectedSha256});
  const host=Host.create({
    clientIds:['TEST_ONLY_CLIENT'],oauth2Client,lookupMemberships,store,
    resolveLearnerProfile:src.resolveLearnerProfile,
    resolveCurriculumTerms:src.resolveCurriculumTerms,
    verifySpecialistEvidence:src.verifySpecialistEvidence,
    resolveIndexedEvidence:async()=>null,
    independentIndexOwnerVerifier:()=>null,
    allowedOrigins:['https://fixture.invalid']
  });
  assert.ok(host.routes.includes('/api/learning/term-recommendations'));
  server=http.createServer((req,res)=>host.handler(req,res));
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const base='http://127.0.0.1:'+server.address().port;
  const storage=new Map(),listeners=new Map();
  const localStorage={getItem:k=>storage.has(k)?storage.get(k):null,
    setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
  let bound=[],projection=null,binds=0;
  const window={
    addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,[]);
      listeners.get(name).push(fn)},
    dispatchEvent:e=>{for(const fn of listeners.get(e.type)||[])fn(e)},
    fetch,
    TAKY_FAMILY_RUNTIME:{
      apiBaseUrl:base,
      getToken:async()=>TOKEN,
      getFamilyId:async()=>FAMILY,
      fetchImpl:fetch,
    },
    HideTermDecoderV1:{
      registerCards(cards,opts){bound=cards;projection=opts.projection;binds++;
        return {accepted:cards.length,total:cards.length}},
      snapshot:()=>({engineProjection:projection,engineOwnedCards:true}),
      clearCustomCards:()=>{bound=[];projection=null;return true}
    }
  };
  const document={readyState:'loading',addEventListener:()=>{},
    documentElement:{dataset:{}}};
  const context=vm.createContext({
    window,document,localStorage,sessionStorage:localStorage,
    location:{search:'?child_id='+CHILD+'&school_stage=E5&subject=SCIENCE'},
    URL,URLSearchParams,fetch,CustomEvent:class{constructor(type,args){
      this.type=type;this.detail=args.detail}},
    setTimeout,clearTimeout,console
  });
  for(const filename of ['taky-learning-evidence-client-v1.js',
    'hide-learning-term-loader-v1.js'])
      vm.runInContext(fs.readFileSync(path.join(dir0,filename),'utf8'),context,
        {filename});
  const client=window.TakyLearningEvidenceClientV1,
    loader=window.HideLearningTermLoaderV1;
  const first=await loader.boot();
  assert.equal(first.source,'LIVE_SERVER',JSON.stringify(first));
  assert.equal(document.documentElement.dataset.hideLearningTermLoader,'BOUND');
  assert.ok(bound.length>0&&bound.length<=12);
  assert.equal(binds,1);
  const target=bound[0];
  assert.ok(target.id.includes(':'),'Must exercise real official catalog namespace');
  const source=await src.resolveCurriculumTerms({
    family_id:FAMILY,member_id:CHILD,subject:'SCIENCE',
    learner_profile:{school_stage:'E5'}});
  const key=source.terms.find(x=>x.id===target.id);
  assert.ok(key&&key.term&&key.meaning,'Selected official card must have true answer key');
  const query=async()=>{
    const response=await fetch(base+'/api/learning/term-recommendations',{
      method:'POST',
      headers:{'content-type':'application/json','authorization':'Bearer '+TOKEN},
      // Inspect the complete 36-term state. The UI correctly shows only its
      // top 12 and may drop a recovered term from that short visible list.
      body:JSON.stringify({family_id:FAMILY,member_id:CHILD,
        subject:'SCIENCE',unit_context:[],limit:36})});
    assert.equal(response.status,200);
    return response.json();
  };
  const pick=async()=>{const r=await query();
    return r.term_recommendations.find(x=>x.term_id===target.id)};
  assert.equal((await pick()).priority,'DISCOVERY');
  async function attempt(i,answer,mode='RECALL'){
    const event={app:'hide-seek',type:'RETRIEVAL_ATTEMPT_RESULT',
      event_id:'REAL_CLIENT_TO_HOST_'+i,child_id:CHILD,
      at:new Date(Date.now()+i*1000).toISOString(),
      payload:{
        subject:'SCIENCE',learning_target_id:'term:'+target.id,
        instrument_version:'HIDE_TERM_DECODER_V1',interaction_mode:mode,
        assisted:false,attemptCount:1,verification_observation:{
          response_value:answer},
        // This is produced by the real HideSeekBridge when its previous
        // task is still in ambient context; the real term must override it.
        learning_scope:{subject:'MATH',concept_skill_target:'old-task',
          learning_target_id:'task:stale-unrelated'},
        // Never trust the client grade, outcome or proof.
        verification_candidate:{verifier_type:'RETRIEVAL_EXACT_MATCH',outcome:1}
      }};
    const hint=client.scopeHint(event);
    assert.equal(hint.member_id,CHILD);
    assert.equal(hint.subject,'SCIENCE');
    assert.equal(hint.concept_skill_target,'vocabulary');
    assert.equal(hint.learning_target_id,'term:'+target.id);
    const queued=client.enqueue(event);
    assert.equal(queued.ok,true);
    const flushed=await client.flush();
    assert.equal(flushed.acked,1,JSON.stringify(flushed));
    await pause(175);
    assert.equal(document.documentElement.dataset.hideLearningTermLoader,'BOUND');
    assert.equal(projection.source_kind,'LIVE_SERVER');
  }
  await attempt(1,'definitely wrong one');
  await attempt(2,'definitely wrong two');
  const afterWrong=await pick();
  assert.equal(afterWrong.priority,'RECOVERY');
  assert.equal(afterWrong.evidence_summary.wrong,2);
  const beforeSuccess=binds;
  await attempt(3,key.term);
  await attempt(4,key.term);
  const afterRight=await pick();
  assert.equal(afterRight.priority,'REINFORCE');
  assert.equal(afterRight.evidence_summary.wrong,2);
  assert.equal(afterRight.evidence_summary.active_wrong,0);
  assert.equal(afterRight.evidence_summary.correct,2);
  assert.ok(binds>beforeSuccess,'Verified ACK must cause a new real server projection');
  const bad=await fetch(base+'/api/learning/term-recommendations',{
    method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+TOKEN},
    body:JSON.stringify({family_id:FAMILY,member_id:'NOT_AUTHORIZED',
      subject:'SCIENCE',unit_context:[],limit:12})});
  assert.equal(bad.status,403);
  assert.equal(client.scopeHint({app:'hide-seek',type:'RETRIEVAL_ATTEMPT_RESULT',
    payload:{learning_target_id:'term:../../escape',instrument_version:'HIDE_TERM_DECODER_V1'}})
    .concept_skill_target,'');
  console.log('REAL_HIDE_CLIENT_TO_TAKY_CENTRAL_HTTP_DURABLE_REFRESH_PASS',
    JSON.stringify({synthetic_family_only:true,real_browser_scripts:true,
      real_central_host_code:true,raw_catalog_sha256:expectedSha256,
      subject:'SCIENCE',grade:'E5',term_id:target.id,
      priority:['DISCOVERY','RECOVERY','REINFORCE'],
      wrong:2,correct:2,live_card_bind_count:binds,
      server_verified_not_client_trusted:true,
      stale_ambient_scope_overridden:true,
      unauthorized_member_denied:true,actual_user_data:false,
      real_deployment:false}));
 }finally{
  if(server)await new Promise(done=>server.close(done));
  await fsa.rm(scratch,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1});
