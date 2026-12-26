import React,{useEffect,useRef,useState} from "react";
import {advanceTimer,creditTimer,holdTimer,isTimerForgotten,isTimerRunning,nextRoundTimer,readOnTimer,restTimer,restoreTimer,resumeTimer,setRoundTimer,setRoundWords,startTimer,stopTimer,timerChoice,timerClock,timerDue,timerLeft,timerLengths,timerWords} from "../core/reading-timer.mjs";
import {createMinutesLedger} from "../core/reading-minutes.mjs";
import {minutesByDay} from "../core/reading.mjs";
import {bookmarkOf,bookmarkPage,isBookmarkCurrent} from "../core/bookmark.mjs";
import {ReadingClock} from "./ReadingClock.jsx";

// The reading timer ("Lesezeit"): the sitting in progress, the screen that shows it, the gong and keeping the phone awake.
// A sitting belongs to this device. Only its minutes go to the book, and from there to the other devices.

const TIMER_KEY='bookCatalog:readingTimer:v1';
function loadStored(){try{const stored=JSON.parse(localStorage.getItem(TIMER_KEY)||'{}');return stored&&typeof stored==='object'?stored:{};}catch{return {};}}
function saveStored(choice,timer){try{localStorage.setItem(TIMER_KEY,JSON.stringify({choice,timer}));return true;}catch{return false;/* Private mode or a full store: the sitting then lives only as long as the page. */}}

// Minutes on their way into a book (see reading-minutes.mjs). Without storage they are only remembered while the page is open.
function storedList(key){
  let kept=null;
  return {
    read(){if(kept)return kept;try{return JSON.parse(localStorage.getItem(key)||'[]');}catch{return [];}},
    write(list){try{if(list.length)localStorage.setItem(key,JSON.stringify(list));else localStorage.removeItem(key);kept=null;}catch{kept=list;}}
  };
}
const owedNotes=storedList('bookCatalog:readingMinutes:v1'),countedSittings=storedList('bookCatalog:readingCounted:v1');
const oneTab=task=>navigator.locks?navigator.locks.request('the-stacks-reading-minutes',task):task();

// A soft gong from three sine tones. The phone only allows sound that a tap has unlocked, so every tap on the timer prepares it.
let audio=null;
function unlockSound(){try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();if(audio.state!=='running')audio.resume()?.catch?.(()=>{});}catch{audio=null;}}
function gong(){
  if(!audio)return;
  try{
    const at=audio.currentTime;
    [[392,.16],[788,.06],[1180,.03]].forEach(([frequency,loud])=>{
      const tone=audio.createOscillator(),level=audio.createGain();
      tone.frequency.value=frequency;level.gain.setValueAtTime(loud,at);level.gain.exponentialRampToValueAtTime(.0001,at+2.6);
      tone.connect(level);level.connect(audio.destination);tone.start(at);tone.stop(at+2.7);
    });
  }catch{/* Without sound the screen still shows that the round is over. */}
}

// While a round or a break runs the screen stays on, where the phone allows it. The lock ends when the app goes to the
// background, so it is asked for again on the way back.
function useScreenAwake(active){
  useEffect(()=>{
    if(!active||!navigator.wakeLock)return undefined;
    let lock=null,over=false;
    const ask=async()=>{
      if(over||document.visibilityState!=='visible'||lock&&!lock.released)return;
      try{const got=await navigator.wakeLock.request('screen');if(over)got.release().catch(()=>{});else lock=got;}catch{/* Low battery or not allowed: the phone sleeps as usual, the timer is still right. */}
    };
    ask();document.addEventListener('visibilitychange',ask);
    return()=>{over=true;document.removeEventListener('visibilitychange',ask);lock?.release().catch(()=>{});};
  },[active]);
}

