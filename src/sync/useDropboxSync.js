import {useEffect,useRef,useState} from "react";
import {DropboxError,createDropboxClient,createSignIn} from "../core/dropbox-client.mjs";
import {runLibrarySync} from "../core/library-sync.mjs";

// Keeps the library on this device and one file in the person's Dropbox app folder the same.
// The app hands in how to read, show and save its library; this file decides when to sync.

export const DROPBOX_FILE_PATH='/the-stacks-library.json';
const TOKENS_KEY='bookCatalog:dropboxSync:v1';
const SIGN_IN_KEY='bookCatalog:dropboxSignIn:v1';
const BASE_KEY='bookCatalog:dropboxSyncBase:v1';
const BASE_DB_KEY='dropboxSyncBase';
const LOCK_NAME='the-stacks-dropbox-sync';
const SIGN_IN_MINUTES=20;
const CHANGE_DELAY_MS=2500,RECHECK_MS=180000,RETRY_MS=45000,QUIET_MS=15000;

function readJSON(key){try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}}
function writeJSON(key,value){try{if(value===null||value===undefined)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
export function dropboxRedirectUri(){return new URL(import.meta.env.BASE_URL||'/',window.location.origin).href;}

// What the person is told. `en` for the catalogue, `de` for the phone view.
const TEXT={
  offline:{de:'Keine Verbindung zu Dropbox. Der Abgleich läuft weiter, sobald du wieder online bist.',en:'No connection to Dropbox. Syncing continues when you are back online.'},
  busy:{de:'Dropbox antwortet gerade nicht. Der Abgleich wird gleich noch einmal versucht.',en:'Dropbox is not answering right now. Syncing will be tried again shortly.'},
  auth:{de:'Die Anmeldung bei Dropbox gilt nicht mehr. Bitte verbinde Dropbox neu.',en:'The Dropbox sign-in is no longer valid. Please connect Dropbox again.'},
  scope:{de:'Der Dropbox-App fehlen Berechtigungen. Schalte in der Dropbox-App-Konsole unter „Permissions“ files.content.read und files.content.write ein, dann hier trennen und neu verbinden.',en:'The Dropbox app is missing permissions. Enable files.content.read and files.content.write under “Permissions” in the Dropbox App Console, then disconnect and connect again here.'},
  full:{de:'In deiner Dropbox ist kein Platz mehr.',en:'Your Dropbox is full.'},
  unsaved:{de:'Die Bibliothek ließ sich auf diesem Gerät nicht speichern. Der Abgleich wartet, bis das wieder geht.',en:'The library could not be saved on this device. Syncing waits until that works again.'},
  unreadable:{de:'Die Datei in Dropbox lässt sich nicht lesen. Sie wurde nicht verändert.',en:'The file in Dropbox cannot be read. It has not been changed.'},
  other:{de:'Der Abgleich hat nicht geklappt.',en:'Syncing did not work.'}
};
export function dropboxSyncMessage(kind,language='en'){return (TEXT[kind]||TEXT.other)[language]||TEXT.other.en;}

export function useDropboxSync({appKey,ready,changeToken,readLocal,localIsSaved,applyMerged,parse,serialize,normalize,confirmRemoval,database,onNotice}){
  const available=Boolean(appKey);
  const [tokens,setTokens]=useState(()=>available?readJSON(TOKENS_KEY):null);
  const [state,setState]=useState({phase:'idle',error:'',detail:'',syncedAt:tokens?.syncedAt||''});
  const api=useRef(null);api.current={readLocal,localIsSaved,applyMerged,parse,serialize,normalize,confirmRemoval,onNotice};
  const runningRef=useRef(false),againRef=useRef(false),lastTryRef=useRef(0),timerRef=useRef(0),retryRef=useRef(0),readyRef=useRef(false),firstChangeRef=useRef(true);
  readyRef.current=ready;
  const connected=Boolean(available&&tokens?.refreshToken);

  function saveTokens(next){writeJSON(TOKENS_KEY,next);setTokens(next);}
  const clientRef=useRef(null);
  if(!clientRef.current&&available)clientRef.current=createDropboxClient({appKey,loadTokens:()=>readJSON(TOKENS_KEY),saveTokens:next=>saveTokens(next?{...(readJSON(TOKENS_KEY)||{}),...next}:null)});

  async function loadBase(){
    let base=null;
    try{base=await database.get(BASE_DB_KEY);}catch{}
    if(!base)base=readJSON(BASE_KEY);
    return base&&base.rev&&base.fingerprint?.v===1?base:null;
  }
  async function saveBase(base){
    writeJSON(BASE_KEY,null);
    try{if(base)await database.set(BASE_DB_KEY,base);else await database.remove(BASE_DB_KEY);}
    catch{if(base&&!writeJSON(BASE_KEY,base)){const err=new Error('No room to remember the last sync');err.kind='unsaved';throw err;}}
  }

  async function runOnce(){
    const client=clientRef.current;let cached=null;
    const store={
      // Apps created without the metadata permission can still sync: the file itself tells its version.
      async metadata(){
        try{return await client.metadata(DROPBOX_FILE_PATH);}
        catch(err){
          if(!(err instanceof DropboxError)||err.kind!=='scope')throw err;
          try{cached=await client.download(DROPBOX_FILE_PATH);return {rev:cached.rev};}
          catch(inner){if(inner instanceof DropboxError&&inner.kind==='not_found')return null;throw inner;}
        }
      },
      async download(){const file=cached||await client.download(DROPBOX_FILE_PATH);cached=null;return file;},
      upload:(text,rev)=>client.upload(DROPBOX_FILE_PATH,text,rev)
    };
    const parseFile=text=>{try{return api.current.parse(text);}catch(cause){const err=new Error(cause?.message||'unreadable');err.kind='unreadable';throw err;}};
    return runLibrarySync({store,loadBase,saveBase,parse:parseFile,
      readLocal:()=>api.current.readLocal(),localIsSaved:()=>api.current.localIsSaved(),applyMerged:(library,report)=>api.current.applyMerged(library,report),
      serialize:library=>api.current.serialize(library),normalize:library=>api.current.normalize(library),confirmRemoval:question=>api.current.confirmRemoval(question)});
  }
  async function withLock(work){
    if(typeof navigator==='undefined'||!navigator.locks?.request)return work();
    // Another tab of this browser is already syncing the same library.
    return navigator.locks.request(LOCK_NAME,{ifAvailable:true},lock=>lock?work():null);
  }
  async function syncNow(){
    if(!available||!readyRef.current||!readJSON(TOKENS_KEY)?.refreshToken)return;
    if(runningRef.current){againRef.current=true;return;}
    runningRef.current=true;lastTryRef.current=Date.now();clearTimeout(retryRef.current);
    setState(current=>({...current,phase:'syncing'}));
    try{
      const result=await withLock(runOnce);
      const syncedAt=new Date().toISOString();
      if(result){const stored=readJSON(TOKENS_KEY);if(stored?.refreshToken)saveTokens({...stored,syncedAt});}
      setState({phase:'idle',error:'',detail:'',syncedAt:result?syncedAt:(readJSON(TOKENS_KEY)?.syncedAt||'')});
      if(result?.report)api.current.onNotice?.({kind:'synced',result});
    }catch(err){
      const kind=err?.kind||'other';
      setState(current=>({...current,phase:'error',error:kind,detail:String(err?.message||'')}));
      if(kind==='offline'||kind==='busy'||kind==='unsaved')retryRef.current=setTimeout(()=>syncNow(),kind==='unsaved'?4000:RETRY_MS);
    }finally{
      runningRef.current=false;
      if(againRef.current){againRef.current=false;setTimeout(()=>syncNow(),0);}
    }
  }
  const syncRef=useRef(syncNow);syncRef.current=syncNow;

  // Coming back from the Dropbox sign-in page: the address carries a one-time code.
  useEffect(()=>{
    if(!available)return;
    const params=new URLSearchParams(window.location.search);
    const code=params.get('code'),returned=params.get('state'),refused=params.get('error');
    const pending=readJSON(SIGN_IN_KEY);
    if(!pending||!returned||returned!==pending.state||!code&&!refused)return;
    writeJSON(SIGN_IN_KEY,null);
    // The code works once, so it leaves the address bar before anything else happens.
    try{window.history.replaceState(null,'',window.location.pathname+window.location.hash);}catch{}
    if(refused||Date.now()-pending.createdAt>SIGN_IN_MINUTES*60000){api.current.onNotice?.({kind:'sign-in-cancelled'});return;}
    setState(current=>({...current,phase:'syncing'}));
    clientRef.current.finishSignIn({code,verifier:pending.verifier,redirectUri:dropboxRedirectUri()})
      .then(()=>{api.current.onNotice?.({kind:'connected'});setState(current=>({...current,phase:'idle',error:''}));syncRef.current();})
      .catch(err=>{setState(current=>({...current,phase:'error',error:err?.kind||'other',detail:String(err?.message||'')}));api.current.onNotice?.({kind:'sign-in-failed',error:err?.kind||'other'});});
  },[available]);

  // The sign-in may have been finished or withdrawn in another tab.
  useEffect(()=>{
    if(!available)return;
    const onStorage=event=>{if(event.key===TOKENS_KEY||event.key===null)setTokens(readJSON(TOKENS_KEY));};
    window.addEventListener('storage',onStorage);return()=>window.removeEventListener('storage',onStorage);
  },[available]);

  useEffect(()=>{
    if(!connected||!ready)return;
    syncRef.current();
    const soon=()=>{if(document.visibilityState==='visible'&&Date.now()-lastTryRef.current>QUIET_MS)syncRef.current();};
    const interval=setInterval(()=>{if(document.visibilityState==='visible')syncRef.current();},RECHECK_MS);
    document.addEventListener('visibilitychange',soon);window.addEventListener('focus',soon);window.addEventListener('online',soon);
    return()=>{clearInterval(interval);clearTimeout(retryRef.current);document.removeEventListener('visibilitychange',soon);window.removeEventListener('focus',soon);window.removeEventListener('online',soon);};
  },[connected,ready]);

  // A change on this device goes out a moment later, so a burst of edits is one upload.
  useEffect(()=>{
    if(!connected||!ready)return;
    if(firstChangeRef.current){firstChangeRef.current=false;return;}
    clearTimeout(timerRef.current);timerRef.current=setTimeout(()=>syncRef.current(),CHANGE_DELAY_MS);
    return()=>clearTimeout(timerRef.current);
  },[changeToken,connected,ready]);

  async function connect(){
    if(!available)return;
    const signIn=await createSignIn({appKey,redirectUri:dropboxRedirectUri()});
    if(!writeJSON(SIGN_IN_KEY,{verifier:signIn.verifier,state:signIn.state,createdAt:Date.now()})){api.current.onNotice?.({kind:'sign-in-failed',error:'unsaved'});return;}
    window.location.assign(signIn.url);
  }
  async function disconnect(){
    clearTimeout(timerRef.current);clearTimeout(retryRef.current);
    await clientRef.current?.signOut();
    await saveBase(null).catch(()=>{});
    setTokens(null);setState({phase:'idle',error:'',detail:'',syncedAt:''});
  }
  return {available,connected,phase:connected?state.phase:'off',error:state.error,detail:state.detail,syncedAt:state.syncedAt,connect,disconnect,syncNow:()=>syncRef.current()};
}
