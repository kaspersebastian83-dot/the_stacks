import React,{memo,useEffect,useId,useLayoutEffect,useRef} from "react";
import {CENTRE_TOOTH,CLOCK_ARBORS,CLOCK_TURNS,CLOCK_WHEELS,TRAIN_TOOTH,clockPoint,dialBands,dialSeconds,dragSeconds,easeClock,handAngle,isOnHand,turnBetween,windOffset} from "../core/clockwork.mjs";
import {isTimerRunning,roundLimits,timerLeft} from "../core/reading-timer.mjs";
import {Birds,Branch,Bud,Cloud,Frame,Grass,Leaf,Lying,Mushroom,Ripple,Star,fill,hatch} from "./drawings.jsx";

// The face of the reading timer: a clock in the arched window. The hand runs towards the bell at the top, the band shows the
// time that is left, the sun is the pendulum and turns into the moon for the break. Every finished round lays a book on the pile.

const n=value=>Math.round(value*100)/100;
const CENTRE=[195,171],HEIGHT=506,ROD=284,DIAL=[5,10,15,20,25,30,35,40,45,50,55];
const BOOKS=[['#8aa8d3',92,12,0,false],['#ebc65a',80,11,-4,true],['#e7a08e',86,12,3,false],['#bfdccb',74,11,-2,true]];
const STARS=[[62,330,6],[330,346,5],[90,356,4.2],[300,326,4.5],[150,215,5],[240,236,4.2],[178,250,3.6],[232,196,3.6]];

function teeth(count,size,turn){
  const pitch=360/count,radius=size*count/2,top=radius+size*.85,low=radius-size*1.05,flank=radius+size*.2;let path='';
  for(let i=0;i<count;i++){
    const a=turn+i*pitch;
    path+=`${i?'L':'M'}${clockPoint(low,a-pitch*.31)} L${clockPoint(flank,a-pitch*.23)} Q${clockPoint(top,a-pitch*.17)} ${clockPoint(top,a-pitch*.08)} L${clockPoint(top,a+pitch*.08)} Q${clockPoint(top,a+pitch*.17)} ${clockPoint(flank,a+pitch*.23)} L${clockPoint(low,a+pitch*.31)} A${n(low)} ${n(low)} 0 0 1 ${clockPoint(low,a+pitch*.69)} `;
  }
  return path+'Z';
}
// The openings between the spokes, so that what stands behind a wheel can be seen.
function openings(outer,inner,count,half,turn){
  let path='';
  for(let i=0;i<count;i++){
    const a=turn+i*360/count,b=a+360/count,far=half/outer*57.3,near=half/inner*57.3;
    path+=` M${clockPoint(outer,a+far)} A${n(outer)} ${n(outer)} 0 0 1 ${clockPoint(outer,b-far)} L${clockPoint(inner,b-near)} A${n(inner)} ${n(inner)} 0 0 0 ${clockPoint(inner,a+near)} Z`;
  }
  return path;
}
function Wheel({count,size,turn=0,colour,spokes,hub,rim=5.5,half=2.6}){
  const low=size*count/2-size*1.05;
  return <><path fillRule="evenodd" strokeWidth="1.1" d={teeth(count,size,turn)+openings(low-rim,hub,spokes,half,turn+12)} style={fill(colour)}/><circle r={n(low-rim/2)} strokeWidth=".6" opacity=".55"/></>;
}
function Pinion({size,turn}){return <><path strokeWidth="1" d={teeth(6,size,turn)} style={fill('cloud')}/><circle r="2.2" strokeWidth="1" style={fill('draw')}/></>;}
const ESCAPE=(()=>{
  let path='';
  for(let i=0;i<CLOCK_WHEELS.escape;i++){
    const a=i*360/CLOCK_WHEELS.escape;
    path+=`${i?'L':'M'}${clockPoint(17.5,a-9)} Q${clockPoint(19,a-2)} ${clockPoint(24.5,a+1.5)} L${clockPoint(23.6,a+3.4)} Q${clockPoint(18.5,a+4)} ${clockPoint(17.5,a+8)} A17.5 17.5 0 0 1 ${clockPoint(17.5,a+15)} `;
  }
  return path+'Z'+openings(13.5,6,4,1.8,0);
})();
// Everything that turns on one arbor. The motion finds these groups by `data-part`.
function Arbor({name,children}){const {at,speed}=CLOCK_ARBORS[name];return <g transform={`translate(${n(at[0])} ${n(at[1])})`}><g data-part={speed}>{children}</g></g>;}

