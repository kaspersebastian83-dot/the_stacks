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
// backup knows them. A flower opens at each quarter of the way and stays, whatever slips. What the sea brings for days without
// buying goes back with a slip and can come again.
const FLOWERS=[['quarter',1/4,'snowdrop'],['half',1/2,'crocus'],['threequarters',3/4,'daffodil']];
const FINDS=[[7,'shell'],[14,'starfish'],[30,'bottle'],[60,'chest']];
// `left` are the days until it comes if nothing slips. `key` names one arrival, so a find that comes again after a slip is new again.
// `times` says how often a find has come so far, also in stretches that a slip has ended.
export function freezeGifts(freeze){
  const {phase,start,day,days,slips,streak}=freeze,begun=phase==='running'||phase==='complete';
  const slipDays=[...new Set(slips.map(slip=>slip.date))],last=slipDays[slipDays.length-1];
  // The length of every stretch without a slip: up to the first one, between two of them, and the one that runs now.
  const stretches=[...slipDays.map((date,index)=>index?readingDays(slipDays[index-1],date)-2:readingDays(start,date)-1),streak];
  const gift=(id,kind,at,now,more)=>({id,kind,at,got:begun&&now>=at,left:Math.max(0,at-now),...more});
  return [
    ...FLOWERS.map(([id,part,thing])=>gift(id,'flower',Math.ceil(days*part),day,{thing,place:part*100,times:begun&&day>=Math.ceil(days*part)?1:0,key:`${id}@${start}`})),
    ...FINDS.map(([at,thing])=>gift('streak'+at,'find',at,streak,{thing,times:begun?stretches.filter(length=>length>=at).length:0,key:`streak${at}@${last||start}`}))
  ];
}
// The days until the next surprise, 0 when none can come any more before the end.
export function nextGiftIn(freeze,gifts=freezeGifts(freeze)){
  if(freeze.phase!=='running')return 0;
  const ahead=gifts.filter(gift=>!gift.got&&freeze.day+gift.left<=freeze.days).map(gift=>gift.left);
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
