// Bringing two copies of the library together: the one on this device and the one in the
// shared file. Nothing here touches the network or the browser, so it can be tested directly.
//
// Every record is compared with a fingerprint taken at the last successful sync ("base").
// That tells apart "changed here", "changed there" and "deleted", which two versions alone cannot.

import {laterBookmark} from './bookmark.mjs';
import {mergeQuotes} from './quotes.mjs';
import {mergeReadDays} from './reading-days.mjs';
import {mergeReadings} from './readings.mjs';
import {keepEntered} from './fill-gaps.mjs';
import {freezeOf,slipsOf,wishesOf} from './book-freeze.mjs';

const VOLATILE={
  copies:['updatedAt'],
  editions:['updatedAt','createdAt','bookIds','copyIds','signature'],
  works:['updatedAt','createdAt','bookIds','editionIds','copyIds'],
  savedViews:[]
};
const KINDS=['works','editions','copies'];

function stableValue(value){
  if(Array.isArray(value))return value.map(stableValue);
  if(value&&typeof value==='object'){const out={};Object.keys(value).sort().forEach(key=>{const v=value[key];if(v!==undefined)out[key]=stableValue(v);});return out;}
  return value;
}
// cyrb53: small, fast, and wide enough that two versions of one record do not collide in practice.
function hashText(text){
  let h1=0xdeadbeef,h2=0x41c6ce57;
  for(let i=0;i<text.length;i++){const ch=text.charCodeAt(i);h1=Math.imul(h1^ch,2654435761);h2=Math.imul(h2^ch,1597334677);}
  h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);
  h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
  return (4294967296*(2097151&h2)+(h1>>>0)).toString(36);
}
export function recordFingerprint(record,kind='copies'){
  const skip=new Set(VOLATILE[kind]||[]);const clean={};
  Object.keys(record||{}).forEach(key=>{if(!skip.has(key))clean[key]=record[key];});
  return hashText(JSON.stringify(stableValue(clean)));
}

function list(value){return Array.isArray(value)?value.filter(item=>item&&typeof item==='object'):[];}
function names(value){return [...new Set((Array.isArray(value)?value:[]).map(name=>String(name||'').trim()).filter(Boolean))];}
function goalsOf(value){
  const out={};
  Object.entries(value&&typeof value==='object'?value:{}).forEach(([year,goal])=>{const n=Math.round(Number(goal));if(/^\d{4}$/.test(year)&&Number.isFinite(n)&&n>0)out[year]=n;});
  return out;
}
// The dates and the switch of the book freeze, once somebody has changed them; until then every device has the same ones.
function freezePrint(value){const {start,end,on,setAt}=freezeOf({bookFreeze:value});return setAt?hashText(JSON.stringify([start,end,on])):'';}
function isDemo(copy){return Boolean(copy&&copy.demo);}

// Sample books are a per-device toy and never travel.
function syncableCatalog(catalog){
  const copies=list(catalog?.copies).filter(copy=>!isDemo(copy));
  const editionIds=new Set(copies.map(copy=>copy.editionId));
  const editions=list(catalog?.editions).filter(edition=>editionIds.has(edition.id));
  const workIds=new Set([...copies.map(copy=>copy.workId),...editions.map(edition=>edition.workId)]);
  const works=list(catalog?.works).filter(work=>workIds.has(work.id));
  return {works,editions,copies};
}