const Clockwork=memo(function Clockwork(){
  const A=CLOCK_ARBORS,W=CLOCK_WHEELS,fine=TRAIN_TOOTH,coarse=CENTRE_TOOTH;
  // Back to front, so that every place where a pinion meets a wheel can be seen.
  return <>
    <Arbor name="escape"><path fillRule="evenodd" strokeWidth="1.1" d={ESCAPE} style={fill('coral')}/></Arbor>
    <Arbor name="third"><Wheel count={W.third} size={fine} turn={A.third.wheel} colour="blue2" hub={8} spokes={4}/></Arbor>
    <Arbor name="thirdRight"><Wheel count={W.third} size={fine} turn={A.thirdRight.wheel} colour="mint" hub={8} spokes={4}/></Arbor>
    <Arbor name="escape"><Pinion size={fine} turn={A.escape.pinion}/></Arbor>
    <Arbor name="second"><Wheel count={W.second} size={fine} turn={A.second.wheel} colour="teal2" hub={10} spokes={5}/></Arbor>
    <Arbor name="secondRight"><Wheel count={W.second} size={fine} turn={A.secondRight.wheel} colour="coral" hub={10} spokes={5}/></Arbor>
    <Arbor name="third"><Pinion size={fine} turn={A.third.pinion}/></Arbor>
    <Arbor name="thirdRight"><Pinion size={fine} turn={A.thirdRight.pinion}/></Arbor>
    <Arbor name="centre"><Wheel count={W.centre} size={coarse} colour="must" hub={15} spokes={6} rim={7} half={3.2}/></Arbor>
    <Arbor name="second"><Pinion size={coarse} turn={A.second.pinion}/></Arbor>
    <Arbor name="secondRight"><Pinion size={coarse} turn={A.secondRight.pinion}/></Arbor>
    {/* The anchor lets the escape wheel on by half a tooth with every swing. */}
    <g transform="translate(0 -98)"><g data-part="anchor"><path strokeWidth="1.1" d="M0 -5 Q9 -4 13.5 5 L15 16 L11.5 15 L9.5 8 Q5 3.5 0 3.5 Q-5 3.5 -9.5 8 L-11.5 15 L-15 16 L-13.5 5 Q-9 -4 0 -5Z" style={fill('cloud')}/><circle r="2.4" style={fill('draw')}/></g></g>
  </>;
});
const Dial=memo(function Dial({struck}){
  let minor='',major='';
  for(let i=0;i<60;i++){const line=`M${clockPoint(i%5?141:138.5,i*6)} L${clockPoint(145.4,i*6)}`;if(i%5)minor+=line;else major+=line;}
  return <>
    <path fillRule="evenodd" d="M146 0 A146 146 0 1 1 -146 0 A146 146 0 1 1 146 0Z M111 0 A111 111 0 1 0 -111 0 A111 111 0 1 0 111 0Z" style={fill('dial')}/>
    <path data-part="band" strokeWidth="1.1" style={fill('band')}/><path data-part="lap" strokeWidth="1" style={fill('must')}/>
    <circle r="146"/><circle r="114" strokeWidth=".8"/><circle r="111"/>
    <path strokeWidth="1" d={minor}/><path strokeWidth="2.2" d={major}/>
    {DIAL.map(minutes=>{const [x,y]=clockPoint(127,-90-minutes*6).split(' ').map(Number);return <text key={minutes} x={x} y={y} dy=".36em" textAnchor="middle" className={minutes%10?'rd-dial-number rd-dial-five':'rd-dial-number'}>{minutes}</text>;})}
    <g transform="translate(0 -127)"><g data-part="bell"><path strokeWidth="1.2" d="M-9.5 6.5 Q-6.5 3.5 -6.5 -1.5 Q-6 -8 0 -8.5 Q6 -8 6.5 -1.5 Q6.5 3.5 9.5 6.5Z" style={fill('must')}/><path strokeWidth="1.2" d="M-2.5 6.5 a2.5 2.5 0 0 0 5 0Z" style={fill('coral')}/></g>{struck&&<path strokeWidth="1.5" d="M-14 -6 q-4 5 -1 10 M14 -6 q4 5 1 10"/>}</g>
    <g data-part="hand"><path strokeWidth="1.2" d="M-3.6 26 Q0 31 3.6 26 L2.8 0 L2.2 -78 L4.8 -92 L0 -117 L-4.8 -92 L-2.2 -78 L-2.8 0Z" style={fill('hand')}/><g className="rd-grip"><circle cy="-71" r="6.5" strokeWidth="1.2"/><circle cy="-71" r="3" strokeWidth="1" style={fill('cloud')}/></g></g>
    <circle r="8" style={fill('hand')}/><circle r="3.4" strokeWidth="1" style={fill('must')}/>
  </>;
});

