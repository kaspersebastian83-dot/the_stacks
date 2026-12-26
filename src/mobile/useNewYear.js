import {useCallback,useEffect,useState} from "react";
import {isFireworksNight,newYearOf} from "../core/new-year.mjs";

// The farewell to the old year plays once on each device, when the app is first opened in January.
// 'sail': the books of the old year leave, 'year': the new year stands in the sky, 'done': the sea is free for the new books.
const SEEN_KEY='bookCatalog:newYear:v1';
const still=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function seen(year){try{return localStorage.getItem(SEEN_KEY)===String(year);}catch{return false;}}
function keep(year){try{localStorage.setItem(SEEN_KEY,String(year));}catch{/* It plays again next time. */}}

export function useNewYear(today,hasOldBooks){
  const year=newYearOf(today),[at,setAt]=useState({year:0,stage:''}),[fireworks,setFireworks]=useState(()=>isFireworksNight(new Date()));
  // Known while drawing, so the first picture is already the right one.
  const stage=!year?'':at.year===year?at.stage:seen(year)||still()?'done':hasOldBooks?'sail':'year';
  const next=useCallback(from=>setAt(now=>now.year===year&&now.stage!==from?now:{year,stage:from==='sail'?'year':'done'}),[year]);
  useEffect(()=>{if(year&&stage==='done')keep(year);},[year,stage]);
  useEffect(()=>{
    const look=()=>setFireworks(isFireworksNight(new Date())),timer=setInterval(look,60000);
    document.addEventListener('visibilitychange',look);
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',look);};
  },[]);
  return {year,stage,next,fireworks};
}
