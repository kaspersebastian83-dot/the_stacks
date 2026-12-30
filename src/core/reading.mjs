// Reading tracker logic for the phone view: what is being read, what was read in which year,
// the year review and the reading goal. Pure functions only, so the regression tests can run them.

import {isValidISBN,normalizeISBN,toISBN13} from './isbn.mjs';
import {readDaysOf} from './reading-days.mjs';
import {readMinutesOf,readingTimeLabel} from './reading-timer.mjs';
import {latestTime,nthLabel,oftenLabel,timesRead} from './readings.mjs';
export const READING_GOAL_MIN=1;
export const READING_GOAL_MAX=200;
export const READING_MONTHS=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
export const READING_MONTH_INITIALS=['J','F','M','A','M','J','J','A','S','O','N','D'];
export const SPINE_COLOUR_COUNT=10;

const DAY_MS=86400000;

// Dates are calendar days in the reader's own time zone, never UTC: a book finished at 00:30 on
// 1 January belongs to the new year.
export function localISODate(date=new Date()){
  const pad=n=>String(n).padStart(2,'0');
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
}
export function readingDate(value){
  const match=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(value||'').trim());
  if(!match)return '';
  const [year,month,day]=[Number(match[1]),Number(match[2]),Number(match[3])];
  const check=new Date(Date.UTC(year,month-1,day));
  if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day)return '';
  return `${match[1]}-${match[2]}-${match[3]}`;
}
function dayNumber(iso){const [year,month,day]=iso.split('-').map(Number);return Math.round(Date.UTC(year,month-1,day)/DAY_MS);}
export function readingYear(value){const iso=readingDate(value);return iso?Number(iso.slice(0,4)):0;}
// Counts both ends: started and finished on the same day is one day.
export function readingDays(from,to){
  const a=readingDate(from),b=readingDate(to);
  if(!a||!b)return 0;
  const days=dayNumber(b)-dayNumber(a)+1;
  return days>0?days:0;
}
// How long a book has been in progress, in words: "Vor 12 Tagen angefangen", or "Seit 12 Tagen" where there is little room.
// A start date in the future (a clock that is wrong, a trip across time zones) says nothing.
export function startedAgo(startedAt,today,short=false){
  const days=readingDays(startedAt,today)-1;
  if(days<0)return '';
  const when=days===0?'heute':days===1?'gestern':'';
  if(short)return `Seit ${when||`${formatReadingNumber(days)} Tagen`}`;
  return `${when?when[0].toUpperCase()+when.slice(1):`Vor ${formatReadingNumber(days)} Tagen`} angefangen`;
}
export function daysInYear(year){return (year%4===0&&year%100!==0)||year%400===0?366:365;}
export function dayOfYear(iso){const date=readingDate(iso);return date?dayNumber(date)-dayNumber(`${date.slice(0,4)}-01-01`)+1:0;}

