#!/usr/bin/env node
'use strict';

// Half stars: how a tap changes them, how they are written, and that nothing on the way rounds them to whole ones.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

(async()=>{
  const stars=await import('../src/core/stars.mjs');
  const reading=await import('../src/core/reading.mjs');
  const readings=await import('../src/core/readings.mjs');
  const changes=await import('../src/core/book-changes.mjs');
  const sync=await import('../src/core/library-sync.mjs');
  const files=await import('../src/core/library-export.mjs');

  assert.deepEqual([4.5,'4.5',4.3,4.2,9,-1,'',null,'x'].map(stars.clampRating),[4.5,4.5,4.5,4,5,0,0,0,0]);
  // Full, half, none. A tap on another star always counts that one in full.
  assert.deepEqual([stars.tapStar(0,4),stars.tapStar(4,4),stars.tapStar(3.5,4),stars.tapStar(3.5,3),stars.tapStar(3.5,5),stars.tapStar(1,1),stars.tapStar(.5,1)],[4,3.5,0,3,5,.5,0]);
  assert.deepEqual([1,2,3,4,5].map(n=>stars.starFill(3.5,n)),['full','full','full','half','none']);
  assert.deepEqual([1,2].map(n=>stars.starFill(.5,n)),['half','none']);
  assert.deepEqual([0,.5,1,1.5,4,4.5,5].map(value=>stars.starsLabel(value)),['','½ Stern','1 Stern','1½ Sterne','4 Sterne','4½ Sterne','5 Sterne']);
  assert.equal(stars.starsLabel(1.5,['star','stars']),'1½ stars');

  const done=(id,rating,extra={})=>({id,title:id,authors:'Autor '+id,status:'read',finishedAt:'2026-12-0'+id,rating,pages:100,...extra});
  assert.equal(reading.finishReadingPatch({status:'reading'},'2026-12-30',3.5).rating,3.5);
  assert.equal(reading.shopStatus(done('1',4.5),[]),'Gelesen 2026, 4½ Sterne');
  // The best book of a month: a half star decides, and four stars are still the least.
  assert.equal(reading.monthReview([done('1',4),done('2',4.5)],'2026-12','2026-12-30').favourite.id,'2');
  assert.equal(reading.monthReview([done('1',3),done('2',3.5)],'2026-12','2026-12-30').favourite,null);
  assert.deepEqual(reading.yearReview([done('1',4.5),done('2',5)],2026).fiveStars.map(book=>book.id),['2'],'Four and a half are not five');

  // Reading it again keeps the half star of the earlier time.
  const again={...done('1',2.5),...changes.readAgainPatch(done('1',2.5),'2026-12-30')};
  assert.deepEqual([again.rating,readings.timesRead(again)[0].rating],[2.5,2.5]);

  const library=(rating,updatedAt)=>({catalog:{works:[{id:'w',title:'Momo'}],editions:[{id:'e',workId:'w',title:'Momo'}],copies:[{id:'c',editionId:'e',workId:'w',status:'read',rating,updatedAt}]},collections:[],savedViews:[],settings:{}});
  const base=library(4,'2026-12-01T00:00:00.000Z'),phone=library(4.5,'2026-12-30T00:00:00.000Z');
  for(const [local,remote] of [[phone,base],[base,phone]]){
    const merged=sync.mergeLibraries({base:sync.libraryFingerprint(base),local,remote});
    assert.equal(merged.catalog.copies[0].rating,4.5);
  }
  assert.match(files.createLibraryCsv(phone.catalog),/,4\.5,/);

  // The catalogue: stored value, search, filter and CSV.
  const app=read('src/App.jsx'),line=start=>{const at=app.indexOf(start);assert.ok(at>=0,start);return app.slice(at,app.indexOf('\n',at));};
  const box={};vm.createContext(box);vm.runInContext(line('function cmpNum(')+'\n'+line('function parseCSV('),box);
  assert.deepEqual([box.cmpNum(4.5,'>=','4.5'),box.cmpNum(4,'>=','4.5'),box.cmpNum(4.5,':','4.5')],[true,false,true]);
  assert.ok(app.includes("rating:Math.max(0,Math.min(5,Number(book.rating)||0))"),'A book keeps its half star');
  assert.ok(app.includes("rating:get(r,'Rating').replace(',','.')"),'A list saved with decimal commas keeps the half star');
  assert.ok(app.includes('{STAR_STEPS.map(stars=><option key={stars} value={String(stars)}>'));
  for(const file of ['src/App.jsx','src/mobile/ReadingApp.jsx'])assert.ok(read(file).includes('(tapStar(value,n))'),file);
  console.log('PASS half stars: tapping, wording, month, year, reading again, sync, search and CSV');
})().catch(error=>{console.error(error);process.exitCode=1;});
