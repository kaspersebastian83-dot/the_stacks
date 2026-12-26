#!/usr/bin/env node
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');

(async()=>{
  const t=await import('../src/core/reading-timer.mjs');
  const MIN=60000,T0=Date.parse('2026-12-25T19:00:00.000Z');
  const begin=(extra={})=>t.startTimer({id:'s1',bookId:'g',title:'Austerlitz',focus:25,rest:5,...extra},T0);

  // The choice in the sheet: known rhythms, own lengths within their limits, and nothing odd from storage.
  assert.deepEqual(t.timerChoice(null),{bookId:'',rhythm:'lesen',ownFocus:35,ownRest:7,sound:true});
  assert.deepEqual(t.timerChoice({bookId:'g',rhythm:'eigene',ownFocus:500,ownRest:-3,sound:false}),{bookId:'g',rhythm:'eigene',ownFocus:90,ownRest:1,sound:false});
  assert.equal(t.timerChoice({rhythm:'toString'}).rhythm,'lesen');
  assert.deepEqual(t.timerLengths({rhythm:'lesen'}),{focus:25,rest:5});
  assert.deepEqual(t.timerLengths({rhythm:'studieren'}),{focus:50,rest:10});
  assert.deepEqual(t.timerLengths({rhythm:'eigene',ownFocus:40,ownRest:8}),{focus:40,rest:8});

  // A round is counted by the time it ends, so it does not matter whether anyone looked at it in between.
  let timer=begin();
  assert.equal(t.timerLeft(timer,T0+10*MIN),15*MIN);
  assert.equal(t.advanceTimer(timer,T0+25*MIN-1),timer,'Nothing happens before the end');
  assert.equal(t.timerLeft(timer,T0-5*MIN),25*MIN,'A clock that was set back does not make the round longer');
  let done=t.advanceTimer(timer,T0+90*MIN);
  assert.equal(done.phase,'done');assert.equal(done.finished,1);assert.equal(t.timerRead(done,T0+90*MIN),25*MIN,'Only the round counts, not the time after it');
  assert.ok(!t.isTimerRunning(done),'The break waits for a tap');

  // Holding stops the clock and the count.
  let held=t.holdTimer(timer,T0+10*MIN+500);
  assert.equal(t.timerLeft(held,T0+60*MIN),15*MIN-500);assert.equal(t.timerRead(held,T0+60*MIN),10*MIN+500);
  assert.equal(t.advanceTimer(held,T0+60*MIN),held);
  let again=t.resumeTimer(held,T0+60*MIN);
  assert.equal(t.advanceTimer(again,T0+75*MIN-501).phase,'focus');
  assert.equal(t.timerRead(t.advanceTimer(again,T0+75*MIN),T0+75*MIN),25*MIN,'Held and resumed, a round is still exactly its length');

  // Minutes go to the book once each, and seconds are not lost between rounds.
  assert.equal(t.timerDue(done,T0+90*MIN),25);
  assert.equal(t.timerDue(t.creditTimer(done,25),T0+90*MIN),0,'Written minutes are not written again');
  let more=t.readOnTimer(t.creditTimer(done,25),T0+90*MIN);
  assert.equal(t.timerLeft(more,T0+90*MIN),5*MIN);
  let stopped=t.stopTimer(more,T0+92*MIN+40000);
  assert.equal(stopped.phase,'summary');assert.equal(t.timerDue(stopped,T0+99*MIN),2);
  let next=t.nextRoundTimer(t.creditTimer(stopped,2),T0+100*MIN);
  assert.equal(next.round,2);assert.equal(t.timerDue(next,T0+100*MIN+20000),1,'40 seconds before and 20 after make a minute');
  assert.equal(t.stopTimer(timer,T0+59000),null,'Less than a minute leaves nothing behind');

  // A whole sitting: four rounds, three breaks, then the long one.
  let now=T0,run=begin(),credited=0;
  for(let round=1;round<=4;round++){
    assert.equal(run.round,round);assert.equal(t.timerWords(run,now).plate,`Runde ${round} von 4`);
    now+=25*MIN;run=t.advanceTimer(run,now);
    credited+=t.timerDue(run,now);run=t.creditTimer(run,t.timerDue(run,now));
    assert.equal(run.finished,round);
    if(round<4){
      run=t.restTimer(run,now);assert.equal(t.timerWords(run,now).plate,`Pause nach Runde ${round}`);
      now+=5*MIN;run=t.advanceTimer(run,now);assert.equal(run.phase,'ready');assert.equal(t.timerWords(run,now).plate,`Runde ${round+1} von 4`);
      assert.equal(t.timerDue(run,now),0,'A break is not reading time');
      now+=3*MIN;run=t.nextRoundTimer(run,now);
    }
  }
  assert.equal(credited,100);
  assert.deepEqual([t.timerWords(run,now).head,t.timerWords(run,now).main],['Vier Runden geschafft','Abschließen']);
  const longer=t.advanceTimer(t.readOnTimer(run,now),now+5*MIN);
  assert.equal(longer.finished,4,'Reading on does not count as another round');
  const end=t.stopTimer(run,now);
  assert.deepEqual([t.timerWords(end,now).head,t.timerWords(end,now).plate,t.timerWords(end,now).line],['1 Std. 40 Min.','Vier Runden gelesen','Jetzt eine lange Pause.']);
  const fresh=t.nextRoundTimer(end,now);
  assert.deepEqual([fresh.round,fresh.finished,fresh.read,fresh.credited],[1,0,0,0],'After four rounds a new pile begins');
  // Cutting a break short starts the next round.
  const rest=t.restTimer(t.advanceTimer(begin(),T0+25*MIN),T0+25*MIN);
  assert.equal(t.nextRoundTimer(rest,T0+26*MIN).round,2);
  assert.equal(t.timerRead(t.stopTimer(rest,T0+27*MIN),T0+27*MIN),25*MIN);

  // Setting the hand: what was read stays counted, only the time that is left changes, and the later rounds take the new length.
  let set=t.setRoundTimer(timer,20,T0+10*MIN);
  assert.deepEqual([t.timerLeft(set,T0+10*MIN),t.timerRead(set,T0+10*MIN),set.total,set.focus,set.rest],[20*MIN,10*MIN,30*MIN,30*MIN,5*MIN]);
  let after=t.advanceTimer(set,T0+30*MIN);
  assert.deepEqual([after.phase,t.timerRead(after,T0+30*MIN)],['done',30*MIN]);
  after=t.nextRoundTimer(t.restTimer(after,T0+30*MIN),T0+35*MIN);
  assert.deepEqual([after.round,t.timerLeft(after,T0+35*MIN)],[2,30*MIN],'The next round has the new length');
  after=t.setRoundTimer(after,15,T0+35*MIN);assert.equal(after.focus,15*MIN,'A later change replaces it');
  assert.deepEqual(t.restoreTimer(JSON.parse(JSON.stringify(set))),set,'A set round comes back after closing');
  set=t.setRoundTimer(timer,18,T0+7*MIN+20000);assert.deepEqual([set.left,set.focus],[18*MIN,25*MIN],'Later rounds are whole minutes');
  set=t.setRoundTimer(held,30,T0+20*MIN);assert.ok(!t.isTimerRunning(set),'A held round stays held');assert.equal(t.timerRead(set,T0+60*MIN),10*MIN+500);
  assert.deepEqual([t.roundLimits(timer,T0),t.roundLimits(timer,T0+20*MIN)],[{min:5,max:90},{min:1,max:70}]);
  assert.equal(t.setRoundTimer(timer,0,T0).focus,5*MIN);assert.equal(t.setRoundTimer(timer,500,T0+20*MIN).focus,90*MIN);
  assert.equal(t.timerLeft(t.setRoundTimer(timer,5,T0+26*MIN),T0+26*MIN),5*MIN,'A hand held past the end still gives more minutes');
  assert.equal(t.timerRead(t.setRoundTimer(timer,5,T0+26*MIN),T0+26*MIN),25*MIN);
  const extra=t.setRoundTimer(t.readOnTimer(t.advanceTimer(begin(),T0+25*MIN),T0+25*MIN),8,T0+25*MIN);
  assert.deepEqual([extra.left,extra.focus],[8*MIN,25*MIN],'Extra minutes do not change the rounds');
  const pause=t.restTimer(t.advanceTimer(begin(),T0+25*MIN),T0+25*MIN);assert.equal(t.setRoundTimer(pause,9,T0+26*MIN),pause,'The break stays as it is');
  assert.deepEqual([1,3,4].map(round=>t.setRoundWords({...timer,round,finished:round-1})),['Diese Runde dauert 25 Minuten, die nächsten auch.','Diese Runde dauert 25 Minuten, die nächste auch.','Diese Runde dauert 25 Minuten.']);

  // Words and numbers.
  assert.deepEqual([t.timerWords(begin(),T0+24*MIN).number,t.timerWords(begin(),T0+24*MIN).line],[1,'Minute bis zur Pause']);
  assert.equal(t.timerWords(begin(),T0+24*MIN+1).line,'Gleich ist Pause.','The last minute is counted in seconds');
  assert.equal(t.timerWords(begin(),T0+MIN).number,24);
  assert.equal(t.timerWords(held,T0).line,'Angehalten');
  assert.equal(t.timerClock(61001),'1:02');assert.equal(t.timerClock(9000),'0:09');
  assert.deepEqual([0,1,45,60,100,60*1234].map(t.readingTimeLabel),['0 Minuten','1 Minute','45 Minuten','1 Std.','1 Std. 40 Min.','1.234 Std.']);
  assert.deepEqual(t.addMinutesPatch({readMinutes:30},25),{readMinutes:55});
  assert.deepEqual(t.addMinutesPatch({},25),{readMinutes:25});
  assert.equal(t.readMinutesOf({readMinutes:'x'}),0);

  // Corrected by hand: the total is replaced and stamped; untouched fields change nothing.
  const at=new Date('2026-12-25T10:00:00.000Z'),stamp=at.toISOString();
  assert.deepEqual([t.minutesFromFields('6','20'),t.minutesFromFields('','90'),t.minutesFromFields('','')],[380,90,0]);
  assert.deepEqual(t.setMinutesPatch(100,380,100,at),{readMinutes:380,readMinutesSetAt:stamp});
  assert.deepEqual(t.setMinutesPatch(100,0,100,at),{readMinutes:0,readMinutesSetAt:stamp},'The time can be taken away');
  assert.deepEqual(t.setMinutesPatch(100,100,125,at),{});
  assert.equal(t.setMinutesPatch(100,60,125,at).readMinutes,85,'A round that ended while the fields were open is kept on top');
  assert.equal(t.setMinutesPatch(0,1e9,0,at).readMinutes,t.READ_MINUTES_MAX);

  // Closed and opened again: the timer comes back as it was; a broken one does not come back at all.
  const back=t.restoreTimer(JSON.parse(JSON.stringify(timer)));
  assert.deepEqual(back,timer);assert.equal(t.advanceTimer(back,T0+26*MIN).phase,'done');
  for(const broken of [null,'x',{},{...timer,phase:'nap'},{...timer,bookId:''},{...timer,focus:'NaN'},{...timer,round:9},{...timer,left:99*MIN}])assert.equal(t.restoreTimer(broken),null);
  // Nobody came back for hours: over, but the minutes are still due.
  assert.ok(!t.isTimerForgotten(timer,T0+25*MIN+3*60*MIN));assert.ok(t.isTimerForgotten(timer,T0+26*MIN+3*60*MIN));
  assert.ok(t.isTimerForgotten(held,T0+10*MIN+3*60*MIN+501));

  // The way into the book: noted first, struck out only when the saved library holds the minutes.
  const {createMinutesLedger}=await import('../src/core/reading-minutes.mjs');
  const desk=(notes=[],disk=30)=>{
    const d={notes,disk,shown:disk,saves:0,conflict:false,saved:true,adds:0};
    d.ledger=createMinutesLedger({read:()=>JSON.parse(JSON.stringify(d.notes)),write:list=>{d.notes=list;},minutesOf:()=>d.shown,
      add:(id,minutes)=>{d.shown+=minutes;d.adds++;},
      ready:async()=>{if(!d.saved)return false;if(d.conflict){d.conflict=false;d.shown=d.disk;}else d.disk=d.shown;return true;}});
    return d;
  };
  let d=desk();await d.ledger.owe('g',25);assert.deepEqual([d.disk,d.adds,d.notes],[55,1,[]]);
  await Promise.all([d.ledger.owe('g',5),d.ledger.owe('g',3)]);assert.deepEqual([d.disk,d.notes],[63,[]],'Two notes at once both arrive');
  d=desk([{bookId:'g',minutes:25,target:55}]);d.conflict=true;await d.ledger.settle();
  assert.deepEqual([d.disk,d.notes],[55,[]],'A save that another tab undid is made again');
  d=desk([{bookId:'g',minutes:25,target:55}],55);await d.ledger.settle();assert.deepEqual([d.disk,d.adds,d.notes],[55,0,[]],'Closed right after saving: nothing is added twice');
  d=desk();d.saved=false;await d.ledger.owe('g',25);assert.equal(d.notes.length,1,'Without a saved library the note stays');
  d.saved=true;await d.ledger.settle();assert.deepEqual([d.disk,d.adds,d.notes],[55,1,[]]);
  const gone=createMinutesLedger({read:()=>d.notes,write:list=>{d.notes=list;},minutesOf:()=>null,add:()=>assert.fail('no book'),ready:async()=>true});
  await gone.owe('x',5);assert.deepEqual(d.notes,[],'A deleted book is not waited for');

  // The app open twice: both tabs may note the same round, and it still counts once.
  const pair=()=>{
    const d={notes:[],counted:[],disk:30,adds:0};let line=Promise.resolve();
    const lock=task=>{const run=line.then(task);line=run.catch(()=>{});return run;};
    const tab=()=>{let shown=d.disk;return createMinutesLedger({read:()=>JSON.parse(JSON.stringify(d.notes)),write:list=>{d.notes=list;},readCounted:()=>JSON.parse(JSON.stringify(d.counted)),writeCounted:list=>{d.counted=list;},
      lock,minutesOf:()=>shown,add:(id,minutes)=>{shown+=minutes;d.disk=shown;d.adds++;},ready:async()=>{await null;shown=d.disk;return true;}});};
    return Object.assign(d,{a:tab(),b:tab()});
  };
  let two=pair();await Promise.all([two.a.owe('g',25,'s1',25),two.b.owe('g',25,'s1',25)]);
  assert.deepEqual([two.disk,two.adds,two.notes],[55,1,[]],'Both tabs note the round in the same instant');
  await two.b.owe('g',25,'s1',25);assert.equal(two.disk,55,'A tab that comes later does not count the round again');
  await two.b.owe('g',27,'s1',27);assert.equal(two.disk,57,'Only what is new since then is added');
  await two.a.owe('g',25,'s2',25);assert.equal(two.disk,82,'Another sitting counts in full');
  await two.a.owe('g',2,'old',52);assert.equal(two.disk,84,'A sitting that an older version began: only the new minutes');
  two=pair();const first=two.a.owe('g',25,'s1',25);await null;await null;two.notes=[{bookId:'g',minutes:25,target:0,sitting:'s1',upTo:25}];await Promise.all([first,two.b.settle()]);
  assert.deepEqual([two.disk,two.notes],[55,[]],'A note written over by the other tab is not paid twice');
  for(let i=0;i<60;i++)await two.a.owe('g',1,'n'+i,1);assert.ok(two.counted.length<=20,'Old sittings are forgotten');
  assert.notEqual(fresh.id,end.id,'A new pile is a sitting of its own, its minutes are counted from the start');
  assert.equal(next.id,timer.id);assert.equal(t.nextRoundTimer(end,now).id,fresh.id,'Both tabs give the new pile the same name');

  // The app: the field sits on the copy, only when there are minutes.
  const app=fs.readFileSync(path.join(root,'src/App.jsx'),'utf8');
  assert.ok(app.includes('if(readMinutes)copy.readMinutes=readMinutes;else delete copy.readMinutes;')&&app.includes('readMinutes:copy.readMinutes||0,'),'The minutes are part of the copy and of the book view');
  assert.ok(app.includes("finishedAt:'',readMinutes:0,readMinutesSetAt:'',readDays:{},readCount:0"),'A second physical copy starts without reading time');
  const phone=fs.readFileSync(path.join(root,'src/mobile/ReadingApp.jsx'),'utf8');
  assert.ok(phone.includes('onOpenTimer&&reading.length>0'),'Without a book in progress there is nothing to time');
  assert.ok(/onOpenTimer&&reading\.length>0\s*\?<button type="button" className="rd-hero rd-hero-button" onClick=\{onOpenTimer\} aria-label="Lesezeit starten">/.test(phone),'The picture on the Jetzt page opens the timer');
  const hook=fs.readFileSync(path.join(root,'src/mobile/ReadingTimer.jsx'),'utf8');
  assert.ok(hook.includes("navigator.wakeLock.request('screen')")&&hook.includes("addEventListener('visibilitychange'"),'The screen stays awake while the timer runs, also after coming back to the app');

  assert.ok(/function look\(\)\{[^}]*?const current=latest\(\);/s.test(hook)&&/const step=change=>\(\)=>\{unlockSound\(\);const now=Date\.now\(\),current=latest\(\);/.test(hook),'Every step starts from the stored sitting, so a tab that slept does not go on with an old one');

  console.log('Reading timer regression checks passed: rounds, holding, breaks, minutes per book, words, and coming back.');
})().catch(error=>{console.error(error);process.exit(1);});
