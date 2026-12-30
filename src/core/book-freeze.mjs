// The book freeze: a stretch of time without buying books, the slips in it, and the wishlist for what is wanted meanwhile.
// All of it is part of the settings, next to the reading goals:
//   bookFreeze {start,end,on,setAt,slips:[{id,date,at,bookId,title}]}   wishlist [{id,title,author,note,addedAt}]
// Wishes are not books: they never enter the catalogue, so no total or statistic can count them.
// Days are calendar days in the reader's own time zone, never time stamps.

import {localISODate,readingDate,readingDays} from './reading.mjs';

const FREEZE_START='2026-12-27',FREEZE_END='2027-03-31';

const text=value=>String(value??'').trim();
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const entries=value=>{const seen=new Set();return (Array.isArray(value)?value:[]).filter(entry=>entry&&typeof entry==='object'&&text(entry.id)&&!seen.has(entry.id)&&seen.add(entry.id));};

export function freezeOf(settings){
  const stored=settings?.bookFreeze||{},start=readingDate(stored.start)||FREEZE_START,end=readingDate(stored.end)||FREEZE_END;
  return {start,end:end<start?start:end,on:stored.on!==false,setAt:text(stored.setAt),slips:slipsOf(stored.slips)};
}
export function slipsOf(value){return entries(value).filter(slip=>readingDate(slip.date)).sort((a,b)=>a.date===b.date?text(a.at).localeCompare(text(b.at)):a.date<b.date?-1:1);}
// The latest wish comes first.
export function wishlistOf(settings){return wishesOf(settings?.wishlist);}
export function wishesOf(value){return entries(value).filter(wish=>text(wish.title)).sort((a,b)=>text(b.addedAt).localeCompare(text(a.addedAt))||text(a.id).localeCompare(text(b.id)));}

// Settings that name the freeze and the wishlist, so every backup carries both, even an empty list.
// A file from before the freeze knows neither: then `current` keeps what is on this device.
export function withFreeze(settings,current){
  const from=key=>settings?.[key]??current?.[key];
  return {...settings,bookFreeze:freezeOf({bookFreeze:from('bookFreeze')}),wishlist:wishesOf(from('wishlist'))};
}

// Where the freeze stands on a day. `streak` is the days without buying: the day number until the first slip, 0 on the day of
// a slip. `marks` are the places of the slips on the bar, in percent, each in the middle of its day.
export function freezeState(settings,today=localISODate()){
  const freeze=freezeOf(settings),days=readingDays(freeze.start,freeze.end);
  const phase=!freeze.on?'off':today<freeze.start?'before':today>freeze.end?'complete':'running';
  const until=today>freeze.end?freeze.end:today,day=readingDays(freeze.start,until);
  const slips=freeze.slips.filter(slip=>slip.date>=freeze.start&&slip.date<=freeze.end),last=slips[slips.length-1];
  return {phase,start:freeze.start,end:freeze.end,day,days,slips,
    streak:last?Math.max(0,readingDays(last.date,until)-1):day,
    startsIn:phase==='before'?readingDays(today,freeze.start)-1:0,
    progress:day/days*100,
    marks:slips.map(slip=>(readingDays(freeze.start,slip.date)-.5)/days*100),
    today:slips.filter(slip=>slip.date===today)};
}
export function freezeRuns(settings,today=localISODate()){return freezeState(settings,today).phase==='running';}

// Little surprises on the way. Nothing of them is stored: they follow from the dates and the slips, so every device and every
// backup knows them. Every 14 days without buying bring the next one, and the end of the freeze brings the last. What has come
// stays; a slip only starts the 14 days again.
const GIFT_EVERY=14,GIFTS=['snowdrop','crocus','daffodil','shell','starfish','bottle'],LAST_GIFT='chest';
// `at` is the day of the freeze on which a surprise comes if nothing slips any more, 0 when it can no longer come before the end.
// `run` are the days without buying it stands for, `left` the days until it comes, `key` names it for the device.
export function freezeGifts(freeze){
  const {phase,start,day,days,slips}=freeze,begun=phase==='running'||phase==='complete';
  const slipDays=[...new Set(slips.map(slip=>readingDays(start,slip.date)))],coming=[];
  [0,...slipDays].forEach((from,index)=>{for(let at=from+GIFT_EVERY;at<(slipDays[index]??days);at+=GIFT_EVERY)coming.push({at,run:at-from});});
  const gift=(thing,at,run)=>({id:thing,thing,at,run,got:begun&&at>0&&day>=at,left:Math.max(0,at-day),place:(at-.5)/days*100,key:`${thing}@${start}`});
  const places=Math.min(GIFTS.length,Math.floor((days-1)/GIFT_EVERY));
  return [...GIFTS.slice(0,places).map((thing,index)=>gift(thing,coming[index]?.at||0,coming[index]?.run||0)),gift(LAST_GIFT,days,0)];
}
// The days until the next surprise, 0 when all have come.
export function nextGiftIn(freeze,gifts=freezeGifts(freeze)){
  const ahead=freeze.phase==='running'?gifts.filter(gift=>gift.at&&!gift.got).map(gift=>gift.left):[];
  return ahead.length?Math.min(...ahead):0;
}

