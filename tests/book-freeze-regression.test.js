#!/usr/bin/env node
'use strict';

// Days are calendar days where the reader is, so the suite runs in a zone with daylight saving time.
process.env.TZ='Europe/Berlin';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const clone=value=>JSON.parse(JSON.stringify(value));

(async()=>{
  const freeze=await import('../src/core/book-freeze.mjs');
  const {localISODate}=await import('../src/core/reading.mjs');
  const sync=await import('../src/core/library-sync.mjs');
  const at=(day,time='12:00')=>new Date(`${day}T${time}:00`);
  const state=(settings,day)=>freeze.freezeState(settings,day);

  // The defaults, and every day of a freeze without a slip: the streak is the day number.
  assert.deepEqual(freeze.freezeOf({}),{start:'2026-12-27',end:'2027-03-31',on:true,setAt:'',slips:[]});
  assert.equal(state({},'2026-12-26').phase,'before');assert.equal(state({},'2026-12-25').startsIn,2);
  let count=0;
  for(const day=at('2026-12-27');localISODate(day)<='2027-03-31';day.setDate(day.getDate()+1)){
    const now=state({},localISODate(day));count++;
    assert.deepEqual([now.phase,now.day,now.streak,now.days],['running',count,count,95]);
  }
  assert.equal(count,95,'Both ends count, also over the change to summer time');
  assert.equal(state({},'2027-03-31').progress,100);
  assert.deepEqual([state({},'2027-04-01').phase,state({},'2027-04-01').streak,state({},'2027-04-01').day],['complete',95,95]);
  assert.equal(state({bookFreeze:{on:false}},'2027-01-01').phase,'off');

  // A slip: streak 0, one mark, and the freeze keeps running. The next day counts as 1.
  const slip=freeze.newSlips([],at('2027-01-10','00:30'));
  assert.equal(slip[0].date,'2027-01-10','Half past midnight belongs to the new day');
  let settings=freeze.logSlips({theme:'dark'},slip);
  assert.equal(settings.theme,'dark');
  let now=state(settings,'2027-01-10');
  assert.deepEqual([now.phase,now.day,now.streak,now.marks.length],['running',15,0,1]);
  assert.ok(now.marks[0]>0&&now.marks[0]<now.progress);
  assert.equal(state(settings,'2027-01-11').streak,1);assert.equal(state(settings,'2027-04-02').streak,80);
  // It can be taken back on the same day only.
  assert.equal(freeze.freezeOf(freeze.undoSlips(settings,[slip[0].id],'2027-01-11')).slips.length,1);
  assert.equal(state(freeze.undoSlips(settings,[slip[0].id],'2027-01-10'),'2027-01-10').streak,15);
  // A slip knows its book, and carries the day the book came in.
  const book={id:'b1',title:'Momo',addedAt:at('2027-01-12','23:50').toISOString()};
  const named=freeze.newSlips([book],at('2027-01-13','00:05'));
  assert.deepEqual([named[0].bookId,named[0].title,named[0].date],['b1','Momo','2027-01-12']);
  // Right after logging, "Undo" takes the slip back on its own day, also when the question was answered the day after.
  assert.equal(freeze.freezeOf(named.reduce((all,slip)=>freeze.undoSlips(all,[slip.id],slip.date),freeze.logSlips({},named))).slips.length,0);
  assert.equal(freeze.newSlips([book,{...book,id:'b2'}]).length,2,'One slip for each bought book');
  assert.equal(freeze.freezeOf(freeze.forgetBookSlips(freeze.logSlips({},named),'b1','2027-01-12')).slips.length,0);
  assert.ok(freeze.boughtInFreeze({},book));assert.ok(!freeze.boughtInFreeze({},{...book,addedAt:at('2027-04-01').toISOString()}));assert.ok(!freeze.boughtInFreeze({bookFreeze:{on:false}},book));
  // Slips outside the dates stay stored but do not count, so changing the dates loses nothing.
  const moved=freeze.setFreezeDates(settings,{start:'2027-01-11'},at('2027-01-20'));
  assert.equal(state(moved,'2027-01-20').streak,10);assert.equal(freeze.freezeOf(moved).slips.length,1);
  assert.equal(freeze.freezeOf({bookFreeze:{start:'2027-05-01',end:'2027-01-01',slips:'x'}}).end,'2027-05-01');

  // Surprises: flowers for the way, finds for the days without buying.
  const gifts=(settings,day)=>freeze.freezeGifts(state(settings,day)),got=(settings,day)=>gifts(settings,day).filter(gift=>gift.got).map(gift=>gift.id);
  assert.deepEqual(gifts({},'2026-12-27').map(gift=>[gift.id,gift.at]),[['quarter',24],['half',48],['threequarters',72],['streak7',7],['streak14',14],['streak30',30],['streak60',60]]);
  assert.deepEqual([got({},'2026-12-20'),got({},'2027-01-01')],[[],[]]);
  assert.deepEqual(got({},'2027-01-02'),['streak7'],'Day 7 brings the first find');
  assert.deepEqual([got({},'2027-01-18').includes('quarter'),got({},'2027-01-19').includes('quarter')],[false,true]);
  assert.equal(got({},'2027-03-31').length,7);assert.equal(got({},'2027-06-01').length,7,'After the end everything stays');
  // A slip on day 50 takes the finds, never the flowers. Seven days later the first find is back, as a new one.
  const slipped=freeze.logSlips({},freeze.newSlips([],at('2027-02-14')));
  assert.deepEqual(got({},'2027-02-14'),['quarter','half','streak7','streak14','streak30']);
  assert.deepEqual(got(slipped,'2027-02-14'),['quarter','half']);
  assert.deepEqual(got(slipped,'2027-02-20'),['quarter','half']);assert.deepEqual(got(slipped,'2027-02-21'),['quarter','half','streak7']);
  const one=(settings,day,id)=>gifts(settings,day).find(gift=>gift.id===id);
  assert.notEqual(one(slipped,'2027-02-21','streak7').key,one({},'2027-02-13','streak7').key);
  assert.equal(one(slipped,'2027-02-21','quarter').key,one({},'2027-02-13','quarter').key,'A flower is announced once');
  assert.deepEqual([one(slipped,'2027-02-14','streak30').times,one(slipped,'2027-02-14','streak60').times,one(slipped,'2027-02-21','streak7').times],[1,0,2]);
  // The day of a slip is no day without buying: a slip on day 7 leaves six.
  const early7=freeze.logSlips({},freeze.newSlips([],at('2027-01-02')));assert.equal(one(early7,'2027-01-02','streak7').times,0);
  // Two slips on one day and slips one after another make no stretch.
  const row=freeze.logSlips({},[...freeze.newSlips([],at('2027-01-05')),...freeze.newSlips([],at('2027-01-05')),...freeze.newSlips([],at('2027-01-06')),...freeze.newSlips([],at('2027-01-14'))]);
  assert.equal(one(row,'2027-01-14','streak7').times,2,'Days 1 to 9 and the seven days from 7 to 13 January');
  // The next one, and none when the end comes first.
  const next=(settings,day)=>freeze.nextGiftIn(state(settings,day));
  assert.deepEqual([next({},'2026-12-27'),next({},'2027-01-01'),next({},'2027-01-18'),next(slipped,'2027-02-14')],[6,1,1,7]);
  const nearEnd=freeze.logSlips({},freeze.newSlips([],at('2027-03-28')));assert.equal(next(nearEnd,'2027-03-28'),0);assert.equal(next({},'2027-04-01'),0);
  assert.ok(!('gifts' in freeze.freezeOf(slipped)),'Nothing about surprises is stored in the settings');
  // The drawings and words exist for each, and the movement ends with "reduce motion".
  const giftSource=fs.readFileSync(path.join(root,'src/FreezeGifts.jsx'),'utf8'),wordSource=fs.readFileSync(path.join(root,'src/BookFreeze.jsx'),'utf8'),freezeCss=fs.readFileSync(path.join(root,'src/freeze.css'),'utf8');
  gifts({},'2026-12-27').forEach(({thing})=>{assert.ok(giftSource.includes(`  ${thing}:<g`),`${thing} is drawn`);assert.equal(wordSource.split(`${thing}:[`).length,3,`${thing} has words in both languages`);});
  const quietCss=freezeCss.replace(/@media \(prefers-reduced-motion:no-preference\)\{[\s\S]*?\n\}/,'');assert.ok(freezeCss.includes('animation:')&&!/animation(-name)?:/.test(quietCss));

  // Wishes.
  const wish=freeze.newWish({title:' Stoner ',author:'John Williams',note:'from Anna'},at('2027-01-05'));
  settings=freeze.addWish(settings,wish);
  assert.deepEqual([wish.title,wish.author,wish.note,freeze.wishDay(wish)],['Stoner','John Williams','from Anna','2027-01-05']);
  assert.equal(freeze.findWish(settings,{title:'stoner',author:'john williams'}).id,wish.id);
  settings=freeze.addWish(settings,freeze.newWish({title:'Later'},at('2027-01-06')));
  assert.deepEqual(freeze.wishlistOf(settings).map(w=>w.title),['Later','Stoner']);
  assert.equal(freeze.wishlistOf(freeze.removeWish(settings,wish.id)).length,1);

  // Export, wipe, import: the app's own functions, exactly as they stand in the source.
  const vm=require('node:vm'),html=require('./load-production-source'),isbnSource=require('./load-production-isbn-source');
  assert.match(html,/slips\.reduce\(\(settings,slip\)=>undoSlips\(settings,\[slip\.id\],slip\.date\),current\)/,'The Undo of the message uses the day of each slip');
  const slice=(start,end)=>{const from=html.indexOf(start),to=html.indexOf(end,from);assert.ok(from>=0&&to>from,`Could not extract ${start}`);return html.slice(from,to);};
  const source=`const APP_VERSION='test';const NATIVE_CATALOG_MODEL='work-edition-copy-v1';const STATUS_LABEL={unread:'Unread',want:'Want to read',reading:'Currently reading',read:'Read'};
const DEFAULT_SETTINGS={theme:'light',defaultStatus:'unread',defaultCollection:'',defaultLocation:{room:'',bookcase:'',shelf:'',box:'',position:''},backupReminderDays:14};
let generatedId=0;function genId(){return 'generated-'+(++generatedId);}function normalizedTitle(value){return String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}`+isbnSource+
    [['function uniq','const FORMAT_OPTIONS'],['function blankLocation','function locationText'],['function normalizeSettings','const BACKUP_HEALTH'],['function catalogPayload','function migrationStringKey'],['function migrationStringKey','function catalogSchemaIssues'],['function v3StableId','function buildV3CatalogModel'],['function validateNativeBackupCatalog','function migrationBackupInfo'],['function blankNativeCatalog','function migrationBackupPayload'],['function backfillNativeCopyLocations','function migrateCatalogData'],['function migrateCatalogData','function buildImportPreview'],['function collectionNames','function editorShelfOptions'],['function nativeCatalogStats','\n']].map(([from,to])=>slice(from,to)).join('\n')+
    `;globalThis.api={preparePortableBackup,validatePortableBackup,normalizeSettings,normalizeBook};`;
  const context=vm.createContext({console,Date,Map,Set,Math,Object,JSON});vm.runInContext(source,context);const api=context.api;
  const full=freeze.withFreeze(api.normalizeSettings(freeze.setFreezeDates(settings,{end:'2027-04-15'},at('2027-01-07'))));
  const owned=[api.normalizeBook({title:'Owned',authors:'Somebody'})];
  const file=JSON.stringify(api.preparePortableBackup(owned,[],[],full).payload);
  const restore=(text,current)=>{const checked=api.validatePortableBackup(JSON.parse(text));assert.ok(checked.valid);return {settings:clone(freeze.withFreeze(api.normalizeSettings(checked.migrated.settings),current)),copies:checked.stats.copies};};
  const wiped=freeze.withFreeze(api.normalizeSettings({})),back=restore(file,wiped);
  assert.deepEqual(back.settings.bookFreeze,clone(full.bookFreeze));assert.deepEqual(back.settings.wishlist,clone(full.wishlist));
  assert.equal(back.settings.wishlist.length,2);assert.equal(back.settings.bookFreeze.slips.length,1);assert.equal(back.settings.bookFreeze.end,'2027-04-15');
  assert.equal(back.copies,1,'A wish is not a book of the library');
  // Exactly means also: a backup with an empty wishlist brings the empty wishlist back.
  const empty=JSON.stringify(api.preparePortableBackup(owned,[],[],wiped).payload);
  assert.deepEqual(restore(empty,full).settings.wishlist,[]);assert.deepEqual(restore(empty,full).settings.bookFreeze.slips,[]);
  // Old backups, with settings and without: they import, and what this device knows of the freeze stays.
  const old=JSON.parse(file);delete old.settings.bookFreeze;delete old.settings.wishlist;
  for(const text of [JSON.stringify(old),JSON.stringify({books:[{title:'Old',author:'One'}]}),JSON.stringify([{title:'Oldest'}])]){
    assert.deepEqual(restore(text,full).settings.wishlist,clone(full.wishlist));
    assert.deepEqual(restore(text).settings.bookFreeze,{start:'2026-12-27',end:'2027-03-31',on:true,setAt:'',slips:[]});
    assert.deepEqual(restore(text).settings.wishlist,[]);
  }

  // Sync: two devices.
  const library=settings=>({catalog:{works:[],editions:[],copies:[]},collections:[],savedViews:[],readingGoals:{},...(settings?{bookFreeze:settings.bookFreeze,wishlist:settings.wishlist}:{})});
  const start=freeze.withFreeze(freeze.addWish({},wish)),base=sync.libraryFingerprint(library(start));
  const phone=freeze.logSlips(start,slip),desk=freeze.addWish(start,freeze.newWish({title:'Desk'},at('2027-01-08')));
  const both=(a,b,was=base)=>[sync.mergeLibraries({base:was,local:library(a),remote:library(b)}),sync.mergeLibraries({base:was,local:library(b),remote:library(a)})];
  for(const merged of both(phone,desk)){assert.equal(merged.bookFreeze.slips.length,1);assert.deepEqual(freeze.wishesOf(merged.wishlist).map(w=>w.title),['Desk','Stoner']);}
  const known=sync.libraryFingerprint(library(phone));
  for(const merged of both(phone,freeze.undoSlips(phone,[slip[0].id],'2027-01-10'),known))assert.equal(merged.bookFreeze.slips.length,0,'A slip taken back on one device goes on the other');
  for(const merged of both(phone,freeze.removeWish(phone,wish.id),known))assert.equal(merged.wishlist.length,0);
  for(const merged of both(phone,desk,null)){assert.equal(merged.bookFreeze.slips.length,1);assert.equal(merged.wishlist.length,2,'The first sync deletes nothing');}
  // The dates: the side that changed them is right, and the later change when both did.
  const early=freeze.setFreezeDates(start,{end:'2027-02-01'},at('2027-01-08')),late=freeze.setFreezeDates(start,{on:false},at('2027-01-09'));
  for(const merged of both(early,start))assert.equal(merged.bookFreeze.end,'2027-02-01');
  for(const merged of both(early,late))assert.deepEqual([merged.bookFreeze.end,merged.bookFreeze.on],['2027-03-31',false]);
  // Dates restored from an older backup are a change too, although their own mark is older.
  for(const merged of both(early,late,sync.libraryFingerprint(library(late))))assert.equal(merged.bookFreeze.end,'2027-02-01');
  // An app version that does not know the freeze writes the file without it. That deletes nothing and is put right.
  const without=sync.mergeLibraries({base:known,local:library(phone),remote:library()});
  assert.equal(without.bookFreeze.slips.length,1);assert.equal(without.wishlist.length,1);
  assert.ok(!sync.sameFingerprint(sync.libraryFingerprint(without),sync.libraryFingerprint(library())));
  const untouched=freeze.withFreeze({});
  assert.ok(sync.sameFingerprint(sync.libraryFingerprint(library(untouched)),sync.libraryFingerprint(library())),'Without slips, wishes or changed dates there is nothing to send');
  assert.ok(sync.isEmptyFingerprint(sync.libraryFingerprint(library(untouched))));assert.ok(!sync.isEmptyFingerprint(base));
  const passed=sync.syncableLibrary(library(phone));assert.equal(passed.bookFreeze.slips.length,1);assert.equal(passed.wishlist.length,1);

  console.log('book-freeze-regression: OK');
})().catch(err=>{console.error(err);process.exit(1);});
