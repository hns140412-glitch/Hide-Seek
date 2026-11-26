// Data check for the 국어 표현 연습 set: every question has exactly one fitting answer by construction.
// node tools/korean-expression-data.test.cjs
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
const d=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','hide-korean-expression-practice-v1.json'),'utf8'));
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};
ok(d.schema==='TAKY_HIDE_KOREAN_EXPRESSION_PRACTICE_V1','schema');
ok(d.grade_authority==='NONE_REFERENCE_PRACTICE_ONLY','practice only');
const ids=new Set();
for(const k of ['mimic','modifier','feeling','fact_feeling','connect','chain'])for(const x of d[k]){ok(!ids.has(x.id),'unique id '+x.id);ids.add(x.id)}
const prefix={mimic:'mi-',modifier:'mo-',feeling:'fe-',fact_feeling:'ff-',connect:'co-',chain:'ch-'};
for(const k in prefix)for(const x of d[k])ok(x.id.startsWith(prefix[k]),'prefix '+x.id);
const hangul=s=>/^[가-힣 ]+$/.test(s);
for(const x of d.mimic){
 ok(['SOUND','SHAPE'].includes(x.kind),'kind '+x.id);
 ok((x.sentence.match(/\{\}/g)||[]).length===1,'one blank '+x.id);
 ok(x.wrong.length===2&&!x.wrong.includes(x.word)&&new Set(x.wrong).size===2,'wrong '+x.id);
 ok(x.wrong.every(w=>d.mimic.some(y=>y.word===w)),'wrong words are known mimic words '+x.id);
 ok(x.accept.includes(x.word),'accept has word '+x.id);
}
ok(d.mimic.filter(x=>x.kind==='SOUND').length>=6&&d.mimic.filter(x=>x.kind==='SHAPE').length>=6,'both kinds');
for(const x of d.modifier){
 ok((x.sentence.match(/\{\}/g)||[]).length===1,'one blank '+x.id);
 ok(x.wrong.length===2&&!x.wrong.includes(x.word),'wrong '+x.id);
 ok(x.wrong_nouns.length===2&&!x.wrong_nouns.includes(x.noun),'wrong nouns '+x.id);
 ok(x.accept.includes(x.word),'accept '+x.id);
 ok(x.sentence.indexOf('{} '+x.noun)===0,'sentence puts the word before its noun '+x.id);
}
for(const x of d.feeling){ok(x.wrong.length===2&&!x.wrong.includes(x.word),'wrong '+x.id);ok(/다$/.test(x.word),'base form '+x.id);ok(x.accept.length>0,'accept '+x.id)}
ok(d.fact_feeling.filter(x=>x.kind==='FACT').length===d.fact_feeling.filter(x=>x.kind==='FEELING').length,'fact/feeling balanced');
const rel=d.connect_relations;
ok(Object.keys(rel).sort().join()==='AND,BECAUSE,BUT,SO','four relations');
const w={AND:'그리고',BUT:'그러나',SO:'그래서',BECAUSE:'왜냐하면'};
for(const x of d.connect){ok(w[x.rel]===x.word,'word fits relation '+x.id);if(x.rel==='BECAUSE')ok(/때문이에요\.$/.test(x.b),'because ends with 때문이에요 '+x.id)}
for(const r in w)ok(d.connect.filter(x=>x.rel===r).length>=3,'3+ per relation '+r);
const last=s=>[...s].slice(-1)[0];
for(const x of d.chain){
 ok(x.next.every(y=>y[0]===last(x.word)&&y!==x.word),'next starts with last syllable '+x.id);
 ok(x.wrong.every(y=>y[0]!==last(x.word)),'wrong does not start with last syllable '+x.id);
 ok([...x.next,...x.wrong,x.word].every(hangul),'hangul only '+x.id);
 ok(x.hint&&!x.next.some(y=>x.hint.includes(y)),'hint never names an answer '+x.id);
}
for(const t of d.themes)ok(Array.isArray(t.modes)&&t.modes.length,'theme modes '+t.id);
ok(d.themes.find(t=>t.id==='CHAIN').modes.join()==='CORE,RECALL','끝말잇기 only CORE/RECALL (GPT G2)');
// GPT G4 (2026-11-26): no medical claim, reasons for connect words, clearer clues, no voice grading.
{
 const all=JSON.stringify(d.connect);ok(!/약|감기|병원/.test(all),'G4 connect has no medical claim');
 for(const k of Object.keys(d.connect_relations))ok(typeof d.connect_relations[k].why==='string'&&d.connect_relations[k].why.length>5,'G4 why '+k);
 const mo=id=>d.modifier.find(x=>x.id===id);
 ok(!mo('mo-03').wrong_nouns.includes('숟가락'),'G4 mo-03 no 시원한 숟가락');ok(!mo('mo-05').wrong_nouns.includes('개미'),'G4 mo-05 no 커다란 개미');
 for(const x of d.modifier)ok(new RegExp(x.noun+'$').test(x.meaning),'G4 meaning ends with noun for the clue '+x.id);
 for(const x of d.chain)for(const w of x.wrong)ok(!w.startsWith([...x.word].slice(-1)[0]),'G4 chain distractor breaks the rule '+x.id+' '+w);
 ok(typeof d.answer_policy==='string','G4 answer policy');
 const js=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','hide-korean-expression-v1.js'),'utf8');
 ok(!/SpeechRecognition|spokenOk|VOICE_MATCH/.test(js),'G4 no voice recognition or voice grading');
 ok(/counts_as_independent_recall:false/.test(js)&&/SELF_REPORTED_KNOWN/.test(js),'G4 self report recorded apart');
}
console.log('korean expression data: '+n+' checks passed');