// What a library looked like, reduced to one short value per record.
export function libraryFingerprint(library){
  const catalog=syncableCatalog(library?.catalog);const out={v:1,works:{},editions:{},copies:{},savedViews:{},slips:{},wishes:{}};
  KINDS.forEach(kind=>catalog[kind].forEach(record=>{if(record.id)out[kind][record.id]=recordFingerprint(record,kind);}));
  list(library?.savedViews).forEach(view=>{if(view.id)out.savedViews[view.id]=recordFingerprint(view,'savedViews');});
  out.collections=names(library?.collections).sort();
  out.goals=goalsOf(library?.readingGoals);
  slipsOf(library?.bookFreeze?.slips).forEach(slip=>{out.slips[slip.id]=recordFingerprint(slip,'slips');});
  wishesOf(library?.wishlist).forEach(wish=>{out.wishes[wish.id]=recordFingerprint(wish,'wishes');});
  out.freeze=freezePrint(library?.bookFreeze);
  return out;
}
export function emptyFingerprint(){return {v:1,works:{},editions:{},copies:{},savedViews:{},collections:[],goals:{},slips:{},wishes:{},freeze:''};}
function sameMap(a={},b={}){const keys=Object.keys(a);if(keys.length!==Object.keys(b).length)return false;return keys.every(key=>a[key]===b[key]);}
export function sameFingerprint(a,b){
  if(!a||!b)return false;
  return KINDS.every(kind=>sameMap(a[kind],b[kind]))&&sameMap(a.savedViews,b.savedViews)&&sameMap(a.goals,b.goals)
    &&sameMap(a.slips,b.slips)&&sameMap(a.wishes,b.wishes)&&(a.freeze||'')===(b.freeze||'')
    &&(a.collections||[]).join('\u0000')===(b.collections||[]).join('\u0000');
}
export function isEmptyFingerprint(fp){return !fp||KINDS.every(kind=>!Object.keys(fp[kind]||{}).length)&&!Object.keys(fp.savedViews||{}).length&&!(fp.collections||[]).length&&!Object.keys(fp.goals||{}).length&&!Object.keys(fp.slips||{}).length&&!Object.keys(fp.wishes||{}).length&&!fp.freeze;}

function newer(local,remote){
  // Ties stay with this device: the person is looking at it right now.
  return String(remote?.updatedAt||'')>String(local?.updatedAt||'')?'remote':'local';
}

// The timer only ever adds minutes, so the higher count is the later one, whichever side wins the rest. A correction by hand
// may also make them fewer: then the side that knows the later correction is right.
function keepMinutes(winner,other){
  const minutes=copy=>Number(copy.readMinutes)||0,corrected=copy=>String(copy.readMinutesSetAt||'');
  if(corrected(winner)===corrected(other)?minutes(other)<=minutes(winner):corrected(other)<corrected(winner))return winner;
  const {readMinutes,readMinutesSetAt,...rest}=winner;
  return {...rest,...(minutes(other)?{readMinutes:minutes(other)}:{}),...(corrected(other)?{readMinutesSetAt:corrected(other)}:{})};
}

// The days a book was read are never decided wholesale either (see mergeReadDays), so one device's evening does not wipe out the
// other's, nor does an app version that does not know the days yet. Two devices may have timed the same book without
// a connection: then the total is at least what the days add up to.
function keepDays(kept,winner,other){
  if(!other.readDays&&!winner.readDays)return kept;
  const {days,least}=mergeReadDays(winner,other),minutes=Number(kept.readMinutes)||0;
  const readDays=JSON.stringify(days)===JSON.stringify(stableValue(winner.readDays||{}))?winner.readDays:days;
  return readDays===winner.readDays&&minutes>=least?kept:{...kept,...(Object.keys(days).length?{readDays}:{}),...(least>minutes?{readMinutes:least}:{})};
}

// Kept sentences are never decided wholesale: both sides' sentences stay, and a deleted one carries its own mark. That also
// brings them back when an app version that does not know them yet has written the file without them.
function keepQuotes(winner,other){
  if(!other.quotes?.length)return winner;
  const quotes=mergeQuotes(winner.quotes,other.quotes);
  return !quotes.length||JSON.stringify(stableValue(quotes))===JSON.stringify(stableValue(winner.quotes||[]))?winner:{...winner,quotes};
}
// The earlier times a book was read follow the same rule.
function keepReadings(winner,other){
  if(!other.readings?.length)return winner;
  const readings=mergeReadings(winner.readings,other.readings);
  return !readings.length||JSON.stringify(stableValue(readings))===JSON.stringify(stableValue(winner.readings||[]))?winner:{...winner,readings};
}
// The thought about a book: the side that wrote it last is right, whatever else changed on the other one afterwards.
function keepThought(winner,other){
  const written=copy=>String(copy.privateReviewSetAt||'');
  if(written(winner)===written(other)?winner.privateReview||!other.privateReview:written(other)<written(winner))return winner;
  return {...winner,privateReview:other.privateReview||'',...(written(other)?{privateReviewSetAt:written(other)}:{})};
}
// The page to go on from: the bookmark that was set last, whatever else changed on the other side afterwards. An app version
// that does not know bookmarks yet writes the book without one; that does not take it out.
function keepBookmark(winner,other){
  const bookmark=laterBookmark(winner.bookmark,other.bookmark);
  return !bookmark||bookmark===winner.bookmark?winner:{...winner,bookmark};
}
function keepReading(winner,other){return keepReadings(keepBookmark(keepThought(keepQuotes(keepDays(keepMinutes(winner,other),winner,other),other),other),other),other);}

