import React,{useEffect,useState} from "react";
import {isChristmas} from "./core/christmas.mjs";
import {PLAIN_SKY,SkyContext} from "./mobile/drawings.jsx";
import "./christmas.css";

// The drawings of the catalogue have no hour and no weather. At Christmas it snows there too; the phone view brings its own sky (useSky.js).
const CATALOGUE_CHRISTMAS={...PLAIN_SKY,season:'winter',falling:'snow',christmas:true,greeting:'Merry Christmas'};
// Puts the whole app into its Christmas colours (body.christmas in christmas.css) and takes them off again when the days are over.
// The date is looked at once a minute and when the app comes back to the front, so an app left open changes back too.
export default function ChristmasSeason({children}){
  const [christmas,setChristmas]=useState(()=>isChristmas(new Date()));
  useEffect(()=>{
    const look=()=>setChristmas(isChristmas(new Date())),timer=setInterval(look,60000);
    document.addEventListener('visibilitychange',look);
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',look);};
  },[]);
  useEffect(()=>{document.body.classList.toggle('christmas',christmas);return()=>document.body.classList.remove('christmas');},[christmas]);
  return <SkyContext.Provider value={christmas?CATALOGUE_CHRISTMAS:PLAIN_SKY}>{children}</SkyContext.Provider>;
}