const ClockScene=memo(function ClockScene({phase,finished}){
  const clip='rd-clock-'+useId().replace(/[^a-zA-Z0-9]/g,''),night=phase==='break',reading=phase==='focus'||phase==='ready',struck=phase==='done'||phase==='ready';
  const [cx,cy]=CENTRE,x=40,y=16,w=310,h=456,r=w/2,sea=398,base=450,R=r+4;
  const arch=`M${x} ${y+h} V${y+r} A${r} ${r} 0 0 1 ${x+w} ${y+r} V${y+h} Z`;
  const on=degrees=>clockPoint(R,degrees).split(' ').map((value,index)=>n(Number(value)+CENTRE[index])),[p1x,p1y]=on(188),[p2x,p2y]=on(259);
  const corner=<g>
    <path d={`M${x-8} ${y-8} L${p2x} ${y-8} L${p2x} ${p2y} A${R} ${R} 0 0 0 ${p1x} ${p1y} L${x-8} ${p1y} Z`} style={fill('coral')}/>
    <path strokeWidth="1" d={[16,32,48,64,80,96].map(s=>`M${x-8} ${y-8+s} L${x-8+s} ${y-8}`).join('')}/>
    <circle cx={x} cy={y} r="4" style={fill('bg')}/>
    <rect x={x-8} y={p1y} width="4.6" height={n(y+h-p1y)} strokeWidth="1" style={fill('sea')}/>
  </g>;
  let top=base;
  const pile=BOOKS.map(([colour,width,height,dx,flip])=>{top-=height;return {colour,width,height,x:cx-width/2+dx,y:top,flip,middle:cx+dx};});
  const last=pile[finished-1],seat=last?[last.middle,last.y]:[cx,base-6];
  return <svg className={'rd-timer-scene rd-draw'+(night?' rd-night':'')} viewBox={`0 0 390 ${HEIGHT}`} aria-hidden="true" focusable="false">
    <defs><clipPath id={clip}><path d={arch}/></clipPath></defs>
    <g clipPath={`url(#${clip})`}>
      <rect x={x-2} y={y-2} width={w+4} height={h+4} stroke="none" style={fill('sky')}/>
      {night?STARS.map(([a,b,size])=><Star key={a} x={a} y={b} size={size}/>):<rect data-part="dusk" x={x-2} y={y-2} width={w+4} height={h+4} stroke="none" style={fill('coral')}/>}
      <path d={`M40 ${sea} L62 ${sea-26} L76 ${sea-15} L92 ${sea-22} L110 ${sea}Z`} style={fill('coral')}/><path strokeWidth=".8" d={`M62 ${sea-26} l6 15 M92 ${sea-22} l-2 13`}/>
      <Cloud x={118} y={sea} size={.86}/><Cloud x={284} y={sea} size={1.02}/><Cloud x={338} y={sea} size={.62}/>
      {!night&&<Birds d="M58 330 q5 -5 9 0 q4 -5 9 0 M84 344 q4 -4 7 0 q3 -4 7 0"/>}
      <rect x={x-2} y={sea} width={w+4} height={y+h-sea+2} stroke="none" style={fill('sea')}/><path d={`M${x} ${sea} H${x+w}`}/>
      <path strokeWidth="1" opacity=".55" style={{stroke:'var(--rd-foam)'}} d={`M60 ${sea+16} h18 M92 ${sea+38} h14 M306 ${sea+44} h20 M54 ${sea+56} h12 M300 ${sea+18} h12`}/>
      <path data-part="glow" strokeWidth="1.6" style={{stroke:'var(--rd-sun)'}} d={`M${cx-16} ${sea+8} h32 M${cx-10} ${sea+15} h24`}/>
      <path strokeWidth="1.1" d={`M${cx-62} ${base+3} q4 -13 20 -11 q18 -7 40 -2 q30 -6 42 3 q15 1 18 10Z`} style={fill('rock')}/>
      <Ripple x={cx} y={base+3} size={66}/>
      {pile.map((book,index)=>index<finished
        ?<Lying key={index} x={book.x} y={book.y} width={book.width} height={book.height} colour={book.colour} flip={book.flip}/>
        :<rect key={index} x={book.x} y={book.y} width={book.width} height={book.height} rx="2" strokeDasharray="4 4" strokeWidth="1.1" opacity=".75" style={{stroke:'var(--rd-dash)'}}/>)}
      <g transform={`translate(${seat})`}>{reading
        ?<g transform="scale(.72)"><path d="M0 0 l-29 -12 v-17 l29 12 l29 -12 v17 Z" style={fill('cloud')}/><path strokeWidth="1.1" d="M0 0 v-17"/><path strokeWidth=".8" d="M-23 -21.5 l17 7 M-23 -16.5 l17 7 M6 -14.5 l17 -7 M6 -9.5 l17 -7"/></g>
        :<g transform="scale(.8)"><path d="M13 -18 q15 -2 12 8 q-3 7 -15 5" strokeWidth="3.6"/><path d="M13 -18 q15 -2 12 8 q-3 7 -15 5" strokeWidth="1.6" style={{stroke:'var(--rd-coral)'}}/><path d="M-17 -22 h32 q0 21 -10 21 h-12 q-10 0 -10 -21Z" style={fill('coral')}/><ellipse cx="-1" cy="-22" rx="16" ry="3.4" style={fill('cloud')}/></g>}
      </g>
      <g transform={`translate(${cx} ${cy-98})`}><g data-part="pendulum">
        <path d="M-1.8 0 V266 H1.8 V0Z" strokeWidth="1" style={fill('must')}/>
        <g transform={`translate(0 ${ROD})`}>{night
          ?<><circle r="21" style={fill('sea')}/><path d="M7 -20 A21 21 0 1 0 20 7 A17 17 0 0 1 7 -20Z" style={fill('sun')}/></>
          :<><path strokeWidth="1.6" d={Array.from({length:12},(_,i)=>`M${clockPoint(24.5,i*30)} L${clockPoint(29,i*30)}`).join('')}/><circle r="21" style={fill('sun')}/><path strokeWidth=".9" d="M-11 -6 q9 -8 18 -1"/></>}</g>
      </g></g>
      <g transform={`translate(${cx} ${cy})`}><Clockwork/><Dial struck={struck}/></g>
    </g>
    {corner}<g transform={`translate(${2*cx} 0) scale(-1 1)`}>{corner}</g>
    <Frame d={arch}/>
    <rect x={x-9} y={y+h} width={w+18} height="12" rx="2" style={fill('sea')}/>
    <path strokeWidth=".9" opacity=".7" style={{stroke:'var(--rd-foam)'}} d={hatch(x-9,y+h,28,12,4)+hatch(x+w-19,y+h,28,12,4)}/>
    <Branch x={24} y={HEIGHT} height={196} pairs={7} turn={-3} colour="blue2" length={33} width={9}/><Grass x={48} y={HEIGHT} blades={5} length={50}/><Mushroom x={66} y={HEIGHT-1} size={1.3}/><Mushroom x={83} y={HEIGHT} size={.9}/>
    <Leaf x={342} y={HEIGHT} length={84} width={19} turn={-18} colour="teal2"/><Leaf x={372} y={HEIGHT} length={64} width={16} turn={10} colour="teal"/><Bud from={[352,HEIGHT]} to={[340,HEIGHT-190]} bend={28} size={10}/><Bud from={[366,HEIGHT]} to={[375,HEIGHT-124]} bend={-20} size={8}/>
  </svg>;
});

