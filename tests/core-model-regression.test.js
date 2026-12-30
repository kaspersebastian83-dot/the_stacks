#!/usr/bin/env node
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const html=require('./load-production-source');
const isbnSource=require('./load-production-isbn-source');
const slice=(start,end)=>{
  const from=html.indexOf(start),to=html.indexOf(end,from);
  assert.ok(from>=0&&to>from,`Could not extract ${start}`);
  return html.slice(from,to);
};

const runtime=`
const NATIVE_CATALOG_MODEL='work-edition-copy-v1';
const STATUS_LABEL={unread:'Unread',want:'Want to read',reading:'Currently reading',read:'Read',dnf:'Did not finish',reference:'Reference only'};
let generatedId=0;
function genId(){return 'generated-'+(++generatedId);}
function migrationWorkKey(book){return String(book?.workId||book?.title||'work');}
function migrationEditionKey(book){return String(book?.editionId||book?.isbn||book?.title||'edition');}
function plannedCopyCount(book){return Math.max(1,Number(book?.copyCount)||1);}
`;

const source=runtime+isbnSource+
  slice('function uniq','const FORMAT_OPTIONS')+
  slice('function blankLocation','function locationText')+
  slice('function v3StableId','function buildV3CatalogModel')+
  slice('function validateNativeBackupCatalog','function validatePortableBackup')+
  slice('function blankNativeCatalog','function migrationBackupPayload')+
  slice('function collectionNames','function inCollection')+
  `;globalThis.api={validateNativeBackupCatalog,normalizeNativeCatalog,nativeCatalogFromBookViews,nativeCatalogToBookViews};`;

const context=vm.createContext({console,Date,Map,Set,Math});
vm.runInContext(source,context);
const api=context.api;

