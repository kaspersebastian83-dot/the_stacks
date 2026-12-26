#!/usr/bin/env node
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');

(async()=>{
  const sync=await import('../src/core/library-sync.mjs');
  const dropbox=await import('../src/core/dropbox-client.mjs');
  const clone=value=>JSON.parse(JSON.stringify(value));

  // A small library in the shape the app keeps: works, editions and copies that point at each other.
  const entry=(n,extra={})=>({
    work:{id:'w'+n,title:'Book '+n,author:'Author '+n,tags:[],notes:'',updatedAt:'2026-01-01T00:00:00.000Z',createdAt:'2026-01-01T00:00:00.000Z',copyIds:['c'+n]},
    edition:{id:'e'+n,workId:'w'+n,title:'Book '+n,authors:'Author '+n,isbn:'',pages:200,updatedAt:'2026-01-01T00:00:00.000Z',copyIds:['c'+n]},
    copy:{id:'c'+n,editionId:'e'+n,workId:'w'+n,status:'unread',rating:0,startedAt:'',finishedAt:'',updatedAt:'2026-01-01T00:00:00.000Z',...extra}
  });
  const library=(numbers,more={})=>{
    const entries=numbers.map(n=>entry(n));
    return {catalog:{works:entries.map(e=>e.work),editions:entries.map(e=>e.edition),copies:entries.map(e=>e.copy)},collections:[],savedViews:[],readingGoals:{},...more};
  };
  const copyOf=(lib,id)=>lib.catalog.copies.find(copy=>copy.id===id);
  const ids=lib=>lib.catalog.copies.map(copy=>copy.id).sort();
  const change=(lib,id,patch,at)=>{Object.assign(copyOf(lib,id),patch,{updatedAt:at});return lib;};
  const remove=(lib,n)=>{lib.catalog.copies=lib.catalog.copies.filter(c=>c.id!=='c'+n);lib.catalog.editions=lib.catalog.editions.filter(e=>e.id!=='e'+n);lib.catalog.works=lib.catalog.works.filter(w=>w.id!=='w'+n);return lib;};
  const add=(lib,n,extra)=>{const e=entry(n,extra);lib.catalog.works.push(e.work);lib.catalog.editions.push(e.edition);lib.catalog.copies.push(e.copy);return lib;};

  // Fingerprints ignore bookkeeping and key order, and notice real changes.
  const first=entry(1).copy;
  assert.equal(sync.recordFingerprint(first),sync.recordFingerprint({...first,updatedAt:'2027-05-05T00:00:00.000Z'}));
  assert.equal(sync.recordFingerprint({a:1,b:[1,{c:2,d:3}]}),sync.recordFingerprint({b:[1,{d:3,c:2}],a:1}));
  assert.notEqual(sync.recordFingerprint(first),sync.recordFingerprint({...first,status:'reading'}));
  assert.ok(sync.sameFingerprint(sync.libraryFingerprint(library([1,2])),sync.libraryFingerprint(clone(library([2,1])))));
  assert.ok(!sync.sameFingerprint(sync.libraryFingerprint(library([1,2])),sync.libraryFingerprint(library([1]))));
  assert.ok(sync.isEmptyFingerprint(sync.libraryFingerprint(library([]))));

  // First meeting of two devices: nothing is known about the past, so nothing is deleted.
  let merged=sync.mergeLibraries({base:null,local:library([1,2]),remote:library([2,3])});
  assert.deepEqual(ids(merged),['c1','c2','c3']);
  assert.deepEqual(merged.report.addedHere,['c3']);
  assert.deepEqual(merged.catalog.editions.map(e=>e.id).sort(),['e1','e2','e3']);
  assert.deepEqual(merged.catalog.works.map(w=>w.id).sort(),['w1','w2','w3']);

  // The everyday case: the phone finishes a book, the catalogue fixes another one.
  const base=sync.libraryFingerprint(library([1,2,3]));
  let phone=change(library([1,2,3]),'c1',{status:'read',finishedAt:'2026-12-24',rating:4},'2026-12-24T10:00:00.000Z');
  let desk=library([1,2,3]);desk.catalog.editions[1].title='Book 2, corrected';
  merged=sync.mergeLibraries({base,local:phone,remote:desk});
  assert.equal(copyOf(merged,'c1').status,'read');
  assert.equal(merged.catalog.editions.find(e=>e.id==='e2').title,'Book 2, corrected');
  assert.deepEqual(merged.report.conflicts,[]);
  // Seen from the other device the result is the same library.
  const mirrored=sync.mergeLibraries({base,local:desk,remote:phone});
  assert.ok(sync.sameFingerprint(sync.libraryFingerprint(merged),sync.libraryFingerprint(mirrored)));

  // The "Als Nächstes" list: the phone puts one book on it and takes another one off; the catalogue has both changes afterwards.
  const listBase=sync.libraryFingerprint(change(library([1,2,3]),'c2',{status:'want',queuedAt:'2026-12-20T10:00:00.000Z'},'2026-12-20T10:00:00.000Z'));
  const listPhone=change(library([1,2,3]),'c1',{status:'want',queuedAt:'2026-12-24T18:00:00.000Z'},'2026-12-24T18:00:00.000Z');
  const listDesk=change(library([1,2,3]),'c2',{status:'want',queuedAt:'2026-12-20T10:00:00.000Z'},'2026-12-20T10:00:00.000Z');
  const listMerged=sync.mergeLibraries({base:listBase,local:listDesk,remote:listPhone});
  assert.equal(copyOf(listMerged,'c1').queuedAt,'2026-12-24T18:00:00.000Z','A book put on the list on the phone arrives with its place');
  assert.equal(copyOf(listMerged,'c2').status,'unread','A book taken off the list on the phone leaves it here too');
  assert.ok(!('queuedAt' in copyOf(listMerged,'c2')),'Its place is gone as well');
  assert.deepEqual(listMerged.report.conflicts,[]);
  assert.deepEqual(mirrored.report.updatedHere,['c1']);

  // Both changed the same book: the later change wins, whichever device is asking.
  phone=change(library([1,2,3]),'c1',{status:'read'},'2026-12-24T10:00:00.000Z');
  desk=change(library([1,2,3]),'c1',{status:'dnf'},'2026-12-24T11:00:00.000Z');
  assert.equal(copyOf(sync.mergeLibraries({base,local:phone,remote:desk}),'c1').status,'dnf');
  assert.equal(copyOf(sync.mergeLibraries({base,local:desk,remote:phone}),'c1').status,'dnf');
  assert.deepEqual(sync.mergeLibraries({base,local:phone,remote:desk}).report.conflicts,['c1']);

  // Minutes read with the timer arrive on the other device, and they survive a change made to the same book elsewhere.
  phone=change(library([1,2,3]),'c1',{readMinutes:25},'2026-12-25T10:00:00.000Z');
  assert.equal(copyOf(sync.mergeLibraries({base,local:library([1,2,3]),remote:phone}),'c1').readMinutes,25);
  desk=change(library([1,2,3]),'c1',{rating:4},'2026-12-25T11:00:00.000Z');
  for(const [local,remote] of [[phone,desk],[desk,phone]]){
    const both=copyOf(sync.mergeLibraries({base,local,remote}),'c1');
    assert.equal(both.rating,4);assert.equal(both.readMinutes,25,'The later change of the book does not wipe out the minutes');
  }
  assert.ok(!('readMinutes' in copyOf(sync.mergeLibraries({base,local:library([1,2,3]),remote:desk}),'c1')),'A book without minutes gets no field from a merge');

  // A correction by hand may make the time shorter. The later correction counts, whichever side changed the book last.
  const read=library([1,2,3]);read.catalog.copies[0].readMinutes=300;const readBase=sync.libraryFingerprint(read);
  const from300=(patch,time)=>change(JSON.parse(JSON.stringify(read)),'c1',patch,time);
  const fixed=from300({readMinutes:60,readMinutesSetAt:'2026-12-25T10:00:00.000Z'},'2026-12-25T10:00:00.000Z'),rated=from300({rating:4},'2026-12-25T11:00:00.000Z');
  const later=from300({readMinutes:90,readMinutesSetAt:'2026-12-25T10:30:00.000Z'},'2026-12-25T10:30:00.000Z');
  const cleared=from300({readMinutes:undefined,readMinutesSetAt:'2026-12-25T10:40:00.000Z'},'2026-12-25T10:40:00.000Z');
  const minutesOf=(local,remote)=>copyOf(sync.mergeLibraries({base:readBase,local,remote}),'c1');
  for(const [a,b,minutes] of [[fixed,rated,60],[fixed,later,90],[cleared,rated,undefined],[cleared,later,undefined]])for(const [local,remote] of [[a,b],[b,a]])assert.equal(minutesOf(local,remote).readMinutes,minutes);
  assert.equal(minutesOf(fixed,rated).rating,4);assert.ok(!('readMinutes' in minutesOf(rated,cleared)));

  // The bookmark that was set last counts, whichever side changed the book last, and taking it out is a change like any other.
  const bookmark=(page,time)=>({bookmark:{page,at:time,minutes:25}}),early='2026-12-26T19:00:00.000Z',late='2026-12-26T21:00:00.000Z';
  const page212=change(library([1,2,3]),'c1',bookmark('212',early),early),page240=change(library([1,2,3]),'c1',bookmark('240',late),late),taken=change(library([1,2,3]),'c1',bookmark('',late),late);
  const starred=change(library([1,2,3]),'c1',{rating:4},'2026-12-26T22:00:00.000Z');
  for(const [a,b,page] of [[page212,page240,'240'],[page212,starred,'212'],[page212,taken,'']])for(const [local,remote] of [[a,b],[b,a]])assert.equal(copyOf(sync.mergeLibraries({base,local,remote}),'c1').bookmark.page,page);
  assert.equal(copyOf(sync.mergeLibraries({base:sync.libraryFingerprint(page212),local:page212,remote:starred}),'c1').bookmark.page,'212','An older app version writes the book without the bookmark; it stays');
  assert.equal(copyOf(sync.mergeLibraries({base:sync.libraryFingerprint(page212),local:page212,remote:taken}),'c1').bookmark.page,'');

  // Deleted on one side and untouched on the other: it goes. Its work and edition go with it.
  merged=sync.mergeLibraries({base,local:remove(library([1,2,3]),2),remote:library([1,2,3])});
  assert.deepEqual(ids(merged),['c1','c3']);assert.deepEqual(merged.report.removedThere,['c2']);
  assert.ok(!merged.catalog.editions.some(e=>e.id==='e2'));assert.ok(!merged.catalog.works.some(w=>w.id==='w2'));
  merged=sync.mergeLibraries({base,local:library([1,2,3]),remote:remove(library([1,2,3]),2)});
  assert.deepEqual(ids(merged),['c1','c3']);assert.deepEqual(merged.report.removedHere,['c2']);
  // Deleted on one side but changed on the other: the change is kept.
  merged=sync.mergeLibraries({base,local:remove(library([1,2,3]),2),remote:change(library([1,2,3]),'c2',{status:'reading'},'2026-12-24T09:00:00.000Z')});
  assert.equal(copyOf(merged,'c2').status,'reading');
  merged=sync.mergeLibraries({base,local:change(library([1,2,3]),'c2',{status:'reading'},'2026-12-24T09:00:00.000Z'),remote:remove(library([1,2,3]),2)});
  assert.equal(copyOf(merged,'c2').status,'reading');
  // The caller can refuse a removal in either direction.
  merged=sync.mergeLibraries({base,local:library([]),remote:library([1,2,3]),applyLocalDeletions:false});
  assert.deepEqual(ids(merged),['c1','c2','c3']);
  merged=sync.mergeLibraries({base,local:library([1,2,3]),remote:library([]),applyRemoteDeletions:false});
  assert.deepEqual(ids(merged),['c1','c2','c3']);
  // New books on both sides are both kept.
  merged=sync.mergeLibraries({base,local:add(library([1,2,3]),4),remote:add(library([1,2,3]),5)});
  assert.deepEqual(ids(merged),['c1','c2','c3','c4','c5']);

  // A copy follows its edition when the other side moved that edition to another work.
  desk=library([1,2,3]);desk.catalog.editions[0].workId='w2';desk.catalog.copies[0].workId='w2';desk.catalog.works=desk.catalog.works.filter(w=>w.id!=='w1');
  phone=change(library([1,2,3]),'c1',{status:'reading'},'2026-12-24T10:00:00.000Z');
  merged=sync.mergeLibraries({base,local:phone,remote:desk});
  assert.equal(copyOf(merged,'c1').workId,'w2');assert.equal(copyOf(merged,'c1').status,'reading');
  assert.ok(!merged.catalog.works.some(w=>w.id==='w1'));

  // Sample books stay on the device they were loaded on.
  phone=add(library([1]),9,{demo:true});
  merged=sync.mergeLibraries({base:null,local:phone,remote:library([1,2])});
  assert.deepEqual(ids(merged),['c1','c2','c9']);
  assert.ok(merged.catalog.editions.some(e=>e.id==='e9'));
  assert.ok(!('c9' in sync.libraryFingerprint(merged).copies));
  assert.deepEqual(sync.syncableLibrary(merged).catalog.copies.map(c=>c.id).sort(),['c1','c2']);
  merged=sync.mergeLibraries({base:null,local:library([1]),remote:add(library([1]),9,{demo:true})});
  assert.deepEqual(ids(merged),['c1']);

  // Shelves, saved views and reading goals.
  const baseMore=sync.libraryFingerprint(library([1],{collections:['A','B'],savedViews:[{id:'v1',name:'One',filters:{}}],readingGoals:{2026:20,2027:24}}));
  merged=sync.mergeLibraries({base:baseMore,
    local:library([1],{collections:['A','B','C'],savedViews:[{id:'v1',name:'One',filters:{}},{id:'v2',name:'Two',filters:{}}],readingGoals:{2026:20,2027:30}}),
    remote:library([1],{collections:['A','D'],savedViews:[],readingGoals:{2027:24,2028:12}})});
  assert.deepEqual(merged.collections,['A','C','D']);
  assert.deepEqual(merged.savedViews.map(v=>v.id),['v2']);
  assert.deepEqual(merged.readingGoals,{2027:30,2028:12});
  merged=sync.mergeLibraries({base:baseMore,local:library([1],{readingGoals:{2026:20,2027:30}}),remote:library([1],{readingGoals:{2026:20,2027:26}})});
  assert.equal(merged.readingGoals[2027],30);

  assert.ok(!sync.isLargeRemoval(0,100));assert.ok(!sync.isLargeRemoval(3,100));assert.ok(!sync.isLargeRemoval(12,100));
  assert.ok(sync.isLargeRemoval(20,100));assert.ok(sync.isLargeRemoval(3,3));assert.ok(!sync.isLargeRemoval(1,3));

  // ---- A whole sync against a pretend shared file ----
  function sharedFile(){
    const file={text:null,rev:0,uploads:0,downloads:0,beforeUpload:null};
    const conflict=()=>Object.assign(new Error('conflict'),{kind:'conflict'});
    file.store={
      metadata:async()=>file.text===null?null:{rev:'r'+file.rev},
      download:async()=>{file.downloads++;return {text:file.text,rev:'r'+file.rev};},
      upload:async(text,rev)=>{
        if(file.beforeUpload){const hook=file.beforeUpload;file.beforeUpload=null;hook();}
        if(rev?rev!=='r'+file.rev:file.text!==null)throw conflict();
        file.text=text;file.rev++;file.uploads++;return {rev:'r'+file.rev};
      }
    };
    return file;
  }
  function device(file,start){
    const dev={library:start,base:null,saved:true,applied:0,asked:[],answer:true};
    dev.sync=()=>sync.runLibrarySync({store:file.store,readLocal:()=>dev.library,localIsSaved:async()=>dev.saved,
      applyMerged:lib=>{dev.library=clone(lib);dev.applied++;},parse:text=>JSON.parse(text),serialize:lib=>JSON.stringify(lib),
      loadBase:async()=>dev.base,saveBase:async next=>{dev.base=next;},confirmRemoval:async question=>{dev.asked.push(question);return dev.answer;}});
    return dev;
  }
  const many=n=>Array.from({length:n},(_,i)=>i+1);

  let file=sharedFile();
  let desktop=device(file,library([1,2,3]));let mobile=device(file,library([]));
  assert.equal((await desktop.sync()).status,'uploaded');
  assert.equal((await mobile.sync()).status,'downloaded');
  assert.deepEqual(ids(mobile.library),['c1','c2','c3']);
  assert.equal((await mobile.sync()).status,'current');assert.equal((await desktop.sync()).status,'current');
  assert.equal(file.uploads,1);

  change(mobile.library,'c1',{status:'read',finishedAt:'2026-12-24'},'2026-12-24T10:00:00.000Z');
  assert.equal((await mobile.sync()).status,'uploaded');
  assert.equal(file.downloads,1,'an unchanged file is not downloaded again before uploading');
  assert.equal((await desktop.sync()).status,'downloaded');
  assert.equal(copyOf(desktop.library,'c1').status,'read');
  assert.equal(file.uploads,2);

  // Both changed different books while apart.
  change(mobile.library,'c2',{status:'reading',startedAt:'2026-12-25'},'2026-12-25T08:00:00.000Z');
  add(desktop.library,4);
  await mobile.sync();
  assert.equal((await desktop.sync()).status,'merged');
  assert.equal((await mobile.sync()).status,'downloaded');
  assert.ok(sync.sameFingerprint(sync.libraryFingerprint(mobile.library),sync.libraryFingerprint(desktop.library)));
  assert.equal(copyOf(desktop.library,'c2').status,'reading');assert.ok(copyOf(mobile.library,'c4'));
  assert.equal((await desktop.sync()).status,'current');assert.equal((await mobile.sync()).status,'current');

  // A deletion travels, and the other device does not bring the book back.
  remove(desktop.library,3);
  await desktop.sync();await mobile.sync();
  assert.deepEqual(ids(mobile.library),['c1','c2','c4']);
  assert.equal((await desktop.sync()).status,'current');
  assert.deepEqual(ids(JSON.parse(file.text)),['c1','c2','c4']);

  // Someone else writes while this device is uploading: it starts over and loses nothing.
  change(mobile.library,'c4',{status:'want'},'2026-12-26T08:00:00.000Z');
  file.beforeUpload=()=>{const other=JSON.parse(file.text);change(other,'c1',{rating:5},'2026-12-26T09:00:00.000Z');file.text=JSON.stringify(other);file.rev++;};
  assert.equal((await mobile.sync()).status,'merged');
  assert.equal(copyOf(mobile.library,'c1').rating,5);assert.equal(copyOf(JSON.parse(file.text),'c4').status,'want');

  // A library that is not on disk yet is never taken as the state of this device.
  mobile.saved=false;
  await assert.rejects(mobile.sync(),err=>err.kind==='unsaved');
  mobile.saved=true;

  // A wiped device does not empty the shared file without asking.
  file=sharedFile();desktop=device(file,library(many(30)));mobile=device(file,library([]));
  await desktop.sync();await mobile.sync();
  mobile.library=library([]);mobile.answer=false;
  await mobile.sync();
  assert.deepEqual(mobile.asked,[{side:'there',count:30,total:30}]);
  assert.equal(mobile.library.catalog.copies.length,30,'the books come back to the device');
  assert.equal(JSON.parse(file.text).catalog.copies.length,30);
  // Saying yes clears them out everywhere.
  mobile.library=library([]);mobile.answer=true;mobile.asked=[];
  await mobile.sync();
  assert.equal(JSON.parse(file.text).catalog.copies.length,0);
  // A shared file that suddenly lost most books does not empty a device without asking.
  file=sharedFile();desktop=device(file,library(many(30)));mobile=device(file,library([]));
  await desktop.sync();await mobile.sync();
  file.text=JSON.stringify(library([1]));file.rev++;
  mobile.answer=false;
  await mobile.sync();
  assert.deepEqual(mobile.asked,[{side:'here',count:29,total:30}]);
  assert.equal(mobile.library.catalog.copies.length,30);assert.equal(JSON.parse(file.text).catalog.copies.length,30);
  // A device that lost its memory of the last sync adds and never deletes.
  file=sharedFile();desktop=device(file,library([1,2,3]));mobile=device(file,library([]));
  await desktop.sync();await mobile.sync();
  remove(desktop.library,3);await desktop.sync();
  mobile.base=null;await mobile.sync();
  assert.deepEqual(ids(mobile.library),['c1','c2','c3']);
  // An unreadable shared file stops the sync before anything is changed or overwritten.
  file.text='{not json';file.rev++;const before=file.text;
  await assert.rejects(mobile.sync());
  assert.equal(file.text,before);assert.deepEqual(ids(mobile.library),['c1','c2','c3']);

  // ---- The Dropbox calls ----
  const signIn=await dropbox.createSignIn({appKey:'key123',redirectUri:'https://example.test/app/'});
  const params=new URL(signIn.url).searchParams;
  assert.ok(signIn.url.startsWith('https://www.dropbox.com/oauth2/authorize?'));
  assert.equal(params.get('client_id'),'key123');assert.equal(params.get('response_type'),'code');
  assert.equal(params.get('token_access_type'),'offline');assert.equal(params.get('code_challenge_method'),'S256');
  assert.equal(params.get('redirect_uri'),'https://example.test/app/');assert.equal(params.get('state'),signIn.state);
  assert.match(signIn.verifier,/^[A-Za-z0-9_-]{43,128}$/);
  assert.equal(params.get('code_challenge'),require('node:crypto').createHash('sha256').update(signIn.verifier).digest('base64url'));
  // The published example from the PKCE standard (RFC 7636, appendix B).
  assert.equal(await dropbox.pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');

  const calls=[];let tokens=null;let clock=1000000;let accessCount=0;const remoteFile={text:null,rev:0};const valid=new Set();
  const answer=(status,body,headers={})=>new Response(typeof body==='string'?body:JSON.stringify(body),{status,headers});
  const fakeFetch=async(url,options={})=>{
    calls.push({url,options});
    if(url===dropbox.DROPBOX_TOKEN_URL){
      const form=new URLSearchParams(options.body);
      assert.equal(form.get('client_id'),'key123');assert.equal(form.get('client_secret'),null,'the app secret is never sent');
      if(form.get('grant_type')==='authorization_code'){
        if(form.get('code')!=='good-code'||form.get('code_verifier')!=='verifier-1')return answer(400,{error:'invalid_grant',error_description:'code is not valid'});
        const access='access-'+(++accessCount);valid.add(access);return answer(200,{access_token:access,expires_in:14400,refresh_token:'refresh-1',account_id:'dbid:1'});
      }
      if(form.get('refresh_token')!=='refresh-1')return answer(400,{error:'invalid_grant'});
      const access='access-'+(++accessCount);valid.add(access);return answer(200,{access_token:access,expires_in:14400});
    }
    const token=String(options.headers.Authorization||'').replace('Bearer ','');
    if(!valid.has(token))return answer(401,{error_summary:'expired_access_token/',error:{'.tag':'expired_access_token'}});
    if(url===dropbox.DROPBOX_METADATA_URL){
      assert.deepEqual(JSON.parse(options.body),{path:'/library.json'});
      return remoteFile.text===null?answer(409,{error_summary:'path/not_found/..',error:{'.tag':'path'}}):answer(200,{'.tag':'file',rev:'rev'+remoteFile.rev,size:remoteFile.text.length});
    }
    if(url===dropbox.DROPBOX_DOWNLOAD_URL){
      assert.deepEqual(JSON.parse(options.headers['Dropbox-API-Arg']),{path:'/library.json'});
      return answer(200,remoteFile.text,{'dropbox-api-result':JSON.stringify({rev:'rev'+remoteFile.rev})});
    }
    if(url===dropbox.DROPBOX_UPLOAD_URL){
      const arg=JSON.parse(options.headers['Dropbox-API-Arg']);
      assert.equal(options.headers['Content-Type'],'application/octet-stream');
      assert.equal(arg.autorename,false);assert.equal(arg.strict_conflict,true);
      const allowed=arg.mode==='add'?remoteFile.text===null:arg.mode['.tag']==='update'&&arg.mode.update==='rev'+remoteFile.rev;
      if(!allowed)return answer(409,{error_summary:'path/conflict/file/..',error:{'.tag':'path'}});
      remoteFile.text=options.body;remoteFile.rev++;return answer(200,{rev:'rev'+remoteFile.rev,size:options.body.length});
    }
    return answer(404,'unknown');
  };
  const client=dropbox.createDropboxClient({appKey:'key123',fetchImpl:fakeFetch,loadTokens:()=>tokens,saveTokens:next=>{tokens=next;},now:()=>clock});
  await assert.rejects(client.metadata('/library.json'),err=>err instanceof dropbox.DropboxError&&err.kind==='auth');
  await assert.rejects(client.finishSignIn({code:'bad',verifier:'verifier-1',redirectUri:'https://example.test/app/'}),err=>err.kind==='auth');
  await client.finishSignIn({code:'good-code',verifier:'verifier-1',redirectUri:'https://example.test/app/'});
  assert.equal(tokens.refreshToken,'refresh-1');assert.equal(tokens.accountId,'dbid:1');
  assert.equal(await client.metadata('/library.json'),null);
  assert.equal((await client.upload('/library.json','{"a":"ü"}','')).rev,'rev1');
  await assert.rejects(client.upload('/library.json','x',''),err=>err.kind==='conflict');
  await assert.rejects(client.upload('/library.json','x','rev0'),err=>err.kind==='conflict');
  assert.deepEqual(await client.download('/library.json'),{text:'{"a":"ü"}',rev:'rev1'});
  assert.equal((await client.upload('/library.json','second','rev1')).rev,'rev2');
  assert.equal((await client.metadata('/library.json')).rev,'rev2');
  // A token that ran out is renewed without the person noticing: by the clock ...
  const usedBefore=accessCount;clock+=5*3600*1000;
  assert.equal((await client.metadata('/library.json')).rev,'rev2');assert.equal(accessCount,usedBefore+1);
  // ... or when Dropbox says so first.
  valid.clear();
  assert.equal((await client.metadata('/library.json')).rev,'rev2');assert.equal(accessCount,usedBefore+2);
  assert.equal(tokens.refreshToken,'refresh-1','renewing keeps the lasting sign-in');
  // A withdrawn sign-in is reported as such, not as a broken file.
  tokens={...tokens,refreshToken:'withdrawn',accessToken:'',expiresAt:0};
  await assert.rejects(client.metadata('/library.json'),err=>err.kind==='auth');
  // No connection is its own case, so the app can simply try again later.
  const offline=dropbox.createDropboxClient({appKey:'key123',fetchImpl:async()=>{throw new TypeError('Failed to fetch');},loadTokens:()=>({refreshToken:'refresh-1',accessToken:'a',expiresAt:clock+3600000}),saveTokens:()=>{},now:()=>clock});
  await assert.rejects(offline.metadata('/library.json'),err=>err.kind==='offline');
  // Non-ASCII text in the request header would be rejected by browsers and by Dropbox.
  await dropbox.createDropboxClient({appKey:'key123',fetchImpl:async(url,options)=>{assert.match(options.headers['Dropbox-API-Arg'],/^[\x20-\x7e]+$/);assert.equal(JSON.parse(options.headers['Dropbox-API-Arg']).path,'/Bücher.json');return answer(200,'x');},loadTokens:()=>({refreshToken:'r',accessToken:'a',expiresAt:clock+3600000}),saveTokens:()=>{},now:()=>clock}).download('/Bücher.json');

  // A sign-in that lacks a permission is told apart from one that ran out: renewing it would not help.
  let scopeCalls=0;
  const limited=dropbox.createDropboxClient({appKey:'key123',fetchImpl:async url=>{scopeCalls++;assert.notEqual(url,dropbox.DROPBOX_TOKEN_URL);return answer(401,{error_summary:'missing_scope/..',error:{'.tag':'missing_scope',required_scope:'files.metadata.read'}});},loadTokens:()=>({refreshToken:'r',accessToken:'a',expiresAt:clock+3600000}),saveTokens:()=>{},now:()=>clock});
  await assert.rejects(limited.metadata('/library.json'),err=>err.kind==='scope');assert.equal(scopeCalls,1);
  // The sign-in page is asked for whatever the Dropbox app is set up with, so a renamed permission cannot break it.
  assert.equal(params.get('scope'),null);

  const app=fs.readFileSync(path.join(root,'src/App.jsx'),'utf8');
  const hook=fs.readFileSync(path.join(root,'src/sync/useDropboxSync.js'),'utf8');
  assert.match(app,/useDropboxSync\(\{appKey:DROPBOX_APP_KEY,ready:loaded&&!loadProblem/,'sync starts only once the library is loaded');
  assert.match(app,/const DROPBOX_APP_KEY=String\(import\.meta\.env\?\.VITE_DROPBOX_APP_KEY\|\|'[a-z0-9]{15}'\)\.trim\(\);/,'the app key is in place');
  assert.ok(!/app.?secret\s*[:=]/i.test(app+hook),'no app secret in the code');
  assert.match(app,/sync\?\.available&&<button onClick=\{\(\)=>toggle\('sync'\)\}/,'no sync controls without an app key');
  assert.match(app,/if\(report\?\.removedHere\?\.length\)makeSnapshot\('before-dropbox-sync',true\)/,'a snapshot is kept before a sync removes books here');
  assert.match(hook,/window\.history\.replaceState\(null,'',window\.location\.pathname\+window\.location\.hash\)/,'the one-time code leaves the address bar');
  assert.match(hook,/returned!==pending\.state/,'a sign-in answer that was not asked for is ignored');
  const source=fs.readFileSync(path.join(root,'src/core/dropbox-client.mjs'),'utf8');
  assert.ok(!/client_secret/.test(source),'the sign-in works without the app secret');
  console.log('library-sync-regression: OK');
})().catch(err=>{console.error(err);process.exit(1);});