const WIND=1500,SWING=5,FRAME=32;
// While the hand is dragged, a minute moves the train by two beats: every step clicks, and nothing spins.
const CLICK=2/60;
// The motion is drawn straight into the picture; React only draws it again when the phase or the pile changes. The time always
// comes from the timer itself, so the clock is right again after the phone slept. When nothing moves, nothing runs.
function createClockMotion(){
  const calm=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let timer=null,parts=[],drawn={},shown=null,train=0,offset=0,wind=null,phase=0,slip=0,swing=0,struck=0,last=0,frame=0,aim=null,grabbed=null,released=0;
  const seconds=now=>timer.phase==='focus'||timer.phase==='break'?dialSeconds(timerLeft(timer,now)/1000,timer.total/1000,isTimerRunning(timer)&&!calm?.matches):0;
  function put(name,attribute,value){if(drawn[name]===value)return;drawn[name]=value;parts.forEach(part=>{if(part.dataset.part===name)part.setAttribute(attribute,value);});}
  function paint(now){
    const angle=swing*Math.sin(Math.PI*phase),turn=(name,degrees,pivot='')=>put(name,'transform',`rotate(${(degrees%360).toFixed(2)}${pivot})`);
    Object.entries(CLOCK_TURNS).forEach(([name,speed])=>turn(name,train*speed));
    turn('pendulum',angle);turn('anchor',angle*1.3);put('glow','transform',`translate(${(-ROD*Math.sin(angle*Math.PI/180)).toFixed(2)} 0)`);
    turn('hand',handAngle(shown));turn('bell',struck?16*Math.exp((struck-now)/700)*Math.sin((now-struck)/38):0,' 0 -9');
    const {band,lap}=dialBands(shown);put('band','d',band);put('lap','d',lap);
    put('dusk','opacity',(timer.phase==='done'?.6:timer.phase==='focus'?Math.max(0,.6-shown*1000/timer.total):0).toFixed(2));
  }
  function run(now){if(!frame){last=now;frame=requestAnimationFrame(step);}}
  // Takes the hand to its place and the wheels along with it, so that both are in step again.
  function settle(target,now,length,more){offset=windOffset(train,target,more);wind={from:shown,train,at:now,length};}
  function step(){
    frame=0;
    const now=Date.now(),wait=now-last;
    if(wait>=0&&wait<FRAME-4&&!wind&&aim===null){frame=requestAnimationFrame(step);return;}
    const time=Math.min(.1,Math.max(0,wait/1000)),running=isTimerRunning(timer)&&!calm?.matches,target=seconds(now);
    last=now;
    if(aim!==null){
      shown=calm?.matches||Math.abs(aim-shown)<.5?aim:shown+(aim-shown)*(1-Math.exp(-22*time));
      train=grabbed.train+(shown-grabbed.shown)*CLICK;
    }else if(wind){
      const share=calm?.matches?1:Math.min(1,Math.max(0,(now-wind.at)/wind.length)),done=easeClock(share);
      shown=wind.from+(target-wind.from)*done;train=wind.train+(target+offset-wind.train)*done;
      if(share===1)wind=null;
    }else{shown=target;train=shown+offset;}
    if(running){slip*=Math.exp(-3*time);phase=timerLeft(timer,now)/1000+slip;}else phase-=time;
    swing=calm?.matches?0:swing+((running?SWING:0)-swing)*Math.min(1,time*(running?2.5:1.3));
    if(struck&&now-struck>4000)struck=0;
    if(!running&&swing<.03)swing=0;
    paint(now);
    if(isTimerRunning(timer)||wind||swing||struck||aim!==null)frame=requestAnimationFrame(step);
  }
  return {
    // Called after every drawing of the scene: the parts may be new ones, and the timer may have taken a step.
    follow(root,next){
      const now=Date.now(),before=timer;
      timer=next;parts=[...root.querySelectorAll('[data-part]')];drawn={};
      if(before!==next){
        const target=seconds(now),fresh=!before&&next.phase==='focus'&&isTimerRunning(next)&&next.left===next.total&&now-next.since<WIND;
        if(!before){shown=fresh?0:target;train=shown;swing=isTimerRunning(next)&&!fresh?SWING:0;}
        // Setting the clock: the hand runs to its new place and the wheels turn along with it.
        if(!calm?.matches&&now-released<500)settle(target,now,260,0);
        else if(!calm?.matches&&Math.abs(target-shown)>2)settle(target,now,WIND,60);
        else if(wind)wind=null;
        if(isTimerRunning(next))slip=((phase-timerLeft(next,now)/1000)%2+3)%2-1;
        if(before&&isTimerRunning(before)&&(next.phase==='done'||next.phase==='ready')&&now-next.since<4000&&!calm?.matches)struck=now;
        if(!wind&&aim===null){shown=target;train=shown+offset;}
      }
      paint(now);run(now);
    },
    seconds:()=>shown,
    aim(value){if(aim===null){grabbed={shown,train};wind=null;}aim=value;run(Date.now());},
    release(){
      if(aim===null)return;
      const now=Date.now();
      aim=null;released=now;if(!calm?.matches)settle(seconds(now),now,400,0);run(now);
    },
    stop(){cancelAnimationFrame(frame);frame=0;}
  };
}

