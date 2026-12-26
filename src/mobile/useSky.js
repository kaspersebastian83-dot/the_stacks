import {useEffect,useState} from "react";
import {skyOf} from "../core/daylight.mjs";

// The sky of this moment. It is looked at once a minute and when the app comes back to the front.
export function useSky(){
  const [sky,setSky]=useState(()=>skyOf(new Date()));
  useEffect(()=>{
    const look=()=>setSky(before=>{const now=skyOf(new Date());return Object.keys(now).every(key=>now[key]===before[key])?before:now;});
    const timer=setInterval(look,60000);
    document.addEventListener('visibilitychange',look);
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',look);};
  },[]);
  return sky;
}