export function formatReadingNumber(value){return String(Math.round(Number(value)||0)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');}
export function booksLabel(count){return `${formatReadingNumber(count)} ${count===1?'Buch':'Bücher'}`;}
export function formatReadingDay(value){const iso=readingDate(value);if(!iso)return '';const [,month,day]=iso.split('-').map(Number);return `${day}. ${READING_MONTHS[month-1]}`;}
export function formatReadingDate(value){const iso=readingDate(value);return iso?`${formatReadingDay(iso)} ${iso.slice(0,4)}`:'';}

function pageCount(book){const pages=Math.round(Number(String(book?.pages??'').replace(/[^\d.]/g,'')));return Number.isFinite(pages)&&pages>0?pages:0;}
function titleOf(book){return String(book?.title||'').trim()||'Ohne Titel';}
function authorsOf(book){return String(book?.authors||'').split(',').map(name=>name.trim()).filter(Boolean);}
export function readingBookPages(book){return pageCount(book);}

function spineHash(book){
  const text=titleOf(book)+'|'+String(book?.authors||'');
  let hash=0;
  for(let i=0;i<text.length;i++)hash=(hash*31+text.charCodeAt(i))>>>0;
  return hash;
}
export function spineColourIndex(book){return spineHash(book)%SPINE_COLOUR_COUNT;}
// Thicker books get wider spines; the height varies so a shelf does not look ruled. A long title needs the height for its two lines.
export function spineSize(book){
  const title=titleOf(book),long=title.length>17;
  const width=Math.max(long?42:30,Math.round(26+Math.min(pageCount(book)||300,1000)*0.028));
  // A title on one line needs about 7px a letter, so only short titles make short books.
  const least=Math.min(139,Math.max(114,title.length*7+20));
  const free=long?128+(title.length*7+spineColourIndex(book)*5)%22:least+(title.length*7+spineColourIndex(book)*5+(spineHash(book)>>>5))%(150-least);
  // A band, label or ribs sit above and below the title, so those books are never the shortest.
  const height=SPINE_BINDINGS.indexOf(spineBinding(book))>2?Math.max(free,134):free;
  const variation=height-128;
  return {width,height,miniWidth:Math.round(width*0.36),miniHeight:44+Math.round(variation*0.6),slotWidth:Math.round(width*0.5),slotHeight:Math.round(height*0.55)};
}
// How a spine is bound: most are plain or carry thin lines, a few have a band, a title label or raised bands.
// The three richer bindings take room from the title, so only short titles get them.
export const SPINE_BINDINGS=['plain','lines','double','band','label','ribs'];
export function spineBinding(book){
  const pick=(spineHash(book)>>>3)%10,roomy=titleOf(book).length<=12;
  if(pick>=7&&roomy)return SPINE_BINDINGS[pick-4];
  return SPINE_BINDINGS[pick%3];
}
// A shelf as it is drawn: after five to nine upright books one leans against its left neighbour,
// but never against a shorter book. Books are added at the end, so the ones already standing keep their place.
export const SPINE_LEAN_DEGREES=5;
export function shelfLayout(books){
  let upright=0,before=null;
  return (books||[]).map(book=>{
    const size=spineSize(book);
    const lean=!!before&&upright>=5+(spineHash(book)>>>9)%5&&before.height>=size.height-2;
    const gap=lean?Math.ceil(size.height*Math.sin(SPINE_LEAN_DEGREES*Math.PI/180))+1:0;
    upright=lean?0:upright+1;before=size;
    return {book,size,binding:spineBinding(book),lean,gap};
  });
}
// The year as a picture: the largest scale at which every book of the year fits a case of the given size.
// One row is SHELF_ROW high, as in the stylesheet. Only a very full year runs out of room; `left` counts what did not fit.
export const SHELF_ROW=172;
export function yearPictureLayout(books,{width,height,maxScale=3,minScale=0.4}={}){
  const spines=shelfLayout(books);
  const pack=inner=>{
    const rows=[[]];let x=0;
    spines.forEach(spine=>{
      const room=spine.size.width+spine.gap+1;
      if(x+room>inner&&rows[rows.length-1].length){rows.push([]);x=0;}
      rows[rows.length-1].push({...spine,x:x+spine.gap});x+=room;
    });
    return spines.length?rows:[];
  };
  for(let step=Math.round(maxScale*20);step>=Math.round(minScale*20);step--){
    const scale=step/20,rows=pack(width/scale);
    if(rows.length*SHELF_ROW*scale<=height)return {scale,rows,left:0};
  }
  const all=pack(width/minScale),rows=all.slice(0,Math.max(1,Math.floor(height/(SHELF_ROW*minScale))));
  return {scale:minScale,rows,left:all.slice(rows.length).reduce((sum,row)=>sum+row.length,0)};
}

function byDate(field){return (a,b)=>{const x=readingDate(a[field]),y=readingDate(b[field]);return x===y?titleOf(a).localeCompare(titleOf(b),'de'):x<y?-1:1;};}
export function currentlyReading(books){return (books||[]).filter(book=>book&&book.status==='reading').sort(byDate('startedAt'));}
// A book that was read several times is in here once for each of them (see readings.mjs), also while it is being read again.
export function readBooks(books){return (books||[]).flatMap(timesRead);}
export function readInYear(books,year){return readBooks(books).filter(book=>readingYear(book.finishedAt)===Number(year)).sort(byDate('finishedAt'));}
// Read books without a finish date belong to no year. They are listed separately so the date can be added.
export function readingShelves(books){
  const read=readBooks(books);
  const years=[...new Set(read.map(book=>readingYear(book.finishedAt)).filter(Boolean))].sort((a,b)=>b-a);
  return {
    total:read.length,
    years:years.map(year=>({year,books:readInYear(read,year)})),
    undated:read.filter(book=>!readingYear(book.finishedAt)).sort((a,b)=>titleOf(a).localeCompare(titleOf(b),'de'))
  };
}

// The reading time of some finished books, added up. Not every book was read with the timer, so it says how many have a time.
// Like the pages it belongs to the books, not to the days: a book counts where it was finished.
export function readingTime(books){
  const noted=(books||[]).filter(book=>readMinutesOf(book)>0),minutes=noted.reduce((sum,book)=>sum+readMinutesOf(book),0),total=(books||[]).length;
  return {minutes,noted:noted.length,label:minutes?readingTimeLabel(minutes):'',
    line:minutes?`${readingTimeLabel(minutes)} Lesezeit${noted.length<total?`, bei ${formatReadingNumber(noted.length)} von ${formatReadingNumber(total)} Büchern notiert`:''}`:'',
    most:noted.length>1?noted.reduce((best,book)=>readMinutesOf(book)>readMinutesOf(best)?book:best):null};
}

// In December the goal is about next year; the review always looks at the year before the goal year.
export function readingPeriods(today){
  const iso=readingDate(today)||localISODate();
  const year=Number(iso.slice(0,4)),month=Number(iso.slice(5,7));
  const goalYear=month===12?year+1:year;
  return {today:iso,year,month,isDecember:month===12,goalYear,reviewYear:goalYear-1,defaultSegment:month===12||month===1?'rueckblick':'ziel'};
}

export function yearReview(books,year){
  const read=readInYear(books,year);
  const previousCount=readInYear(books,year-1).length;
  const months=READING_MONTH_INITIALS.map((label,index)=>({label,name:READING_MONTHS[index],count:read.filter(book=>Number(readingDate(book.finishedAt).slice(5,7))===index+1).length}));
  const withPages=read.filter(book=>pageCount(book)>0);
  const thickest=withPages.length?withPages.reduce((best,book)=>pageCount(book)>pageCount(best)?book:best):null;
  const timed=read.map(book=>({book,days:readingDays(book.startedAt,book.finishedAt)})).filter(entry=>entry.days>0);
  let fastest=null,longest=null;
  if(timed.length>1){
    fastest=timed.reduce((best,entry)=>entry.days<best.days?entry:best);
    longest=timed.reduce((best,entry)=>entry.days>best.days?entry:best);
    if(longest.book===fastest.book||longest.days===fastest.days||(thickest&&longest.book===thickest))longest=null;
  }
  const byAuthor=new Map();
  // One book read twice does not make its author the most read one.
  const once=list=>list.filter((book,index)=>!book.id||list.findIndex(other=>other.id===book.id)===index);
  once(read).forEach(book=>{const name=authorsOf(book)[0];if(!name)return;if(!byAuthor.has(name))byAuthor.set(name,[]);byAuthor.get(name).push(book);});
  let topAuthor=null;
  byAuthor.forEach((list,name)=>{if(list.length>1&&(!topAuthor||list.length>topAuthor.books.length))topAuthor={name,books:list};});
  const difference=read.length-previousCount;
  const comparison=!previousCount?'':difference===0?`Genauso viele Bücher wie ${year-1}.`:`${booksLabel(Math.abs(difference))} ${difference>0?'mehr':'weniger'} als ${year-1}.`;
  return {year,books:read,count:read.length,pages:read.reduce((sum,book)=>sum+pageCount(book),0),time:readingTime(read),previousCount,comparison,months,thickest,fastest,longest,topAuthor,again:once(read.filter(book=>book.nth>1)),fiveStars:read.filter(book=>Number(book.rating)===5)};
}

// The short facts under the headline of the year picture, at most three, the plainest first.
export function yearPictureFacts(review){
  const facts=[],stars=review.fiveStars?.length||0,more=review.count-review.previousCount;
  if(review.pages>0)facts.push({value:formatReadingNumber(review.pages),label:'Seiten'});
  if(stars>0)facts.push({value:formatReadingNumber(stars),label:'mit fünf Sternen'});
  if(review.previousCount>0&&more>0)facts.push({value:formatReadingNumber(more),label:`mehr als ${review.year-1}`});
  else if(review.topAuthor)facts.push({value:formatReadingNumber(review.topAuthor.books.length),label:`von ${review.topAuthor.name}`});
  return facts.slice(0,3);
}
// The books finished in each month of the year, January first.
export function yearPictureMonths(books,year){
  const read=readInYear(books,year);
  return READING_MONTH_INITIALS.map((label,index)=>({label,name:READING_MONTHS[index],books:read.filter(book=>Number(readingDate(book.finishedAt).slice(5,7))===index+1)}));
}

// Minutes read in one go until `at`, split at midnight: [{day,minutes}], the earlier day first.
export function minutesByDay(minutes,at){
  if(!(minutes>0))return [];
  const end=new Date(at),today=localISODate(end),evening=new Date(end.getFullYear(),end.getMonth(),end.getDate()-1);
  const late=Math.min(minutes,Math.floor((at-new Date(end.getFullYear(),end.getMonth(),end.getDate()).getTime())/60000));
  return [{day:localISODate(evening),minutes:minutes-late},{day:today,minutes:late}].filter(part=>part.minutes>0);
}
// The reading days of all books: {"2026-12-26":[{book,minutes}]}, on each day the book read longest comes first.
function readDaysOfAll(books){
  const days={};
  (books||[]).forEach(book=>Object.entries(readDaysOf(book)).forEach(([day,minutes])=>{if(minutes&&readingDate(day))(days[day]||=[]).push({book,minutes});}));
  Object.values(days).forEach(read=>read.sort((a,b)=>b.minutes-a.minutes||titleOf(a.book).localeCompare(titleOf(b.book),'de')));
  return days;
}
// One month as a calendar, Monday first: `lead` empty places, then every day with what was read on it.
// null before the days were kept: an empty month would look like a month without reading. `since` is the first day that is
// known, given only in the month it belongs to.
const READING_WEEKDAYS=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
export function readingCalendar(books,month,today){
  const iso=readingDate(today)||localISODate(),read=readDaysOfAll(books),known=Object.keys(read).sort(),running=month===iso.slice(0,7);
  if(!running&&!(known.length&&month>=known[0].slice(0,7)&&month<=iso.slice(0,7)))return null;
  const [year,number]=month.split('-').map(Number),weekday=day=>new Date(Date.UTC(year,number-1,day)).getUTCDay();
  const days=Array.from({length:new Date(Date.UTC(year,number,0)).getUTCDate()},(_,index)=>{
    const date=`${month}-${String(index+1).padStart(2,'0')}`,books=read[date]||[],minutes=books.reduce((sum,entry)=>sum+entry.minutes,0);
    return {date,day:index+1,books,minutes,today:date===iso,ahead:date>iso,name:`${READING_WEEKDAYS[weekday(index+1)]}, ${formatReadingDay(date)}`};
  });
  const count=days.filter(day=>day.minutes).length,minutes=days.reduce((sum,day)=>sum+day.minutes,0),label=count?`An ${count===1?'einem Tag':`${count} Tagen`} gelesen`:'';
  return {days,lead:(weekday(1)+6)%7,count,minutes,label,since:known[0]?.startsWith(month)&&!known[0].endsWith('-01')?known[0]:'',
    line:count?`${label}.`:running?'Noch keine Sonne. Sie geht auf, sobald du eine Runde mit der Lesezeit liest.':'In diesem Monat ohne Lesezeit.'};
}

// The monthly look back. A month is written as "2026-12"; only months with a finished book or a reading day exist, the newest first.
export function readingMonths(books,today){
  const now=(readingDate(today)||localISODate()).slice(0,7);
  return [...new Set([...readBooks(books).map(book=>readingDate(book.finishedAt)),...Object.keys(readDaysOfAll(books))].map(day=>day.slice(0,7)).filter(month=>month&&month<=now))].sort().reverse();
}
export const LOOK_BACK_DAYS=7;
// The month shown on the Jetzt tab: in the first week of a month still the month before, so that it gets its look back;
// after that the running month, or the last one with something in it. '' while there is nothing to look back on.
export function lookBackMonth(books,today){
  const iso=readingDate(today)||localISODate(),months=readingMonths(books,iso),now=iso.slice(0,7);
  if(Number(iso.slice(8,10))<=LOOK_BACK_DAYS&&months.includes(monthBefore(now)))return monthBefore(now);
  return months[0]||'';
}
function monthBefore(month){const [year,index]=month.split('-').map(Number);return index===1?`${year-1}-12`:`${year}-${String(index-1).padStart(2,'0')}`;}
export function monthReview(books,month,today){
  const inMonth=key=>readBooks(books).filter(book=>readingDate(book.finishedAt).slice(0,7)===key).sort(byDate('finishedAt'));
  const iso=readingDate(today)||localISODate(),year=Number(month.slice(0,4)),name=READING_MONTHS[Number(month.slice(5,7))-1];
  const read=inMonth(month),before=monthBefore(month),previousCount=inMonth(before).length,running=month===iso.slice(0,7);
  const difference=read.length-previousCount,beforeName=READING_MONTHS[Number(before.slice(5,7))-1];
  // A month that is still running is never told that it is behind.
  const comparison=!previousCount||!read.length||(running&&difference<=0)?'':difference===0?`Genauso viele wie im ${beforeName}.`:`${booksLabel(Math.abs(difference))} ${difference>0?'mehr':'weniger'} als im ${beforeName}.`;
  const timed=read.map(book=>({book,days:readingDays(book.startedAt,book.finishedAt)})).filter(entry=>entry.days>0);
  const top=Math.max(0,...read.map(book=>clampRating(book.rating)));
  return {month,year,name,running,label:year===Number(iso.slice(0,4))?name:`${name} ${year}`,books:read,count:read.length,pages:read.reduce((sum,book)=>sum+pageCount(book),0),time:readingTime(read),comparison,
    // With one book there is nothing to compare, and a best book needs at least four stars.
    favourite:read.length>1&&top>=4&&read.filter(book=>clampRating(book.rating)===top).length===1?read.find(book=>clampRating(book.rating)===top):null,
    fastest:timed.length>1?timed.reduce((best,entry)=>entry.days<best.days?entry:best):null};
}

// The totals of a month: its finished books, their pages, and the time read with the timer on its days, whatever the book.
// Before the days were kept that time is not known, so it is left out rather than shown as nothing.
export function monthTotals(review,calendar){
  const totals=[],number=value=>[{value:formatReadingNumber(value)}];
  if(review.count>0)totals.push({key:'books',parts:number(review.count),label:review.count===1?'Buch':'Bücher'});
  if(review.pages>0)totals.push({key:'pages',parts:number(review.pages),label:review.pages===1?'Seite':'Seiten'});
  if(calendar){
    const hours=Math.floor(calendar.minutes/60),rest=calendar.minutes%60;
    totals.push({key:'time',parts:[...(hours?[{value:formatReadingNumber(hours),unit:'Std.'}]:[]),...(rest||!hours?[{value:String(rest),unit:'Min.'}]:[])],label:'mit dem Timer'});
  }
  return totals;
}
// The whole reading time of the books finished in a month is another number: it also holds minutes entered by hand and minutes
// from the months before. So it is a sentence about these books, never a total of the month.
export function monthBooksTime(review){
  const {noted,label}=review.time,total=review.count;
  if(!noted)return '';
  const who=noted<total?`${noted===1?'Eines':formatReadingNumber(noted)} der ${formatReadingNumber(total)} Bücher`:total===1?'Dieses Buch':'Diese Bücher';
  return `${who} ${noted===1?'brauchte':'brauchten'} insgesamt ${label.replace(/ /g,'\u00a0')}.`.replace('..','.');
}

// 0 means no goal. Anything above the maximum is capped.
export function clampReadingGoal(value){const goal=Math.round(Number(value));return Number.isFinite(goal)&&goal>=READING_GOAL_MIN?Math.min(READING_GOAL_MAX,goal):0;}
// Goals live in the settings as {"2027":24}, so they travel with backups like every other setting.
export function readingGoals(settings){
  const stored=settings&&typeof settings.readingGoals==='object'&&settings.readingGoals?settings.readingGoals:{};
  const goals={};
  Object.keys(stored).forEach(key=>{const goal=clampReadingGoal(stored[key]);if(/^\d{4}$/.test(key)&&goal)goals[key]=goal;});
  return goals;
}
export function readingGoalFor(settings,year){return readingGoals(settings)[String(year)]||0;}
export function withReadingGoal(settings,year,goal){
  const goals=readingGoals(settings),clean=clampReadingGoal(goal);
  if(clean)goals[String(year)]=clean;else delete goals[String(year)];
  return {...(settings||{}),readingGoals:goals};
}
export function goalPace(goal){const days=Math.round(365/Math.max(1,goal));return days<=1?'Etwa jeden Tag ein Buch.':`Etwa alle ${days} Tage ein Buch.`;}
export function suggestedReadingGoal(books,year){return clampReadingGoal(readInYear(books,year-1).length)||12;}
// plan is the short answer to "am I on pace?"; the Jetzt tab shows it next to the year's count.
export function goalProgress({goal,done,year,today}){
  const iso=readingDate(today)||localISODate(),currentYear=Number(iso.slice(0,4));
  const remaining=Math.max(0,goal-done);
  if(year>currentYear)return {state:'planned',goal,done,remaining,headline:`${booksLabel(goal)} für ${year}`,detail:'Zählt ab 1. Januar. Jedes fertige Buch füllt einen Platz.'};
  const headline=`${formatReadingNumber(done)} von ${goal===1?'1 Buch':`${formatReadingNumber(goal)} Büchern`}`;
  if(remaining===0)return {state:'reached',goal,done,remaining,headline,plan:'Ziel erreicht.',detail:done>goal?`Ziel erreicht. ${booksLabel(done-goal)} mehr als geplant.`:'Ziel erreicht.'};
  if(year<currentYear)return {state:'past',goal,done,remaining,headline,detail:`${booksLabel(remaining)} haben gefehlt.`};
  const length=daysInYear(year),day=dayOfYear(iso);
  const expected=Math.floor(goal*day/length),lead=done-expected;
  const daysLeft=length-day;
  const every=Math.max(1,Math.round(daysLeft/remaining));
  const plan=lead===0?'Du liegst genau im Plan.':`${booksLabel(Math.abs(lead))} ${lead>0?'vor':'hinter'} dem Plan.`;
  const pace=daysLeft<1?`Noch ${booksLabel(remaining)} bis Jahresende.`:every<=1?`Noch ${booksLabel(remaining)}, etwa jeden Tag eins.`:`Noch ${booksLabel(remaining)}, etwa alle ${every} Tage eins.`;
  return {state:'running',goal,done,remaining,expected,lead,headline,plan,detail:`${plan} ${pace}`};
}

export function searchText(value){return String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss');}
const START_ORDER={want:0,dnf:1,unread:2};
const QUEUE_ORDER={unread:0,dnf:0};
// Books that can be started: on the "Als Nächstes" list, put aside, or simply unread.
export function startCandidates(books,query='',limit=40){return candidates(books,query,limit,START_ORDER,['read','reading']);}
// Books that can be put on the "Als Nächstes" list: everything unread that is not on it yet.
export function queueCandidates(books,query='',limit=40){return candidates(books,query,limit,QUEUE_ORDER,['read','reading','want']);}
function candidates(books,query,limit,order,knownStatuses){
  const words=searchText(query).split(/\s+/).filter(Boolean);
  // An ISBN may be typed with spaces or hyphens.
  const typedNumber=String(query||'').replace(/[\s-]/g,'').toLowerCase();const number=/^\d{9,12}[\dx]$/.test(typedNumber)?typedNumber:'';
  const fits=book=>{if(number&&String(book.isbn||'').replace(/[\s-]/g,'').toLowerCase().includes(number))return true;const text=searchText(`${book.title||''} ${book.authors||''} ${book.isbn||''}`);return words.every(word=>text.includes(word));};
  const matches=(books||[]).filter(book=>book&&Object.prototype.hasOwnProperty.call(order,book.status)).filter(fits);
  // Books on the "Als Nächstes" list keep their place in it; everything else is sorted by title.
  const place=new Map(upNext(books).map((book,index)=>[book,index]));
  matches.sort((a,b)=>order[a.status]-order[b.status]||(place.get(a)??0)-(place.get(b)??0)||titleOf(a).localeCompare(titleOf(b),'de'));
  // A typed title can also be a book that is already read, being read or on the list; the sheet says so instead of offering a duplicate.
  const known=words.length?(books||[]).filter(book=>book&&knownStatuses.includes(book.status)).filter(fits):[];
  const exact=searchText(query).trim();
  return {total:matches.length,books:matches.slice(0,limit),known,knownExact:known.some(book=>searchText(book.title).trim()===exact)};
}

// "Als Nächstes": the books marked "Want to read", in the order they were put on the list. A book that got
// the mark in the full catalogue before the list existed has no place of its own and keeps the order it was added in.
function queueStamp(value){const ms=Date.parse(String(value||''));return Number.isFinite(ms)?new Date(ms).toISOString():'';}
function queueKey(book){return queueStamp(book?.queuedAt)||queueStamp(book?.addedAt)||'9999-12-31T00:00:00.000Z';}
export function upNext(books){
  return (books||[]).filter(book=>book&&book.status==='want').sort((a,b)=>{const x=queueKey(a),y=queueKey(b);return x===y?titleOf(a).localeCompare(titleOf(b),'de'):x<y?-1:1;});
}
export function queuePatch(now=new Date()){return {status:'want',queuedAt:queueStamp(now)||new Date().toISOString()};}
// The first place is one second ahead of the book that is first now.
export function queueFirstPatch(books,book,now=new Date()){
  const first=upNext(books).find(other=>other.id!==book?.id);
  if(!first)return queuePatch(now);
  return {status:'want',queuedAt:new Date(Math.min(Date.parse(queueKey(first)),Date.parse(queuePatch(now).queuedAt))-1000).toISOString()};
}
export function unqueuePatch(){return {status:'unread',queuedAt:''};}

// "Such eins aus": suggestions for the next book, each with its reason, in the order they are offered.
// They come from the "Als Nächstes" list; with fewer than two books on it there is nothing to choose from, so the unread books join in.
// `seed` (0 to 1) shuffles them: the same seed gives the same order, so the draw can be tested.
export const PICK_SHORT_PAGES=220;
export const PICK_LONG_PAGES=600;
export function pickPool(books){
  const listed=upNext(books);
  if(listed.length>1)return listed;
  return [...listed,...(books||[]).filter(book=>book&&book.status==='unread'&&!NO_TITLE.has(searchText(book.title).trim()))];
}
export function nextPicks(books,seed=0){
  const pool=shuffled(pickPool(books),seed),liked=readBooks(books).filter(book=>clampRating(book.rating)>=4);
  const picks=[],take=(book,reason)=>{if(book&&!picks.some(pick=>pick.book===book))picks.push({book,reason});};
  const byPages=order=>(a,b)=>order*(pageCount(a)-pageCount(b));
  const reasons=[
    ()=>{for(const book of pool){const other=likedBefore(liked,book);if(other)return take(book,`Von ${String(book.authors).trim()} hat dir schon „${titleOf(other)}“ gefallen.`);}},
    ()=>{const book=pool.filter(entry=>pageCount(entry)>0&&pageCount(entry)<=PICK_SHORT_PAGES).sort(byPages(1))[0];take(book,'Schnell gelesen, wenn du wenig Zeit hast.');},
    ()=>{const book=pool.filter(entry=>pageCount(entry)>=PICK_LONG_PAGES).sort(byPages(-1))[0];take(book,'Ein dickes Buch für lange Abende.');}
  ];
  shuffled(reasons,seed).forEach(reason=>reason());
  pool.forEach(book=>take(book,'Zufällig gezogen.'));
  return picks;
}
function likedBefore(liked,book){return nameWords(book.authors).length?liked.find(other=>nameWords(other.authors).length&&workKey(other.title)!==workKey(book.title)&&authorsAgree(other.authors,book.authors)):undefined;}
function shuffled(list,seed){
  const result=[...list];let state=Math.floor((Number(seed)||0)*4294967296)>>>0;
  const next=()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
  for(let index=result.length-1;index>0;index--){const other=Math.floor(next()*(index+1));[result[index],result[other]]=[result[other],result[index]];}
  return result;
}

// Changes are small patches on top of the saved book, so nothing else about the copy is touched.
export function startReadingPatch(today){return {status:'reading',startedAt:readingDate(today)||localISODate()};}
// A started book leaves the "Als Nächstes" list, so its place there goes too.
export function startBookPatch(book,today){return book?.queuedAt?{...startReadingPatch(today),queuedAt:''}:startReadingPatch(today);}
export function finishReadingPatch(book,finishedAt,rating){
  const patch={status:'read',finishedAt:readingDate(finishedAt),rating:clampRating(rating)};
  // A finish date before the start date shows that the start is wrong. It is dropped, not moved: a book is not read in one day by a correction.
  if(patch.finishedAt&&readingDate(book?.startedAt)>patch.finishedAt)patch.startedAt='';
  if(book?.queuedAt)patch.queuedAt='';
  if(book?.status!=='read')patch.readCount=(Number(book?.readCount)||0)+1;
  else if(!Number(book?.readCount))patch.readCount=1;
  return patch;
}
export function putAsidePatch(){return {status:'dnf'};}
// Marked as finished by mistake: back among the books in progress, and this reading does not count.
export function reopenPatch(book){return {status:'reading',finishedAt:'',readCount:Math.max(0,(Number(book?.readCount)||1)-1)};}
// Title, author and pages as typed. A book that now has a title is no longer waiting to be identified.
export function detailsPatch(book,{title,authors,pages}){
  const typed={title:String(title||'').trim(),authors:String(authors||'').trim(),pages:String(pages||'').replace(/\D/g,'').replace(/^0+/,'')},patch={};
  Object.entries(typed).forEach(([key,value])=>{if(value!==String(book?.[key]??'').trim())patch[key]=value;});
  if(patch.title&&book?.needsIdentification)patch.needsIdentification=false;
  return patch;
}
// The values a patch replaces, so a change can be taken back.
export function revertPatch(book,patch){const previous={};Object.keys(patch||{}).forEach(key=>{previous[key]=book?.[key]??'';});return previous;}
export function clampRating(value){const rating=Math.round(Number(value)||0);return Math.max(0,Math.min(5,rating));}

// Bookshop check: is the book in my hand already in the catalogue?
// `same` are copies with this very ISBN. `other` are copies of the same title under another ISBN, the usual trap with
// paperback and hardcover. Without a title (no lookup, no network) only `same` can be told.
function isbn13Of(value){const isbn=normalizeISBN(value);return isbn&&isValidISBN(isbn)?toISBN13(isbn):'';}
// The title without its subtitle ("Der Zauberberg: Roman"); placeholder titles of unidentified books never match each other.
const NO_TITLE=new Set(['','ohne titel','unidentified book','untitled book','buch ohne titel']);
export function workKey(title){const key=searchText(String(title||'').split(/[:(]|\. | [-–—] /)[0]).replace(/[^a-z0-9]+/g,' ').trim();return NO_TITLE.has(key)?'':key;}
function nameWords(authors){return searchText(authors).split(/[^a-z0-9]+/).filter(word=>word.length>2);}
// Two author lines agree when every name word of the shorter one is in the longer one: "Mann, Thomas" and "Thomas Mann" agree,
// "Thomas Mann" and "Thomas Bernhard" do not. A missing author never speaks against a match.
export function authorsAgree(a,b){const first=nameWords(a),second=nameWords(b);if(!first.length||!second.length)return true;const [few,many]=first.length<=second.length?[first,second]:[second,first];return few.every(word=>many.includes(word));}
const SHOP_ORDER={reading:0,unread:1,reference:1,dnf:2,read:3,want:4};
export function shopCheck(books,{isbn='',title='',authors=''}={}){
  const all=(books||[]).filter(Boolean),code=isbn13Of(isbn);
  const byStatus=(a,b)=>(SHOP_ORDER[a.status]??1)-(SHOP_ORDER[b.status]??1);
  const same=code?all.filter(book=>isbn13Of(book.isbn)===code).sort(byStatus):[];
  // A copy with this ISBN names the work even when no title was looked up, so its other editions are found without the network.
  const named=workKey(title)?{title,authors}:same.find(book=>workKey(book.title))||{title:'',authors:''};
  const key=workKey(named.title);
  const other=key?all.filter(book=>!same.includes(book)&&workKey(book.title)===key&&authorsAgree(book.authors,named.authors)).sort(byStatus):[];
  // A book that is only on the "Als Nächstes" list is wanted, not yet standing on a shelf. A copy at home counts first, in whatever edition.
  const home=book=>book.status!=='want';
  const verdict=same.some(home)?'owned':other.some(home)?'edition':same.length||other.length?'listed':'new';
  return {isbn:code,verdict,same,other};
}
export function shopHeadline(verdict,titleKnown=true){return verdict==='owned'?'Hast du schon':verdict==='edition'?'Hast du in einer anderen Ausgabe':verdict==='listed'?'Steht auf deiner Liste':titleKnown?'Noch nicht bei dir':'Diese Ausgabe hast du nicht';}
// One line on where a book of mine stands: read when and how liked, being read, on the list, or just in the catalogue.
export function shopStatus(book,books){
  const status=book?.status,times=timesRead(book);
  if(status==='reading')return `Liest du gerade${times.length?` ${nthLabel(latestTime(book).nth).replace('Zum','zum')}`:''}`;
  if(status==='want'){const place=upNext(books).indexOf(book)+1;return place?`Auf deiner Liste, Platz ${place}`:'Auf deiner Liste';}
  if(times.length){
    const last=times[times.length-1],year=readingYear(last.finishedAt),stars=Math.round(Number(last.rating)||0);
    return `${times.length>1?`${oftenLabel(times.length)} gelesen${year?', zuletzt '+year:''}`:`Gelesen${year?' '+year:''}`}${stars>0?`, ${stars} ${stars===1?'Stern':'Sterne'}`:''}`;
  }
  if(status==='dnf')return 'Im Katalog, weggelegt';
  return 'Im Katalog, ungelesen';
}
// The search on the "Gelesen" page: the read books that fit, newest first, and apart from them everything else that fits.
// A book that is being read again was read, too.
export function ownSearch(books,query,limit=30){
  if(!String(query||'').trim())return {read:[],other:[],total:0,more:0};
  const last=new Map(),found=candidates(books,query,Infinity,{reading:0,want:1,read:2,unread:2,dnf:2,reference:2},[]).books;
  found.forEach(book=>{const time=timesRead(book).pop();if(time)last.set(book,time);});
  const read=[...last.keys()].sort((a,b)=>byDate('finishedAt')(last.get(b),last.get(a))),other=found.filter(book=>!last.has(book));
  const total=read.length+other.length,shown=read.slice(0,limit);
  return {read:shown,other:other.slice(0,limit-shown.length),total,more:Math.max(0,total-limit)};
}
// Typing a title or an author in the shop searches every book, whatever its state.
export function shopSearch(books,query,limit=8){
  if(!String(query||'').trim())return {total:0,books:[]};
  const found=candidates(books,query,limit,{reading:0,unread:1,reference:1,dnf:2,read:3,want:4},[]);
  return {total:found.total,books:found.books};
}
