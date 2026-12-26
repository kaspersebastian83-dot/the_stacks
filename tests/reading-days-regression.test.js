#!/usr/bin/env node
'use strict';

// The days a book was read on: noted by the timer, corrected by hand, merged by the sync, shown as a calendar.
// Midnight is the reader's own, so the checks run in a fixed time zone with summer time.
process.env.TZ='Europe/Berlin';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');

(async()=>{
  const days=await import('../src/core/reading-days.mjs'),reading=await import('../src/core/reading.mjs'),timer=await import('../src/core/reading-timer.mjs'),sync=await import('../src/core/library-sync.mjs');

  // Which day the minutes belong to.
  const at=(...when)=>new Date(...when).getTime();
  assert.deepEqual(reading.minutesByDay(25,at(2026,11,26,21,0)),[{day:'2026-12-26',minutes:25}]);
  assert.deepEqual(reading.minutesByDay(25,at(2026,11,31,24,10)),[{day:'2026-12-31',minutes:15},{day:'2027-01-01',minutes:10}],'A round over midnight belongs to both days');
  assert.deepEqual(reading.minutesByDay(25,at(2026,11,26,24,0,30)),[{day:'2026-12-26',minutes:25}],'Seconds after midnight are no reading day');
  assert.deepEqual(reading.minutesByDay(10,at(2026,2,29,3,5)),[{day:'2026-03-29',minutes:10}],'The night the clocks change');
  assert.deepEqual(reading.minutesByDay(0,at(2026,11,26)),[]);

  // Onto the copy, together with the minutes.
  let book={id:'k',title:'Krabat',status:'reading',readMinutes:100};
  book={...book,...timer.addMinutesPatch(book,25,'2026-12-26')};book={...book,...timer.addMinutesPatch(book,5,'2026-12-26')};book={...book,...timer.addMinutesPatch(book,20,'2026-12-27')};
  assert.equal(book.readMinutes,150);assert.deepEqual(book.readDays,{'2026-12-26':30,'2026-12-27':20});
  assert.ok(!('readDays' in timer.addMinutesPatch(book,5)),'A note of an older version has minutes but no day');
  assert.deepEqual(days.readDaysOf({readDays:{'2026-12-26':'7','2026-13-01':5,junk:1,'2026-12-01':-3}}),{'2026-12-01':0,'2026-12-26':7});
  for(const broken of [null,[],'x',7])assert.deepEqual(days.readDaysOf({readDays:broken}),{});

  // Corrected by hand: the days fit into the total again, the latest gives way first and leaves its mark.
  assert.deepEqual(days.fitDaysPatch(book,60),{},'What was read before the days were kept goes first');
  assert.deepEqual(days.fitDaysPatch(book,35),{readDays:{'2026-12-26':30,'2026-12-27':5}});
  assert.deepEqual(days.fitDaysPatch(book,10),{readDays:{'2026-12-26':10,'2026-12-27':0}});

  // The way from the timer: the day travels with the note, also when it is paid much later.
  const {createMinutesLedger}=await import('../src/core/reading-minutes.mjs');
  let notes=[],counted=[],saved=false,shown=0;const added=[];
  const ledger=createMinutesLedger({read:()=>JSON.parse(JSON.stringify(notes)),write:list=>{notes=list;},readCounted:()=>counted,writeCounted:list=>{counted=list;},ready:async()=>saved,minutesOf:()=>shown,add:(id,minutes,day)=>{shown+=minutes;added.push([minutes,day]);}});
  await ledger.owe('k',15,'s',15,'2026-12-31');await ledger.owe('k',10,'s',25,'2027-01-01');
  assert.equal(notes.length,2);saved=true;await ledger.settle();
  assert.deepEqual([added,notes],[[[15,'2026-12-31'],[10,'2027-01-01']],[]]);
  await ledger.owe('k',15,'s',15,'2026-12-31');await ledger.owe('k',10,'s',25,'2027-01-01');assert.equal(added.length,2,'A second tab does not count the two halves again');

  // Two devices. Whoever asks, both come to the same answer, and asking again changes nothing.
  const merge=(a,b)=>{
    const one=days.mergeReadDays(a,b),two=days.mergeReadDays(b,a);assert.deepEqual(one,two);
    assert.deepEqual(days.mergeReadDays({...a,readDays:one.days},b).days,one.days);return one;
  };
  assert.deepEqual(merge({readDays:{'2026-12-26':25}},{readDays:{'2026-12-26':50,'2026-12-27':10}}),{days:{'2026-12-26':50,'2026-12-27':10},least:60});
  assert.deepEqual(merge({readDays:{'2026-12-26':25,'2026-12-27':0},readMinutesSetAt:'2026-12-28T10:00:00.000Z'},{readDays:{'2026-12-26':25,'2026-12-27':40,'2026-12-28':5}}),{days:{'2026-12-26':25,'2026-12-27':0,'2026-12-28':5},least:30},'A day taken away by hand does not come back');
  const library=(patch,updatedAt)=>({catalog:{works:[{id:'w',title:'Krabat'}],editions:[{id:'e',workId:'w'}],copies:[{id:'c',workId:'w',editionId:'e',status:'reading',readMinutes:100,...patch,updatedAt}]},collections:[],savedViews:[],readingGoals:{}});
  const T1='2026-12-26T20:00:00.000Z',T2='2026-12-27T20:00:00.000Z',before=library({},T1),base=sync.libraryFingerprint(before);
  const copy=(local,remote,from=base)=>sync.mergeLibraries({base:from,local,remote}).catalog.copies[0];
  const phone=library({readMinutes:125,readDays:{'2026-12-26':25}},T1),tablet=library({readMinutes:130,readDays:{'2026-12-27':30}},T2),rated=library({rating:4},T2);
  assert.deepEqual(copy(before,phone).readDays,{'2026-12-26':25},'The day arrives on the other device');
  for(const [a,b] of [[phone,tablet],[tablet,phone]]){const both=copy(a,b);assert.deepEqual(both.readDays,{'2026-12-26':25,'2026-12-27':30});assert.equal(both.readMinutes,130);}
  for(const [a,b] of [[phone,rated],[rated,phone]]){const both=copy(a,b);assert.deepEqual([both.rating,both.readMinutes,both.readDays],[4,125,{'2026-12-26':25}]);}
  const freshPhone=library({readMinutes:25,readDays:{'2026-12-26':25}},T1),freshTablet=library({readMinutes:30,readDays:{'2026-12-27':30}},T2);
  assert.equal(copy(freshPhone,freshTablet).readMinutes,55,'The total is never less than its days');
  // Corrected on one device while the other one reads on: the new day counts on top, and a second sync changes nothing more.
  const wrong=library({readMinutes:125,readDays:{'2026-12-26':25}},T1),wrongBase=sync.libraryFingerprint(wrong);
  const right=library({readMinutes:10,readMinutesSetAt:T2,readDays:{'2026-12-26':10}},T2),onward=library({readMinutes:150,readDays:{'2026-12-26':25,'2026-12-27':25}},T2);
  for(const [a,b] of [[right,onward],[onward,right]]){
    const both=copy(a,b,wrongBase);assert.deepEqual([both.readMinutes,both.readDays,both.readMinutesSetAt],[35,{'2026-12-26':10,'2026-12-27':25},T2]);
    const merged=library({...both},T2);for(const [c,d] of [[merged,right],[right,merged]])assert.equal(copy(c,d,wrongBase).readMinutes,35);
  }
  // A window that still runs an older version writes the file without the days.
  const older=library({readMinutes:125,rating:5},T2),known=sync.libraryFingerprint(phone),repaired=copy(phone,older,known);
  assert.deepEqual([repaired.rating,repaired.readMinutes,repaired.readDays],[5,125,{'2026-12-26':25}]);
  assert.ok(!('readDays' in copy(before,rated)),'A book without days gets no field from a merge');

  // The calendar.
  const shelf=[{id:'k',title:'Krabat',status:'reading',readDays:{'2026-12-26':25,'2026-12-27':0,'2027-02-28':10}},{id:'m',title:'Momo',status:'read',finishedAt:'2026-11-05',readDays:{'2026-12-26':40,'2026-12-28':5}}];
  const december=reading.readingCalendar(shelf,'2026-12','2026-12-28');
  assert.deepEqual([december.days.length,december.lead,december.count,december.minutes,december.since],[31,1,2,70,'2026-12-26'],'1 December 2026 is a Tuesday');
  assert.equal(december.line,'An 2 Tagen gelesen.','The time stands in the totals');
  assert.deepEqual(december.days[25].books.map(entry=>[entry.book.id,entry.minutes]),[['m',40],['k',25]]);
  assert.equal(december.days[25].name,'Samstag, 26. Dezember');
  assert.deepEqual([26,27,28].map(index=>[december.days[index].minutes,december.days[index].today,december.days[index].ahead]),[[0,false,false],[5,true,false],[0,false,true]]);
  assert.equal(reading.readingCalendar(shelf,'2026-11','2026-12-28'),null,'Before the days were kept nothing is known, so nothing is shown');
  assert.equal(reading.readingCalendar(shelf,'2027-01','2027-03-02').line,'In diesem Monat ohne Lesezeit.');
  const february=reading.readingCalendar(shelf,'2027-02','2027-03-02');assert.deepEqual([february.days.length,february.lead,february.since,february.line],[28,0,'','An einem Tag gelesen.']);
  const empty=reading.readingCalendar([],'2026-12','2026-12-26');assert.equal(empty.count,0);assert.match(empty.line,/^Noch keine Sonne/);
  assert.deepEqual(reading.readingMonths(shelf,'2027-03-02'),['2027-02','2026-12','2026-11'],'A month with reading days has its look back too');
  assert.equal(reading.lookBackMonth(shelf,'2026-12-28'),'2026-12');

  // The totals of the month: finished books, their pages, and the timer's minutes on its days, also of books still being read.
  const spoken=(list,month,today)=>{const calendar=reading.readingCalendar(list,month,today);return reading.monthTotals(reading.monthReview(list,month,today),calendar).map(total=>`${total.parts.map(part=>[part.value,part.unit].filter(Boolean).join(' ')).join(' ')} ${total.label}`);};
  const done={id:'d',title:'Lapvona',status:'read',finishedAt:'2026-12-20',pages:'313',readMinutes:500},long={id:'l',title:'Tschick',status:'read',finishedAt:'2026-12-21',pages:'1000',readMinutes:0,readDays:{'2026-12-27':900}};
  assert.deepEqual(spoken([...shelf,done],'2026-12','2026-12-28'),['1 Buch','313 Seiten','1 Std. 10 Min. mit dem Timer'],'The 500 minutes of the finished book have no day, so they are not part of the month');
  assert.deepEqual(spoken([...shelf,done,long],'2026-12','2026-12-28'),['2 Bücher','1.313 Seiten','16 Std. 10 Min. mit dem Timer']);
  assert.deepEqual(spoken([done,long],'2026-12','2026-12-28')[2],'15 Std. mit dem Timer');
  assert.deepEqual(spoken([done],'2026-12','2026-12-26'),['1 Buch','313 Seiten','0 Min. mit dem Timer'],'This month without a round yet');
  assert.deepEqual(spoken(shelf,'2027-02','2027-03-02'),['10 Min. mit dem Timer'],'A month without a finished book');
  assert.deepEqual(spoken(shelf,'2026-11','2026-12-28'),['1 Buch'],'Neither pages nor time are known, so neither is claimed to be zero');
  const booksTime=list=>reading.monthBooksTime(reading.monthReview(list,'2026-12','2026-12-28'));
  assert.equal(booksTime([done]),'Dieses Buch brauchte insgesamt 8\u00a0Std.\u00a020\u00a0Min.');
  assert.equal(booksTime([done,{...long,readMinutes:900}]),'Diese Bücher brauchten insgesamt 23\u00a0Std.\u00a020\u00a0Min.');
  assert.equal(booksTime([done,long]),'Eines der 2 Bücher brauchte insgesamt 8\u00a0Std.\u00a020\u00a0Min.');
  assert.equal(booksTime([long]),'','Without a noted time nothing is said');

  // The timer notes the day on which the reading stopped, and what ran out before a tap is noted before the next stretch.
  const hook=fs.readFileSync(path.join(root,'src/mobile/ReadingTimer.jsx'),'utf8');
  assert.ok(hook.includes('minutesByDay(minutes,Math.min(now,value.since))')&&hook.includes('if(ended!==current)commit(ended,now);'));

  console.log('Reading days regression checks passed: midnight, corrections, two devices, and the calendar.');
})().catch(error=>{console.error(error);process.exit(1);});
