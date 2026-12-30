#!/usr/bin/env node
'use strict';

// A book that is read more than once: each time keeps its own dates and stars, counts in its own year, and survives the sync.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

(async()=>{
  const r=await import('../src/core/readings.mjs');
  const c=await import('../src/core/book-changes.mjs');
  const reading=await import('../src/core/reading.mjs');
  const sync=await import('../src/core/library-sync.mjs');
  const T=n=>Date.UTC(2026,11,30,10,n),apply=(book,patch)=>({...book,...patch});
  const momo={id:'m',title:'Momo',authors:'Michael Ende',pages:'300',status:'read',startedAt:'2025-04-01',finishedAt:'2025-04-12',rating:4,readCount:1,readMinutes:300,readDays:{'2025-04-02':300},bookmark:{page:'90',at:'2025-04-10T00:00:00.000Z',minutes:200}};

  // Once is once: the very same book comes back.
  assert.equal(r.timesRead(momo)[0],momo);assert.equal(r.latestTime(momo),momo);
  assert.deepEqual([r.timesRead({status:'reading'}),r.timesRead(null),r.minutesBefore(momo)],[[],[],0]);
  assert.deepEqual(r.earlierReadings({readings:'x'}),[]);assert.deepEqual(r.earlierReadings({readings:[null,{},{id:'a',removed:true}]}),[]);

  // Reading it again.
  const again=apply(momo,c.readAgainPatch(momo,'2026-12-30',T(0)));
  assert.deepEqual([again.status,again.startedAt,again.finishedAt,again.rating,again.readCount,again.readMinutes,again.bookmark.page],['reading','2026-12-30','',4,1,300,'']);
  assert.deepEqual(r.earlierReadings(again).map(({at,...time})=>time),[{id:'r-2025-04-12',startedAt:'2025-04-01',finishedAt:'2025-04-12',rating:4,minutes:300}]);
  assert.deepEqual(reading.readInYear([again],2025).map(time=>[time.id,time.readingId,time.rating,time.readMinutes]),[['m','r-2025-04-12',4,300]],'The first time stays on its shelf while the book is read again');
  assert.equal(reading.currentlyReading([again])[0],again);
  assert.deepEqual([r.latestTime(again).nth,r.latestTime(again).readMinutes],[2,0]);
  assert.equal(reading.shopStatus(again,[again]),'Liest du gerade zum zweiten Mal');
  assert.deepEqual([reading.ownSearch([again],'momo').read.length,reading.ownSearch([again],'momo').other.length],[1,0],'It was read, so the search does not call it unread');

  // Finishing it a second time.
  const timed={...again,readMinutes:420,readDays:{...again.readDays,'2026-12-30':120}};
  const twice=apply(timed,reading.finishReadingPatch(timed,'2026-12-31',5));
  assert.equal(twice.readCount,2);
  assert.deepEqual(r.timesRead(twice).map(time=>[time.nth,time.readingId||'',time.finishedAt,time.rating,time.readMinutes]),[[1,'r-2025-04-12','2025-04-12',4,300],[2,'','2026-12-31',5,120]]);
  assert.deepEqual([2025,2026].map(year=>reading.yearReview([twice],year)).map(review=>[review.count,review.pages,review.time.minutes,review.fiveStars.length,review.again.length]),[[1,300,300,0,0],[1,300,120,1,1]]);
  assert.equal(reading.monthReview([twice],'2026-12','2026-12-31').count,1);
  assert.equal(reading.readingShelves([twice]).total,2);
  assert.equal(reading.shopStatus(twice,[twice]),'Zweimal gelesen, zuletzt 2026, 5 Sterne');
  assert.equal(reading.shopStatus(momo,[momo]),'Gelesen 2025, 4 Sterne');
  const sameYear=[{...twice,readings:[{id:'a',finishedAt:'2026-02-01',at:'x'}]}];
  assert.equal(reading.readInYear(sameYear,2026).length,2,'Twice in one year counts twice');
  assert.equal(reading.yearReview(sameYear,2026).topAuthor,null,'One book read twice does not make its author the most read one');
  const thrice=apply(twice,c.readAgainPatch(twice,'2027-02-01',T(9)));
  assert.deepEqual([r.earlierReadings(thrice).map(time=>[time.id,time.minutes]),r.latestTime(thrice).nth],[[['r-2025-04-12',300],['r-2026-12-31',120]],3]);

  // The share of an earlier time never exceeds what the book has.
  assert.deepEqual(r.timesRead({...twice,readMinutes:200}).map(time=>time.readMinutes),[200,0]);

  // Putting it aside: a book that was read stays a read book.
  const back=apply(timed,c.putDownPatch(timed,T(5)));
  assert.deepEqual([back.status,back.startedAt,back.finishedAt,back.rating,back.readCount,r.timesRead(back).length],['read','2025-04-01','2025-04-12',4,1,1]);
  assert.deepEqual(c.putDownPatch({status:'reading'}),{status:'dnf'});
  const anew=apply(back,c.readAgainPatch(back,'2027-01-05',T(1)));
  assert.equal(r.earlierReadings(anew).length,1,'Filed away again after it was taken back, with a clock that was set back in between');

  // Entering, correcting and deleting an earlier time.
  const old=apply(twice,c.saveTimePatch(twice,{startedAt:'',finishedAt:'2010-07-01',rating:3},T(6)));
  assert.deepEqual([r.timesRead(old).map(time=>[time.nth,time.finishedAt]),old.readCount],[[[1,'2010-07-01'],[2,'2025-04-12'],[3,'2026-12-31']],3]);
  const moved=apply(old,c.saveTimePatch(old,{id:'r-2025-04-12',startedAt:'2025-05-01',finishedAt:'2025-05-12',rating:2},T(7)));
  assert.deepEqual([r.timesRead(moved)[1].finishedAt,r.timesRead(moved)[1].rating,r.timesRead(moved)[1].readMinutes,moved.readCount],['2025-05-12',2,300,3]);
  const fewer=apply(moved,c.removeTimePatch(moved,'r-2010-07-01',T(8)));
  assert.deepEqual([r.timesRead(fewer).length,fewer.readCount],[2,2]);
  assert.equal(c.removeTimePatch({...moved,readCount:9},'r-2010-07-01',T(8)).readCount,9,'A count typed by hand stays');
  assert.equal(r.newReadingId(moved,{finishedAt:'2025-04-12'}),'r-2025-04-12-2','A name that is taken is not used twice');

  // A deleted time takes its minutes and days along: the other times keep theirs.
  const gone=apply(twice,c.removeTimePatch(twice,'r-2025-04-12',T(8)));
  assert.deepEqual([r.timesRead(gone).map(time=>[time.finishedAt,time.readMinutes]),gone.readDays],[[['2026-12-31',120]],{'2025-04-02':0,'2026-12-30':120}]);
  const middle=apply({...twice,readMinutes:450},c.saveTimePatch({...twice,readMinutes:450},{finishedAt:'2026-01-05',minutes:30},T(6)));
  assert.deepEqual(r.timesRead(apply(middle,c.removeTimePatch(middle,'r-2026-01-05',T(8)))).map(time=>time.readMinutes),[300,120],'Without days only the minutes go');
  assert.ok(!('readMinutes' in c.removeTimePatch(old,'r-2010-07-01',T(8))),'A time without minutes leaves the reading time alone');
  const marked={...again,readMinutes:420,bookmark:{page:'50',at:new Date(T(9)).toISOString(),minutes:420}},cut=apply(marked,c.removeTimePatch(marked,'r-2025-04-12',T(1)));
  assert.deepEqual([cut.readMinutes,cut.bookmark.page,cut.bookmark.minutes,cut.bookmark.at>marked.bookmark.at],[120,'50',120,true],'The bookmark still notices when somebody reads on');

  // Taking a change back.
  assert.deepEqual(r.earlierReadings({...momo,readings:r.restoreReadings(again,undefined,again.readings,T(1))}),[]);
  assert.deepEqual(r.timesRead({...old,readings:r.restoreReadings(moved,old.readings,moved.readings,T(9))}).map(time=>time.finishedAt),['2010-07-01','2025-04-12','2026-12-31']);
  assert.equal(r.earlierReadings({...fewer,readings:r.restoreReadings(fewer,moved.readings,fewer.readings,T(1))}).length,2,'Deleted and taken back');
  const synced=apply(old,c.saveTimePatch(old,{finishedAt:'2015-07-01'},T(7)));
  assert.deepEqual(r.timesRead({...synced,readings:r.restoreReadings(synced,twice.readings,old.readings,T(8))}).map(time=>time.finishedAt),['2015-07-01','2025-04-12','2026-12-31'],'What another device added in the meantime stays');

  // The sync.
  const at=n=>new Date(T(n)).toISOString();
  const library=(copy,n)=>({catalog:{works:[{id:'w',title:'Momo'}],editions:[{id:'e',workId:'w',title:'Momo'}],copies:[{...copy,id:'m',workId:'w',editionId:'e',updatedAt:at(n)}]},collections:[],savedViews:[],readingGoals:{}});
  const merged=(base,local,remote)=>sync.mergeLibraries({base:sync.libraryFingerprint(base),local,remote}).catalog.copies[0];
  const dates=book=>r.timesRead(book).map(time=>time.finishedAt),start=library(momo,0);
  assert.deepEqual([merged(start,start,library(again,1)).status,dates(merged(start,start,library(again,1)))],['reading',['2025-04-12']]);
  for(const [first,second] of [[1,2],[2,1]]){
    const phone=library(again,first),desk=library({...momo,notes:'x',rating:3},second);
    for(const out of [merged(start,phone,desk),merged(start,desk,phone)])assert.deepEqual(dates(out),['2025-04-12'],'Whichever change is later, the first time is there exactly once');
  }
  const {readings,...stripped}=twice,both=library(twice,1);
  assert.deepEqual(dates(merged(both,both,library({...stripped,rating:1},2))),['2025-04-12','2026-12-31'],'An older app version that drops the earlier times does not delete them');
  assert.deepEqual(dates(merged(both,library({...stripped,rating:1},2),both)),['2025-04-12','2026-12-31'],'Nor does this device when it still has the book from the older version');
  assert.deepEqual([merged(both,library(gone,2),both),merged(both,both,library(gone,2))].map(book=>[dates(book),book.readMinutes]),Array(2).fill([['2026-12-31'],120]),'A deletion and its minutes arrive');
  assert.deepEqual(dates(merged(library(moved,1),library(moved,1),library(fewer,2))),['2025-05-12','2026-12-31'],'A deletion arrives');
  const a=library(apply(twice,c.saveTimePatch(twice,{finishedAt:'2010-07-01'},T(3))),3),b=library(apply(twice,c.saveTimePatch(twice,{finishedAt:'2015-07-01'},T(4))),4);
  assert.deepEqual([dates(merged(both,a,b)),dates(merged(both,b,a))],Array(2).fill(['2010-07-01','2015-07-01','2025-04-12','2026-12-31']),'Entered on two devices, both stay');
  assert.deepEqual(r.mergeReadings(old.readings,fewer.readings),r.mergeReadings(fewer.readings,old.readings));
  assert.ok(!('readings' in merged(start,start,library({...momo,rating:1},2))),'A book that was read once gets no field');

  // Merging two records of one book: the second one was the way to read it again so far.
  const running={status:'reading',startedAt:'2026-12-01',readMinutes:60,readDays:{'2026-12-01':60}},one={...running,...c.mergedHistory([running,momo])};
  assert.deepEqual([one.status,one.finishedAt,dates(one),r.latestTime(one).readMinutes],['reading','',['2025-04-12'],60]);
  assert.equal(c.followStatus({...again,status:'read',finishedAt:'2026-12-31'},again).readCount,2,'Finished in the catalogue');

  assert.deepEqual([r.nthLabel(2),r.nthLabel(11),r.oftenLabel(2),r.oftenLabel(12)],['Zum zweiten Mal','Zum 11. Mal','Zweimal','12-mal']);

  // Wiring.
  const app=read('src/App.jsx'),phone=read('src/mobile/ReadingApp.jsx');
  assert.ok(app.includes("readCount:0,readings:[],queuedAt:''"),'A second physical copy starts unread');
  assert.ok(app.includes('readings:current.readings,'),'Moving a copy to another edition keeps the earlier times');
  assert.ok(phone.includes('Noch einmal lesen')&&/restoreReadings\(current,previous\.readings,patch\.readings/.test(phone));

  console.log('Read again checks passed: every time counts in its year, minutes, putting aside, corrections, undo, sync and merging.');
})().catch(error=>{console.error(error);process.exit(1);});