// Decides, for one kind of record, which side each id comes from.
function mergeKeyed({base={},local,remote,kind,canDelete,applyLocalDeletions,applyRemoteDeletions,report}){
  const out=new Map();const ids=new Set([...local.keys(),...remote.keys()]);
  ids.forEach(id=>{
    const l=local.get(id),r=remote.get(id),was=base[id];
    if(l&&r){
      const hl=recordFingerprint(l,kind),hr=recordFingerprint(r,kind);
      if(hl===hr){out.set(id,l);return;}
      const localChanged=was!==hl,remoteChanged=was!==hr;
      if(localChanged&&!remoteChanged){out.set(id,keepReadings(l,r));return;}
      if(remoteChanged&&!localChanged){out.set(id,keepReadings(keepBookmark(keepQuotes(keepDays(r,r,l),l),l),l));report?.updatedHere.push(id);return;}
      const keep=kind==='editions'?keepEntered:keepReading;
      if(newer(l,r)==='remote'){out.set(id,keep(r,l));report?.updatedHere.push(id);report?.conflicts.push(id);}
      else{out.set(id,keep(l,r));report?.conflicts.push(id);}
      return;
    }
    if(l){
      if(was===undefined||!canDelete){out.set(id,l);return;}
      // It was in the shared file at the last sync and is gone from it now.
      if(recordFingerprint(l,kind)!==was){out.set(id,l);return;}
      if(applyRemoteDeletions)report?.removedHere.push(id);else out.set(id,l);
      return;
    }
    if(was===undefined||!canDelete){out.set(id,r);report?.addedHere.push(id);return;}
    // It was here at the last sync and has been deleted on this device since.
    if(recordFingerprint(r,kind)!==was){out.set(id,r);report?.addedHere.push(id);return;}
    if(applyLocalDeletions)report?.removedThere.push(id);else{out.set(id,r);report?.addedHere.push(id);}
  });
  return out;
}

function byId(records){return new Map(records.filter(record=>record.id).map(record=>[record.id,record]));}

function mergeNames(base,local,remote){
  const was=new Set(names(base)),here=names(local),there=names(remote);const hereSet=new Set(here),thereSet=new Set(there);
  const out=here.filter(name=>thereSet.has(name)||!was.has(name));
  there.forEach(name=>{if(!hereSet.has(name)&&!was.has(name))out.push(name);});
  return out;
}
function mergeGoals(base,local,remote){
  const was=goalsOf(base),here=goalsOf(local),there=goalsOf(remote);const out={};
  new Set([...Object.keys(here),...Object.keys(there),...Object.keys(was)]).forEach(year=>{
    const l=here[year],r=there[year],b=was[year];
    const value=l===r?l:(l!==b&&r===b?l:(r!==b&&l===b?r:(l!==undefined?l:r)));
    if(value)out[year]=value;
  });
  return out;
}

// Slips and wishes are single records like books. A file without them was written by an app version that does not know them:
// that deletes nothing.
function mergeFreeze(was,local,remote){
  const merge=(clean,base,here,there,kind)=>clean([...mergeKeyed({base,local:byId(clean(here)),remote:byId(clean(there)),kind,canDelete:there!==undefined,applyLocalDeletions:true,applyRemoteDeletions:true}).values()]);
  const here=freezeOf({bookFreeze:local?.bookFreeze}),there=freezeOf({bookFreeze:remote?.bookFreeze});
  const hereChanged=freezePrint(here)!==(was.freeze||''),thereChanged=remote?.bookFreeze!==undefined&&freezePrint(there)!==(was.freeze||'');
  const dates=thereChanged&&(!hereChanged||there.setAt>here.setAt)?there:here;
  return {bookFreeze:{...dates,slips:merge(slipsOf,was.slips,local?.bookFreeze?.slips,remote?.bookFreeze?.slips,'slips')},wishlist:merge(wishesOf,was.wishes,local?.wishlist,remote?.wishlist,'wishes')};
}

