#!/usr/bin/env node
'use strict';

// What a change does to a book beyond the field that was changed, and the faults the sweep of 3.42.0 found.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const app=fs.readFileSync(path.join(__dirname,'..','src/App.jsx'),'utf8');
function slice(start,end){const from=app.indexOf(start),to=app.indexOf(end,from);assert.ok(from>=0&&to>from,`Could not extract ${start}`);return app.slice(from,to);}
const plain=value=>JSON.parse(JSON.stringify(value));

(async()=>{
  const {bookFromWish,followStatus,mergedHistory}=await import('../src/core/book-changes.mjs');
  const now=new Date(2026,11,27,12);

  // Setting a status.
  assert.equal(followStatus({status:'reading',startedAt:''},{status:'unread'},now).startedAt,'2026-12-27');
  assert.equal(followStatus({status:'reading',startedAt:'2026-12-01'},{status:'unread'},now).startedAt,'2026-12-01','A known start stays');
  assert.deepEqual(followStatus({status:'read',readCount:0,finishedAt:''},{status:'unread'},now),{status:'read',readCount:1,finishedAt:''},'No finish date is made up');
  assert.equal(followStatus({status:'read',readCount:3},{status:'read'},now).readCount,3);
  assert.equal(followStatus({status:'want'},{status:'unread'},now).queuedAt,now.toISOString(),'A book put on the list goes to its end');
  assert.equal(followStatus({status:'want',queuedAt:'2026-01-01T00:00:00.000Z'},{status:'want'},now).queuedAt,'2026-01-01T00:00:00.000Z','A book already on the list keeps its place');
  const marked={status:'reading',startedAt:'2026-12-01',bookmark:{page:'90',at:'2026-11-01T00:00:00.000Z',minutes:0}};
  assert.equal(followStatus(marked,{status:'read'},now).bookmark.page,'','Reading a book again starts without the old bookmark');
  assert.equal(followStatus(marked,{status:'reading'},now),marked,'Nothing to follow, nothing changed');
  assert.equal(app.split('followStatus({...next,status:changes.status},b)').length-1,2,'Library and Organize change the status of several books in the same way');

  // Merging two records of one book.
  const scanned={status:'unread',readMinutes:0,readDays:{},readCount:0,lentTo:'',copyNotes:'',series:'',translators:[]};
  const phone={status:'read',startedAt:'2026-03-01',finishedAt:'2026-03-20',readCount:1,readMinutes:300,readMinutesSetAt:'2026-03-21T00:00:00.000Z',readDays:{'2026-03-02':300},lentTo:'Mia',lentDate:'2026-12-01',copyNotes:'signed',series:'Dune',seriesNumber:'1',translators:['A']};
  const merged=mergedHistory([scanned,phone]);
  for(const field of ['status','startedAt','finishedAt','readCount','readMinutes','readMinutesSetAt','readDays','lentTo','lentDate','copyNotes','series','seriesNumber','translators'])assert.deepEqual(merged[field],phone[field],`${field} survives the merge`);
  assert.equal(mergedHistory([{...phone,finishedAt:'2025-05-05',startedAt:''},phone]).finishedAt,'2025-05-05','The record merged into keeps its own date');
  assert.equal(mergedHistory([{...phone,finishedAt:'2025-05-05',startedAt:''},phone]).startedAt,'','A start after the end is left out');
  assert.equal(mergedHistory([{status:'reading',startedAt:'2026-12-01'},phone]).finishedAt,'','A book being read again is not finished');
  const two=mergedHistory([{status:'reading',readMinutes:25,readDays:{'2026-12-01':25}},{status:'reading',readMinutes:50,readDays:{'2026-12-01':30,'2026-12-02':20}}]);
  assert.equal(two.readMinutes,75);assert.deepEqual(two.readDays,{'2026-12-01':55,'2026-12-02':20});
  assert.equal(mergedHistory([phone,{...phone}]).readMinutes,300,'The same record twice was read once');
  const lent=mergedHistory([{status:'read',lentTo:'Ben',lentDate:'2025-01-01',returnedDate:'2025-02-01'},{status:'read',lentTo:'Mia',lentDate:'2026-12-01'}]);
  assert.deepEqual([lent.lentTo,lent.lentDate,lent.returnedDate],['Mia','2026-12-01',''],'Who has the book now counts more than an old loan');
  assert.ok(app.includes('normalizeBook({...primary,...mergedHistory(all),'));

  // A wish that is only a number.
  assert.deepEqual(bookFromWish({title:'ISBN 9780441013593',author:'',note:'gift'}),{authors:'',copyNotes:'gift',title:'Unidentified book',isbn:'9780441013593',needsIdentification:true});
  assert.deepEqual(bookFromWish({title:'Dune',author:'Frank Herbert',note:''}),{authors:'Frank Herbert',copyNotes:'',title:'Dune'});
  assert.equal(bookFromWish({title:'ISBN 9780441013590',author:'',note:''}).title,'ISBN 9780441013590','A wrong number stays a title');

  // A lookup that comes back late.
  const context=vm.createContext({});
  vm.runInContext(slice('function updateToFront(','function applyMetadataToBook(')+';globalThis.updateToFront=updateToFront;',context);
  const list=[{id:'a',tags:['new']},{id:'b'}];
  assert.deepEqual(plain(context.updateToFront(list,'b',book=>({...book,year:'2005'}))),[{id:'b',year:'2005'},{id:'a',tags:['new']}]);
  assert.deepEqual(plain(context.updateToFront(list,'a',book=>({...book,year:'2005'}))[0]),{id:'a',tags:['new'],year:'2005'},'What changed during the lookup stays');
  assert.equal(context.updateToFront(list,'gone',()=>({id:'gone'})),list,'A deleted book does not come back');
  assert.equal(app.split('updateToFront(list,').length-1,3,'Both ways of filling in metadata use the book as it is now');

  // Shelves of the visual bookcase: a copy has no title of its own.
  vm.runInContext(slice('function compareBookcaseCopyPosition','function bookcaseUnassignedShelfCopies')+';globalThis.sort=sortBookcaseShelfCopies;',context);
  const titles=new Map([['1',{title:'Zebra'}],['2',{title:'Anna'}],['3',{title:'Mitte'}]]);
  assert.deepEqual(plain(context.sort([{id:'1'},{id:'2'},{id:'3',location:{position:'1'}}],titles)).map(copy=>copy.id),['3','2','1']);

  // The page wiring that cannot be run without a browser.
  const camera=slice('function CameraBarcodeScanner(','function MoveBooksView(');
  assert.ok(camera.includes('handlersRef.current={onDetected,onInvalidDetected,onUnavailable}'));
  assert.doesNotMatch(camera.slice(camera.indexOf('useEffect(')),/[^.]on(?:Detected|InvalidDetected|Unavailable)\?\./,'The running camera always asks for the current handlers');
  const library=slice('function BooksLibraryView(','function BookTable(');
  assert.ok(library.includes('picked.filter(id=>shown.has(id))'),'Bulk actions reach only books that are shown');
  const fields=Object.keys(vm.runInContext('('+/const defaultFilters=(\{[^}]*\})/.exec(app)[1]+')',context));
  for(const [,key] of app.matchAll(/setFilters\(\{\.\.\.defaultFilters,(\w+):/g))assert.ok(fields.includes(key),`"${key}" is a filter of the Library`);
  assert.ok(app.includes("<b>{safe.filter(book=>book.status==='reading').length}</b><span>Currently reading</span>"),'Home counts every book being read');

  console.log('Book change checks passed: status, merging, late lookups, bulk selection, camera target, shelf order and wishes.');
})().catch(error=>{console.error(error);process.exit(1);});