// Dragging the hand with a finger or the mouse. The hand has to be touched itself, so that a tap on the dial changes nothing.
// `onHold` tells when a finger takes the hand and when it lets go without setting it. `onAim(minutes)` follows the finger,
// `onAim(null)` is a drag that was broken off, `onSet(minutes)` is the length it was left at.
const DIAL_RADIUS=150,FINGER=28;
function ClockHand({timer,motion,onHold,onAim,onSet}){
  const drag=useRef(null),latest=useRef(null);latest.current={onHold,onAim,onSet};
  function place(event){
    const box=event.currentTarget.getBoundingClientRect(),scale=box.width/(2*DIAL_RADIUS)||1,x=(event.clientX-box.left)/scale-DIAL_RADIUS,y=(event.clientY-box.top)/scale-DIAL_RADIUS;
    return {x,y,scale,angle:Math.atan2(y,x)*180/Math.PI};
  }
  function begin(event){
    if(drag.current||!event.isPrimary||event.button>0)return;
    const {x,y,scale,angle}=place(event),seconds=motion.current.seconds();
    if(!isOnHand(x,y,seconds,FINGER/scale))return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current={id:event.pointerId,angle,seconds,from:seconds,limits:roundLimits(timer,Date.now()),minutes:null};
    latest.current.onHold(true);
  }
  function move(event){
    const held=drag.current;if(held?.id!==event.pointerId)return;
    const {x,y,angle}=place(event);
    // Close to the middle a small step is a wild turn.
    if(Math.hypot(x,y)<24)return;
    held.seconds=dragSeconds(held.seconds,turnBetween(held.angle,angle),held.limits);held.angle=angle;
    if(held.minutes===null&&Math.abs(held.seconds-held.from)<20)return;
    const minutes=Math.min(held.limits.max,Math.max(held.limits.min,Math.round(held.seconds/60)));
    if(minutes===held.minutes)return;
    held.minutes=minutes;motion.current.aim(minutes*60);latest.current.onAim(minutes);
  }
  function end(keep){
    const held=drag.current;drag.current=null;
    if(!held)return;
    motion.current?.release();
    if(keep&&held.minutes!==null){latest.current.onSet(held.minutes);return;}
    if(held.minutes!==null)latest.current.onAim(null);
    latest.current.onHold(false);
  }
  const endRef=useRef(end);endRef.current=end;
  useEffect(()=>{
    const hidden=()=>{if(document.visibilityState!=='visible')endRef.current(false);};
    document.addEventListener('visibilitychange',hidden);
    return()=>{document.removeEventListener('visibilitychange',hidden);endRef.current(false);};
  },[]);
  const mine=keep=>event=>{if(drag.current?.id===event.pointerId)end(keep);};
  return <div className="rd-timer-dial" onPointerDown={begin} onPointerMove={move} onPointerUp={mine(true)} onPointerCancel={mine(false)} onLostPointerCapture={mine(false)}/>;
}