// `library` is {ready,minutesOf,add}, the way to the books. `onForgotten(minutes,title)` tells of a sitting that nobody came back to.
export function useReadingTimer({library,onForgotten}){
  const [choice,setChoice]=useState(()=>timerChoice(loadStored().choice));
  const [timer,setTimer]=useState(()=>restoreTimer(loadStored().timer));
  const timerRef=useRef(timer),choiceRef=useRef(choice),holding=useRef(false),shared=useRef(true);
  const callbacks=useRef(null);callbacks.current={library,onForgotten};
  const [ledger]=useState(()=>createMinutesLedger({read:owedNotes.read,write:owedNotes.write,readCounted:countedSittings.read,writeCounted:countedSittings.write,lock:oneTab,ready:()=>callbacks.current.library.ready(),minutesOf:id=>callbacks.current.library.minutesOf(id),add:(id,minutes,day)=>callbacks.current.library.add(id,minutes,day)}));
  useEffect(()=>{ledger.settle();},[ledger]);
  // The app may be open twice, and both pages show the same stored sitting. A page that slept has missed what the other one
  // did, so every step starts from the stored sitting. Only where nothing can be stored does the page rely on its own.
  function latest(){
    const own=timerRef.current;if(!own||!shared.current)return own;
    const stored=restoreTimer(loadStored().timer);
    if(JSON.stringify(stored)===JSON.stringify(restoreTimer(own)))return own;
    timerRef.current=stored;setTimer(stored);return stored;
  }
  function store(value){timerRef.current=value;shared.current=saveStored(choiceRef.current,value);setTimer(value);}
  // Every step goes through here: due minutes are noted for the book first, then the sitting is stored and shown.
  // `since` is when the reading stopped, so a round that ran out while the phone was asleep counts for its own day.
  function commit(next,now){
    let value=next,minutes=0;
    if(value){
      minutes=timerDue(value,now);
      minutesByDay(minutes,Math.min(now,value.since)).forEach(part=>{value=creditTimer(value,part.minutes);ledger.owe(value.bookId,part.minutes,value.id,value.credited,part.day);});
    }
    store(value);
    return minutes;
  }
  function close(){store(null);}
  function look(){
    // While the hand is held the round does not end: whoever wants five more minutes may take them in the last second.
    const current=latest();if(!current||holding.current)return;
    const now=Date.now(),next=advanceTimer(current,now);
    if(isTimerForgotten(next,now)){
      const minutes=commit(next,now);close();
      if(minutes)callbacks.current.onForgotten(minutes,next.title);
      return;
    }
    if(next===current)return;
    commit(next,now);
    // Whoever comes back later sees that the round is over; the gong is only for the moment itself.
    if(next.sound&&now-next.since<4000)gong();
  }
  const lookRef=useRef(look);lookRef.current=look;
  const open=Boolean(timer),running=isTimerRunning(timer);
  useEffect(()=>{
    if(!open)return undefined;
    const check=()=>lookRef.current();
    check();
    const interval=setInterval(check,running?250:30000);
    document.addEventListener('visibilitychange',check);window.addEventListener('pageshow',check);
    return()=>{clearInterval(interval);document.removeEventListener('visibilitychange',check);window.removeEventListener('pageshow',check);};
  },[open,running]);
  useEffect(()=>{
    const other=event=>{if(event.key===TIMER_KEY){const value=restoreTimer(loadStored().timer);timerRef.current=value;setTimer(value);}};
    window.addEventListener('storage',other);return()=>window.removeEventListener('storage',other);
  },[]);
  useScreenAwake(running);
  // A tap: the stretch may have ended a moment ago, so the step is taken from the state as it is now, and what was read until
  // then is noted before the next stretch begins.
  const step=change=>()=>{unlockSound();const now=Date.now(),current=latest();if(!current)return;const ended=advanceTimer(current,now);if(ended!==current)commit(ended,now);const next=change(timerRef.current,now);if(next)commit(next,now);else close();};
  return {
    timer,choice,close,
    choose:next=>{const value=timerChoice(next);choiceRef.current=value;setChoice(value);saveStored(value,timerRef.current);},
    start:book=>{unlockSound();const now=Date.now();commit(startTimer({id:`${now}-${Math.random().toString(36).slice(2,8)}`,bookId:book.id,title:book.title,sound:choiceRef.current.sound,...timerLengths(choiceRef.current)},now),now);},
    keepOpen:on=>{holding.current=on;if(!on)look();},
    setRound:minutes=>{holding.current=false;unlockSound();const now=Date.now(),current=latest();if(current)commit(setRoundTimer(current,minutes,now),now);},
    hold:step(holdTimer),resume:step(resumeTimer),rest:step(restTimer),next:step(nextRoundTimer),more:step(readOnTimer),stop:step(stopTimer)
  };
}