// local and remote: {catalog:{works,editions,copies},collections,savedViews,readingGoals,bookFreeze,wishlist}
// base: the fingerprint of the shared file as it was when this device last took it in.
export function mergeLibraries({base,local,remote,applyLocalDeletions=true,applyRemoteDeletions=true}={}){
  const was=base&&base.v===1?base:emptyFingerprint();
  const localDemo=list(local?.catalog?.copies).filter(isDemo);
  const here=syncableCatalog(local?.catalog),there=syncableCatalog(remote?.catalog);
  const report={addedHere:[],updatedHere:[],removedHere:[],removedThere:[],conflicts:[]};
  const copies=mergeKeyed({base:was.copies,local:byId(here.copies),remote:byId(there.copies),kind:'copies',canDelete:true,applyLocalDeletions,applyRemoteDeletions,report});

  const hereEditions=byId(here.editions),thereEditions=byId(there.editions);
  const mergedEditions=mergeKeyed({base:was.editions,local:hereEditions,remote:thereEditions,kind:'editions',canDelete:false});
  const hereWorks=byId(here.works),thereWorks=byId(there.works);
  const mergedWorks=mergeKeyed({base:was.works,local:hereWorks,remote:thereWorks,kind:'works',canDelete:false});

  // Works and editions exist only as long as a copy points at them.
  const editions=new Map(),works=new Map(),outCopies=[];
  copies.forEach(copy=>{
    const edition=mergedEditions.get(copy.editionId);
    if(!edition){outCopies.push(copy);return;}
    editions.set(edition.id,edition);
    // The edition says which work it belongs to; a copy that disagrees is following an older link.
    const workId=edition.workId||copy.workId;
    const work=mergedWorks.get(workId);if(work)works.set(work.id,work);
    outCopies.push(copy.workId===workId?copy:{...copy,workId});
  });
  const demoEditionIds=new Set(localDemo.map(copy=>copy.editionId));
  list(local?.catalog?.editions).forEach(edition=>{if(demoEditionIds.has(edition.id)&&!editions.has(edition.id))editions.set(edition.id,edition);});
  const demoWorkIds=new Set([...localDemo.map(copy=>copy.workId),...[...editions.values()].filter(edition=>demoEditionIds.has(edition.id)).map(edition=>edition.workId)]);
  list(local?.catalog?.works).forEach(work=>{if(demoWorkIds.has(work.id)&&!works.has(work.id))works.set(work.id,work);});

  const savedViews=[...mergeKeyed({base:was.savedViews,local:byId(list(local?.savedViews)),remote:byId(list(remote?.savedViews)),kind:'savedViews',canDelete:true,applyLocalDeletions:true,applyRemoteDeletions:true}).values()];
  return {
    catalog:{works:[...works.values()],editions:[...editions.values()],copies:[...outCopies,...localDemo]},
    collections:mergeNames(was.collections,local?.collections,remote?.collections),
    savedViews,
    readingGoals:mergeGoals(was.goals,local?.readingGoals,remote?.readingGoals),
    ...mergeFreeze(was,local,remote),
    report
  };
}

// A sync that would remove a large part of one side is far more often a wiped device or a
// replaced file than a real clear-out, so the caller asks before letting it through.
export function isLargeRemoval(removed,total){
  if(!removed)return false;
  return removed>=10&&removed>=Math.ceil(total*0.2)||total>0&&removed>=total;
}

export function syncableLibrary(library){
  return {catalog:syncableCatalog(library?.catalog),collections:names(library?.collections),savedViews:list(library?.savedViews),readingGoals:goalsOf(library?.readingGoals),
    ...(library?.bookFreeze===undefined?{}:{bookFreeze:freezeOf(library)}),...(library?.wishlist===undefined?{}:{wishlist:wishesOf(library.wishlist)})};
}
function copyCount(fingerprint){return Object.keys(fingerprint?.copies||{}).length;}