const fixture={
  modelVersion:'work-edition-copy-v1',
  createdAt:'2026-01-01T00:00:00.000Z',
  updatedAt:'2026-01-01T00:00:00.000Z',
  works:[{
    id:'work-odyssey',title:'The Odyssey',author:'Homer',authors:'Homer',
    editionIds:['edition-hardcover','edition-paperback'],
    copyIds:['copy-hardcover-a','copy-hardcover-b','copy-paperback-a'],
    tags:['Classics'],createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'
  }],
  editions:[
    {id:'edition-hardcover',workId:'work-odyssey',title:'The Odyssey',authors:'Homer',isbn:'9780140449112',format:'Hardcover',edition:'First',copyIds:['copy-hardcover-a','copy-hardcover-b'],createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'},
    {id:'edition-paperback',workId:'work-odyssey',title:'The Odyssey',authors:'Homer',isbn:'9780140268867',format:'Paperback',edition:'Second',copyIds:['copy-paperback-a'],createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'}
  ],
  copies:[
    {id:'copy-hardcover-a',copyId:'copy-hardcover-a',workId:'work-odyssey',editionId:'edition-hardcover',sourceBookId:'source-hardcover-a',copyNumber:1,condition:'Very good',copyNotes:'Signed copy',status:'read',rating:5,location:{room:'Study',bookcase:'A',shelf:'1',box:'',position:'1'},collections:['Classics'],tags:['Owned']},
    {id:'copy-hardcover-b',copyId:'copy-hardcover-b',workId:'work-odyssey',editionId:'edition-hardcover',sourceBookId:'source-hardcover-b',copyNumber:2,condition:'Good',copyNotes:'Reading copy',status:'reading',rating:3,location:{room:'Bedroom',bookcase:'B',shelf:'2',box:'',position:'4'},collections:['Favorites'],tags:['Loanable']},
    {id:'copy-paperback-a',copyId:'copy-paperback-a',workId:'work-odyssey',editionId:'edition-paperback',sourceBookId:'source-paperback-a',copyNumber:1,condition:'Acceptable',copyNotes:'Travel copy',status:'unread',rating:0,location:{room:'Office',bookcase:'C',shelf:'3',box:'',position:'2'},collections:['Classics'],tags:['Travel']}
  ]
};

const fixtureBefore=JSON.stringify(fixture);
const validation=api.validateNativeBackupCatalog(fixture);
assert.equal(validation.valid,true);
assert.deepEqual({...validation.stats},{works:1,editions:2,copies:3});
assert.equal(JSON.stringify(fixture),fixtureBefore,'Validation must not mutate fixture data');

const normalized=api.normalizeNativeCatalog(fixture);
assert.equal(normalized.works.length,1);
assert.equal(normalized.editions.length,2,'One Work retains both Editions');
assert.equal(normalized.copies.length,3,'All physical Copies remain present');
assert.deepEqual(Array.from(normalized.works[0].editionIds).sort(),['edition-hardcover','edition-paperback']);
assert.deepEqual(Array.from(normalized.works[0].copyIds).sort(),['copy-hardcover-a','copy-hardcover-b','copy-paperback-a']);
assert.equal(normalized.editions.filter(edition=>edition.workId==='work-odyssey').length,2);
assert.equal(normalized.copies.filter(copy=>copy.editionId==='edition-hardcover').length,2,'One Edition retains two physical Copies');
assert.equal(new Set(normalized.copies.map(copy=>copy.id)).size,normalized.copies.length,'Every physical Copy ID is unique');
assert.equal(JSON.stringify(fixture),fixtureBefore,'Normalization must not mutate fixture data');

const views=api.nativeCatalogToBookViews(normalized);
const viewsBefore=JSON.stringify(views);
const first=views.find(book=>book.copyId==='copy-hardcover-a');
const sibling=views.find(book=>book.copyId==='copy-hardcover-b');
assert.ok(first&&sibling);
assert.equal(first.editionId,sibling.editionId);
assert.notStrictEqual(first,sibling,'Copies of one Edition must be independent objects');
assert.notStrictEqual(first.location,sibling.location,'Copies must not share a mutable location object');

const editedViews=views.map(book=>book.copyId==='copy-hardcover-a'?{
  ...book,condition:'Damaged',copyNotes:'Rebound after water damage',status:'dnf',rating:1,
  location:{...book.location,room:'Conservation',bookcase:'Repair'}
}:book);
const rebuilt=api.nativeCatalogFromBookViews(editedViews,normalized);
const rebuiltViews=api.nativeCatalogToBookViews(rebuilt);
const edited=rebuiltViews.find(book=>book.copyId==='copy-hardcover-a');
const untouched=rebuiltViews.find(book=>book.copyId==='copy-hardcover-b');

assert.equal(edited.condition,'Damaged');
assert.equal(edited.copyNotes,'Rebound after water damage');
assert.equal(edited.status,'dnf');
assert.equal(edited.location.room,'Conservation');
assert.equal(untouched.condition,'Good','Editing one Copy must not change its sibling condition');
assert.equal(untouched.copyNotes,'Reading copy','Editing one Copy must not change its sibling notes');
assert.equal(untouched.status,'reading','Editing one Copy must not change its sibling reading state');
assert.equal(untouched.location.room,'Bedroom','Editing one Copy must not change its sibling location');
assert.equal(untouched.editionId,'edition-hardcover');
assert.equal(edited.workId,'work-odyssey');
assert.equal(new Set(rebuiltViews.map(book=>book.copyId)).size,3,'Roundtrip must preserve unique Copy IDs');
assert.equal(JSON.stringify(views),viewsBefore,'Catalog conversion and rebuild must not mutate input views');

// A rating or reading date that was emptied on purpose must stay empty instead of coming back from the previous Copy.
const dated=api.nativeCatalogFromBookViews(rebuiltViews.map(book=>book.copyId==='copy-hardcover-a'?{...book,status:'read',rating:4,startedAt:'2026-02-01',finishedAt:'2026-02-10'}:book),rebuilt);
const datedViews=api.nativeCatalogToBookViews(dated);
assert.equal(datedViews.find(book=>book.copyId==='copy-hardcover-a').finishedAt,'2026-02-10');
const cleared=api.nativeCatalogToBookViews(api.nativeCatalogFromBookViews(datedViews.map(book=>book.copyId==='copy-hardcover-a'?{...book,rating:0,startedAt:'',finishedAt:''}:book),dated)).find(book=>book.copyId==='copy-hardcover-a');
assert.equal(cleared.finishedAt,'','A removed finish date stays removed');
assert.equal(cleared.startedAt,'','A removed start date stays removed');
assert.equal(cleared.rating,0,'A removed rating stays removed');

// The place on the phone's "Als Nächstes" list travels with the Copy, and only Copies that have one store it.
assert.ok(rebuilt.copies.every(copy=>!('queuedAt' in copy)),'A Copy that was never on the list gets no empty field');
assert.ok(rebuiltViews.every(book=>book.queuedAt===''),'Every book view has the field');
const listed=api.nativeCatalogFromBookViews(rebuiltViews.map(book=>book.copyId==='copy-hardcover-a'?{...book,status:'want',queuedAt:'2026-12-24T18:00:00.000Z'}:book),rebuilt);
assert.equal(listed.copies.find(copy=>copy.id==='copy-hardcover-a').queuedAt,'2026-12-24T18:00:00.000Z');
assert.equal(listed.copies.filter(copy=>'queuedAt' in copy).length,1,'Sibling Copies are not touched');
assert.equal(api.normalizeNativeCatalog(JSON.parse(JSON.stringify(listed))).copies.find(copy=>copy.id==='copy-hardcover-a').queuedAt,'2026-12-24T18:00:00.000Z','The place survives saving and loading');
const listedViews=api.nativeCatalogToBookViews(listed);
assert.equal(listedViews.find(book=>book.copyId==='copy-hardcover-a').queuedAt,'2026-12-24T18:00:00.000Z');
assert.equal(api.nativeCatalogFromBookViews(listedViews,listed).copies.find(copy=>copy.id==='copy-hardcover-a').queuedAt,'2026-12-24T18:00:00.000Z','Rebuilding the catalog keeps the place');
const unlisted=api.nativeCatalogFromBookViews(listedViews.map(book=>book.copyId==='copy-hardcover-a'?{...book,status:'reading',queuedAt:''}:book),listed);
assert.ok(!('queuedAt' in unlisted.copies.find(copy=>copy.id==='copy-hardcover-a')),'A cleared place is gone from the Copy');

// The minutes read with the timer travel with the Copy in the same way.
assert.ok(rebuilt.copies.every(copy=>!('readMinutes' in copy)),'A Copy that was never read with the timer gets no empty field');
assert.ok(rebuiltViews.every(book=>book.readMinutes===0),'Every book view has the field');
const timed=api.nativeCatalogFromBookViews(rebuiltViews.map(book=>book.copyId==='copy-hardcover-a'?{...book,readMinutes:75}:book),rebuilt);
assert.equal(timed.copies.find(copy=>copy.id==='copy-hardcover-a').readMinutes,75);
const corrected=api.nativeCatalogFromBookViews(rebuiltViews.map(book=>book.copyId==='copy-hardcover-a'?{...book,readMinutes:0,readMinutesSetAt:'2026-12-25T10:00:00.000Z'}:book),timed);
assert.equal(JSON.stringify(api.normalizeNativeCatalog(JSON.parse(JSON.stringify(corrected))).copies.filter(copy=>'readMinutesSetAt' in copy||'readMinutes' in copy).map(copy=>[copy.id,copy.readMinutes||0,copy.readMinutesSetAt])),JSON.stringify([['copy-hardcover-a',0,'2026-12-25T10:00:00.000Z']]),'A correction by hand is remembered on its Copy only');
assert.equal(api.nativeCatalogToBookViews(corrected).find(book=>book.copyId==='copy-hardcover-a').readMinutesSetAt,'2026-12-25T10:00:00.000Z');
assert.equal(timed.copies.filter(copy=>'readMinutes' in copy).length,1,'Sibling Copies keep their own time');
assert.equal(api.normalizeNativeCatalog(JSON.parse(JSON.stringify(timed))).copies.find(copy=>copy.id==='copy-hardcover-a').readMinutes,75,'The minutes survive saving and loading');
const timedViews=api.nativeCatalogToBookViews(timed);
assert.equal(timedViews.find(book=>book.copyId==='copy-hardcover-a').readMinutes,75);
assert.equal(api.nativeCatalogFromBookViews(timedViews,timed).copies.find(copy=>copy.id==='copy-hardcover-a').readMinutes,75,'Rebuilding the catalog keeps the minutes');
const dayed=api.nativeCatalogFromBookViews(timedViews.map(book=>book.copyId==='copy-hardcover-a'?{...book,readDays:{'2026-12-26':75}}:book),timed);
const dayedAgain=api.nativeCatalogFromBookViews(api.nativeCatalogToBookViews(api.normalizeNativeCatalog(JSON.parse(JSON.stringify(dayed)))),dayed);
assert.equal(JSON.stringify(dayedAgain.copies.filter(copy=>'readDays' in copy).map(copy=>[copy.id,copy.readDays])),JSON.stringify([['copy-hardcover-a',{'2026-12-26':75}]]),'The reading days survive saving, loading and rebuilding, on their Copy only');
assert.ok(api.nativeCatalogFromBookViews(api.nativeCatalogToBookViews(dayed).map(book=>({...book,readDays:{}})),dayed).copies.every(copy=>!('readDays' in copy)),'No days, no field');
assert.ok(!('readMinutes' in api.nativeCatalogFromBookViews(timedViews.map(book=>({...book,readMinutes:0})),timed).copies.find(copy=>copy.id==='copy-hardcover-a')),'No minutes, no field');

// The bookmark as well: on its Copy only, through saving, loading and rebuilding, and also when it was taken out.
assert.ok(rebuilt.copies.every(copy=>!('bookmark' in copy)),'A Copy without a bookmark gets no empty field');
for(const page of ['212','']){
  const marked=api.nativeCatalogFromBookViews(rebuiltViews.map(book=>book.copyId==='copy-hardcover-a'?{...book,bookmark:{page,at:'2026-12-26T20:00:00.000Z',minutes:75}}:book),rebuilt);
  const markedAgain=api.nativeCatalogFromBookViews(api.nativeCatalogToBookViews(api.normalizeNativeCatalog(JSON.parse(JSON.stringify(marked)))),marked);
  assert.equal(JSON.stringify(markedAgain.copies.filter(copy=>'bookmark' in copy).map(copy=>[copy.id,copy.bookmark])),JSON.stringify([['copy-hardcover-a',{page,at:'2026-12-26T20:00:00.000Z',minutes:75}]]));
}

// The earlier times a book was read stay on their Copy, through saving, loading and rebuilding.
assert.ok(rebuilt.copies.every(copy=>!('readings' in copy)),'A Copy that was read once gets no empty field');
const reread=api.nativeCatalogFromBookViews(rebuiltViews.map(book=>book.copyId==='copy-hardcover-a'?{...book,readings:[{id:'r-2025-04-12',finishedAt:'2025-04-12',at:'2026-12-30T10:00:00.000Z'}]}:book),rebuilt);
const rereadAgain=api.nativeCatalogFromBookViews(api.nativeCatalogToBookViews(api.normalizeNativeCatalog(JSON.parse(JSON.stringify(reread)))),reread);
assert.equal(JSON.stringify(rereadAgain.copies.filter(copy=>'readings' in copy).map(copy=>[copy.id,copy.readings.length,copy.readings[0].finishedAt])),JSON.stringify([['copy-hardcover-a',1,'2025-04-12']]));

// Kept sentences and the private review belong to one Copy, survive saving and loading, and an emptied review stays empty.
assert.ok(rebuilt.copies.every(copy=>!('quotes' in copy)&&!('privateReviewSetAt' in copy)),'A Copy without sentences gets no empty field');
const quoted=api.nativeCatalogFromBookViews(rebuiltViews.map(book=>book.copyId==='copy-hardcover-a'?{...book,quotes:[{id:'q1',text:'Sing, O Muse',addedAt:'2026-12-26T08:00:00.000Z',at:'2026-12-26T08:00:00.000Z'}],privateReview:'Long',privateReviewSetAt:'2026-12-26T08:00:00.000Z'}:book),rebuilt);
const quotedAgain=api.nativeCatalogFromBookViews(api.nativeCatalogToBookViews(api.normalizeNativeCatalog(JSON.parse(JSON.stringify(quoted)))),quoted);
assert.equal(JSON.stringify(quotedAgain.copies.filter(copy=>'quotes' in copy).map(copy=>[copy.id,copy.quotes[0].text,copy.privateReview,copy.privateReviewSetAt])),JSON.stringify([['copy-hardcover-a','Sing, O Muse','Long','2026-12-26T08:00:00.000Z']]));
const emptied=api.nativeCatalogFromBookViews(api.nativeCatalogToBookViews(quoted).map(book=>({...book,quotes:[],privateReview:''})),quoted).copies.find(copy=>copy.id==='copy-hardcover-a');
assert.ok(!('quotes' in emptied)&&emptied.privateReview==='','Emptied means empty');

// What was emptied in the book details stays empty, on the Copy, its Edition and its Work, also after the next change.
const plain=value=>JSON.parse(JSON.stringify(value));
const change=(catalog,id,patch,front=false)=>{const now=api.nativeCatalogToBookViews(catalog),next=now.map(book=>book.copyId===id?{...book,...patch}:book);return api.nativeCatalogFromBookViews(front?[...next.filter(book=>book.copyId===id),...next.filter(book=>book.copyId!==id)]:next,catalog);};
const view=(catalog,id)=>plain(api.nativeCatalogToBookViews(catalog).find(book=>book.copyId===id));
const A='copy-hardcover-a',B='copy-hardcover-b',C='copy-paperback-a';
const full=change(rebuilt,A,{condition:'Good',acquisitionDate:'2026-01-02',acquisitionSource:'Shop',copyNotes:'Mine',lentTo:'Anna',lentDate:'2026-02-01',dueDate:'2026-03-01',returnedDate:'2026-02-20',publisher:'Penguin',year:'1999',language:'English',pages:'500',cover:'https://example.test/a.jpg',notes:'About Troy',series:'Epics',seriesNumber:'2',originalPublicationYear:'1900',translators:['Fagles'],tags:['Classics','Greek']});
assert.equal(view(full,B).publisher,'Penguin','Copies of one Edition share its details, whichever of them was edited');
assert.deepEqual([view(full,C).series,view(full,C).notes,view(full,C).tags,view(full,C).publisher],['Epics','About Troy',['Classics','Greek'],''],'Series, notes and tags belong to the Work');
const EMPTY={condition:'',acquisitionDate:'',acquisitionSource:'',copyNotes:'',lentTo:'',lentDate:'',dueDate:'',returnedDate:'',publisher:'',year:'',language:'',format:'',edition:'',pages:'',cover:'',notes:'',series:'',seriesNumber:'',originalPublicationYear:'',translators:[],authors:'',isbn:''};
for(const front of [true,false]){
  const blank=change(full,A,EMPTY,front),later=change(change(blank,B,{rating:2}),C,{rating:3},true);
  for(const catalog of [blank,later,api.normalizeNativeCatalog(plain(later))])for(const [key,value] of Object.entries(EMPTY))assert.deepEqual(view(catalog,A)[key],value,key+' stays empty');
  assert.deepEqual([view(later,B).publisher,view(later,B).notes,view(later,B).copyNotes],['','','Reading copy'],'Shared values are gone from the sibling, its own stay');
  assert.deepEqual([view(later,C).isbn,view(later,C).format,view(later,C).authors],['9780140268867','Paperback','Homer'],'Another Edition keeps its details');
}
assert.equal(view(change(full,B,{notes:'About Ithaca'}),C).notes,'About Ithaca','Copies that showed the same note go on sharing it');
const apart=plain(full);apart.copies.find(copy=>copy.id===B).notes='My own';
assert.equal(view(change(apart,A,{notes:''}),B).notes,'My own','A note of its own on a sibling is not lost');
// Tags: taken off, renamed, and untouched ones.
assert.deepEqual([A,B,C].map(id=>view(change(full,A,{tags:['Greek']}),id).tags),[['Greek'],['Greek'],['Greek']],'A removed tag is gone from every Copy of the Work');
const renamed=api.nativeCatalogFromBookViews(api.nativeCatalogToBookViews(full).map(book=>({...book,tags:Array.from(book.tags,tag=>tag==='Greek'?'Hellas':tag)})),full);
assert.deepEqual([...view(renamed,C).tags].sort(),['Classics','Hellas'],'A renamed tag does not leave the old one behind');
assert.deepEqual([...view(change(full,C,{tags:['Classics','Greek','War']}),A).tags].sort(),['Classics','Greek','War'],'Adding a tag removes none');
// A new Copy brings what it knows. What it does not know stays.
const known=api.nativeCatalogToBookViews(full);
const added=api.nativeCatalogFromBookViews([{id:'new-1',title:'The Odyssey',authors:'Homer',workId:'work-odyssey',editionId:'edition-new',isbn:'9780306406157'},{id:'new-2',title:'The Odyssey',authors:'Homer',workId:'work-odyssey',editionId:'edition-hardcover'},...known],full);
for(const id of ['new-1',A,C])assert.deepEqual([view(added,id).series,view(added,id).seriesNumber,view(added,id).originalPublicationYear,view(added,id).tags],['Epics','2','1900',['Classics','Greek']],'A new Edition does not wipe the series');
assert.deepEqual([view(added,A).publisher,view(added,A).translators,view(added,'new-2').pages],['Penguin',['Fagles'],'500'],'A new Copy does not wipe its Edition');

const duplicateCopyFixture={...fixture,copies:[...fixture.copies,{...fixture.copies[0]}]};
const duplicateValidation=api.validateNativeBackupCatalog(duplicateCopyFixture);
assert.equal(duplicateValidation.valid,false);
assert.ok(duplicateValidation.issues.includes('Duplicate copy ID: copy-hardcover-a'));

// Found in the sweep of 3.40.0: a new manual entry is only a draft, letters are no shortcuts behind a dialog, days are local days.
{
  const app=fs.readFileSync(path.join(__dirname,'..','src','App.jsx'),'utf8'),css=fs.readFileSync(path.join(__dirname,'..','src','styles.css'),'utf8');
  const manual=app.match(/  function addManual\(\)\{.*/)[0];
  assert.match(manual,/setEditing\(book\)/);assert.doesNotMatch(manual,/setBooks/,'Cancelling a new entry leaves nothing behind');
  assert.match(app,/function todayISO\(\)\{return localISODate\(\);\}/);assert.doesNotMatch(app,/new Date\(\)\.toISOString\(\)\.slice\(0,10\)/,'No day is taken from Greenwich time');
  assert.match(app,/e\.altKey\|\|document\.querySelector\('\[aria-modal="true"\]'\)\)return;if\(!typing&&key==='n'\)/);
  const lend=vm.runInNewContext(app.match(/function lendTodayPatch.*/)[0]+';lendTodayPatch',{todayISO:()=>'2026-12-26'});
  assert.deepEqual({...lend({lentDate:'2026-01-01',dueDate:'2026-02-01',returnedDate:'2026-01-20'})},{lentDate:'2026-12-26',dueDate:'',returnedDate:''},'A returned book goes out anew');
  assert.deepEqual({...lend({lentDate:'2026-12-20',dueDate:'2027-01-20',returnedDate:''})},{lentDate:'2026-12-20',dueDate:'2027-01-20',returnedDate:''},'A running loan keeps its dates');
  // The sweep of 2026-12-27.
  assert.match(slice('function useModalFocus','function Sidebar'),/\},\[active,ref\]\);/,'A new onClose must not move the focus out of the field someone is typing in');
  for(const view of ['QualityView','ReviewView'])if(html.includes('function '+view+'('))assert.match(html.match(new RegExp('<'+view+' [^\\n]*?/>'))?.[0]||'',/onPreviewMetadata=\{previewMetadata\}/,view+' can open the suggestions for a book');
  assert.match(css,/\.book-detail-cover-action-menu\[hidden\]\{display:none\}/);
  assert.match(css,/\.tr\.action-row>:nth-child\(n\+5\)\{display:block\}/,'Buttons at the end of a row stay visible on a phone');
}

console.log('CORE_MODEL_REGRESSION_PASS');
console.log('Work → Edition → Copy identity and multi-Edition/multi-Copy relationships: PASS');
console.log('Unique Copy IDs, Copy independence, and non-mutating read paths: PASS');
