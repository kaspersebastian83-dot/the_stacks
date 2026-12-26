#!/usr/bin/env node
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');

(async()=>{
  const {lookupSeries,nextOffer,nextVolume,volumeLabel,volumeNumber}=await import('../src/core/series.mjs');

  // The number of a volume as people type it.
  for(const [text,number] of [['3',3],['03',3],['2,5',2.5],['2.5',2.5],['Band 3',3],['Bd. 3',3],['#3',3],['Vol. 12',12],['Book 2',2],['3 von 7',3],['3/7',3],['0',0],[4,4]])assert.equal(volumeNumber(text),number,`"${text}"`);
  for(const text of ['','1-3','III','Sammelband','2026-12-26',null,undefined])assert.equal(volumeNumber(text),null,`"${text}" is no single volume`);
  assert.equal(volumeLabel(2.5),'Band 2,5');

  const brown='Pierce Brown';
  const vol=(id,title,number,status,extra={})=>({id,title,authors:brown,series:'Red Rising',seriesNumber:number?String(number):'',status,...extra});
  const one=vol('1','Red Rising',1,'read');

  // From the catalogue alone.
  let next=nextVolume([one,vol('3','Morning Star',3,'unread'),vol('2','Golden Son','Band 2','unread')],one);
  assert.equal(next.state,'home');assert.equal(next.book.id,'2');assert.equal(next.number,2);assert.equal(next.series,'Red Rising');
  assert.equal(nextVolume([one,vol('2','Golden Son',2,'read'),vol('3','Morning Star',3,'want')],one).book.id,'3','A volume that was read before is skipped');
  assert.equal(nextVolume([one],one),null,'After the last known volume nothing is claimed');
  assert.equal(nextVolume([one,vol('2','Golden Son',2,'reading'),vol('3','Morning Star',3,'unread')],one),null,'The next volume is already being read');
  assert.equal(nextVolume([one,vol('2','Golden Son',2,'dnf')],one),null,'A volume that was put aside is not pushed');
  assert.equal(nextVolume([one,vol('2a','Golden Son',2,'read'),vol('2b','Golden Son',2,'unread')],one),null,'A second copy of a volume that was read is not the next volume');
  next=nextVolume([one,vol('3','Morning Star',3,'unread')],one);
  assert.deepEqual([next.state,next.number,next.title],['missing',2,''],'A later volume on the shelf shows the gap, and it is not offered instead');
  assert.equal(nextVolume([one,vol('x','Sons of Ares','1,5','unread')],one).number,1.5,'A volume in between comes next when it is there');
  assert.equal(nextVolume([one,{...vol('2','Golden Son',2,'unread'),series:'red rising saga'}],one).state,'home','Small differences in the name do not matter');
  assert.equal(nextVolume([one,{...vol('2','Golden Son',2,'unread'),authors:'Brown, Pierce'}],one).state,'home');
  const classic={id:'p',title:'Emma',authors:'Jane Austen',series:'Penguin Classics',seriesNumber:'45',status:'read'};
  assert.equal(nextVolume([classic,{id:'q',title:'Hard Times',authors:'Charles Dickens',series:'Penguin Classics',seriesNumber:'46',status:'unread'}],classic),null,'The next number of a publisher\'s series is no sequel');
  assert.equal(nextVolume([{...one,seriesNumber:''}],{...one,seriesNumber:''}),null);
  assert.equal(nextVolume(null,null),null);

  // With what Open Library knows.
  const info=(number,title,extra={})=>({number,title,authors:brown,cover:'',isbns:[],...extra});
  const found={name:'Red Rising Saga',number:1,volumes:[info(1,'Red Rising'),info(1.5,'Sons of Ares'),info(2,'Golden Son',{cover:'c2',isbns:['9780345539816']}),info(3,'Morning Star')]};
  const bare=(id,title,status,extra={})=>({id,title,authors:brown,status,...extra});
  const first=bare('1','Red Rising','read');
  next=nextVolume([first],first,found);
  assert.deepEqual(next,{state:'missing',series:'Red Rising Saga',number:2,title:'Golden Son',authors:brown,cover:'c2'},'The missing volume is named; a novella in between is not asked for');
  for(const title of ['Golden Son','golden son: Roman','Red Rising: Golden Son','Golden Son (Red Rising, Band 2)'])assert.equal(nextVolume([first,bare('2',title,'unread')],first,found).state,'home',`"${title}" is found in the catalogue without a series`);
  assert.equal(nextVolume([first,bare('2','Im Haus der Feinde','unread',{isbn:'978-0-345-53981-6'})],first,found).state,'home','A translated title is found by its ISBN');
  assert.equal(nextVolume([first,bare('2','Red Rising: Roman','unread')],first,found).state,'missing','Another copy of the first volume is not the second one');
  assert.equal(nextVolume([first,{...bare('2','Golden Son','unread'),authors:'Someone Else'}],first,found).state,'missing');
  const doubled={...found,volumes:[...found.volumes,info(2,'Golden Son')]};
  assert.equal(nextVolume([first,bare('2','Golden Son','reading')],first,doubled),null,'A volume that is listed twice online is still found in the catalogue');
  assert.equal(nextVolume([{...one,seriesNumber:'3'}],{...one,seriesNumber:'3'},found),null,'What was typed in by hand counts, not an answer that contradicts it');
  assert.equal(nextVolume([bare('3','Morning Star','read')],bare('3','Morning Star','read'),{...found,number:3}),null);

  // One offer: the next volume and the first book of the list.
  const wish={id:'w',title:'Lapvona',authors:'Ottessa Moshfegh',status:'want',queuedAt:'2026-12-01T00:00:00.000Z'};
  const second=vol('2','Golden Son',2,'want',{queuedAt:'2026-11-01T00:00:00.000Z'});
  assert.equal(nextOffer([one],one),null);
  assert.deepEqual([nextOffer([one,wish],one).volume,nextOffer([one,wish],one).listed.id],[null,'w'],'Without a series the first book of the list is offered as before');
  const both=nextOffer([one,second,wish],one);
  assert.deepEqual([both.volume.book.id,both.listed.id],['2','w'],'The next volume at the top of the list is not offered twice');
  assert.equal(nextOffer([{...one,status:'reading'},wish],{...one,status:'reading'}),null,'Taking the finished book back takes the offer back');

  // The question to Open Library.
  const doc=(title,position,extra={})=>({title,author_name:[brown],series_key:['OL1L'],series_name:['Red Rising Saga'],series_position:[position],...extra});
  const calls=[],answer=(...replies)=>async url=>{calls.push(new URL(url));const docs=replies.shift();return {ok:Array.isArray(docs),status:docs===undefined?500:200,json:async()=>({docs})};};
  const saga=[doc('Morning Star','3',{cover_i:33}),doc('Red Rising','1'),doc('Golden Son','2',{cover_i:22,isbn:['0345539818','9780345539816','bad']}),doc('Red God','7',{first_publish_year:2030}),doc('Box Set','1-3'),doc('Other','2',{author_name:['Someone Else']})];
  let result=await lookupSeries(bare('1','Red Rising','read',{isbn:'9780345539786'}),{fetchImpl:answer([doc('Red Rising','1')],saga),year:2026});
  assert.equal(calls[0].searchParams.get('isbn'),'9780345539786');
  assert.equal(calls[1].searchParams.get('q'),'series_key:OL1L');
  assert.ok(calls.every(url=>url.origin==='https://openlibrary.org'));
  assert.deepEqual([result.name,result.number],['Red Rising Saga',1]);
  assert.deepEqual(result.volumes.map(volume=>`${volume.number} ${volume.title}`),['1 Red Rising','2 Golden Son','3 Morning Star'],'No box set, no unpublished volume, nobody else\'s book');
  assert.equal(result.volumes[1].cover,'https://covers.openlibrary.org/b/id/22-L.jpg');
  assert.ok(result.volumes[1].isbns.includes('9780345539816')&&!result.volumes[1].isbns.includes('bad'));
  calls.length=0;
  result=await lookupSeries(bare('2','Golden Son: Roman','read'),{fetchImpl:answer([doc('Golden Son Study Guide','1',{author_name:['A Teacher']}),doc('Golden Son','2')],saga)});
  assert.deepEqual([calls[0].searchParams.get('title'),calls[0].searchParams.get('author'),result.number],['Golden Son',brown,2],'Without an ISBN the title and the author find the book');
  const shelf=[doc('Red Rising','1'),doc('Golden Son','2')],place=async(title,docs)=>(await lookupSeries(bare('2',title,'read'),{fetchImpl:async url=>{const q=new URL(url).searchParams;return {ok:true,json:async()=>({docs:q.get('q')?saga:docs.filter(entry=>entry.title.includes(q.get('title')))})};}}))?.number??null;
  assert.equal(await place('Red Rising: Golden Son',shelf.map(entry=>({...entry,series_name:['Red Rising']}))),2,'The name of the series in a title does not make it the first volume');
  assert.equal(await place('Red Rising: Golden Son',[{...shelf[0],series_name:['Red Rising']}]),null,'Rather no answer than the wrong volume');
  assert.equal(await place('Red Rising: Roman',shelf.map(entry=>({...entry,series_name:['Red Rising']}))),1,'The first volume may carry the name of its series');
  const twice={title:'Guards! Guards!',author_name:['Terry Pratchett'],series_key:['OL8L','OL9L'],series_name:['Discworld','City Watch'],series_position:['8','1']},watch={title:'Guards! Guards!',authors:'Terry Pratchett',isbn:'9780552134620'};
  assert.equal((await lookupSeries({...watch,series:'City Watch'},{fetchImpl:answer([twice],[])})).name,'City Watch','Of two series the one in the catalogue counts');
  assert.equal(await lookupSeries(watch,{fetchImpl:answer([{...twice,series_position:['8']}],[])}),null,'Lists that do not fit together are not guessed at');
  assert.equal(await lookupSeries(first,{fetchImpl:answer()}),null,'An error is no answer');
  assert.equal(await lookupSeries(first,{fetchImpl:async()=>{throw new Error('offline');}}),null);
  assert.equal(await lookupSeries(first,{timeoutMs:10,fetchImpl:(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('late'))))}),null,'A slow site is given up');
  let drops=1;const steady=answer([doc('Red Rising','1')],saga);
  assert.equal((await lookupSeries(first,{fetchImpl:async url=>{if(drops-->0)throw new Error('dropped');return steady(url);}})).number,1,'A dropped connection is tried once more');
  calls.length=0;
  assert.equal(await lookupSeries({title:'Unbekannt',authors:''},{fetchImpl:answer([])}),null);
  assert.equal(calls.length,0,'A title without an author is not asked for');

  const phone=fs.readFileSync(path.join(root,'src/mobile/ReadingApp.jsx'),'utf8');
  assert.ok(phone.includes('nextOffer(clean,sheetBook,sheet.found)'),'The offer follows the library as it is');
  assert.ok(/Promise\.race\(\[asked,pause\(READING_SERIES_WAIT\)\]\)/.test(phone),'A slow answer does not hold the offer back');
  assert.ok(/if\(!book\|\|navigator\.onLine===false\)return;/.test(phone),'Without internet nothing is asked');
  console.log('PASS series: the next volume from the catalogue or Open Library, gaps, one offer together with the list');
})().catch(error=>{console.error(error);process.exitCode=1;});