// One complete sync. Everything that touches the device or the network comes in from outside:
//   store.metadata(), store.download(), store.upload(text,rev)  – the shared file
//   readLocal()            – the library on this device, read at the moment it is called
//   localIsSaved()         – resolves true once this device has written its library to disk
//   applyMerged(library)   – show and save a merged library here
//   parse(text), serialize(library), normalize(library)
//   loadBase(), saveBase(base|null) – {rev,fingerprint} of the file this device last took in
//   confirmRemoval({side:'here'|'there',count,total}) – resolves false to keep the books
// Resolves with {status:'current'|'uploaded'|'downloaded'|'merged',report}. Throws what the store throws.
export async function runLibrarySync({store,readLocal,localIsSaved=async()=>true,applyMerged,parse,serialize,normalize=library=>library,loadBase,saveBase,confirmRemoval=async()=>true,isConflict=err=>err?.kind==='conflict',maxRounds=4}){
  for(let round=0;round<maxRounds;round++){
    // A base may only describe a library that is safely on disk. Otherwise a crash would make
    // the next sync read "not saved yet" as "changed back on purpose".
    if(!await localIsSaved()){const err=new Error('The library on this device is not saved yet');err.kind='unsaved';throw err;}
    const base=await loadBase();
    const meta=await store.metadata();
    let local=syncableLibrary(readLocal());let localPrint=libraryFingerprint(local);
    if(!meta){
      let written;
      try{written=await store.upload(serialize(local),'');}catch(err){if(isConflict(err))continue;throw err;}
      await saveBase({rev:written.rev,fingerprint:localPrint});
      return {status:'uploaded',first:true,report:null};
    }
    let keepRemovedThere=false;
    if(base&&base.rev===meta.rev){
      if(sameFingerprint(localPrint,base.fingerprint))return {status:'current',report:null};
      const gone=Object.keys(base.fingerprint.copies||{}).filter(id=>!(id in localPrint.copies)).length;
      if(isLargeRemoval(gone,copyCount(base.fingerprint))&&!await confirmRemoval({side:'there',count:gone,total:copyCount(base.fingerprint)}))keepRemovedThere=true;
      else{
        local=syncableLibrary(readLocal());localPrint=libraryFingerprint(local);
        let written;
        try{written=await store.upload(serialize(local),meta.rev);}catch(err){if(isConflict(err))continue;throw err;}
        await saveBase({rev:written.rev,fingerprint:localPrint});
        return {status:'uploaded',report:null};
      }
    }
    const file=await store.download();const rev=file.rev||meta.rev;
    const remote=syncableLibrary(normalize(parse(file.text)));const remotePrint=libraryFingerprint(remote);
    const options={applyLocalDeletions:!keepRemovedThere,applyRemoteDeletions:true};
    const merge=()=>mergeLibraries({base:base?.fingerprint,local:readLocal(),remote,...options});
    let merged=merge();
    const hereTotal=list(readLocal()?.catalog?.copies).filter(copy=>!isDemo(copy)).length;
    if(isLargeRemoval(merged.report.removedHere.length,hereTotal)&&!await confirmRemoval({side:'here',count:merged.report.removedHere.length,total:hereTotal})){options.applyRemoteDeletions=false;merged=merge();}
    if(options.applyLocalDeletions&&isLargeRemoval(merged.report.removedThere.length,copyCount(remotePrint))&&!await confirmRemoval({side:'there',count:merged.report.removedThere.length,total:copyCount(remotePrint)})){options.applyLocalDeletions=false;merged=merge();}
    // Asking may have taken a while, and so may any wait below. Whatever is shown and saved here
    // is always merged from the library as it is at that very moment.
    let report,result,mergedPrint,changesHere;
    const settle=()=>{
      merged=merge();report=merged.report;
      result=normalize({catalog:merged.catalog,collections:merged.collections,savedViews:merged.savedViews,readingGoals:merged.readingGoals,bookFreeze:merged.bookFreeze,wishlist:merged.wishlist});
      mergedPrint=libraryFingerprint(result);changesHere=!sameFingerprint(mergedPrint,libraryFingerprint(readLocal()));
    };
    settle();
    if(changesHere){
      // Until the merged library is on disk there is no trustworthy base.
      await saveBase(null);
      settle();
      if(changesHere)applyMerged(result,report);
      if(!await localIsSaved()){const err=new Error('The merged library could not be saved on this device');err.kind='unsaved';throw err;}
    }
    await saveBase({rev,fingerprint:remotePrint});
    if(sameFingerprint(mergedPrint,remotePrint))return {status:changesHere?'downloaded':'current',report};
    let written;
    try{written=await store.upload(serialize(syncableLibrary(result)),rev);}catch(err){if(isConflict(err))continue;throw err;}
    await saveBase({rev:written.rev,fingerprint:mergedPrint});
    return {status:changesHere?'merged':'uploaded',report};
  }
  const err=new Error('The shared file kept changing');err.kind='busy';throw err;
}
