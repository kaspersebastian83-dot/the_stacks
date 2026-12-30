#!/usr/bin/env node
'use strict';

// The everyday handling of books in the phone view: finding them, entering read ones, looking up titles, putting mistakes right.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

(async()=>{
  const reading=await import('../src/core/reading.mjs');
  const titles=await import('../src/core/title-search.mjs');
  const freeze=await import('../src/core/book-freeze.mjs');
  const library=[
    {id:'a',title:'Der Zauberberg',authors:'Thomas Mann',status:'read',finishedAt:'2025-03-04',rating:5},
    {id:'b',title:'Buddenbrooks',authors:'Thomas Mann',status:'read',finishedAt:'2026-03-04'},
    {id:'c',title:'Tod in Venedig',authors:'Thomas Mann',status:'unread'},
    {id:'d',title:'Lotte in Weimar',authors:'Thomas Mann',status:'want'},
    {id:'e',title:'Duden',authors:'Redaktion',status:'reference'},null
  ];

  // Finding one's own books.
  const mann=reading.ownSearch(library,'mann');
  assert.deepEqual([mann.read.map(book=>book.id),mann.other.map(book=>book.id),mann.total,mann.more],[['b','a'],['d','c'],4,0],'Read books come first, the latest on top');
  assert.deepEqual(reading.ownSearch(library,'zauber').read.map(book=>book.id),['a']);
  assert.equal(reading.ownSearch(library,'  ').total,0);
  assert.deepEqual([reading.ownSearch(library,'mann',3).other.length,reading.ownSearch(library,'mann',3).more],[1,1]);

  // Entering and correcting.
  assert.deepEqual(reading.finishReadingPatch({status:'want',queuedAt:'2026-12-24T09:00:00.000Z'},'2026-08-01',4),{status:'read',finishedAt:'2026-08-01',rating:4,queuedAt:'',readCount:1},'A listed book that was read gives up its place');
  assert.equal(reading.finishReadingPatch({status:'reading',startedAt:'2026-12-30'},'2026-08-10',0).startedAt,'','An impossible start is dropped');
  assert.equal(reading.yearReview([{...library[0],startedAt:'',finishedAt:'2026-08-10'}],2026).fastest,null,'and so no book is called read in one day');
  assert.deepEqual(reading.reopenPatch({readCount:1}),{status:'reading',finishedAt:'',readCount:0});
  assert.equal(reading.reopenPatch({readCount:3}).readCount,2);
  assert.equal(reading.reopenPatch({}).readCount,0);
  assert.deepEqual(reading.detailsPatch({title:'Stiler',authors:'',pages:''},{title:' Stiller ',authors:'Max Frisch',pages:'0438'}),{title:'Stiller',authors:'Max Frisch',pages:'438'});
  assert.deepEqual(reading.detailsPatch({title:'Stiller',authors:'Max Frisch',pages:438},{title:'Stiller',authors:'Max Frisch',pages:'438'}),{},'Nothing changed, nothing written');
  assert.equal(reading.detailsPatch({title:'Unidentified book',needsIdentification:true},{title:'Momo',authors:'',pages:''}).needsIdentification,false);
  assert.equal(reading.detailsPatch({title:'Momo',authors:'Ende',pages:'1'},{title:'Momo',authors:'',pages:''}).authors,'','A field can be emptied');

  // The search by title. The answers are shaped like those of openlibrary.org/search.json.
  const url=new URL(titles.titleSearchUrl('Der Fremde: "Camus"'));
  assert.equal(url.searchParams.get('q'),'Der Fremde Camus');
  assert.equal(new URL(titles.titleSearchUrl('Größe')).searchParams.get('q'),'Größe','Umlauts stay');
  assert.ok(url.searchParams.get('fields').includes('editions.isbn'),'Without asking for them, ISBN and pages are not in the answer');
  assert.deepEqual([titles.canSearchTitle('es'),titles.canSearchTitle(' ?! '),titles.canSearchTitle('Momo')],[false,false,true]);
  const camus=titles.hitsFromOpenLibrary({docs:[{title:'L’étranger',author_name:['Albert Camus'],cover_i:1,number_of_pages_median:143,editions:{docs:[{title:'Der Fremde',cover_i:12727477,publisher:['Rowohlt'],publish_date:['1978-03'],isbn:['3499104326','9783499104329']}]}}]},'Der Fremde Camus');
  assert.deepEqual(camus,[{title:'Der Fremde',authors:'Albert Camus',isbn:'9783499104329',cover:'https://covers.openlibrary.org/b/id/12727477-L.jpg',publisher:'Rowohlt',year:'1978',pages:'143',source:'Open Library'}],'The German edition stands for the work');
  const [frisch]=titles.hitsFromOpenLibrary({docs:[{title:'Stiller',author_name:['Max Frisch'],cover_i:116532,number_of_pages_median:430,editions:{docs:[{title:"I'm not Stiller",isbn:['9780394702193'],publisher:['Vintage'],publish_date:['1958'],cover_i:5}]}}]},'Stiller Frisch');
  assert.deepEqual([frisch.title,frisch.isbn,frisch.publisher,frisch.year,frisch.cover],['Stiller','','','','https://covers.openlibrary.org/b/id/116532-L.jpg'],'A translation under another title does not replace the work that was typed');
  assert.deepEqual(titles.hitsFromOpenLibrary(null),[]);
  assert.deepEqual(titles.hitsFromCandidates([{title:'Momo',authors:'Michael Ende',isbn:'9783522177504',isbns:['9783522177504','9783522119405'],pages:300,metadataSource:'X'}])[0].isbn,'','With several ISBNs it is not known which edition is meant');
  const twice=[{title:'Lapvona',authors:'Ottessa Moshfegh'},{title:'Lapvona: Roman',authors:''},{title:'Lapvona erklärt',authors:''},{title:'Buddenbrooks',authors:'Mann, Thomas'},{title:'',authors:'X'}];
  assert.deepEqual(titles.newTitleHits(twice,library),{hits:[twice[0]],known:1},'One entry per work, no stubs, nothing that is already there');
  assert.deepEqual(titles.newTitleHits([twice[2]],[]).hits,[twice[2]],'A stub is better than nothing');
  assert.equal(titles.newTitleHits(Array.from({length:9},(_,n)=>({title:'Band '+n,authors:'A'})),[]).hits.length,titles.TITLE_HITS);
  assert.equal(titles.hitLine(camus[0]),'Rowohlt 1978, etwa 143 Seiten');
  assert.deepEqual(titles.bookFromHit(camus[0]).filled,{pages:'143',cover:camus[0].cover},'What was looked up is marked, so that typed values win');
  assert.equal('filled' in titles.bookFromHit({title:'X',authors:''}),false);

  // An old read book is not a purchase.
  const settings={bookFreeze:{start:'2026-12-27',end:'2027-03-31',on:true,slips:[]}};
  assert.deepEqual(['2026-05-01','','2026-12-29'].map(finishedAt=>freeze.readBeforeFreeze(settings,{status:'read',finishedAt})),[true,true,false]);
  assert.equal(freeze.readBeforeFreeze(settings,{status:'reading',finishedAt:''}),false);

  // Wiring.
  const phone=read('src/mobile/ReadingApp.jsx'),app=read('src/App.jsx');
  assert.ok(phone.includes('ownSearch(books,query)')&&/<ReadingShopSheet [^\n]*onOpen=\{openBook\}/.test(phone),'Found books open');
  assert.ok(/<ReadingStartSheet mode="read"/.test(phone));
  assert.ok(/function deleteReadingBook\(id\)\{[\s\S]{0,200}makeSnapshot\('before-delete-book',true\)/.test(app),'A safety copy is made before a book is deleted');
  assert.ok(/'title' in previous\?\[\.\.\.next\.filter\(b=>b\.id===id\)/.test(app),'With two copies the corrected title counts for both');
  assert.ok(phone.includes('Wirklich löschen'),'Deleting asks first');

  console.log('Phone basics regression checks passed: own search, read books, title lookup, corrections.');
})().catch(error=>{console.error(error);process.exit(1);});