const withSlips=(settings,change)=>{const freeze=freezeOf(settings);return {...settings,bookFreeze:{...freeze,slips:slipsOf(change(freeze.slips))}};};
// One slip per bought book, on the day the book came in. Without books it is one slip that names none.
export function newSlips(books=[],now=new Date()){
  const at=now.toISOString(),slip=(date,more)=>({id:newId(),date,at,...more});
  return books.length?books.map(book=>slip(addedDay(book)||localISODate(now),{bookId:text(book.id),title:text(book.title)})):[slip(localISODate(now))];
}
export function logSlips(settings,slips){return withSlips(settings,all=>[...all,...slips]);}
export function undoSlips(settings,ids,today=localISODate()){return withSlips(settings,all=>all.filter(slip=>!ids.includes(slip.id)||slip.date!==today));}
// A book that was added by mistake and taken back again was not bought either.
export function forgetBookSlips(settings,bookId,today=localISODate()){return undoSlips(settings,freezeOf(settings).slips.filter(slip=>slip.bookId===bookId).map(slip=>slip.id),today);}
export function setFreezeDates(settings,change,now=new Date()){const {start,end,on}=change;return {...settings,bookFreeze:freezeOf({bookFreeze:{...freezeOf(settings),...(start===undefined?{}:{start}),...(end===undefined?{}:{end}),...(on===undefined?{}:{on}),setAt:now.toISOString()}})};}

function addedDay(book){const added=new Date(book?.addedAt||NaN);return Number.isNaN(added.getTime())?'':localISODate(added);}
// A book entered now that was finished before the freeze, or at an unknown time, is old news and no purchase to ask about.
export function readBeforeFreeze(settings,book){return book?.status==='read'&&!(text(book.finishedAt)>=freezeOf(settings).start);}
// Whether to ask about a book: it came in while the freeze was running, whatever day it is when the question is answered.
export function boughtInFreeze(settings,book){return freezeRuns(settings,addedDay(book)||localISODate());}

const wishKey=wish=>[wish.title,wish.author].map(value=>text(value).toLocaleLowerCase()).join('\n');
export function findWish(settings,{title,author}){const key=wishKey({title,author});return wishlistOf(settings).find(wish=>wishKey(wish)===key)||null;}
export function newWish({title,author='',note=''},now=new Date()){return {id:newId(),title:text(title),author:text(author),note:text(note),addedAt:now.toISOString()};}
export function addWish(settings,wish){return {...settings,wishlist:wishesOf([wish,...wishlistOf(settings).filter(other=>other.id!==wish.id)])};}
export function removeWish(settings,id){return {...settings,wishlist:wishlistOf(settings).filter(wish=>wish.id!==id)};}
export function wishDay(wish){return addedDay(wish);}

const few=(count,one,many)=>`${count} ${count===1?one:many}`;
// The two lines above the bar: the days without buying, then where the freeze stands. `count` is set large when there is one.
export function freezeWords(freeze,german=false){
  const {phase,streak,day,days,startsIn,slips}=freeze;
  if(phase==='complete')return {count:'',label:german?'Kaufpause geschafft':'Freeze complete',place:[german?few(days,'Tag','Tage'):few(days,'day','days'),slips.length?german?few(slips.length,'Ausrutscher','Ausrutscher'):few(slips.length,'slip','slips'):''].filter(Boolean).join(', ')};
  if(phase==='before')return {count:'',label:german?`Kaufpause ${startsIn===1?'ab morgen':`in ${startsIn} Tagen`}`:`Freeze starts ${startsIn===1?'tomorrow':`in ${startsIn} days`}`,place:german?few(days,'Tag','Tage'):few(days,'day','days')};
  return {count:String(streak),label:german?(streak===1?'Tag ohne Kauf':'Tage ohne Kauf'):(streak===1?'day without buying':'days without buying'),place:german?`Tag ${day} von ${days}`:`Day ${day} of ${days}`};
}
