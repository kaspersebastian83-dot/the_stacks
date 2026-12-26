#!/usr/bin/env node
'use strict';

// Missing covers and page counts are looked up in the background. A value the person entered is never touched, and a value
// of another edition is worse than none: the ISBN decides, and when the sources contradict each other the gap stays.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');

(async()=>{
  const gaps=await import('../src/core/fill-gaps.mjs'),sync=await import('../src/core/library-sync.mjs');
  const ISBN='9780306406157',OTHER='9780140449112',NOW=Date.parse('2026-12-26T12:00:00Z'),DAY=86400000;
  const book=(patch={})=>({id:'b',isbn:ISBN,title:'The Morning Star',authors:'Karl Ove Knausgaard',pages:'',cover:'',...patch});
  const real='https://covers.openlibrary.org/b/id/77-L.jpg',guess=`https://covers.openlibrary.org/b/isbn/${ISBN}-L.jpg`;

  // Which books have a gap.
  const next=(books,log={})=>gaps.nextGap(books,log,NOW);
  assert.deepEqual(next([book()]),{isbn:ISBN,title:'The Morning Star',pages:true,cover:true,guessedCover:''});
  assert.equal(next([book({pages:'666',cover:real})]),null,'Nothing missing, nothing asked');
  assert.equal(next([book({isbn:''})]),null,'Without an ISBN nobody knows which edition it is');
  assert.equal(next([book({isbn:'123'})]),null);
  assert.equal(next([book({title:'Unidentified book'})]),null,'An unidentified book needs its title first');
  assert.equal(next([book({needsIdentification:true})]),null);
  assert.equal(next([book({demo:true})]),null,'Sample books stay as they are');
  assert.equal(next([book({pages:'666',cover:real}),book({id:'x',isbn:OTHER,cover:real})]).isbn,OTHER);
  assert.deepEqual(next([book({pages:'666'}),book({id:'x',cover:real})]),{isbn:ISBN,title:'The Morning Star',pages:true,cover:true,guessedCover:''},'Two copies of one edition are one question');
  assert.deepEqual(next([book({pages:'666',cover:guess})]),{isbn:ISBN,title:'The Morning Star',pages:false,cover:false,guessedCover:guess},'An address made from the ISBN may lead to an empty picture');

  // Not asked again and again.
  let log=gaps.noteTry({},ISBN,'done',NOW-10*DAY);assert.equal(next([book()],log),null);
  assert.ok(next([book()],gaps.noteTry({},ISBN,'done',NOW-31*DAY)),'A month later the sources may know more');
  assert.equal(next([book()],gaps.noteTry({},ISBN,'retry',NOW-3600000)),null);
  assert.ok(next([book()],gaps.noteTry({},ISBN,'retry',NOW-7*3600000)),'A lookup that was cut short is repeated the same day');
  assert.ok(next([book()],{[ISBN]:{at:NOW+400*DAY,state:'done'}}),'A clock that was wrong does not block the book for good');
  log=gaps.noteTry(gaps.noteTry({},ISBN,'retry',NOW-9*3600000),ISBN,'retry',NOW-7*3600000);
  assert.equal(next([book()],log),null,'A source that keeps failing is asked less and less often');assert.ok(next([book()],gaps.noteTry(gaps.noteTry({},ISBN,'retry',NOW-3*DAY),ISBN,'retry',NOW-25*3600000)));
  for(const broken of [null,[],'x',{[ISBN]:7}])assert.ok(next([book()],broken));

  assert.equal(gaps.nextGap([book(),book({id:'x',isbn:OTHER})],{},NOW,new Set([ISBN])).isbn,OTHER,'Where nothing can be noted, one open gap does not hold up the others');

  // What the sources say. Shapes as the app's own lookups return them.
  const said=(provider,patch={})=>({metadataProvider:provider,title:'The morning star',reportedIsbns:[ISBN],isbn:ISBN,pages:'',cover:'',format:'',...patch});
  const pages=list=>gaps.choosePages(list,ISBN,'The Morning Star');
  assert.equal(pages([said('google',{pages:666})]),'666');
  assert.equal(pages([said('google',{pages:672}),said('dnb',{pages:'666'})]),'666','The library that had the book in hand comes first');
  assert.equal(pages([said('google',{pages:320}),said('openlibrary',{pages:666})]),'','Two sources that contradict each other prove nothing');
  assert.equal(pages([said('google',{pages:320}),said('openlibrary',{pages:666}),said('loc',{pages:'664'})]),'664','A third source settles it');
  assert.equal(pages([said('openlibrary',{pages:666}),said('google',{pages:320}),said('google',{pages:320})]),'','One source cannot confirm itself');
  assert.equal(pages([said('google',{pages:320}),said('google',{pages:322})]),'320');
  assert.equal(pages([said('google',{pages:320}),said('google',{pages:666})]),'','A source that contradicts itself');
  assert.equal(pages([said('google',{pages:666,reportedIsbns:[OTHER]})]),'','Another edition');
  assert.equal(pages([said('loc',{pages:666,reportedIsbns:[ISBN,OTHER]})]),'','A record for several editions');
  assert.equal(pages([said('dnb',{pages:666,reportedIsbns:[]})]),'','A record without an ISBN');
  assert.equal(pages([said('openlibrary',{pages:666,metadataMatchMethod:'Exact ISBN via Open Library Search'})]),'','The search gives the middle of all editions');
  assert.equal(pages([said('google',{pages:666,title:'Cooking for two'})]),'','The ISBN belongs to a different book');
  assert.equal(pages([said('google',{pages:666,title:'The Morning Star: A Novel'})]),'666');
  assert.equal(pages([said('dnb',{pages:'1'})]),'','"1 Band" is not a page count');
  assert.equal(pages([said('dnb',{pages:'320',format:'E-book'})]),'');
  assert.equal(gaps.choosePages([said('dnb',{pages:'315',title:'Die Jahre'})],ISBN,'Die Jahre'),'315');
  assert.equal(gaps.choosePages([said('dnb',{pages:'315',title:'Преступление и наказание'})],ISBN,'Преступление и наказание'),'315','Other alphabets');

  const covers=list=>gaps.coverChoices(list,ISBN,'The Morning Star');
  assert.deepEqual(covers([]),[guess]);
  assert.deepEqual(covers([said('google',{cover:'http://books.google.com/books/content?id=a&zoom=1&edge=curl&source=gbs_api'}),said('openlibrary',{cover:real})]),[real,'https://books.google.com/books/content?id=a&zoom=1&source=gbs_api',guess]);
  assert.deepEqual(covers([said('google',{cover:real,reportedIsbns:[OTHER]}),said('openlibrary',{cover:guess})]),[guess]);
  assert.deepEqual(covers([said('google',{cover:'javascript:alert(1)'})]),[guess]);

  // One question, from the first source to the last.
  const ask=(gap,answers,pictures={})=>{
    const asked=[];
    const sources=['openlibrary','google','dnb','loc'].map(name=>async()=>{asked.push(name);const answer=answers[name];if(answer instanceof Error)throw answer;return {candidates:answer?[].concat(answer):[],incomplete:answer===null};});
    return gaps.findFill({gap,quick:sources.slice(0,2),slow:sources.slice(2),loadCover:async url=>pictures[url]||'blank'}).then(found=>({...found,asked}));
  };
  const gap=next([book()]);
  assert.deepEqual(await ask(gap,{openlibrary:said('openlibrary',{pages:666,cover:real})},{[real]:'ok'}),{isbn:ISBN,pages:'666',cover:real,blankCover:'',state:'done',asked:['openlibrary','google']});
  let found=await ask(gap,{google:said('google'),dnb:said('dnb',{pages:'666'})});
  assert.deepEqual([found.pages,found.cover,found.state,found.asked],['666','','done',['openlibrary','google','dnb']],'The libraries are only asked when the quick sources do not know; an empty picture is no cover');
  found=await ask(gap,{openlibrary:null});assert.equal(found.state,'retry','A source that did not answer is asked again');
  found=await ask(gap,{openlibrary:new Error('offline')});assert.deepEqual([found.pages,found.state],['','retry']);
  found=await ask({...gap,pages:false},{});assert.deepEqual(found.asked,['openlibrary','google'],'Libraries have no covers');
  found=await ask({...gap,pages:false},{},{[guess]:'failed'});assert.deepEqual([found.cover,found.state],['','retry'],'A picture that did not load is no answer');
  found=await ask({...gap,pages:false},{openlibrary:said('openlibrary',{cover:real})},{[real]:'failed',[guess]:'ok'});assert.deepEqual([found.cover,found.state],[guess,'done']);
  const doubt={...gap,pages:false,cover:false,guessedCover:guess};
  found=await ask(doubt,{},{[guess]:'ok'});assert.deepEqual([found.cover,found.blankCover,found.asked],['','',[]],'The picture is there, nothing to do');
  found=await ask(doubt,{},{[guess]:'failed'});assert.deepEqual([found.cover,found.blankCover,found.asked,found.state],['','',[],'retry'],'No connection is no proof of an empty picture');
  found=await ask(doubt,{openlibrary:said('openlibrary',{cover:real})},{[real]:'ok'});assert.deepEqual([found.cover,found.blankCover],[real,guess]);

  // Writing it down: only into a gap, as the book is at that moment.
  const fill=(b,f)=>gaps.fillPatch(b,{isbn:ISBN,pages:'',cover:'',blankCover:'',...f});
  assert.deepEqual(fill(book(),{pages:'666',cover:real}),{pages:'666',cover:real,filled:{pages:'666',cover:real}});
  assert.equal(fill(book({pages:'700',cover:'data:image/jpeg;base64,x'}),{pages:'666',cover:real}),null,'Entered while the lookup was running');
  assert.deepEqual(fill(book({pages:'700'}),{pages:'666',cover:real}),{cover:real,filled:{cover:real}});
  assert.equal(fill(book({isbn:OTHER}),{pages:'666'}),null);
  assert.deepEqual(fill(book({pages:'666',cover:guess}),{cover:real,blankCover:guess}),{cover:real,filled:{cover:real}});
  assert.deepEqual(fill(book({pages:'',cover:real,filled:{cover:real}}),{pages:'666'}),{pages:'666',filled:{cover:real,pages:'666'}});
  assert.equal(fill(book(),{}),null);

  // Two devices: what was entered by hand wins over what was looked up, also when the other device changed the book later.
  const T0='2026-12-25T10:00:00.000Z',T1='2026-12-26T10:00:00.000Z',T2='2026-12-26T11:00:00.000Z';
  const library=(patch,updatedAt=T0)=>({catalog:{works:[{id:'w',title:'The Morning Star'}],editions:[{id:'e',workId:'w',isbn:ISBN,title:'The Morning Star',pages:'',cover:'',...patch,updatedAt}],copies:[{id:'c',workId:'w',editionId:'e',updatedAt}]},collections:[],savedViews:[],readingGoals:{}});
  const base=sync.libraryFingerprint(library({}));
  const edition=(local,remote,from=base)=>sync.mergeLibraries({base:from,local,remote}).catalog.editions[0];
  const looked=library({pages:'640',filled:{pages:'640'}},T2),typed=library({pages:'666'},T1),retitled=library({title:'Der Morgenstern'},T2);
  for(const [a,b] of [[looked,typed],[typed,looked]]){const both=edition(a,b);assert.equal(both.pages,'666');assert.equal(both.filled,undefined);}
  for(const [a,b] of [[looked,typed],[typed,looked]])assert.equal(edition(a,b,null).pages,'666','Also at the first meeting');
  const earlier=library({pages:'640',cover:real,filled:{pages:'640',cover:real}},T0);
  for(const [a,b] of [[earlier,retitled],[retitled,earlier]]){const both=edition(a,b);assert.deepEqual([both.title,both.pages,both.cover,both.filled],['Der Morgenstern','640',real,{pages:'640',cover:real}],'A fill is not lost to another change');}
  const corrected=library({pages:'666',filled:{pages:'640'}},T1);
  assert.equal(edition(looked,corrected).pages,'666','A corrected number is no longer a looked up one');
  assert.equal(edition(library({}),looked).pages,'640');

  // Wiring.
  const app=fs.readFileSync(path.join(root,'src/App.jsx'),'utf8'),phone=fs.readFileSync(path.join(root,'src/mobile/ReadingApp.jsx'),'utf8');
  const start=app.indexOf('function fillGaps('),write=app.slice(start,app.indexOf('\n  }\n',start));
  assert.ok(start>0);assert.match(write,/libraryIsCurrent\(\)/);assert.doesNotMatch(write,/updatedAt:|toast\(/,'Quiet, and no reason to win over a later change of the person');
  assert.match(phone,/onLoad=\{[^}]*naturalWidth/,'An empty picture shows the drawn cover');
  console.log('Fill gaps regression tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
