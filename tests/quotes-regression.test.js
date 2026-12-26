#!/usr/bin/env node
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.join(__dirname,'..');
(async()=>{
  const q=await import('../src/core/quotes.mjs');
  const sync=await import('../src/core/library-sync.mjs');
  const at=iso=>Date.parse(iso);
  const T1=at('2026-12-26T08:00:00.000Z'),T2=at('2026-12-26T09:00:00.000Z'),T3=at('2026-12-26T10:00:00.000Z'),T4=at('2026-12-26T11:00:00.000Z');

  // Typing.
  assert.equal(q.cleanQuote('  „Alles ist gut.“ '),'Alles ist gut.','The app draws the marks itself');
  assert.equal(q.cleanQuote('„Ja“, sagte sie, „nein“'),'„Ja“, sagte sie, „nein“','Marks that belong to the sentence stay');
  assert.equal(q.cleanQuote('"Go."'),'Go.');
  assert.equal(q.cleanQuote('Eine Zeile\r\nnoch eine'),'Eine Zeile\nnoch eine','Verse keeps its lines');
  assert.equal(q.quotePage('S. 112'),'112');

  // Keep, change, delete, take back.
  let book={id:'c1',title:'Malina',status:'read'};
  const apply=patch=>{book={...book,...patch};};
  apply(q.keepQuotePatch(book,{id:'a',text:'Eins',page:'12'},T1));apply(q.keepQuotePatch(book,{id:'b',text:'Zwei'},T2));
  assert.deepEqual(q.quotesOf(book).map(e=>[e.id,e.text,e.page]),[['a','Eins','12'],['b','Zwei',undefined]]);
  assert.deepEqual(q.keepQuotePatch(book,{id:'c',text:'   '},T3),{},'Nothing typed, nothing kept');
  apply(q.keepQuotePatch(book,{id:'a',text:'Eins, neu'},T3));
  assert.deepEqual(q.quotesOf(book)[0],{id:'a',text:'Eins, neu',addedAt:'2026-12-26T08:00:00.000Z',at:'2026-12-26T10:00:00.000Z'},'A changed sentence keeps its place');
  const before=q.quotesOf(book)[0];
  apply(q.removeQuotePatch(book,'a',T1));
  assert.deepEqual(q.quotesOf(book).map(e=>e.id),['b']);
  assert.ok(book.quotes.find(e=>e.id==='a').at>before.at&&!('text' in book.quotes.find(e=>e.id==='a')),'A deletion is the latest change even when the clock was set back, and the words are gone');
  apply(q.keepQuotePatch(book,before,T1));
  assert.equal(q.quotesOf(book)[0].text,'Eins, neu','Undo brings the sentence back');
  assert.deepEqual(q.removeQuotePatch(book,'unknown',T1),{});
  assert.deepEqual(q.quotesOf({quotes:'x'}),[]);assert.deepEqual(q.quotesOf({quotes:[null,{id:'',text:'x'},{id:'y',text:' '}]}),[]);

  // Merging two lists.
  const quote=(id,text,iso)=>({id,text,addedAt:'2026-12-26T08:00:00.000Z',at:iso});
  const one=[quote('a','alt','2026-12-26T08:00:00.000Z'),quote('b','hier','2026-12-26T09:00:00.000Z')],two=[quote('a','neu','2026-12-26T10:00:00.000Z'),quote('c','dort','2026-12-26T09:00:00.000Z')];
  assert.deepEqual(q.mergeQuotes(one,two).map(e=>e.text),['neu','hier','dort']);
  assert.deepEqual(q.mergeQuotes(one,two),q.mergeQuotes(two,one),'Both devices come to the same list');
  assert.deepEqual(q.mergeQuotes(undefined,null),[]);

  // Thought.
  assert.deepEqual(q.thoughtPatch('Schön','Schön ',T1),{},'Untouched, nothing is written');
  assert.deepEqual(q.thoughtPatch('Schön','',T1),{privateReview:'',privateReviewSetAt:'2026-12-26T08:00:00.000Z'});

  // The collection.
  const books=[{id:'1',title:'B',status:'read',quotes:one},{id:'2',title:'A',status:'read',privateReview:'Gut',finishedAt:'2026-12-27'},{id:'3',title:'C',status:'unread'},null];
  const kept=q.keptWords(books);
  assert.deepEqual([kept.books.map(e=>e.book.id),kept.quotes,kept.thoughts,q.keptLabel(kept)],[['2','1'],2,1,'2 Sätze, 1 Gedanke']);
  assert.equal(q.quoteOfTheDay([],'2026-12-26'),null);
  assert.notEqual(q.quoteOfTheDay(books,'2026-12-26').quote.id,q.quoteOfTheDay(books,'2026-12-27').quote.id,'Another sentence tomorrow');
  assert.equal(q.quoteOfTheDay(books,'2026-12-26').quote.id,q.quoteOfTheDay(books,'2026-12-26').quote.id);

  // Sync. Whatever happens on two devices, words somebody typed are only gone when somebody deleted them.
  const library=copy=>({catalog:{works:[{id:'w1',title:'Malina'}],editions:[{id:'e1',workId:'w1',title:'Malina'}],copies:[{id:'c1',editionId:'e1',workId:'w1',status:'read',rating:0,privateReview:'',updatedAt:'2026-12-26T07:00:00.000Z',...copy}]},collections:[],savedViews:[],readingGoals:{}});
  const merged=(base,local,remote)=>sync.mergeLibraries({base:sync.libraryFingerprint(library(base)),local:library(local),remote:library(remote)}).catalog.copies[0];
  const stamped=(book,time)=>({...book,updatedAt:new Date(time).toISOString()});
  const start=q.keepQuotePatch({},{id:'a',text:'Eins'},T1);
  const phone=stamped({...start,...q.keepQuotePatch(start,{id:'b',text:'Handy'},T2)},T2),desk=stamped({...start,rating:4},T3),pad=stamped({...start,...q.keepQuotePatch(start,{id:'c',text:'Tablet'},T3)},T3),gone=stamped({...start,...q.removeQuotePatch(start,'a',T2)},T2);
  for(const [a,b,texts,rating] of [[phone,desk,['Eins','Handy'],4],[phone,pad,['Eins','Handy','Tablet'],0],[gone,desk,[],4],[gone,pad,['Tablet'],0]])for(const [local,remote] of [[a,b],[b,a]]){
    const out=merged(start,local,remote);assert.deepEqual(q.quotesOf(out).map(e=>e.text),texts);assert.equal(out.rating,rating);
  }
  assert.deepEqual(q.quotesOf(merged(start,start,gone)),[],'A deletion arrives on the other device');
  assert.deepEqual(q.quotesOf(merged(start,start,stamped({rating:5},T4))).map(e=>e.text),['Eins'],'An older app version that drops the sentences does not delete them');
  assert.ok(!('quotes' in merged({},{},stamped({rating:5},T4))),'A book without sentences gets no field');
  // Thoughts: the later writing counts, not the later change of the book.
  const wrote=stamped(q.thoughtPatch('','Bleibt.',T2),T2),rated=stamped({rating:3},T3),rewrote=stamped(q.thoughtPatch('','Anders.',T3),T3);
  const had=stamped(q.thoughtPatch('','Alt',T1),T1),cleared=stamped({...had,...q.thoughtPatch('Alt','',T2)},T2),ratedHad=stamped({...had,rating:3},T3);
  for(const [base,a,b,text] of [[{},wrote,rated,'Bleibt.'],[{},wrote,rewrote,'Anders.'],[had,cleared,ratedHad,''],[{},stamped({privateReview:'Ohne Stempel'},T2),rated,'Ohne Stempel']])for(const [local,remote] of [[a,b],[b,a]])assert.equal(merged(base,local,remote).privateReview,text);
  assert.equal(merged({},wrote,rated).rating,3);

  // Wiring.
  const app=fs.readFileSync(path.join(root,'src/App.jsx'),'utf8'),phoneView=fs.readFileSync(path.join(root,'src/mobile/ReadingApp.jsx'),'utf8');
  assert.ok(app.includes("privateReviewSetAt:'',quotes:[],rating:0"),'A second physical copy starts without sentences');
  assert.ok(app.includes('quotes:mergeQuotes(...all.map(b=>b.quotes))'),'Merging duplicate records keeps the sentences of all');
  assert.ok(phoneView.includes('onChangeBook(book.id,current=>make(current,now))'),'A sentence is added to the book as it is at that moment');

  console.log('Quotes regression checks passed: typing, keeping, deleting, undo, thoughts, the collection, and the sync of two devices.');
})().catch(error=>{console.error(error);process.exit(1);});
