// The reading timer of the phone view: rounds of reading with a short break after each, four to a sitting.
// Nothing here touches the clock, the browser or the books, so every step can be tested directly.
//
// All times are whole milliseconds. A running stretch is stored by the moment it ends, not by a counter, so it is
// still right after the phone slept, the app was in the background or the page was loaded again.

import {addDayPatch} from './reading-days.mjs';

export const TIMER_ROUNDS=4;
export const TIMER_MORE_MINUTES=5;
export const TIMER_RHYTHMS={lesen:{focus:25,rest:5},studieren:{focus:50,rest:10}};
export const TIMER_FOCUS={min:5,max:90,step:5};
export const TIMER_REST={min:1,max:30,step:1};
const MINUTE=60000;
// A sitting nobody came back to is over; its minutes still count.
export const TIMER_FORGOTTEN=3*60*MINUTE;
const PHASES=['focus','done','break','ready','summary'];

function whole(value){const number=Math.round(Number(value));return Number.isFinite(number)&&number>0?number:0;}
export function clampTimerMinutes(value,{min,max}){return Math.min(max,Math.max(min,Math.round(Number(value))||min));}

export function timerChoice(stored){
  const value=stored&&typeof stored==='object'?stored:{};
  return {
    bookId:String(value.bookId||''),
    rhythm:value.rhythm==='studieren'||value.rhythm==='eigene'?value.rhythm:'lesen',
    ownFocus:clampTimerMinutes(value.ownFocus||35,TIMER_FOCUS),
    ownRest:clampTimerMinutes(value.ownRest||7,TIMER_REST),
    sound:value.sound!==false
  };
}
export function timerLengths(choice){return TIMER_RHYTHMS[choice?.rhythm]||{focus:clampTimerMinutes(choice?.ownFocus,TIMER_FOCUS),rest:clampTimerMinutes(choice?.ownRest,TIMER_REST)};}

// `left` is what was left when the stretch last started or was held; while it runs, `endAt` says when it is over.
function stretch(timer,phase,length,now){return {...timer,phase,total:length,left:length,endAt:now+length,since:now};}
export function startTimer({id,bookId,title='',focus,rest,sound=true},now){
  return stretch({id:String(id),bookId:String(bookId),title:String(title),focus:whole(focus)*MINUTE,rest:whole(rest)*MINUTE,sound:Boolean(sound),round:1,finished:0,read:0,credited:0},'focus',whole(focus)*MINUTE,now);
}
export function isTimerRunning(timer){return Boolean(timer?.endAt);}
export function timerLeft(timer,now){return timer.endAt?Math.min(timer.left,Math.max(0,timer.endAt-now)):timer.left;}
export function timerRead(timer,now){return timer.read+(timer.phase==='focus'?timer.left-timerLeft(timer,now):0);}
function settle(timer,now){return {...timer,read:timerRead(timer,now),left:timerLeft(timer,now),endAt:0,since:now};}
export function holdTimer(timer,now){return timer.endAt?settle(timer,now):timer;}
export function resumeTimer(timer,now){return timer.endAt||!timer.left||timer.phase!=='focus'&&timer.phase!=='break'?timer:{...timer,endAt:now+timer.left,since:now};}
// Moves on when the running stretch is over. The next stretch never starts by itself.
export function advanceTimer(timer,now){
  if(!timer.endAt||timerLeft(timer,now)>0)return timer;
  const over={...settle(timer,now),since:timer.endAt};
  return timer.phase==='focus'?{...over,phase:'done',finished:Math.max(timer.finished,timer.round)}:{...over,phase:'ready'};
}
export function restTimer(timer,now){return stretch(timer,'break',timer.rest,now);}
export function nextRoundTimer(timer,now){
  // After four rounds a new pile begins, and with it a new count under a name of its own (the same in every open tab).
  if(timer.finished>=TIMER_ROUNDS)return stretch({...timer,id:timer.id+'+',round:1,finished:0,read:0,credited:0},'focus',timer.focus,now);
  return stretch({...timer,round:timer.finished+1},'focus',timer.focus,now);
}
export function readOnTimer(timer,now){return stretch(timer,'focus',TIMER_MORE_MINUTES*MINUTE,now);}
// The hand of the clock can be set while a round runs or is held. What was read stays counted: only the time that is left
// changes, and the length this gives the round holds for the rounds after it. The extra minutes after a finished round
// are only longer or shorter themselves.
const isExtra=timer=>timer.finished>=timer.round;
export function roundLimits(timer,now){
  const gone=(timer.total-timerLeft(timer,now))/MINUTE,min=isExtra(timer)?1:Math.max(1,Math.ceil(TIMER_FOCUS.min-gone));
  return {min,max:Math.max(min,TIMER_FOCUS.max-Math.floor(gone))};
}
export function setRoundTimer(timer,minutes,now){
  if(timer.phase!=='focus')return timer;
  const held=settle(timer,now),left=clampTimerMinutes(minutes,roundLimits(timer,now))*MINUTE,total=timer.total-held.left+left;
  return {...held,left,total,endAt:timer.endAt?now+left:0,focus:isExtra(timer)?timer.focus:clampTimerMinutes(total/MINUTE,TIMER_FOCUS)*MINUTE};
}
export function setRoundWords(timer){
  const minutes=timer.focus/MINUTE,after=TIMER_ROUNDS-timer.round;
  if(isExtra(timer))return 'Gilt nur für diese Verlängerung.';
  return `Diese Runde dauert ${minutes} Minuten${after>1?', die nächsten auch':after?', die nächste auch':''}.`;
}
// Stopping shows what was read. Less than a minute is nothing to look back on.
export function stopTimer(timer,now){const held=settle(timer,now);return held.read>=MINUTE?{...held,phase:'summary'}:null;}
export function isTimerForgotten(timer,now){return now-(timer.endAt||timer.since)>TIMER_FORGOTTEN;}

