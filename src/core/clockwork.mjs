// The clockwork of the reading timer: where its wheels stand, how they mesh and where everything points at a given second.
// Nothing here touches the browser or the clock on the wall, so the gears can be tested like the rest of the timer.
//
// The train is a real one. The centre wheel has 36 teeth, the next ones 30 and 24, and each drives a pinion of 6 leaves:
// 36/6 * 30/6 * 24/6 = 120. The escape wheel with its 15 teeth turns twice a minute while the hand takes an hour.

const RAD=Math.PI/180;
const PINION=6;
// Size of a tooth: the centre wheel is cut a little coarser than the rest.
export const CENTRE_TOOTH=3,TRAIN_TOOTH=2.6;
export const CLOCK_WHEELS={centre:36,second:30,third:24,escape:15};
// Degrees per second that is still left. The hand runs clockwise while the seconds go down, neighbours turn the other way.
export const CLOCK_TURNS={centre:-.1,second:.6,third:-3,escape:12};

// Distances between the arbors follow from the teeth. The train stands twice, left and right of the escape wheel.
const PLACES=(()=>{
  const escape=[0,-64],toThird=TRAIN_TOOTH*(CLOCK_WHEELS.third+PINION)/2,toSecond=TRAIN_TOOTH*(CLOCK_WHEELS.second+PINION)/2,toCentre=CENTRE_TOOTH*(CLOCK_WHEELS.centre+PINION)/2;
  const third=[escape[0]-toThird*Math.cos(20*RAD),escape[1]+toThird*Math.sin(20*RAD)];
  const far=Math.hypot(...third),turn=Math.atan2(third[1],third[0])-Math.acos((far**2+toCentre**2-toSecond**2)/(2*far*toCentre));
  const second=[toCentre*Math.cos(turn),toCentre*Math.sin(turn)],mirror=([x,y])=>[-x,y];
  return {centre:[0,0],escape,third,second,thirdRight:mirror(third),secondRight:mirror(second)};
})();
const direction=(from,to)=>Math.atan2(to[1]-from[1],to[0]-from[0])/RAD;
const part=value=>((value%1)+1)%1;
// How far the gap of one wheel is from the tooth of the other where they touch, as a share of a tooth. 0 is a perfect fit.
export function meshError(from,teeth1,angle1,to,teeth2,angle2){
  const way=direction(from,to),off=part((way-angle1)/(360/teeth1)+(way+180-angle2)/(360/teeth2)-.5);
  return Math.min(off,1-off);
}
// The turn that puts the gap of the second wheel on the tooth of the first.
function fit(from,teeth1,angle1,to,teeth2){
  const way=direction(from,to),pitch=360/teeth2;
  return part((way+180)/pitch+(way-angle1)/(360/teeth1)-.5)*pitch;
}
const P=PLACES,W=CLOCK_WHEELS;
const escapePinion=fit(P.third,W.third,0,P.escape,PINION),thirdRight=fit(P.escape,PINION,escapePinion,P.thirdRight,W.third);
// `at` is the arbor, `wheel` and `pinion` the turn each is fixed on it with, `speed` names its entry in CLOCK_TURNS.
export const CLOCK_ARBORS={
  centre:{at:P.centre,speed:'centre',wheel:0},
  second:{at:P.second,speed:'second',wheel:0,pinion:fit(P.centre,W.centre,0,P.second,PINION)},
  secondRight:{at:P.secondRight,speed:'second',wheel:fit(P.thirdRight,PINION,0,P.secondRight,W.second),pinion:fit(P.centre,W.centre,0,P.secondRight,PINION)},
  third:{at:P.third,speed:'third',wheel:0,pinion:fit(P.second,W.second,0,P.third,PINION)},
  thirdRight:{at:P.thirdRight,speed:'third',wheel:thirdRight,pinion:0},
  escape:{at:P.escape,speed:'escape',wheel:0,pinion:escapePinion}
};

const hundredth=value=>Math.round(value*100)/100;
export function clockPoint(radius,degrees){return `${hundredth(radius*Math.cos(degrees*RAD))} ${hundredth(radius*Math.sin(degrees*RAD))}`;}

export const easeClock=share=>share*share*(3-2*share);
const TICK=.17;
// The seconds the dial shows. As in a real clock the wheels stand still and jump on with every second.
export function dialSeconds(left,total,smooth=true){
  const up=Math.ceil(left);
  return smooth?Math.min(total,up+1-easeClock(Math.min(1,(up-left)/TICK))):up;
}
export function handAngle(seconds){return -seconds/10;}

// The band between the hand and the bell at the top: the time that is left. A dial holds one hour; `lap` is what goes beyond it.
const LARGEST=359.9;
function ring(outer,inner,degrees){
  if(degrees<.1)return 'M0 0';
  const from=-90-Math.min(LARGEST,degrees),far=degrees>180?1:0;
  return `M${clockPoint(outer,from)} A${outer} ${outer} 0 ${far} 1 ${clockPoint(outer,-90)} L${clockPoint(inner,-90)} A${inner} ${inner} 0 ${far} 0 ${clockPoint(inner,from)} Z`;
}
export function dialBands(seconds){return {band:ring(142.6,114,Math.min(3600,seconds)/10),lap:ring(120,114,Math.max(0,seconds-3600)/10)};}

// Dragging the hand. A finger goes round in a circle, the time does not: the turns are added up, so the hand stops at both
// ends of its range and waits there until the finger comes back. A whole turn too far is taken off again.
export function turnBetween(from,to){return ((to-from)%360+540)%360-180;}
export function dragSeconds(seconds,turned,{min,max}){
  const next=seconds-turned*10;
  return next<min*60-3600?next+3600:next>max*60+3600?next-3600:next;
}
// Whether a finger at x, y (from the middle of the dial) is on the hand. `reach` is how far beside it still counts.
export function isOnHand(x,y,seconds,reach){
  const angle=(handAngle(seconds)-90)*RAD,along=x*Math.cos(angle)+y*Math.sin(angle),beside=Math.abs(y*Math.cos(angle)-x*Math.sin(angle));
  return along>30&&along<150&&beside<=reach;
}

// What the train has to be ahead of the dial by, so that a wound clock ticks on in step: always an even number of seconds,
// as every second beat finds the escape wheel in the same place. `more` is how far the wheels turn on the way.
export function windOffset(train,seconds,more=60){return 2*Math.round((train+more-seconds)/2);}
