// Guards for the browser-stored catalog. Every save carries the revision this tab last saw,
// so a tab holding an older catalog can never overwrite a newer one.
const CATALOG_REVISION_KEY='bookCatalog:revision:v1';
const IDB_REVISION_KEY='revision';

class CatalogConflictError extends Error{
  constructor(){super('Another tab changed the library first');this.name='CatalogConflictError';}
}
class CatalogLoadError extends Error{
  constructor(reason,message){super(message);this.name='CatalogLoadError';this.reason=reason;}
}

function newCatalogRevision(){return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12).padEnd(10,'0');}

// Tells "nothing stored yet" apart from "stored, but unreadable".
function readStoredJSON(storage,key){
  const raw=storage.getItem(key);
  if(raw===null||raw===undefined||raw==='')return {state:'missing',value:null};
  try{const value=JSON.parse(raw);return value===null?{state:'missing',value:null}:{state:'ok',value};}
  catch{return {state:'damaged',value:null};}
}

function chooseStoredCatalog(native,books,isNative){
  const nativeOk=native.state==='ok'&&isNative(native.value);
  const booksOk=books.state==='ok'&&Array.isArray(books.value);
  const nativeDamaged=native.state!=='missing'&&!nativeOk;
  const booksDamaged=books.state!=='missing'&&!booksOk;
  if(nativeOk&&(native.value.copies.length||!booksDamaged))return {catalog:native.value,books:booksOk?books.value:[],recovered:false};
  if(booksOk&&(books.value.length||!nativeDamaged))return {catalog:null,books:books.value,recovered:nativeDamaged};
  if(nativeDamaged||booksDamaged)throw new CatalogLoadError('damaged','The saved library in this browser could not be read.');
  return {catalog:null,books:[],recovered:false};
}

// localStorage has no transactions, so checking the revision and writing must happen under one cross-tab lock.
async function withCatalogLock(work,locks=globalThis.navigator?.locks){
  return locks?locks.request('the-stacks-catalog-write',async()=>work()):work();
}

// Ids from the list whose saved record differs or is gone in the newly loaded books.
function changedBookIds(before,after,ids){
  const find=(books,id)=>books.find(book=>book.id===id);
  return ids.filter(id=>{const old=find(before,id);return old&&JSON.stringify(old)!==JSON.stringify(find(after,id));});
}

// expected===undefined writes unconditionally; otherwise the stored revision must still match.
function saveLocalParts(storage,entries,expected){
  const stored=storage.getItem(CATALOG_REVISION_KEY)||'';
  if(expected!==undefined&&stored!==(expected||''))throw new CatalogConflictError();
  const set=(key,value)=>{try{storage.setItem(key,value);return true}catch{return false}};
  // The revision goes last: a tab that sees it also sees everything written before it.
  // The first save reserves its space up front, so a nearly full storage cannot reject it afterwards.
  if(!stored)set(CATALOG_REVISION_KEY,newCatalogRevision());
  const revision=newCatalogRevision();
  let ok=true;
  for(const [key,value] of entries)if(!set(key,JSON.stringify(value)))ok=false;
  set(CATALOG_REVISION_KEY,revision);
  return {ok,revision:storage.getItem(CATALOG_REVISION_KEY)||''};
}

// Revision check and all writes share one transaction, so a save is complete or absent.
function saveDatabaseParts(db,storeName,entries,expected){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(storeName,'readwrite'),store=tx.objectStore(storeName),revision=newCatalogRevision();
    let failure=null;
    const fail=error=>{failure=error;tx.abort();};
    tx.oncomplete=()=>resolve(revision);
    tx.onabort=()=>reject(failure||tx.error||new Error('IndexedDB transaction aborted'));
    const current=store.get(IDB_REVISION_KEY);
    current.onsuccess=()=>{
      if(expected!==undefined&&(current.result||'')!==(expected||'')){fail(new CatalogConflictError());return;}
      try{for(const [key,value] of entries)store.put(value,key);store.put(revision,IDB_REVISION_KEY);}catch(error){fail(error);}
    };
  });
}

// Browsers may show another tab's localStorage writes late, even after that tab has announced them.
// The database record of the active store is always current, so wait until localStorage has caught up with it.
async function waitForActiveStore(active,readLocal,{timeoutMs=1500,stepMs=20}={}){
  const caughtUp=()=>{const local=readLocal();return local.mode===active.mode&&(active.mode==='indexeddb'||local.revision===active.revision);};
  for(let waited=0;!caughtUp();waited+=stepMs){
    if(waited>=timeoutMs)return false;
    await new Promise(resolve=>setTimeout(resolve,stepMs));
  }
  return true;
}

function newestSnapshot(...snapshots){
  return snapshots.filter(item=>item&&typeof item==='object').sort((a,b)=>String(b.snapshotAt||'').localeCompare(String(a.snapshotAt||'')))[0]||null;
}

export {CATALOG_REVISION_KEY,IDB_REVISION_KEY,CatalogConflictError,CatalogLoadError,changedBookIds,chooseStoredCatalog,newestSnapshot,readStoredJSON,saveDatabaseParts,saveLocalParts,waitForActiveStore,withCatalogLock};
