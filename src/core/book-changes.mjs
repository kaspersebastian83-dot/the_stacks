// What else changes in a book when its reading status is set, and what one record is left with when two are merged.
// The form, "Apply" for several books and the Organize page all go through here, so they cannot drift apart.

import {isValidISBN,toISBN13} from './isbn.mjs';
import {bookmarkPatch,laterBookmark,lessMinutesPatch} from './bookmark.mjs';
import {localISODate,putAsidePatch,queuePatch,startBookPatch} from './reading.mjs';
import {dropDaysPatch,readDaysOf} from './reading-days.mjs';
import {dropReading,earlierReadings,fileReading,mergeReadings,newReadingId,putReading,timesRead} from './readings.mjs';

// Whether a form holds something that closing it would lose. The time stamps that come with typing do not count by themselves;
// `typed` is text that stands in a field but has not been added yet.
export function draftChanged(start,draft,typed=[]){
  const plain=book=>JSON.stringify({...book,readMinutesSetAt:'',privateReviewSetAt:''});
  return typed.some(text=>String(text||'').trim())||plain(start)!==plain(draft);
}
// `before` is the book as the library had it, or nothing for a new one. A finish date is not made up here: a book marked as read
// without one stands under "read, without a date".
export function followStatus(book,before,now=new Date()){
  let next=book;
  if(next.status==='reading'&&!next.startedAt)next={...next,startedAt:localISODate(now)};
  if(next.status==='read'&&(Number(next.readCount)||0)<timesRead(next).length)next={...next,readCount:timesRead(next).length};
  if(next.status==='want'&&before?.status!=='want')next={...next,queuedAt:queuePatch(now).queuedAt};
  if(next.status!=='read'&&before?.status==='read')next={...next,...bookmarkPatch(next,'',Number(now))};
  return next;
}

// Reading a finished book again: this time joins the earlier ones, and the book starts anew. Its stars stay as a suggestion.
export function readAgainPatch(book,today,now=Date.now()){
  return {...startBookPatch(book,today),finishedAt:'',readings:fileReading(book,now),...bookmarkPatch(book,'',now)};
}
// Putting a book aside. One that is being read again goes back to the last time it was finished: it stays a read book.
export function putDownPatch(book,now=Date.now()){
  const last=earlierReadings(book).pop();
  return last?{status:'read',startedAt:last.startedAt||'',finishedAt:last.finishedAt||'',rating:Number(last.rating)||0,readings:dropReading(book,last.id,now)}:putAsidePatch();
}
// An earlier time is corrected, or entered afterwards when `time` has no id yet.
export function saveTimePatch(book,time,now=Date.now()){
  const readings=putReading(book,{...time,id:time.id||newReadingId(book,time)},now);
  return {readings,readCount:Math.max(Number(book?.readCount)||0,timesRead({...book,readings}).length)};
}
// Its reading time goes too, otherwise it would count for the latest time. That is a correction, so the sync must not bring it back.
export function removeTimePatch(book,id,now=Date.now()){
  // A count that was typed higher than the times that are known stays.
  const readings=dropReading(book,id,now),count=Number(book?.readCount)||0;
  const times=timesRead(book),at=times.findIndex(time=>time.readingId===id),gone=times[at],minutes=Number(gone?.readMinutes)||0,total=(Number(book?.readMinutes)||0)-minutes;
  return {readings,readCount:count>times.length?count:timesRead({...book,readings}).length,
    ...(minutes?{readMinutes:total,readMinutesSetAt:new Date(now).toISOString(),...dropDaysPatch(book,{from:gone.startedAt||times[at-1]?.finishedAt||'',to:gone.finishedAt,minutes,total}),...lessMinutesPatch(book,minutes,now)}:{})};
}

// The bookshop check puts a book without a known title on the wishlist as "ISBN 978…". In the library that number belongs into its
// own field, otherwise the next check does not know the book.
export function bookFromWish(wish){
  const isbn=(/^ISBN ([\dX-]{10,17})$/i.exec(String(wish.title||'').trim())||[])[1]||'',known={authors:wish.author,copyNotes:wish.note};
  return isbn&&isValidISBN(isbn)?{...known,title:'Unidentified book',isbn:toISBN13(isbn),needsIdentification:true}:{...known,title:wish.title};
}

const text=value=>String(value||'').trim();
const filled=value=>Array.isArray(value)?value.length>0:Boolean(text(value));
// Values that only make sense together come from one and the same record.
const GROUPS=[['series','seriesNumber'],['lentTo','lentDate','dueDate','returnedDate'],['acquisitionDate','acquisitionSource']];
const SINGLE=['originalPublicationYear','translators','editors','language','edition','format','condition','copyNotes'];

function timedTogether(all){
  // The same record twice, for example from a backup, was read only once.
  const seen=new Set(),different=all.filter(book=>{const key=JSON.stringify([Number(book.readMinutes)||0,readDaysOf(book)]);if(seen.has(key))return false;seen.add(key);return true;});
  const readDays={};
  different.forEach(book=>Object.entries(readDaysOf(book)).forEach(([day,minutes])=>{readDays[day]=(readDays[day]||0)+minutes;}));
  return {readMinutes:different.reduce((sum,book)=>sum+(Number(book.readMinutes)||0),0),readDays,readMinutesSetAt:all.map(book=>text(book.readMinutesSetAt)).sort().pop()||''};
}

// Everything of the merged record that says how the book was read, whom it is lent to and what is known about it, beyond the
// plain fields the merge itself fills. The first record is the one the others are merged into; its own values stay.
export function mergedHistory(all){
  const primary=all[0],out={};
  const told=all.find(book=>text(book.status)&&book.status!=='unread')||primary,status=text(primary.status)&&primary.status!=='unread'?primary.status:text(told.status)||'unread';
  const same=all.filter(book=>book.status===status),dated=same.find(book=>text(book.finishedAt))||same.find(book=>text(book.startedAt))||primary;
  out.status=status;
  out.finishedAt=text(primary.finishedAt)||text(dated.finishedAt);
  out.startedAt=text(primary.startedAt)||text(dated.startedAt);
  if(out.finishedAt&&out.startedAt>out.finishedAt)out.startedAt=text(dated.startedAt)<=out.finishedAt?text(dated.startedAt):'';
  out.queuedAt=text(primary.queuedAt)||text(same.find(book=>text(book.queuedAt))?.queuedAt);
  out.readCount=Math.max(...all.map(book=>Number(book.readCount)||0));
  // A second record was the only way to read a book again for a while. What the other records finished before the running time stays known.
  const done=status==='reading'?all.filter(book=>book.status==='read'):[];
  out.readings=mergeReadings(...all.map(book=>book.readings),...done.map(book=>fileReading(book)));
  Object.assign(out,timedTogether(all),{bookmark:laterBookmark(...all.map(book=>book.bookmark))});
  const thought=all.find(book=>text(book.privateReview));
  if(thought){out.privateReview=thought.privateReview;out.privateReviewSetAt=text(thought.privateReviewSetAt);}
  SINGLE.forEach(field=>{const from=all.find(book=>filled(book[field]));if(from)out[field]=from[field];});
  GROUPS.forEach(fields=>{const from=all.find(book=>text(book[fields[0]]))||all.find(book=>fields.some(field=>text(book[field])));if(from)fields.forEach(field=>{out[field]=from[field]||'';});});
  // Lent out counts more than an old loan that has come back.
  const away=all.find(book=>text(book.lentTo)&&!text(book.returnedDate));
  if(away)GROUPS[1].forEach(field=>{out[field]=away[field]||'';});
  return out;
}
