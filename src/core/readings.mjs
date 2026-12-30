// A book can be read more than once. The copy's own status, dates, stars and bookmark always tell about the latest time. Every
// finished time before it is kept on the copy as `readings`: [{id,startedAt,finishedAt,rating,minutes,at}], `at` being the moment
// of the last change. One that was taken away leaves {id,at,removed:true} behind, so the sync can tell "deleted here" from
// "never arrived there".
//
// `readMinutes` stays the total of all times, because the timer and the sync count on it only ever growing; `minutes` is the
// share of an earlier time in it. What is left belongs to the latest one.
import {readMinutesOf} from './reading-timer.mjs';
import {clampRating} from './stars.mjs';

const day=value=>(/^\d{4}-\d{2}-\d{2}/.exec(String(value||'').trim())||[''])[0];
const whole=value=>{const number=Math.round(Number(value));return Number.isFinite(number)&&number>0?number:0;};
function entries(value){return (Array.isArray(value)?value:[]).filter(entry=>entry&&typeof entry==='object'&&entry.id);}
// The oldest first. A time without a date is one from long ago.
const order=(a,b)=>day(a.finishedAt).localeCompare(day(b.finishedAt))||day(a.startedAt).localeCompare(day(b.startedAt))||String(a.id||'').localeCompare(String(b.id||''));
// Two devices without a connection: one starts the book again and files this time away, the other one corrects it, and the later change
// wins. Then it is there twice. Nobody finishes a book twice on one day, so the date tells.
function isLatest(book,entry){return book?.status==='read'&&day(book.finishedAt)===day(entry.finishedAt)&&Boolean(day(entry.finishedAt)||day(book.startedAt)===day(entry.startedAt));}
export function earlierReadings(book){return entries(book?.readings).filter(entry=>!entry.removed&&!isLatest(book,entry)).sort(order);}

function split(book){
  let left=readMinutesOf(book);
  const earlier=earlierReadings(book).map(entry=>{const readMinutes=Math.min(left,whole(entry.minutes));left-=readMinutes;
    return {...book,status:'read',startedAt:day(entry.startedAt),finishedAt:day(entry.finishedAt),rating:Number(entry.rating)||0,readMinutes,readings:[],readingId:entry.id};});
  return {earlier,left};
}
// Every finished time of a book as if it were a book of its own, the oldest first. The earlier ones carry their `readingId`, and with
// more than one time each knows the how manieth it is (`nth`). A book that was read once is given back as it is.
export function timesRead(book){
  if(!book)return [];
  const {earlier,left}=split(book),done=book.status==='read';
  if(!earlier.length)return done?[book]:[];
  return [...earlier,...(done?[{...book,readMinutes:left,readings:[]}]:[])].sort(order).map((time,index)=>({...time,nth:index+1}));
}
// The latest time alone, finished or not: its own minutes, and the how manieth it is.
export function latestTime(book){
  const {earlier,left}=split(book);
  if(!earlier.length)return book;
  return book.status==='read'?timesRead(book).find(time=>!time.readingId):{...book,readMinutes:left,readings:[],nth:earlier.length+1};
}
export function minutesBefore(book){return readMinutesOf(book)-readMinutesOf(latestTime(book));}

const NTH=['ersten','zweiten','dritten','vierten','fünften','sechsten','siebten','achten','neunten','zehnten'];
const OFTEN=['Einmal','Zweimal','Dreimal','Viermal','Fünfmal','Sechsmal','Siebenmal','Achtmal','Neunmal','Zehnmal'];
export function nthLabel(nth){return nth>0?`Zum ${NTH[nth-1]||`${nth}.`} Mal`:'';}
export function oftenLabel(count){return OFTEN[count-1]||`${count}-mal`;}

// Later than the change before, even when the clock was set back in between.
function stamp(before,now){const last=Date.parse(String(before?.at||''));return new Date(Math.max(Number(now),Number.isFinite(last)?last+1:0)).toISOString();}
// The name comes from the dates, so that two devices filing away the same time give it the same one.
export function newReadingId(book,{startedAt,finishedAt}={}){
  const live=entries(book?.readings).filter(entry=>!entry.removed),name=`r-${day(finishedAt)||day(startedAt)||'0'}`;
  let id=name;for(let more=2;live.some(entry=>entry.id===id);more++)id=`${name}-${more}`;
  return id;
}
export function putReading(book,{id,startedAt,finishedAt,rating,minutes},now=Date.now()){
  const all=entries(book?.readings),before=all.find(entry=>entry.id===id);
  const entry={id,startedAt:day(startedAt),finishedAt:day(finishedAt),rating:clampRating(rating),minutes:whole(minutes??before?.minutes),at:stamp(before,now)};
  return [...all.filter(other=>other.id!==id),entry].sort(order);
}
export function dropReading(book,id,now=Date.now()){
  const all=entries(book?.readings),before=all.find(entry=>entry.id===id);
  return before?[...all.filter(entry=>entry.id!==id),{id,at:stamp(before,now),removed:true}].sort(order):all;
}
// The latest finished time joins the earlier ones, because the book is read again.
export function fileReading(book,now=Date.now()){
  const same=entries(book?.readings).find(entry=>!entry.removed&&isLatest(book,entry));
  return putReading(book,{id:same?.id||newReadingId(book,book),startedAt:book.startedAt,finishedAt:book.finishedAt,rating:book.rating,minutes:readMinutesOf(latestTime(book))},now);
}
// Taking a change back is a change too, and the later one counts. `previous` and `made` are the lists before and after that change:
// only what it touched goes back, so that nothing another device added in the meantime is lost.
export function restoreReadings(book,previous,made,now=Date.now()){
  const was=entries(previous),then=entries(made),all=entries(book?.readings),of=(list,id)=>list.find(entry=>entry.id===id);
  const touched=[...new Set([...was,...then].map(entry=>entry.id))].filter(id=>of(was,id)?.at!==of(then,id)?.at);
  return [...all.filter(entry=>!touched.includes(entry.id)),
    ...touched.map(id=>({...(of(was,id)||{id,removed:true}),at:stamp(of(all,id)||of(then,id),now)}))].sort(order);
}
// Both lists together: every time once, in its latest version. The answer does not depend on which list comes first.
export function mergeReadings(...lists){
  const out=new Map(),key=entry=>[String(entry.at||''),entry.removed?'1':'0',JSON.stringify([entry.startedAt,entry.finishedAt,entry.rating,entry.minutes])];
  const later=(a,b)=>{const x=key(a),y=key(b),at=x.findIndex((part,index)=>part!==y[index]);return at>=0&&x[at]>y[at];};
  lists.flatMap(entries).forEach(entry=>{const known=out.get(entry.id);if(!known||later(entry,known))out.set(entry.id,entry);});
  return [...out.values()].sort(order);
}
