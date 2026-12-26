import {isChristmas} from './christmas.mjs';

// What the sky over the reader's sea looks like: the time of day, the season and what falls from the sky.
// There is no question for the place. Sunrise and sunset are those of central Europe, roughly, so the evening comes early in winter.

const TURN=2*Math.PI;
const dayOfYear=date=>Math.round((Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())-Date.UTC(date.getFullYear(),0,1))/864e5)+1;
// Hours the clock is ahead of standard time.
function summerTime(date){
  const offset=month=>new Date(date.getFullYear(),month,1).getTimezoneOffset();
  return (Math.max(offset(0),offset(6))-date.getTimezoneOffset())/60;
}
export function sunTimes(date){
  const half=(12.25+4.1*Math.cos(TURN*(dayOfYear(date)-172)/365.25))/2,noon=12.4+summerTime(date);
  return {rise:noon-half,set:noon+half};
}
// 'morning' | 'day' | 'evening' | 'night'
export function dayPhase(date){
  const {rise,set}=sunTimes(date),hour=date.getHours()+date.getMinutes()/60;
  if(hour<rise-.75||hour>=set+.75)return 'night';
  if(hour<rise+2)return 'morning';
  return hour<set-1.5?'day':'evening';
}
export function seasonOf(date){return ['winter','winter','spring','spring','spring','summer','summer','summer','autumn','autumn','autumn','winter'][date.getMonth()];}
// The same day has the same weather on every visit.
function dayNumber(date,salt){let value=(date.getFullYear()*372+date.getMonth()*31+date.getDate())*2654435761+salt*40503;value=(value^(value>>>15))>>>0;return Math.imul(value,2246822519)>>>16;}
// Snow on about every second day of winter, blossom in spring and leaves in autumn on about every third.
export function fallingOf(date){
  const season=seasonOf(date);
  if(season==='winter')return dayNumber(date,1)%2===0?'snow':'';
  if(season==='summer'||dayNumber(date,1)%3)return '';
  return season==='spring'?'blossom':'leaves';
}
export function isWhaleDay(date){return dayNumber(date,2)%10===0;}
// At Christmas it always snows.
export function skyOf(date){const christmas=isChristmas(date);return {phase:dayPhase(date),season:seasonOf(date),falling:christmas?'snow':fallingOf(date),christmas,whale:isWhaleDay(date)?1:0,whaleAfter:15};}
