#!/usr/bin/env node
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');

(async()=>{
  const b=await import('../src/core/bookmark.mjs'),t=await import('../src/core/reading-timer.mjs');
  const T0=Date.parse('2026-12-26T19:00:00.000Z'),MIN=60000,at=ms=>new Date(ms).toISOString();
  const book={id:'g',status:'reading',readMinutes:25};
  const put=(copy,page,now=T0)=>({...copy,...b.bookmarkPatch(copy,page,now)});

  // Only a page number, nothing else, and no book has one until it is typed.
  assert.deepEqual([b.bookmarkOf(book),b.isBookmarkCurrent(book),b.bookmarkWords(book),b.bookmarkOf(undefined),b.isBookmarkCurrent(undefined)],['',false,'','',false]);
  assert.deepEqual(b.bookmarkPatch(book,''),{},'Leaving the field empty leaves nothing behind');
  assert.deepEqual(b.bookmarkPatch(book,'S. 0212 ',T0),{bookmark:{page:'212',at:at(T0),minutes:25}});
  assert.deepEqual(b.bookmarkPatch(book,'0'),{});
  for(const odd of ['212',{page:'212'},[],7])assert.equal(b.bookmarkOf({...book,bookmark:odd}),'');

  // It is the place to go on from until the timer has counted more reading.
  const marked=put(book,'212');
  assert.equal(b.bookmarkWords(marked),'Weiter auf Seite 212');
  const readOn={...marked,...t.addMinutesPatch(marked,25,'2026-12-26')};
  assert.equal(b.isBookmarkCurrent(readOn),false);assert.equal(b.bookmarkWords(readOn),'Lesezeichen auf Seite 212','Read on without a new page: it no longer says to go on there');
  assert.equal(b.bookmarkWords(put(readOn,'240',T0+1)),'Weiter auf Seite 240');
  assert.equal(b.isBookmarkCurrent(put(readOn,'212',T0+1)),true,'The same page typed again counts as said again');
  assert.deepEqual(b.bookmarkPatch(marked,'212',T0+5),{},'Nothing new, nothing to save');
  assert.ok(put(marked,'230',T0-MIN).bookmark.at>marked.bookmark.at,'A clock that was set back does not make the new bookmark the older one');
  const out=put(marked,'',T0+1);
  assert.deepEqual([out.bookmark.page,b.bookmarkOf(out)],['',''],'Taken out, with the moment kept for the sync');
  assert.equal(b.bookmarkOf({...marked,status:'read'}),'','A finished book has no place to go on from');
  assert.equal(b.bookmarkOf({...marked,status:'dnf'}),'212','A book put aside keeps it');
  assert.equal(b.laterBookmark(null,marked.bookmark,undefined,out.bookmark),out.bookmark);assert.equal(b.laterBookmark(null,{}),null);

  // The timer: before a round and in its first minute, then the round is counted as before.
  const start=t.startTimer({id:'s',bookId:'g',title:'Austerlitz',focus:25,rest:5},T0);
  assert.equal(t.timerWords(start,T0+30000,'212').plate,'Weiter auf Seite 212');
  assert.equal(t.timerWords(start,T0+MIN,'212').plate,'Runde 1 von 4');
  assert.equal(t.timerWords(start,T0).plate,'Runde 1 von 4','Without a bookmark nothing changes');
  assert.equal(t.timerWords(t.setRoundTimer(start,40,T0+10*MIN),T0+10*MIN,'212').plate,'Runde 1 von 4','Setting the hand does not greet again');
  const done=t.advanceTimer(start,T0+25*MIN),ready=t.advanceTimer(t.restTimer(done,T0+25*MIN),T0+30*MIN);
  assert.equal(t.timerWords(ready,T0+30*MIN,'212').line,'Die Pause ist vorbei. Weiter auf Seite 212, wenn du tippst.');
  assert.equal(t.timerWords(t.nextRoundTimer(ready,T0+30*MIN),T0+30*MIN,'212').plate,'Weiter auf Seite 212');
  assert.equal(t.timerWords(t.readOnTimer(done,T0+25*MIN),T0+25*MIN,'212').plate,'Runde 1 von 4','The five extra minutes are not a new start');

  // The app.
  const app=fs.readFileSync(path.join(root,'src/App.jsx'),'utf8'),timer=fs.readFileSync(path.join(root,'src/mobile/ReadingTimer.jsx'),'utf8');
  assert.ok(app.includes("returnedDate:'',bookmark:null,startedAt:''"),'A second physical copy starts without a bookmark');
  assert.ok(app.includes("bookmark:laterBookmark(...all.map(b=>b.bookmark)),"),'Merged duplicates keep the later bookmark');
  assert.ok(app.includes("if(b.status!=='read'&&booksRef.current.find(x=>x.id===b.id)?.status==='read')b={...b,...bookmarkPatch(b,'')};"),'Reading a book again starts without the old bookmark');
  assert.ok(app.includes('readDays:current.readDays,bookmark:current.bookmark,'),'Moving a copy to another edition keeps the bookmark');
  assert.ok(timer.includes("(timer.phase==='done'||timer.phase==='summary')&&<BookmarkField"),'The field is there only when a round or a sitting is over');

  console.log('Bookmark regression checks passed: setting, going stale, taking out, and the greeting of the timer.');
})().catch(error=>{console.error(error);process.exit(1);});
