import {useEffect,useRef,useState} from "react";
import {findFill,nextGap,noteTry} from "./core/fill-gaps.mjs";

// Looks up missing covers and page counts one book at a time while the app is open, visible and online. Nobody is told: the
// value is simply there. When a book was asked for is noted on this device only.

const LOG_KEY='bookCatalog:gapFilling:v1';
const FIRST_PAUSE_MS=5000,PAUSE_MS=3000,PICTURE_TIMEOUT_MS=12000,BOOKS_PER_VISIT=40;

function readLog(){try{return JSON.parse(localStorage.getItem(LOG_KEY)||'{}');}catch{return {};}}
function writeLog(log){try{localStorage.setItem(LOG_KEY,JSON.stringify(log));}catch{/* Without a note the book is asked for again next time. */}}

export function loadCover(url){
  return new Promise(resolve=>{
    const image=new Image();
    const finish=result=>{clearTimeout(timer);image.onload=image.onerror=null;resolve(result);};
    const timer=setTimeout(()=>finish('failed'),PICTURE_TIMEOUT_MS);
    image.onload=()=>finish(image.naturalWidth>=20&&image.naturalHeight>=20?'ok':'blank');
    image.onerror=()=>finish('failed');
    image.src=url;
  });
}

// quick, slow: see findFill. write(found) resolves false when the library could not take the values right now.
export function useGapFilling({ready,books,quick,slow,write}){
  const [turn,setTurn]=useState(0);
  const running=useRef(false),asked=useRef(new Set()),latest=useRef(null);latest.current={books,write};
  useEffect(()=>{
    if(!ready)return undefined;
    const again=()=>setTurn(n=>n+1);
    window.addEventListener('online',again);document.addEventListener('visibilitychange',again);
    return()=>{window.removeEventListener('online',again);document.removeEventListener('visibilitychange',again);};
  },[ready]);
  useEffect(()=>{
    if(!ready||running.current||asked.current.size>=BOOKS_PER_VISIT)return undefined;
    const step=async()=>{
      if(running.current||document.visibilityState!=='visible'||navigator.onLine===false)return;
      const gap=nextGap(latest.current.books,readLog(),Date.now());
      // Asked once per visit, also where nothing can be noted.
      if(!gap||asked.current.has(gap.isbn))return;
      running.current=true;asked.current.add(gap.isbn);
      try{
        const found=await findFill({gap,quick,slow,loadCover});
        const written=!(found.pages||found.cover)||await latest.current.write(found);
        writeLog(noteTry(readLog(),gap.isbn,written?found.state:'retry',Date.now()));
      }catch{writeLog(noteTry(readLog(),gap.isbn,'retry',Date.now()));}
      finally{running.current=false;setTurn(n=>n+1);}
    };
    const timer=setTimeout(step,asked.current.size?PAUSE_MS:FIRST_PAUSE_MS);
    return()=>clearTimeout(timer);
  },[ready,books,turn]);
}
