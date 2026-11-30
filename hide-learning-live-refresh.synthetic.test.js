'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const pause=()=>new Promise(r=>setTimeout(r,80));
(async()=>{
 const listeners=new Map(),memory=new Map();let projection=null,binds=0,reads=0,kind='REAL_EVIDENCE_RECEIPT',authority='TAKY_LEARNING_ENGINE_CORE';
 const storage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};
 const window={addEventListener:(k,f)=>{if(!listeners.has(k))listeners.set(k,[]);listeners.get(k).push(f)},dispatchEvent:e=>{for(const f of listeners.get(e.type)||[])f(e)}};
 const document={readyState:'loading',addEventListener:()=>{},documentElement:{dataset:{}}};
 const fetch=async(url,options)=>{
  if(url.includes('/evidence')){const p=JSON.parse(options.body);return {ok:true,json:async()=>({ok:true,packet_id:p.packet_id,event_id:p.event.event_id,storage_confirmed:true,acknowledgement_kind:kind})};}
  assert.ok(url.includes('/term-recommendations'),'No static/network fallback expected');reads++;
  return {ok:true,json:async()=>({ok:true,authenticated_server_response:true,authority,projection_type:'GRADE_AWARE_TERM_RECOMMENDATION',learner_context:{school_stage:'E5'},cards:[{id:'synthetic-term',term:'fixture',meaning:'synthetic',gradeBand:'5-6'}]})};
 };
 window.TAKY_FAMILY_RUNTIME={apiBaseUrl:'https://synthetic.invalid',getToken:async()=>'synthetic-only-token-123456',getFamilyId:async()=>'SYNTHETIC',fetchImpl:fetch};
 window.HideTermDecoderV1={snapshot:()=>({engineProjection:projection,engineOwnedCards:true}),registerCards:(cards,opts)=>{projection=opts.projection;binds++;return {accepted:cards.length,total:cards.length}},clearCustomCards:()=>{projection=null}};
 const context=vm.createContext({window,document,location:{search:'?child_id=CHILD_A&subject=SCIENCE&school_stage=E5'},URL,URLSearchParams,fetch,localStorage:storage,sessionStorage:storage,CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts.detail}},setTimeout:(f,n)=>n===120?0:setTimeout(f,n),clearTimeout,console});
 for(const file of ['taky-learning-evidence-client-v1.js','hide-learning-term-loader-v1.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,file),'utf8'),context);
 const loader=window.HideLearningTermLoaderV1,client=window.TakyLearningEvidenceClientV1;
 assert.equal((await loader.boot()).source,'LIVE_SERVER');assert.equal(binds,1);
 await loader.projectSubject('SCIENCE',{force_refresh:true});assert.equal(reads,1);
 window.dispatchEvent({type:'taky-learning-evidence-receipt',detail:{member_id:'CHILD_A',subject:'SCIENCE'}});await pause();assert.equal(binds,1);
 async function ack(id,member='CHILD_A',subject='SCIENCE'){
  client.enqueue({app:'hide-seek',event_id:id,child_id:member,at:'2026-11-01T00:00:00Z',type:'RETRIEVAL_ATTEMPT_RESULT',payload:{subject,concept_skill_target:'vocabulary',learning_target_id:'term:synthetic-term'}});
  assert.equal((await client.flush()).acked,1);await pause();
 }
 kind='OBSERVATION_INGEST_RECEIPT';await ack('observation');assert.equal(binds,1);
 kind='REAL_EVIDENCE_RECEIPT';await ack('other-child','CHILD_B');await ack('other-subject','CHILD_A','MATH');assert.equal(binds,1);
 await ack('verified');assert.equal(binds,2);assert.equal(reads,2);
 await client.flush();await pause();assert.equal(binds,2);
 for(const bad of ['TAKY_LEARNING_PREVIEW_NOT_OPERATIONAL','FORGED']){
  const before=binds;authority=bad;await ack('invalid-'+bad);assert.equal(binds,before);assert.equal(projection,null);
  authority='TAKY_LEARNING_ENGINE_CORE';await loader.boot();
 }
 const officialId=client.scopeHint({
   app:'hide-seek',type:'RETRIEVAL_ATTEMPT_RESULT',
   payload:{learning_target_id:'term:official56:science:고기압',
     instrument_version:'HIDE_TERM_DECODER_V1',subject:'SCIENCE'}
 });
 assert.equal(officialId.concept_skill_target,'vocabulary');
 assert.equal(officialId.learning_target_id,'term:official56:science:고기압');
 const staleAmbient=client.scopeHint({
   app:'hide-seek',type:'RETRIEVAL_ATTEMPT_RESULT',
   payload:{learning_target_id:'term:official56:science:고기압',
     instrument_version:'HIDE_TERM_DECODER_V1',subject:'SCIENCE',
     learning_scope:{subject:'MATH',concept_skill_target:'previous-task',
       learning_target_id:'task:stale-previous-activity'}}
 });
 assert.equal(staleAmbient.learning_target_id,'term:official56:science:고기압');
 assert.equal(staleAmbient.subject,'SCIENCE');
 assert.equal(staleAmbient.concept_skill_target,'vocabulary');
 for(const forbidden of ['term:javascript:alert(1)','term:../../private','term:word with space']){
   const denied=client.scopeHint({app:'hide-seek',type:'RETRIEVAL_ATTEMPT_RESULT',
     payload:{learning_target_id:forbidden,instrument_version:'HIDE_TERM_DECODER_V1'}});
   assert.notEqual(denied.concept_skill_target,'vocabulary');
 }
 console.log('LIVE_REFRESH_SYNTHETIC_PASS: verified ACK only; Unicode official IDs; member/subject isolation; preview and forged authority fail closed');
})().catch(e=>{console.error(e);process.exitCode=1});