// `aim` is the number of minutes the hand is being dragged to. The slider does the same for VoiceOver and the keyboard.
export function ReadingClock({timer,now,aim,onHold,onAim,onSet}){
  const reading=timer.phase==='focus',limits=reading?roundLimits(timer,now):null,minutes=aim??Math.max(1,Math.ceil(timerLeft(timer,now)/60000));
  const box=useRef(null),motion=useRef(null);
  useLayoutEffect(()=>{if(!motion.current)motion.current=createClockMotion();motion.current.follow(box.current,timer);},[timer]);
  useLayoutEffect(()=>()=>{motion.current?.stop();},[]);
  return <div className={'rd-timer-clock'+(reading?' rd-can-drag':'')+(aim==null?'':' rd-aiming')} ref={box}>
    <ClockScene phase={timer.phase} finished={timer.finished}/>
    {reading&&<>
      <input type="range" className="rd-timer-range" min={Math.min(limits.min,minutes)} max={Math.max(limits.max,minutes)} step="1" value={minutes} onChange={event=>onSet(Number(event.target.value))} aria-label="Zeit bis zur Pause" aria-valuetext={minutes===1?'1 Minute':`${minutes} Minuten`}/>
      <ClockHand timer={timer} motion={motion} onHold={onHold} onAim={onAim} onSet={onSet}/>
    </>}
  </div>;
}
