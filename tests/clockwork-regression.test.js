const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');

(async()=>{
  const {CLOCK_ARBORS:A,CLOCK_TURNS:T,CLOCK_WHEELS:W,CENTRE_TOOTH,TRAIN_TOOTH,meshError,dialBands,dialSeconds,dragSeconds,easeClock,handAngle,isOnHand,turnBetween,windOffset}=await import(pathToFileURL(path.join(root,'src/core/clockwork.mjs')).href);

  // The gears: every pinion sits at the right distance and its teeth stay in the gaps, however long the clock runs.
  const pairs=[['centre',W.centre,'second'],['centre',W.centre,'secondRight'],['second',W.second,'third'],['secondRight',W.second,'thirdRight'],['third',W.third,'escape'],['thirdRight',W.third,'escape']];
  for(const [big,teeth,small] of pairs){
    const from=A[big].at,to=A[small].at,size=big==='centre'?CENTRE_TOOTH:TRAIN_TOOTH;
    assert.ok(Math.abs(Math.hypot(to[0]-from[0],to[1]-from[1])-size*(teeth+6)/2)<1e-9,`${big} and ${small} stand where they touch`);
    for(const seconds of [0,1,59.5,1500,3601,5400])assert.ok(meshError(from,teeth,A[big].wheel+seconds*T[A[big].speed],to,6,A[small].pinion+seconds*T[A[small].speed])<1e-6,`${big} and ${small} mesh at ${seconds} seconds`);
  }
  assert.equal(T.centre*3600,-360,'The hand takes an hour for the dial');
  assert.equal(T.escape*30,360,'The escape wheel turns twice a minute');
  assert.equal(T.escape,360/W.escape/2,'A second is half a tooth of the escape wheel');
  Object.values(A).forEach(({at})=>assert.ok(Math.hypot(...at)<72,'The clockwork stays inside the dial'));

  // The dial: still between two seconds, never ahead of the round, clockwise towards the bell.
  assert.equal(dialSeconds(1500,1500),1500);
  assert.equal(dialSeconds(1499.5,1500),1500);
  assert.equal(dialSeconds(1499,1500),1500,'The jump begins with the new second');
  assert.equal(dialSeconds(1498.7,1500),1499);
  assert.ok(dialSeconds(1498.95,1500)>1499&&dialSeconds(1498.95,1500)<1500);
  assert.equal(dialSeconds(1498.95,1500,false),1499,'Without motion the seconds are plain');
  assert.equal(dialSeconds(0,1500,false),0);
  assert.equal(handAngle(900),-90,'A quarter of an hour left points to the left');
  assert.ok(handAngle(899)>handAngle(900),'The hand runs clockwise');
  assert.equal(easeClock(0),0);assert.equal(easeClock(1),1);

  // The band: nothing at the end, the whole dial for an hour, a second lap beyond it.
  assert.deepEqual(dialBands(0),{band:'M0 0',lap:'M0 0'});
  assert.ok(dialBands(1500).band.startsWith('M-71.3 123.5 A142.6 142.6 0 0 1 0 -142.6'));
  assert.ok(dialBands(3000).band.includes('0 1 1 0 -142.6')&&dialBands(3000).lap==='M0 0','Fifty minutes take the long way round');
  assert.equal(dialBands(5400).band,dialBands(3600).band);
  assert.ok(dialBands(5400).lap.startsWith('M0 120 '),'Ninety minutes: half a second lap');

  // Winding moves the wheels by about a minute and leaves them in step with the pendulum.
  for(const [train,seconds] of [[0,1500],[317,300],[1500.4,3000]]){
    const offset=windOffset(train,seconds);
    assert.equal(Math.abs(offset%2),0);assert.ok(Math.abs(seconds+offset-train-60)<=1);
  }

  // Dragging the hand: the way around the dial is added up, and the hand waits at both ends of its range.
  const range={min:5,max:90},turn=(seconds,degrees)=>{for(let i=0;i<Math.abs(degrees)/5;i++)seconds=dragSeconds(seconds,Math.sign(degrees)*5,range);return seconds;};
  assert.equal(turnBetween(170,-170),20);assert.equal(turnBetween(-170,170),-20);
  assert.equal(turn(1500,-60),2100,'Against the clock: ten minutes more');
  assert.equal(turn(3000,-180),4800,'Beyond the hour it goes on');
  assert.ok(turn(1500,200)<300);assert.equal(turn(turn(1500,200),-200),1500,'Past the end and back is where it was');
  assert.ok(turn(1500,5000)>=300-3600&&turn(1500,-5000)<=5400+3600,'Many turns too far do not have to be turned back');
  assert.ok(isOnHand(-90,0,900,28)&&isOnHand(-90,20,900,28)&&!isOnHand(-90,40,900,28)&&!isOnHand(90,0,900,28),'Only the hand itself can be taken');

  const clock=fs.readFileSync(path.join(root,'src/mobile/ReadingClock.jsx'),'utf8'),screen=fs.readFileSync(path.join(root,'src/mobile/ReadingTimer.jsx'),'utf8');
  assert.ok(screen.includes('<ReadingClock timer={timer} '),'The clock is the picture of the timer');
  assert.ok(clock.includes('prefers-reduced-motion: reduce'),'The motion respects the setting for less motion');
  assert.ok(clock.includes('if(isTimerRunning(timer)||wind||swing||struck||aim!==null)frame=requestAnimationFrame(step);'),'When nothing moves, nothing runs');
  assert.ok(clock.includes('latest.current.onHold(true);')&&clock.includes('latest.current.onHold(false);')&&screen.includes('!current||holding.current'),'A round does not end from the moment the hand is touched until it is let go');
  console.log('Clockwork regression checks passed: gears, dial, long rounds, winding.');
})().catch(error=>{console.error(error);process.exit(1);});