// The page the reader stopped at, if they like. It is saved shortly after the last digit, and at once when the screen moves on.
function BookmarkField({book,onBookmark}){
  const [page,setPage]=useState(()=>bookmarkOf(book));
  const unsaved=useRef(null),saveRef=useRef(null);
  saveRef.current=()=>{if(unsaved.current===null)return;const typed=unsaved.current;unsaved.current=null;onBookmark(book.id,typed);};
  useEffect(()=>{if(unsaved.current===null)return undefined;const soon=setTimeout(()=>saveRef.current(),800);return()=>clearTimeout(soon);},[page]);
  useEffect(()=>()=>saveRef.current(),[]);
  return <label className="rd-bookmark"><span>Lesezeichen auf Seite</span><input className="rd-input" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={page} onFocus={event=>event.target.select()} onChange={event=>{const next=bookmarkPage(event.target.value);unsaved.current=next;setPage(next);}}/></label>;
}

// `book` is the book being read as the library has it now, missing when it was deleted meanwhile.
export function ReadingTimerScreen({session,book,onBookmark}){
  const {timer}=session,ref=useRef(null);
  const [now,setNow]=useState(()=>Date.now()),[seconds,setSeconds]=useState(false);
  const running=isTimerRunning(timer);
  useEffect(()=>{setNow(Date.now());if(!running)return undefined;const tick=setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(tick);},[running,timer]);
  useEffect(()=>{ref.current?.focus();},[]);
  // The length the hand is dragged to, and for a moment after letting go what that means for the next rounds.
  const [aim,setAim]=useState(null),[told,setTold]=useState(false);
  useEffect(()=>{if(!told)return undefined;const quiet=setTimeout(()=>setTold(false),4000);return()=>clearTimeout(quiet);},[told,timer.focus,timer.total]);
  const onSet=minutes=>{setAim(null);setTold(true);setNow(Date.now());session.setRound(minutes);};
  const left=aim?aim*60000:timerLeft(timer,now),words=timerWords(timer,now,isBookmarkCurrent(book)?bookmarkOf(book):''),all=timer.phase==='done'&&timer.finished>=4;
  const [main,second]={
    focus:[running?session.hold:session.resume,session.stop],
    done:[all?session.stop:session.rest,session.more],
    break:[session.next,session.stop],
    ready:[session.next,session.stop],
    summary:[session.close,session.next]
  }[timer.phase];
  const counting=words.number!==undefined,number=seconds||left<60000?timerClock(left):String(aim||words.number);
  const setting=timer.phase==='focus'&&(aim||told),line=setting?setRoundWords(aim?setRoundTimer(timer,aim,now):timer):words.line;
  return <main className="rd-timer" id="main-content" ref={ref} tabIndex={-1} aria-label="Lesezeit">
    <ReadingClock timer={timer} now={now} aim={aim} onHold={session.keepOpen} onAim={setAim} onSet={onSet}/>
    <div className="rd-timer-plate"><strong>{timer.title}</strong><span>{words.plate}</span></div>
    <div className="rd-timer-face">
      {counting?<button type="button" className="rd-number rd-timer-number" onClick={()=>setSeconds(value=>!value)} aria-label={`Noch ${number}${number.includes(':')?'':number==='1'?' Minute':' Minuten'}. Antippen für ${seconds?'Minuten':'Sekunden'}`}>{number}</button>:<h1 className="rd-h1 rd-big">{words.head}</h1>}
      <p aria-live="polite">{line}</p>
      {book&&(timer.phase==='done'||timer.phase==='summary')&&<BookmarkField book={book} onBookmark={onBookmark}/>}
    </div>
    <div className="rd-timer-do"><button type="button" className="rd-primary" onClick={main}>{words.main}</button><button type="button" className="rd-link" onClick={second}>{words.second}</button></div>
  </main>;
}