// Whole minutes that were read and not yet written to the book. Seconds stay in the sitting until they make a minute.
export function timerDue(timer,now){return Math.max(0,Math.floor(timerRead(timer,now)/MINUTE)-timer.credited);}
export function creditTimer(timer,minutes){return {...timer,credited:timer.credited+minutes};}

// A stored timer comes back only when it is complete; anything else is treated as no timer.
export function restoreTimer(stored){
  if(!stored||typeof stored!=='object'||!stored.id||!stored.bookId||!PHASES.includes(stored.phase))return null;
  const timer={id:String(stored.id),bookId:String(stored.bookId),title:String(stored.title||''),phase:stored.phase,sound:stored.sound!==false,
    focus:whole(stored.focus),rest:whole(stored.rest),total:whole(stored.total),left:whole(stored.left),endAt:whole(stored.endAt),since:whole(stored.since),
    round:whole(stored.round),finished:whole(stored.finished),read:whole(stored.read),credited:whole(stored.credited)};
  if(!timer.focus||!timer.rest||!timer.total||!timer.since||timer.left>timer.total||timer.round<1||timer.round>TIMER_ROUNDS||timer.finished>TIMER_ROUNDS)return null;
  if(timer.phase!=='focus'&&timer.phase!=='break')timer.endAt=0;
  return timer;
}

// The minutes a book has been read with the timer, over all sittings. Kept on the copy, only when there are any.
export function readMinutesOf(book){return whole(book?.readMinutes);}
// `day` is the calendar day they were read on, for the reading calendar (reading-days.mjs).
export function addMinutesPatch(book,minutes,day=''){return {readMinutes:readMinutesOf(book)+whole(minutes),...addDayPatch(book,day,minutes)};}
// Corrected by hand. The moment is kept, so that the next sync knows that a smaller number is meant (see keepMinutes in
// library-sync.mjs). `from` is what was shown
// and `current` what the book has now: what the timer added while the fields were open is kept on top.
export const READ_MINUTES_MAX=9999*60+59;
export function setMinutesPatch(from,minutes,current=from,now=new Date()){
  const typed=whole(minutes);
  return typed===whole(from)?{}:{readMinutes:Math.min(READ_MINUTES_MAX,typed+Math.max(0,whole(current)-whole(from))),readMinutesSetAt:new Date(now).toISOString()};
}
export function minutesFromFields(hours,minutes){return whole(hours)*60+whole(minutes);}
export function readingTimeLabel(minutes){
  const all=whole(minutes),hours=Math.floor(all/60),rest=all%60;
  if(!hours)return all===1?'1 Minute':`${all} Minuten`;
  return `${String(hours).replace(/\B(?=(\d{3})+$)/g,'.')} Std.${rest?` ${rest} Min.`:''}`;
}

// What the timer screen says. Pure words, so the texts of every state can be checked without a browser.
const COUNT=['','Eine Runde','Zwei Runden','Drei Runden','Vier Runden'];
export function timerClock(ms){const seconds=Math.ceil(ms/1000);return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;}
// `page` is where the bookmark is, when the reading goes on from there. It greets the reader before a round and in its first minute.
export function timerWords(timer,now,page=''){
  const left=timerLeft(timer,now),minutes=Math.ceil(left/MINUTE),unit=minutes===1?'Minute':'Minuten',running=isTimerRunning(timer),soon=left<MINUTE;
  const round=`Runde ${timer.round} von ${TIMER_ROUNDS}`,all=timer.finished>=TIMER_ROUNDS;
  const spent=readingTimeLabel(Math.floor(timerRead(timer,now)/MINUTE));
  const begins=page&&!isExtra(timer)&&timer.total-left<MINUTE;
  if(timer.phase==='focus')return {number:minutes,plate:begins?`Weiter auf Seite ${page}`:round,line:!running?'Angehalten':soon?'Gleich ist Pause.':`${unit} bis zur Pause`,main:running?'Anhalten':'Weiterlesen',second:'Aufhören'};
  if(timer.phase==='done')return {head:all?'Vier Runden geschafft':`Runde ${timer.round} geschafft`,plate:`${spent} gelesen`,line:'Lies den Absatz in Ruhe zu Ende.',main:all?'Abschließen':'Pause beginnen',second:`Noch ${TIMER_MORE_MINUTES} Minuten lesen`};
  if(timer.phase==='break')return {number:minutes,plate:`Pause nach Runde ${timer.round}`,line:soon?'Gleich geht es weiter.':`${unit} Pause. Schau kurz in die Ferne.`,main:'Weiterlesen',second:'Aufhören'};
  if(timer.phase==='ready')return {head:'Weiter geht’s',plate:`Runde ${timer.finished+1} von ${TIMER_ROUNDS}`,line:page?`Die Pause ist vorbei. Weiter auf Seite ${page}, wenn du tippst.`:'Die Pause ist vorbei. Die nächste Runde beginnt, wenn du tippst.',main:'Weiterlesen',second:'Aufhören'};
  return {head:spent,plate:timer.finished?`${COUNT[timer.finished]} gelesen`:'Angefangene Runde',line:all?'Jetzt eine lange Pause.':'Für heute gut.',main:'Fertig',second:'Noch eine Runde'};
}
