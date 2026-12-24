#!/usr/bin/env node
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const app=fs.readFileSync(path.join(root,'src/App.jsx'),'utf8');

function memoryStorage(limit=Infinity){
  const values=new Map();
  return {values,getItem:key=>values.has(key)?values.get(key):null,setItem(key,value){if(String(value).length>limit)throw new Error('quota');values.set(key,String(value));}};
}
// Minimal IndexedDB stand-in: writes only become visible when the transaction completes.
function memoryDatabase(){
  const values=new Map();
  return {values,transaction(){
    const pending=new Map();let aborted=false;
    const tx={error:null,abort(){aborted=true;},objectStore:()=>({
      get(key){const request={};setImmediate(()=>{request.result=values.get(key);request.onsuccess();if(aborted)tx.onabort();else{pending.forEach((value,name)=>values.set(name,value));tx.oncomplete();}});return request;},
      put(value,key){if(value==='uncloneable')throw new Error('DataCloneError');pending.set(key,value);}
    })};
    return tx;
  }};
}

(async()=>{
  const core=await import('../src/core/catalog-storage.mjs');
  const {CATALOG_REVISION_KEY,CatalogConflictError,chooseStoredCatalog,newestSnapshot,readStoredJSON,saveDatabaseParts,saveLocalParts}=core;

  const storage=memoryStorage();
  const tabOne=saveLocalParts(storage,[['books',['first']]],'');
  assert.equal(tabOne.ok,true);
  assert.throws(()=>saveLocalParts(storage,[['books',['stale']]],''),CatalogConflictError,'An outdated tab cannot save');
  assert.equal(storage.getItem('books'),'["first"]','The newer library survives a rejected save');
  const tabTwo=saveLocalParts(storage,[['books',['first','second']]],tabOne.revision);
  assert.notEqual(tabTwo.revision,tabOne.revision);
  const full=memoryStorage(40);
  assert.equal(saveLocalParts(full,[['books','x'.repeat(100)]],'').ok,false,'A full browser storage is reported');

  let chain=Promise.resolve();const used=[];
  const locks={request(name,work){used.push(name);const run=chain.then(work);chain=run.catch(()=>{});return run;}};
  const shared=memoryStorage();
  const race=await Promise.allSettled(['one','two'].map(tab=>core.withCatalogLock(()=>saveLocalParts(shared,[['books',[tab]]],''),locks)));
  assert.deepEqual(race.map(result=>result.status),['fulfilled','rejected'],'Only one of two simultaneous saves wins; the other is told');
  assert.equal(used.length,2);
  assert.match(app,/withCatalogLock\(async\(\)=>\{[\s\S]{0,400}saveLocalParts\(/,'The app checks and writes under the cross-tab lock');

  let local={mode:'localStorage',revision:'old'};
  setTimeout(()=>{local={mode:'localStorage',revision:'new'};},30);
  assert.equal(await core.waitForActiveStore({mode:'localStorage',revision:'new'},()=>local,{stepMs:5}),true,'Waits for delayed localStorage updates from another tab');
  assert.equal(await core.waitForActiveStore({mode:'indexeddb'},()=>local,{timeoutMs:20,stepMs:5}),false,'A store that never catches up does not block loading');

  const before=[{id:'a',title:'A'},{id:'b',title:'B'},{id:'c',title:'C'}],after=[{id:'a',title:'A'},{id:'b',title:'B2'}];
  assert.deepEqual(core.changedBookIds(before,after,['a','b','c','new']),['b','c'],'Changed and removed books make an open draft outdated; an unsaved new entry does not');

  const db=memoryDatabase();
  const revision=await saveDatabaseParts(db,'kv',[['books',['first']]],'');
  await assert.rejects(saveDatabaseParts(db,'kv',[['books',['stale']]],''),CatalogConflictError);
  await assert.rejects(saveDatabaseParts(db,'kv',[['catalog','new'],['books','uncloneable']],revision),/DataCloneError/);
  assert.deepEqual(db.values.get('books'),['first']);
  assert.equal(db.values.has('catalog'),false,'A failed database save leaves nothing half written');
  await saveDatabaseParts(db,'kv',[['books',['first','second']]],revision);
  assert.deepEqual(db.values.get('books'),['first','second']);

  storage.setItem('damaged','{"a":');
  assert.equal(readStoredJSON(storage,'damaged').state,'damaged');
  assert.equal(readStoredJSON(storage,'absent').state,'missing');
  const isNative=value=>Array.isArray(value?.copies);
  const missing={state:'missing',value:null},damaged={state:'damaged',value:null},ok=value=>({state:'ok',value});
  assert.deepEqual(chooseStoredCatalog(missing,missing,isNative).books,[],'A new user starts empty');
  assert.equal(chooseStoredCatalog(ok({copies:[1]}),damaged,isNative).recovered,false);
  assert.equal(chooseStoredCatalog(damaged,ok([1]),isNative).recovered,true);
  for(const pair of [[damaged,damaged],[damaged,missing],[missing,damaged],[damaged,ok([])],[ok({copies:[]}),damaged]])
    assert.throws(()=>chooseStoredCatalog(...pair,isNative),error=>error.reason==='damaged');

  assert.equal(newestSnapshot({snapshotAt:'2026-01-01'},{snapshotAt:'2026-02-01'}).snapshotAt,'2026-02-01');
  assert.equal(newestSnapshot(null,null),null);

  // Snapshots use the database when localStorage is full.
  const from=app.indexOf('async function storeVerifiedSafetySnapshot'),to=app.indexOf('async function readSafetySnapshot',from);
  const context=vm.createContext({JSON,Error,SNAPSHOT_KEY:'snapshot',idbSetKV:null,idbGetKV:null,safeLocalSet:null});
  vm.runInContext(app.slice(from,to)+';globalThis.store=storeVerifiedSafetySnapshot;',context);
  let inDatabase=null;
  await context.store({snapshotAt:'now'},'localStorage',{setLocal:()=>false,getLocal:()=>null,setIDB:async(key,value)=>{inDatabase=value;},getIDB:async()=>inDatabase});
  assert.equal(inDatabase.snapshotAt,'now');
  await assert.rejects(context.store({snapshotAt:'now'},'localStorage',{setLocal:()=>false,setIDB:async()=>{throw new Error('blocked')}}),/snapshot could not be saved/i);

  // The startup error page may only replace the page before the app has started.
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const listeners={},rootElement={innerHTML:'app'};
  const page={addEventListener:(name,handler)=>{listeners[name]=handler;}};
  vm.runInNewContext(script,{window:page,document:{getElementById:()=>rootElement}});
  page.__stacksStarted=true;
  listeners.unhandledrejection({reason:new Error('late')});listeners.error({message:'late'});
  assert.equal(rootElement.innerHTML,'app','A late error leaves the running app in place');
  page.__stacksStarted=false;
  listeners.error({message:'early'});
  assert.match(rootElement.innerHTML,/could not start/);
  assert.match(app,/window\.__stacksStarted=true/);

  console.log('DATA_SAFETY_REGRESSION_PASS');
  console.log('Tab conflicts, atomic saves, damaged storage, snapshot fallback, and late errors: PASS');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
