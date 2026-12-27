import React,{createContext,useContext,useEffect,useId,useRef} from "react";
import {blink,rain} from "./surprises.js";
import {digitLights} from "../core/new-year.mjs";

// The drawings of the phone view: ink lines with flat fills, in the manner of a storybook plate.
// They are built from a few small parts so that every picture can be drawn from the reader's own books.
// Colours come from the stylesheet (--rd-*), so the same drawing has a day and a night version.

const fill=name=>({fill:`var(--rd-${name})`});
const round=value=>Math.round(value*10)/10;
// A steady scatter: the same book lies the same way on every device.
const scatter=(index,salt)=>(((index*37+salt*53)%19)/18)-.5;

function Cloud({x,y,size=1}){
  const blobs=[[-46,-9,14],[-27,-20,19],[0,-30,25],[29,-21,20],[50,-9,13]];
  return <g>
    {blobs.map(([dx,dy,r],index)=><circle key={'o'+index} cx={round(x+dx*size)} cy={round(y+dy*size)} r={round(r*size+1.2)} stroke="none" style={fill('draw')}/>)}
    <rect x={round(x-60*size-1.2)} y={round(y-10*size)} width={round(123*size+2.4)} height={round(10*size+2)} stroke="none" style={fill('draw')}/>
    {blobs.map(([dx,dy,r],index)=><circle key={'i'+index} cx={round(x+dx*size)} cy={round(y+dy*size)} r={round(r*size)} stroke="none" style={fill('cloud')}/>)}
    <rect x={round(x-60*size)} y={round(y-9.5*size)} width={round(123*size)} height={round(9.5*size+2)} stroke="none" style={fill('cloud')}/>
    <path strokeWidth=".9" d={`M${round(x-14*size)} ${round(y-24*size)} q${round(8*size)} ${round(-8*size)} ${round(18*size)} ${round(-2*size)} M${round(x+20*size)} ${round(y-12*size)} q${round(7*size)} ${round(-6*size)} ${round(15*size)} ${round(-1*size)} M${round(x-40*size)} ${round(y-9*size)} q${round(6*size)} ${round(-5*size)} ${round(12*size)} 0`}/>
  </g>;
}
// A lying book seen from the side: the cover, the block of pages at one end, a band on the spine.
function Lying({x,y,width,height,colour,flip}){
  const pages=width*.3,px=flip?x+1:x+width-pages,band=flip?x+width*.84:x+width*.16;
  return <g>
    <rect x={round(x)} y={round(y)} width={round(width)} height={round(height)} rx={Math.min(2,height/3)} style={{fill:colour}}/>
    {height>=6&&<rect x={round(px)} y={round(y+height*.17)} width={round(pages-1)} height={round(height*.66)} strokeWidth=".9" style={fill('cloud')}/>}
    {height>=9&&<path strokeWidth=".6" d={`M${round(px+2)} ${round(y+height/2)} h${round(pages-5)}`}/>}
    {height>=6&&<path strokeWidth=".9" d={`M${round(band)} ${round(y+.8)} v${round(height-1.6)}`}/>}
  </g>;
}
// A tower of lying books that stands on `base`. Returns the drawing and the height it reaches.
function tower({x,base,colours,width=36,height=13,loose=4,salt=0}){
  let y=base;
  const books=colours.map((colour,index)=>{
    const wide=width+scatter(index,salt)*10*(width/36),tall=height+scatter(index,salt+3)*3*(height/13),shift=scatter(index,salt+7)*2*loose;
    y-=tall;
    return <Lying key={index} x={x-wide/2+shift} y={y} width={wide} height={tall} colour={colour} flip={index%3===1}/>;
  });
  return {books,top:y};
}
function Ripple({x,y,size}){
  return <g style={{stroke:'var(--rd-foam)'}}><ellipse cx={x} cy={y} rx={size} ry={round(size*.2)} strokeWidth="1.1"/><ellipse cx={x} cy={round(y+.6)} rx={round(size*1.5)} ry={round(size*.3)} strokeWidth=".8" opacity=".7"/></g>;
}
function Leaf({x,y,length,width,turn,colour,rib=true}){
  return <g transform={`translate(${round(x)} ${round(y)}) rotate(${turn})`}>
    <path d={`M0 0 C${round(width)} ${round(-length*.25)} ${round(width)} ${round(-length*.7)} 0 ${round(-length)} C${round(-width)} ${round(-length*.7)} ${round(-width)} ${round(-length*.25)} 0 0Z`} style={fill(colour)}/>
    {rib&&<path strokeWidth=".8" d={`M0 ${round(-length*.1)} L0 ${round(-length*.8)}`}/>}
  </g>;
}
function Branch({x,y,height,pairs,turn,colour,length=26,width=7}){
  return <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <path strokeWidth="1.5" d={`M0 0 L0 ${-height}`}/>
    {Array.from({length:pairs},(_,index)=>{const at=(index+.6)/pairs,size=1-.45*at;return <g key={index}><Leaf x={0} y={-height*at} length={length*size} width={width*size} turn={-60} colour={colour}/><Leaf x={0} y={-height*at} length={length*size} width={width*size} turn={60} colour={colour}/></g>;})}
    <Leaf x={0} y={-height} length={length*.6} width={width*.6} turn={0} colour={colour}/>
  </g>;
}
// A long stem with a white bud, as they lean over the frames.
function Bud({from,to,bend=30,size=8}){
  const [x0,y0]=from,[x1,y1]=to,d=`M${x0} ${y0} C${x0+bend} ${round(y0-(y0-y1)*.4)} ${x1-bend} ${round(y1+(y0-y1)*.35)} ${x1} ${y1}`;
  return <g>
    <path strokeWidth="3.6" d={d}/><path strokeWidth="1.9" d={d} style={{stroke:'var(--rd-teal)'}}/>
    <Leaf x={x1} y={y1+2} length={size*1.5} width={size*.6} turn={-140} colour="teal" rib={false}/><Leaf x={x1} y={y1+2} length={size*1.5} width={size*.6} turn={140} colour="teal" rib={false}/>
    <circle cx={x1} cy={round(y1-size*.55)} r={size} style={fill('cloud')}/><path strokeWidth=".8" d={`M${round(x1-size*.5)} ${round(y1-size*.7)} q${round(size*.5)} ${round(-size*.5)} ${size} 0`}/>
  </g>;
}
function Mushroom({x,y,size=1}){
  return <g>
    <rect x={round(x-2.2*size)} y={round(y-9*size)} width={round(4.4*size)} height={round(9*size)} rx="1.5" strokeWidth="1" style={fill('cloud')}/>
    <path strokeWidth="1.1" d={`M${round(x-8*size)} ${round(y-8*size)} Q${x} ${round(y-23*size)} ${round(x+8*size)} ${round(y-8*size)}Z`} style={fill('must')}/>
    <circle cx={round(x-2.5*size)} cy={round(y-12*size)} r={round(1.1*size)} strokeWidth=".6" style={fill('cloud')}/><circle cx={round(x+2.8*size)} cy={round(y-11*size)} r={round(.9*size)} strokeWidth=".6" style={fill('cloud')}/>
  </g>;
}
function Grass({x,y,blades,colour='teal2',length=30,spread=50}){
  return <g>{Array.from({length:blades},(_,index)=><Leaf key={index} x={x+(index-(blades-1)/2)*4} y={y} length={length*(.7+.3*((index*37)%10)/10)} width={3.6} turn={(index-(blades-1)/2)*spread/blades} colour={colour} rib={false}/>)}</g>;
}
function Sun({x,y,size}){return <g><circle cx={x} cy={y} r={size} style={fill('sun')}/><path strokeWidth=".8" d={`M${round(x-size*.5)} ${round(y-size*.3)} q${round(size*.42)} ${round(-size*.36)} ${round(size*.85)} ${round(-size*.05)}`}/></g>;}
function Birds({d}){return <path strokeWidth="1.1" d={d}/>;}
// The sky of the moment, see useSky.js. The world in the window takes the colours of the hour (.rd-world in reading.css); frame and plants keep those of the page.
export const PLAIN_SKY={phase:'day',season:'summer',falling:'',christmas:false,whale:0,whaleAfter:0};
export const SkyContext=createContext(PLAIN_SKY);
// What Christmas brings into the drawings, see christmas.mjs: a chain of lights, a fir tree, presents, and a red cap for sun and moon.
const BULBS=['bauble','must','fir','blue2'];
// `at` are the points the chain is fastened to; it hangs down a little between them.
function LightChain({at,sag=9,size=2.7,night}){
  const middle=at.slice(1).map((to,index)=>[at[index],[(at[index][0]+to[0])/2,(at[index][1]+to[1])/2+sag],to]);
  const bulbs=middle.flatMap(([a,b,c])=>[.22,.5,.78].map(t=>[0,1].map(axis=>round((1-t)*(1-t)*a[axis]+2*t*(1-t)*b[axis]+t*t*c[axis]))));
  // Bulbs of one colour glow together, so only four things change.
  return <g className={night?'rd-lights-night':undefined}><path strokeWidth="1.1" style={{stroke:'var(--rd-line)'}} d={middle.map(([a,b,c])=>`M${a.map(round).join(' ')} Q${b.map(round).join(' ')} ${c.map(round).join(' ')}`).join('')}/>
    {BULBS.map((colour,group)=><g key={colour} className="rd-bulbs" style={{animationDelay:`${-group*1.1}s`}}>{bulbs.filter((_,index)=>index%4===group).map(([x,y])=><g key={x+' '+y}><circle cx={x} cy={y+2} r={round(size*2.1)} stroke="none" opacity={night?.42:.28} style={fill(colour)}/><circle cx={x} cy={y+2} r={size} strokeWidth=".9" style={fill(colour)}/></g>)}</g>)}</g>;
}
// Points on an arch from its left foot to its right one.
const onArch=(cx,cy,rx,ry,from,to,count)=>Array.from({length:count+1},(_,index)=>{const turn=(from+(to-from)*index/count)*Math.PI/180;return [cx+rx*Math.cos(turn),cy+ry*Math.sin(turn)];});
// `x`,`y` is the middle of the fur at the head, `size` half its width.
function SantaHat({x,y,size:s,turn=0}){
  return <g transform={`translate(${round(x)} ${round(y)}) rotate(${turn}) scale(${round(s*10)/100})`}>
    <path d="M-9 -1 C-8 -12 -2 -19 7 -18 C13 -17 17 -11 17 -5 C13 -10 10 -10 8 -8 C9 -5 9 -3 9 -1Z" style={fill('bauble')}/><path strokeWidth=".9" d="M1 -11 q4 -3 7 3"/>
    <circle cx="17" cy="-3.5" r="3.4" style={fill('snow')}/><rect x="-11" y="-2.6" width="22" height="5.6" rx="2.8" style={fill('snow')}/>
  </g>;
}
function FirTree({x,y,height}){
  const s=height/100,p=(dx,dy)=>`${round(x+dx*s)} ${round(y-dy*s)}`;
  const tier=(low,high,wide)=>`M${p(0,high)} Q${p(wide*.35,low+(high-low)*.4)} ${p(wide,low)} Q${p(wide*.8,low-3)} ${p(wide*.62,low+1)} Q${p(wide*.42,low-5)} ${p(wide*.2,low-1)} Q${p(0,low-6)} ${p(-wide*.2,low-1)} Q${p(-wide*.42,low-5)} ${p(-wide*.62,low+1)} Q${p(-wide*.8,low-3)} ${p(-wide,low)} Q${p(-wide*.35,low+(high-low)*.4)} ${p(0,high)}Z`;
  const snow=(low,high,wide)=>`M${p(0,high)} Q${p(wide*.2,low+(high-low)*.55)} ${p(wide*.42,low+(high-low)*.36)} Q${p(wide*.24,low+(high-low)*.36)} ${p(wide*.14,low+(high-low)*.52)} Q${p(0,low+(high-low)*.42)} ${p(-wide*.16,low+(high-low)*.56)} Q${p(-wide*.24,low+(high-low)*.44)} ${p(-wide*.36,low+(high-low)*.42)} Q${p(-wide*.18,low+(high-low)*.6)} ${p(0,high)}Z`;
  const tiers=[[12,52,25],[34,72,20],[56,92,14]];
  return <g><rect x={round(x-3.4*s)} y={round(y-13*s)} width={round(6.8*s)} height={round(13*s)} style={fill('rock')}/>
    {tiers.map((each,index)=><g key={index}><path d={tier(...each)} style={fill(index%2?'fir':'fir2')}/><path strokeWidth=".8" d={snow(...each)} style={fill('snow')}/></g>)}
    {[[-15,16,'bauble'],[2,18,'must'],[15,17,'bauble'],[-7,28,'blue2'],[10,31,'must'],[-10,40,'must'],[5,44,'bauble'],[12,39,'blue2'],[-4,55,'bauble'],[6,61,'must'],[-6,64,'blue2']].map(([dx,dy,colour])=><circle key={dx+' '+dy} cx={round(x+dx*s)} cy={round(y-dy*s)} r={round(2.3*s)} strokeWidth=".9" style={fill(colour)}/>)}
    <g className="rd-twinkle"><Star x={x} y={round(y-94*s)} size={round(7*s)}/></g>
  </g>;
}
function Present({x,y,width,height,colour,ribbon}){
  const cx=x+width/2;
  return <g><rect x={x} y={y-height} width={width} height={height} rx="1.5" style={fill(colour)}/><rect x={round(cx-2.2)} y={y-height} width="4.4" height={height} strokeWidth=".9" style={fill(ribbon)}/>
    <path strokeWidth="1" d={`M${cx} ${y-height} c-9 -1 -10 -9 -5 -9 c3 0 5 5 5 9 c0 -4 2 -9 5 -9 c5 0 4 8 -5 9Z`} style={fill(ribbon)}/></g>;
}
// The bow at the top of the frame, on two sprigs of fir.
function Bow({x,y}){
  return <g>{[-1,1].map(side=><g key={side}>{[[0,24,74],[0,20,98],[0,17,54]].map(([at,length,turn])=><Leaf key={turn} x={x+side*at} y={y} length={length} width={4} turn={side*turn} colour={turn===74?'fir':'fir2'}/>)}</g>)}
    <path d={`M${x} ${y+1} L${x-8} ${y+15} L${x-3.5} ${y+13.5} L${x-1} ${y+17} L${x} ${y+4} L${x+1} ${y+17} L${x+3.5} ${y+13.5} L${x+8} ${y+15}Z`} style={fill('bauble')}/>
    <path d={`M${x} ${y} C${x-7} ${y-10} ${x-16} ${y-8} ${x-14} ${y} C${x-15} ${y+7} ${x-6} ${y+7} ${x} ${y} C${x+6} ${y+7} ${x+15} ${y+7} ${x+14} ${y} C${x+16} ${y-8} ${x+7} ${y-10} ${x} ${y}Z`} style={fill('bauble')}/><circle cx={x} cy={y} r="3.4" style={fill('bauble')}/></g>;
}
function Greeting({x,y,words}){
  const half=round(words.length*4.9+14);
  return <g><path d={`M${x-half+8} ${y+5} h-17 l6 9 l-6 9 h24Z M${x+half-8} ${y+5} h17 l-6 9 l6 9 h-24Z`} style={fill('ribbon')}/>
    <rect x={x-half} y={y} width={half*2} height="18" rx="2" style={fill('bauble')}/><text className="rd-greeting" x={x} y={y+13.6} fontSize="13" textAnchor="middle" textLength={half*2-20} lengthAdjust="spacingAndGlyphs" stroke="none">{words}</text></g>;
}
// Father Christmas crosses the sky where the bird passes on other days.
function PassingSleigh(){
  const deer=(x,y)=><g key={x} transform={`translate(${x} ${y})`}><path strokeWidth="1" d="M-6 -1 C-5 -4 1 -4 3 -3 L6 -8 L10 -7 L9 -5 L6 -4.5 L4 1 C1 2 -3 2 -5 1Z" style={fill('deer')}/><path strokeWidth="1" d="M-4 1 l-3 5 M-2 1.5 l0 5 M2 1.5 l3 4 M3.5 0 l5 3 M6.5 -8 l-2 -5 M5.6 -10.4 l-3 -1 M7.5 -8 l1 -5 M8 -10.4 l2.6 -1.4"/></g>;
  return <g className="rd-bird"><g className="rd-bird-rise">
    <path strokeWidth=".9" d="M-10 -3 Q4 -1 20 -5"/>{deer(1,0)}{deer(15,-2)}
    <path d="M-21 -9 q2 -6 6 -5 q5 1 4 8Z" style={fill('bauble')}/><circle cx="-14.5" cy="-15" r="2.6" strokeWidth=".9" style={fill('snow')}/><path strokeWidth=".9" d="M-17.4 -16 q2 -6 -3 -6 q6 -3 8.6 5Z" style={fill('bauble')}/>
    <path d="M-27 -10 q4 -1 4 3 H-12 q3 0 4 -4 q2 7 -4 9 H-22 q-5 -1 -5 -8Z" style={fill('must')}/><path strokeWidth="1.2" d="M-27 5 H-9 q4 0 4 -4 M-21 2 v3 M-13 2 v3"/>
  </g></g>;
}
// Sun by day, a crescent moon by night, with a pale ring around it. A tap wakes it up.
function Light({x,y,size,phase,hat=false}){
  const night=phase==='night',at=(dx,dy)=>`${round(x+dx*size)} ${round(y+dy*size)}`,fx=night?x-size*.42:x,fy=night?y+size*.2:y+size*.05,f=night?size*.72:size;
  return <g className="rd-secret" onClick={blink}>
    <circle cx={x} cy={y} r={round(size*1.7)} stroke="none" style={fill('glow')}/>
    <g className="rd-disc">
      {night?<path d={`M${at(.35,-.94)} A${size} ${size} 0 1 0 ${at(.94,.35)} A${round(size*.8)} ${round(size*.8)} 0 0 1 ${at(.35,-.94)}Z`} style={fill('sun')}/>:<Sun x={x} y={y} size={size}/>}
      <g className="rd-face" opacity="0">
        {!night&&<circle cx={x} cy={y} r={round(size*.86)} stroke="none" style={fill('sun')}/>}
        {[-1,1].map(side=><ellipse key={side} className="rd-eye" cx={round(fx+side*f*.33)} cy={round(fy-f*.14)} rx={round(f*.1)} ry={round(f*.17)} stroke="none" style={fill('draw')}/>)}
        <path strokeWidth="1.2" d={`M${round(fx-f*.26)} ${round(fy+f*.28)} q${round(f*.26)} ${round(f*.24)} ${round(f*.52)} 0`}/>
      </g>
      {hat&&<SantaHat x={night?x-size*.34:x-size*.3} y={night?y-size*.76:y-size*.82} size={size*.72} turn={night?-24:-18}/>}
    </g>
  </g>;
}
// A cloud with rain in it. Its flat underside shows only when it goes up. `lift` is the way it has above it.
function RainCloud({x,y,size,lift=30}){
  return <g className="rd-secret" data-lift={lift} onClick={rain}>
    {[-46,-34,-22,-10,2,14,26,38,50].map((dx,index)=><path key={dx} className="rd-drop" opacity="0" strokeWidth="1.8" style={{stroke:'var(--rd-rain)'}} d={`M${round(x+dx*size)} ${round(y-8-index%2*4)} l-1.5 6.5`}/>)}
    <g className="rd-puff"><Cloud x={x} y={y} size={size}/><path d={`M${round(x-60*size)} ${y+1} H${round(x+63*size)}`}/></g>
  </g>;
}
const STARS=[[74,112,1],[92,84,.7],[128,98,1.2],[152,78,.7],[196,84,.8],[212,104,1],[276,112,.8],[282,140,.6],[66,138,.7],[222,72,.6]];
function Stars({list}){return <g>{list.map(([x,y,size],index)=><path key={index} className="rd-twinkle" stroke="none" style={{...fill('sun'),animationDelay:`${-index*1.7}s`}} d={`M${x} ${round(y-4*size)} Q${round(x+.6*size)} ${round(y-.6*size)} ${round(x+4*size)} ${y} Q${round(x+.6*size)} ${round(y+.6*size)} ${x} ${round(y+4*size)} Q${round(x-.6*size)} ${round(y+.6*size)} ${round(x-4*size)} ${y} Q${round(x-.6*size)} ${round(y-.6*size)} ${x} ${round(y-4*size)}Z`}/>)}</g>;}
// Snow, blossom or leaves on their way down to the water. Without movement they hang in the air where they are drawn.
function Falling({kind,left,right,top,bottom}){
  if(!kind)return null;
  if(kind==='snow'){
    // Three sheets of flakes, each drawn twice above itself, so that only three things move and the snow never ends.
    const tall=bottom-top;
    return <g>{[0,1,2].map(sheet=><g key={sheet} className="rd-snow" style={{'--rd-down':tall+'px',animationDuration:[13,17,22][sheet]+'s'}}>{Array.from({length:14},(_,index)=>{
      const at=index%7,x=left+(right-left)*((at*3+sheet)%7+.5+scatter(at,sheet*3+2)*.8)/7,y=top+tall*(at+.5+scatter(at,sheet+9)*.7)/7-(index<7?0:tall);
      return <circle key={index} cx={round(x)} cy={round(y)} r={round(2.7-sheet*.5)} strokeWidth=".6" style={fill('snow')}/>;
    })}</g>)}</g>;
  }
  const many=9;
  return <g>{Array.from({length:many},(_,index)=>{
    const x=round(left+(right-left)*(((index*61)%many)+.5+scatter(index,3)*.6)/many),y=round(top+(bottom-top)*((index*37)%many+.5)/many),time=round(14+scatter(index,8)*5);
    return <g key={index} className="rd-fall" style={{'--rd-up':`${round(top-y)}px`,'--rd-down':`${round(bottom-y)}px`,animationDuration:time+'s',animationDelay:`${round(-time*(y-top)/(bottom-top))}s`}}><g className="rd-sway" style={{transformOrigin:`${x}px ${y}px`,animationDelay:`${-index*.9}s`}}>
      <Leaf x={x} y={y} length={kind==='blossom'?7.5:10} width={kind==='blossom'?3.4:3.6} turn={(index*77)%360} colour={kind==='blossom'?'petal':index%2?'must':'coral'} rib={kind!=='blossom'}/>
    </g></g>;
  })}</g>;
}
// On rare days a whale swims past, once, behind the towers. It is drawn from its waterline up and swims to the left.
function Whale({after,hat}){
  return <g className="rd-whale" style={{animationDelay:after+'s'}}><g className="rd-whale-back">
    <path className="rd-spout" strokeWidth="1.4" style={{stroke:'var(--rd-foam)'}} d="M-10 -19 q-1 -10 -9 -11 M-10 -19 q1 -10 9 -11 M-10 -19 v-12"/>
    <path d="M28 6 C34 -6 36 -12 35 -18 C30 -18 27 -22 26 -26 C31 -26 35 -24 37 -21 C39 -25 43 -27 48 -27 C47 -22 43 -18 39 -17 C41 -9 40 0 36 6Z" style={fill('blue2')}/>
    <path d="M-36 6 C-36 -14 -14 -22 6 -16 C20 -12 26 -4 32 6Z" style={fill('blue2')}/><path strokeWidth=".9" d="M-35 1 q8 1 13 -3 M2 -9 q6 1 9 5 M10 -8 q5 1 8 5"/><circle cx="-20" cy="-6" r="1.5" stroke="none" style={fill('draw')}/>
    {hat&&<SantaHat x={-23} y={-14} size={9} turn={-26}/>}
  </g></g>;
}
// Fireworks over the sea: a rocket climbs from the horizon and opens, and its light lies on the water for a moment.
// Every ring is one path of round dots or short rays, so a whole shell moves as two things. Without movement the shells stand open in the sky.
const SHELLS=[
  {x:108,y:88,size:33,kind:'flower',light:'gold',spark:'rose'},{x:226,y:76,size:31,kind:'willow',light:'rose',spark:'gold'},{x:138,y:78,size:28,kind:'stars',light:'mint',spark:'gold'},
  {x:258,y:112,size:28,kind:'flower',light:'sky',spark:'gold'},{x:88,y:122,size:24,kind:'willow',light:'gold',spark:'rose'},
  {x:196,y:88,size:30,kind:'stars',light:'rose',spark:'gold'},{x:122,y:104,size:27,kind:'flower',light:'mint',spark:'gold'}
];
const lit=name=>({stroke:`var(--rd-fire-${name})`});
function around(count,turn,draw){return Array.from({length:count},(_,index)=>{const angle=(index+turn)*2*Math.PI/count;return draw(Math.cos(angle),Math.sin(angle));}).join('');}
function Shell({x,y,size:r,kind,light,spark}){
  const at=(dx,dy)=>`${round(x+dx)} ${round(y+dy)}`,dot='h.01';
  if(kind==='willow')return <g>
    <path strokeWidth="1.8" style={lit(light)} d={around(12,.5,(c,s)=>`M${at(c*r*.25,s*r*.25)} Q${at(c*r*.8,s*r*.75-r*.15)} ${at(c*r,s*r*.8+r*.28)}`)}/>
    <path strokeWidth="3.2" style={lit(spark)} d={around(12,.5,(c,s)=>`M${at(c*r,s*r*.8+r*.28)}${dot}`)}/>
  </g>;
  if(kind==='stars')return <g>
    <path strokeWidth="1.4" style={lit(light)} d={around(9,.25,(c,s)=>{const px=c*r,py=s*r;return `M${at(px-3,py)} h6 M${at(px,py-3)} v6`;})}/>
    <path strokeWidth="3.4" style={lit(spark)} d={around(9,.75,(c,s)=>`M${at(c*r*.62,s*r*.62)}${dot}`)}/><path strokeWidth="1.2" style={lit(light)} d={around(6,0,(c,s)=>`M${at(c*r*.16,s*r*.16)} L${at(c*r*.36,s*r*.36)}`)}/>
  </g>;
  return <g>
    <path strokeWidth="1.8" style={lit(light)} d={around(14,0,(c,s)=>`M${at(c*r*.45,s*r*.45)} L${at(c*r*.82,s*r*.82)}`)}/><path strokeWidth="4" style={lit(light)} d={around(14,0,(c,s)=>`M${at(c*r,s*r)}${dot}`)}/>
    <path strokeWidth="2.8" style={lit(spark)} d={around(8,.5,(c,s)=>`M${at(c*r*.36,s*r*.36)}${dot}`)}/>
  </g>;
}
function Fireworks({sea}){
  return <g>{SHELLS.map((shell,index)=>{const delay={animationDelay:`${round(index*1.35+.4)}s`};return <g key={index}>
    <path className="rd-rocket" strokeWidth="2.2" style={{...lit('gold'),...delay,'--rd-climb':`${sea-shell.y}px`}} opacity="0" d={`M${shell.x} ${shell.y} v7`}/>
    <g className="rd-shell" style={{transformOrigin:`${shell.x}px ${shell.y}px`,...delay}}><Shell {...shell}/></g>
  </g>;})}</g>;
}
function FireOnWater({sea}){
  return <g>{SHELLS.map(({x,size,light},index)=><path key={index} className="rd-gleam" strokeWidth="1.8" style={{...lit(light),animationDelay:`${round(index*1.35+.4)}s`}} opacity=".55" d={`M${x-size*.6} ${sea+6} h${size*1.2} M${x-size*.35} ${sea+12} h${size*.8} M${x-size*.5} ${sea+18} h${size*.6}`}/>)}</g>;
}
// The number of the new year, written in lights. `onEnd` is called when the last digit has faded.
function YearLights({year,cx,y,onEnd}){
  const step=6.2,digits=[...String(year)],wide=4*step,gap=11,left=cx-(digits.length*wide+(digits.length-1)*gap)/2;
  return <g>{digits.map((digit,index)=>{
    const x=left+index*(wide+gap),d=digitLights(Number(digit)).map(([column,row])=>`M${round(x+column*step)} ${round(y+row*step)}h.01`).join('');
    return <g key={index} className="rd-year-light" style={{transformOrigin:`${round(x+wide/2)}px ${round(y+3*step)}px`,animationDelay:`${round(.9+index*.25)}s`}} onAnimationEnd={index===digits.length-1?onEnd:undefined}>
      <path strokeWidth="8.5" opacity=".25" style={lit(['gold','rose','mint','sky'][index%4])} d={d}/><path strokeWidth="5" style={lit(['gold','rose','mint','sky'][index%4])} d={d}/>
      <path strokeWidth="2" opacity=".6" style={lit(['gold','rose','mint','sky'][index%4])} d={`M${round(x)} ${y+72} h${wide} M${round(x+4)} ${y+79} h${round(wide-9)} M${round(x+2)} ${y+87} h${round(wide-13)}`}/>
    </g>;
  })}</g>;
}
// A tower of books as a ship: a page of the old year is its sail. `x` and `base` are where it lies in the water.
function Sail({x,top,size,word}){
  const high=26*size,wide=17*size,mast=round(top-high-5);
  return <g><path strokeWidth="3.4" d={`M${x} ${round(top+1)} V${mast}`}/><path strokeWidth="1.5" style={{stroke:'var(--rd-must)'}} d={`M${x} ${round(top+1)} V${mast}`}/>
    <g className="rd-sail" style={{transformOrigin:`${x}px ${round(mast+2)}px`}}>
      <path d={`M${round(x-wide)} ${round(mast+3)} L${round(x+wide)} ${round(mast+3)} Q${round(x+wide*1.35)} ${round(top-high*.45)} ${round(x+wide)} ${round(top-3)} Q${x} ${round(top-8)} ${round(x-wide)} ${round(top-3)} Q${round(x-wide*.65)} ${round(top-high*.45)} ${round(x-wide)} ${round(mast+3)}Z`} style={fill('snow')}/>
      {word?<text className="rd-sail-year" x={round(x+wide*.12)} y={round(top-high*.42)} fontSize={round(11.5*size)} textAnchor="middle" stroke="none">{word}</text>
        :<path strokeWidth=".8" d={[.3,.5,.7].map(at=>`M${round(x-wide*.45)} ${round(top-high*at)} h${round(wide*1.15)}`).join('')}/>}
    </g>
    <path strokeWidth="1.1" d={`M${x} ${mast} l${round(9*size)} ${round(3*size)} l${round(-9*size)} ${round(3*size)}Z`} style={fill('coral')}/></g>;
}
// Places for the books that are still to come, as dashed outlines like those on the goal's shelf.
function places({x,base,count,width=36,height=13}){
  return {outlines:Array.from({length:count},(_,index)=><rect key={index} x={round(x-width/2)} y={round(base-(index+1)*height)} width={width} height={height} rx="2" strokeWidth="1.2" strokeDasharray="3.4 2.6" style={{stroke:'var(--rd-place)',fill:'var(--rd-place-fill)'}}/>),top:base-count*height};
}

// The bird that now and then crosses the sea of the year. Without movement it waits outside the window.
function PassingBird(){
  // A rim in the colour of the sky keeps it visible in front of clouds and moon.
  const wing=(side,d)=><g className={'rd-wing rd-wing-'+side}><path strokeWidth="3.6" style={{stroke:'var(--rd-sky)'}} d={d}/><path strokeWidth="1.4" style={{stroke:'var(--rd-line)'}} d={d}/></g>;
  return <g className="rd-bird"><g className="rd-bird-rise">{wing('left','M0 0 q-4 -5.5 -10 -1')}{wing('right','M0 0 q4 -5.5 10 -1')}</g></g>;
}
// The picture rests while it is scrolled out of sight.
function useRestOutOfSight(){
  const ref=useRef(null);
  useEffect(()=>{
    const picture=ref.current;
    if(!picture||typeof IntersectionObserver!=='function')return undefined;
    const watch=new IntersectionObserver(entries=>picture.classList.toggle('rd-resting',!entries[entries.length-1].isIntersecting));
    watch.observe(picture);
    return()=>watch.disconnect();
  },[]);
  return ref;
}
function hatch(x,y,width,height,step=5){
  let d='';
  for(let at=step;at<width+height;at+=step)d+=`M${round(x+Math.min(at,width))} ${round(y+Math.max(0,at-width))}L${round(x+Math.max(0,at-height))} ${round(y+Math.min(at,height))}`;
  return d;
}
function Star({x,y,size}){
  const points=Array.from({length:10},(_,index)=>{const r=index%2?size*.45:size,angle=-Math.PI/2+index*Math.PI/5;return `${round(x+r*Math.cos(angle))} ${round(y+r*Math.sin(angle))}`;});
  return <path strokeWidth=".8" d={'M'+points.join('L')+'Z'} style={fill('must')}/>;
}
// A frame of two ink lines with paper between them.
function Frame({d}){return <g fill="none"><path d={d} strokeWidth="7" style={{stroke:'var(--rd-line)'}}/><path d={d} strokeWidth="4.4" style={{stroke:'var(--rd-bg)'}}/></g>;}

// The sea of the year: the books finished this year lie in three towers that rise from the water.
// `colours` are their cover colours in reading order; with a book in progress an open book lies on the tallest tower.
// The scene is alive: the towers bob, the clouds drift, a bird passes (.rd-hero in reading.css). Each tower is cut off at its waterline, so it dips into the sea.
const HERO_ORDER=['middle','left','middle','right'];
// Where sun and moon stand, and how large they are.
const HERO_LIGHT={morning:{x:94,y:116,size:20},day:{x:246,y:86,size:21},evening:{x:250,y:127,size:25},night:{x:248,y:88,size:19}};
const HERO_ROOM={middle:11,left:6,right:5};
// Empty places stay below the sign in the window.
const PLACE_ROOM={middle:8,left:6,right:5};
// Deals books out to the three towers, the same way for books that are read and for places that are still empty.
function dealOut(books){
  const piles={middle:[],left:[],right:[]};let turn=0;
  books.forEach(book=>{
    const room=book?HERO_ROOM:PLACE_ROOM;
    for(let tries=0;tries<HERO_ORDER.length;tries++){const pile=HERO_ORDER[(turn+tries)%HERO_ORDER.length];if(piles[pile].length<room[pile]){piles[pile].push(book);turn=(turn+tries+1)%HERO_ORDER.length;return;}}
  });
  return piles;
}
// `goal` draws a place for every book still to come. `farewell` {stage,year,onNext} lets the towers of the old year sail away, see useNewYear.js.
export function ReadingHero({colours,open,goal=0,farewell=null}){
  const now=useContext(SkyContext),leaving=farewell?.stage==='sail',turning=leaving||farewell?.stage==='year';
  // The farewell is a scene of the night. When it is over, the hour of the day comes back.
  const picture=useRestOutOfSight(),sky=turning?{...now,phase:'night',falling:'',whale:0,fireworks:true}:now,high=HERO_LIGHT[sky.phase];
  // The cap needs room below the sign in the window.
  const light=sky.christmas&&high.y<100?{...high,y:high.y+15}:high;
  // Only when the scene has just been played here do the places come up from the water.
  const played=useRef(turning).current,rise=played&&!turning?'rd-rise':undefined;
  const clip='rd-hero-'+useId().replace(/[^a-zA-Z0-9]/g,'');
  const x=45,y=14,w=260,h=222,r=w/2,sea=170,cx=x+r,cy=y+r;
  const arch=`M${x} ${y+h} V${y+r} A${r} ${r} 0 0 1 ${x+w} ${y+r} V${y+h} Z`;
  const missing=turning?0:Math.max(0,goal-colours.length),piles=dealOut([...colours,...Array(missing).fill('')]),free={};
  Object.keys(piles).forEach(pile=>{const all=piles[pile];piles[pile]=all.filter(Boolean);free[pile]=all.length-piles[pile].length;});
  const left=tower({x:126,base:198,colours:piles.left,width:29,height:10.5,loose:3,salt:1});
  const right=tower({x:232,base:194,colours:piles.right,width:26,height:9.5,loose:3,salt:2});
  const middle=tower({x:178,base:216,colours:piles.middle,salt:5});
  const empty={left:places({x:126,base:left.top,count:free.left,width:29,height:10.5}),right:places({x:232,base:right.top,count:free.right,width:26,height:9.5}),middle:places({x:178,base:middle.top,count:free.middle})};
  // The sail of a very tall tower is behind the sign in the window, so the year is on the ship beside it.
  const tall=middle.top<92;
  const ship=(at,x,base,pile,size,word)=>piles[at].length>0&&<g className={'rd-ship rd-ship-'+at} style={{transformOrigin:`${x}px ${base}px`}} onAnimationEnd={event=>{if(event.animationName==='rdSailOff'&&at===(piles.left.length?'left':'middle'))farewell.onNext('sail');}}>
    <g className={'rd-ring rd-at-'+at}><Ripple x={x} y={base} size={{left:20,right:17,middle:26}[at]}/></g><path className="rd-wake" strokeWidth="1.3" style={{stroke:'var(--rd-foam)'}} opacity="0" d={`M${x-24} ${base+1} h-15 M${x-21} ${base+4} h-24 M${x-26} ${base-2} h-9`}/>
    <g clipPath={`url(#${clip}${base})`}><g className={'rd-bob rd-at-'+at}><Sail x={x} top={pile.top} size={size} word={word}/>{pile.books}</g></g>
  </g>;
  const R=r+4,angle=degrees=>[round(cx+R*Math.cos(degrees*Math.PI/180)),round(cy+R*Math.sin(degrees*Math.PI/180))],[p1x,p1y]=angle(188),[p2x,p2y]=angle(258);
  const outlines=at=>free[at]>0&&<g className={rise}>{empty[at].outlines}</g>;
  const corner=<g>
    <path d={`M${x-8} ${y-8} L${p2x} ${y-8} L${p2x} ${p2y} A${R} ${R} 0 0 0 ${p1x} ${p1y} L${x-8} ${p1y} Z`} style={fill('coral')}/>
    <path strokeWidth="1" d={[16,30,44,58,72].map(step=>`M${x-8} ${y-8+step} L${x-8+step} ${y-8}`).join('')}/>
    <circle cx={x-1} cy={y-1} r="3.6" style={fill('bg')}/>
    <rect x={x-8} y={p1y} width="4.6" height={round(y+h-p1y)} strokeWidth="1" style={fill('sea')}/>
  </g>;
  const top=empty.middle.top;
  return <svg ref={picture} className="rd-hero rd-draw" viewBox="0 0 350 284" aria-hidden="true" focusable="false">
    <defs><clipPath id={clip}><path d={arch}/></clipPath>{[198,194,216].map(line=><clipPath key={line} id={clip+line}><rect x="0" y="0" width="350" height={line+.7}/></clipPath>)}<clipPath id={clip+'whale'}><rect x="0" y="0" width="350" height="185"/></clipPath></defs>
    <g className={'rd-world rd-world-'+sky.phase} clipPath={`url(#${clip})`}>
      <rect x={x-2} y={y-2} width={w+4} height={h+4} stroke="none" style={fill('sky')}/>
      {sky.phase==='night'&&<Stars list={STARS}/>}
      <Light {...light} phase={sky.phase} hat={sky.christmas}/>
      <path d={`M66 ${sea} L88 ${sea-20} L99 ${sea-12} L112 ${sea-17} L126 ${sea}Z`} style={fill('coral')}/>
      <g className={'rd-clouds'+(turning?' rd-clouds-down':'')}><g className="rd-drift rd-drift-slow"><Cloud x={176} y={sea} size={1.45}/></g><g className="rd-drift"><RainCloud x={104} y={sea} size={.82}/></g><g className="rd-drift rd-drift-back"><RainCloud x={252} y={sea} size={.74}/></g></g>
      {sky.fireworks&&<Fireworks sea={sea}/>}
      <g className="rd-hover"><Birds d="M112 62 q5 -5 9 0 q4 -5 9 0 M140 80 q4 -4 7 0 q3 -4 7 0"/></g>{!turning&&(sky.christmas?<PassingSleigh/>:<PassingBird/>)}
      <Falling kind={sky.falling} left={x} right={x+w} top={y-6} bottom={sea+6}/>
      <rect x={x-2} y={sea} width={w+4} height={y+h-sea+2} stroke="none" style={fill('sea')}/><path d={`M${x} ${sea} H${x+w}`}/>
      <path className="rd-swell" strokeWidth="1" opacity=".55" style={{stroke:'var(--rd-foam)'}} d={`M70 ${sea+14} h16 M262 ${sea+10} h20 M84 ${sea+44} h12 M250 ${sea+48} h18 M150 ${sea+56} h10`}/>
      {(sky.phase==='evening'||sky.phase==='night')&&<path className="rd-swell" strokeWidth="1.8" style={{stroke:'var(--rd-sun)'}} d={`M${light.x-14} ${sea+7} h28 M${light.x-9} ${sea+13} h20 M${light.x-12} ${sea+19} h15 M${light.x-4} ${sea+37} h12`}/>}
      {sky.fireworks&&<FireOnWater sea={sea}/>}
      {farewell?.stage==='year'&&<YearLights year={farewell.year} cx={cx} y={108} onEnd={()=>farewell.onNext('year')}/>}
      {sky.whale>0&&<g clipPath={`url(#${clip}whale)`}><Whale key={sky.whale} after={sky.whaleAfter} hat={sky.christmas}/></g>}
      {turning?leaving&&<>{ship('right',232,194,right,.72)}{ship('middle',178,216,middle,1.05,tall?'':farewell.year-1)}{ship('left',126,198,left,tall?1:.8,tall?farewell.year-1:'')}</>:<>
      <g className="rd-ring rd-at-left"><Ripple x={126} y={198} size={20}/></g><g className="rd-ring rd-at-right"><Ripple x={232} y={194} size={17}/></g><g className="rd-ring rd-at-middle"><Ripple x={178} y={216} size={26}/></g>
      {!piles.left.length&&!free.left&&<path strokeWidth="1" d="M118 198 q3 -9 8 -6 q5 -2 6 6Z" style={fill('rock')}/>}
      {!piles.right.length&&!free.right&&<path strokeWidth="1" d="M225 194 q3 -8 7 -5 q5 -2 6 5Z" style={fill('rock')}/>}
      {!piles.middle.length&&!free.middle&&<path strokeWidth="1" d="M166 216 q5 -15 13 -10 q9 -4 11 10Z" style={fill('rock')}/>}
      <g clipPath={`url(#${clip}198)`}><g className="rd-bob rd-at-left">{left.books}{outlines('left')}</g></g><g clipPath={`url(#${clip}194)`}><g className="rd-bob rd-at-right">{right.books}{outlines('right')}</g></g>
      <g clipPath={`url(#${clip}216)`}><g className={piles.middle.length||free.middle?'rd-bob rd-at-middle':undefined}>{middle.books}{outlines('middle')}
      {open&&<g className={rise}><path d={`M178 ${round(top)} l-15 -7 v-9 l15 7 l15 -7 v9 Z`} style={fill('cloud')}/><path strokeWidth="1" d={`M178 ${round(top)} v-9`}/><path strokeWidth=".6" d={`M167 ${round(top-9.5)} l8 3.6 M167 ${round(top-6.5)} l8 3.6 M181 ${round(top-5.9)} l8 -3.6 M181 ${round(top-2.9)} l8 -3.6`}/></g>}
      </g></g>
      </>}
    </g>
    {corner}<g transform={`translate(${2*cx} 0) scale(-1 1)`}>{corner}</g>
    {sky.christmas&&<LightChain at={[[x+3,y+r+34],...onArch(cx,cy,r-4,r-4,180,360,8),[x+w-3,y+r+34]]} night={sky.phase==='night'}/>}
    <Frame d={arch}/>
    <rect x={x-9} y={y+h} width={w+18} height="11" rx="2" style={fill('sea')}/>
    {sky.season==='winter'&&<path strokeWidth="1.1" d={`M${x-10} ${y+h+1} q3 -7 14 -5 q14 -6 32 -1 q26 -5 48 1 q30 -6 58 0 q26 -5 50 0 q24 -6 44 0 q22 -4 30 0 q3 1 3 5Z`} style={fill('snow')}/>}
    <path strokeWidth=".9" opacity=".7" style={{stroke:'var(--rd-foam)'}} d={hatch(x-9,y+h,26,11,4)+hatch(x+w-17,y+h,26,11,4)}/>
    {sky.christmas?<><Bow x={cx} y={y-2}/><FirTree x={35} y={284} height={138}/><Greeting x={cx+4} y={249.5} words={sky.greeting||'Frohe Weihnachten'}/></>:<>
    <Branch x={30} y={284} height={152} pairs={6} turn={-5} colour="blue2" length={30} width={8}/><Grass x={52} y={284} blades={5} length={44}/><Mushroom x={66} y={283} size={1.1}/><Mushroom x={80} y={284} size={.8}/></>}
    <Leaf x={310} y={284} length={74} width={17} turn={-16} colour="teal2"/><Leaf x={334} y={284} length={58} width={15} turn={14} colour="teal"/><Bud from={[318,284]} to={[300,118]} bend={26} size={9}/><Bud from={[330,284]} to={[338,176]} bend={-22} size={7.5}/>
    {sky.christmas&&<><Present x={318} y={284} width={27} height={31} colour="bauble" ribbon="must"/><Present x={299} y={284} width={20} height={23} colour="fir" ribbon="snow"/></>}
  </svg>;
}

const CROWN_STARS=[[110,62,.8],[132,34,.9],[150,22,.6],[206,20,.8],[236,56,.8],[200,60,.6],[96,80,.6]];
// The pediment over the bookcase: a small sky in an arch, with a knob on either shoulder.
export function ReadingCrown(){
  const picture=useRestOutOfSight(),clip='rd-crown-'+useId().replace(/[^a-zA-Z0-9]/g,''),sky=useContext(SkyContext),arch='M78 92 A97 84 0 0 1 272 92 Z';
  return <svg ref={picture} className="rd-crown rd-draw" viewBox="0 0 350 96" aria-hidden="true" focusable="false">
    <defs><clipPath id={clip}><path d={arch}/></clipPath></defs>
    <g className={'rd-world rd-world-'+sky.phase} clipPath={`url(#${clip})`}>
      <path strokeWidth="1" d={arch} style={fill('sky')}/>
      {sky.phase==='night'&&<Stars list={CROWN_STARS}/>}
      <Light x={175} y={sky.phase==='morning'||sky.phase==='evening'?64:48} size={17} phase={sky.phase} hat={sky.christmas}/>
      <g className="rd-drift" style={{'--rd-way':'11px'}}><RainCloud x={126} y={92} size={.52} lift={24}/></g><g className="rd-drift rd-drift-back" style={{'--rd-way':'13px'}}><RainCloud x={222} y={92} size={.6} lift={24}/></g>
      <g className="rd-hover"><Birds d="M118 50 q4 -4 7 0 q3 -4 7 0 M214 36 q4 -4 7 0 q3 -4 7 0"/></g><g transform="translate(58 -20) scale(.72)">{sky.christmas?<PassingSleigh/>:<PassingBird/>}</g>
      <Falling kind={sky.falling} left={82} right={268} top={0} bottom={98}/>
    </g>
    {sky.christmas&&<LightChain at={onArch(175,90,91,79,186,354,6)} sag={8} size={2.4} night={sky.phase==='night'}/>}
    <circle cx="46" cy="85" r="6" style={fill('cloud')}/><circle cx="304" cy="85" r="6" style={fill('cloud')}/>
    <Frame d="M4.3 92.4 H78 A97 84 0 0 1 272 92.4 H345.7"/>
  </svg>;
}
// What grows at the foot of the bookcase, on either side. The garden starts as two seedlings and gains something with every book
// of the year: the odd books feed the right side, the even ones the left. After 35 books it is in full bloom.
// What the last book brought is marked (rd-newest), so it can sprout when the book arrives on the shelf.
function Sprout({x,y,fresh,children}){return fresh?<g className="rd-newest" style={{transformOrigin:`${round(x)}px ${round(y)}px`}}>{children}</g>:children;}
function Blossom({x,y,size}){return <g><circle cx={x} cy={round(y-size*.55)} r={size} style={fill('cloud')}/><path strokeWidth=".8" d={`M${round(x-size*.5)} ${round(y-size*.7)} q${round(size*.5)} ${round(-size*.5)} ${size} 0`}/></g>;}
// A stem that ends in a green tip, or in a white blossom once it has opened.
function Stem({from,to,bend,size,open,fresh}){
  const [x0,y0]=from,[x1,y1]=to,d=`M${x0} ${y0} C${x0+bend} ${round(y0-(y0-y1)*.4)} ${round(x1-bend)} ${round(y1+(y0-y1)*.35)} ${x1} ${y1}`;
  return <g>
    <path strokeWidth="3.6" d={d}/><path strokeWidth="1.9" d={d} style={{stroke:'var(--rd-teal)'}}/>
    <Leaf x={x1} y={y1+2} length={size*1.5} width={size*.6} turn={open?-140:-35} colour="teal" rib={false}/><Leaf x={x1} y={y1+2} length={size*1.5} width={size*.6} turn={open?140:35} colour="teal" rib={false}/>
    {open&&<Sprout x={x1} y={y1} fresh={fresh}><Blossom x={x1} y={y1} size={size}/></Sprout>}
  </g>;
}
const onStem=([x0,y0],[x1,y1],bend,t)=>{const u=1-t,mix=(a,b,c,d)=>u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;return [mix(x0,x0+bend,x1-bend,x1),mix(y0,y0-(y0-y1)*.4,y1+(y0-y1)*.35,y1)];};
function Butterfly({x,y}){return <g transform={`translate(${x} ${y}) rotate(18)`}><g className="rd-flit"><g className="rd-flutter"><path strokeWidth="1" d="M0 0 C-4 -9 -12 -9 -11 -2 C-11 3 -4 3 0 0 C4 -9 12 -9 11 -2 C11 3 4 3 0 0Z" style={fill('coral')}/><path strokeWidth="1" d="M0 0 C-3 2 -8 4 -6 8 C-4 10 -1 6 0 2 C1 6 4 10 6 8 C8 4 3 2 0 0Z" style={fill('must')}/></g><path strokeWidth="1.8" d="M0 -3 V5"/><path strokeWidth=".7" d="M0 -3 q-1 -4 -4 -5 M0 -3 q1 -4 4 -5"/></g></g>;}
function Robin({x,y}){return <g transform={`translate(${x} ${y})`}><g className="rd-hop"><path strokeWidth="1" d="M8 -1 L17 3 L8 4Z" style={fill('blue2')}/><path strokeWidth="1.1" d="M-9 -6 C-9 -13 0 -14 3 -8 C9 -7 11 0 7 5 C2 9 -6 8 -8 2 C-9 0 -9 -3 -9 -6Z" style={fill('cloud')}/><path strokeWidth=".9" d="M-8 0 C-4 -3 1 -1 1 6.6 C-4 8 -8 5 -8 0Z" style={fill('coral')}/><path strokeWidth=".9" d="M-9 -7 L-13 -5.5 L-8.8 -4.5Z" style={fill('must')}/><circle cx="-4.6" cy="-7.6" r=".9" style={fill('draw')}/><path strokeWidth=".9" d="M0 7.5 v4 M3 7 v4"/></g></g>;}
function Ladybird({x,y}){return <g transform={`translate(${x} ${y}) rotate(-18)`}><g className="rd-crawl"><circle cy="-4.4" r="2" strokeWidth=".8" style={fill('draw')}/><ellipse rx="3.9" ry="4.5" strokeWidth="1" style={fill('coral')}/><path strokeWidth=".8" d="M0 -4.5 V4.5"/>{[[-1.9,-1],[1.9,-1],[-1.7,2],[1.7,2]].map(([dx,dy])=><circle key={dx+' '+dy} cx={dx} cy={dy} r=".7" stroke="none" style={fill('draw')}/>)}</g></g>;}
// Whatever sways in the light wind bends at its foot: a seedling more than a tall stem.
function Breeze({x=0,y=0,bend,late,children}){return <g className={late?'rd-breeze rd-breeze-late':'rd-breeze'} style={{transformOrigin:`${x}px ${y}px`,'--rd-bend':round(bend)+'deg'}}>{children}</g>;}
const LEAF_AT={1:[.42,-1],4:[.58,1],9:[.74,-1],10:[.26,1]};
function LeftGarden({step,fresh}){
  const has=at=>step>=at,is=at=>fresh&&step===at,tall=Math.min(1,step/12);
  const foot=[20,210],head=[round(23+2*tall),round(184-166*tall)],bend=-24*(.3+.7*tall);
  const leafOn=(at,from,to,way,t,side,look)=>{const [x,y]=onStem(from,to,way,t);return <Sprout key={at} x={x} y={y} fresh={is(at)}><Leaf x={x} y={y} turn={side} {...look}/></Sprout>;};
  return <>
    {has(5)&&<Breeze x={14} y={210} bend={1.4} late><Sprout x={14} y={210} fresh={is(5)}><Stem from={[14,210]} to={[16,round(146-54*tall)]} bend={18} size={7.5} open={has(8)} fresh={is(8)}/></Sprout>
      {[[15,.5,-62],[17,.3,62]].filter(([at])=>has(at)).map(([at,t,side])=>leafOn(at,[14,210],[16,92],18,t,side,{length:16,width:5.5,colour:'mint'}))}</Breeze>}
    <Breeze x={20} y={210} bend={4-3*tall}><Stem from={foot} to={head} bend={bend} size={round(6+3*tall)} open={has(3)} fresh={is(3)}/>
      {Object.entries(LEAF_AT).filter(([at])=>has(Number(at))).map(([at,[t,side]])=>leafOn(Number(at),foot,head,bend,t,side*58,{length:13+9*tall,width:5+2*tall,colour:'teal2'}))}</Breeze>
    {has(7)&&<Breeze x={26} y={210} bend={2} late><Sprout x={26} y={210} fresh={is(7)}><Leaf x={26} y={210} length={56} width={14} turn={-18} colour="teal2"/></Sprout>
      {has(16)&&<Sprout x={19} y={186} fresh={is(16)}><Ladybird x={19} y={186}/></Sprout>}</Breeze>}
    {has(12)&&<Breeze x={34} y={210} bend={2.6}><Sprout x={34} y={210} fresh={is(12)}><Stem from={[34,210]} to={[44,168]} bend={-6} size={6.5} open/></Sprout></Breeze>}
    {has(2)&&<Sprout x={52} y={209} fresh={is(2)}><Mushroom x={52} y={209} size={1.15}/></Sprout>}
    {has(6)&&<Sprout x={66} y={210} fresh={is(6)}><Mushroom x={66} y={210} size={.8}/></Sprout>}
    {has(11)&&<Sprout x={39} y={210} fresh={is(11)}><Mushroom x={39} y={210} size={.65}/></Sprout>}
    {has(13)&&<Breeze x={8} y={210} bend={2.6}><Sprout x={8} y={210} fresh={is(13)}><Leaf x={8} y={210} length={36} width={9} turn={-24} colour="mint"/></Sprout></Breeze>}
    {has(14)&&<Sprout x={60} y={190} fresh={is(14)}><Butterfly x={60} y={186}/></Sprout>}
  </>;
}
const RIGHT_GROWTH=['leaf','leaf','leaf','leaf','grass','leaf','leaf','leaf','leaf','blade','leaf','leaf','leaf','leaf','bloom','bloom','bloom','robin'];
function RightGarden({step,fresh}){
  const grown=RIGHT_GROWTH.slice(0,step),count=kind=>grown.filter(entry=>entry===kind).length,last=fresh&&step<=RIGHT_GROWTH.length?grown[step-1]:'';
  const leaves=count('leaf'),blooms=count('bloom'),height=20+leaves*13,at=pair=>-(18+pair*27),size=pair=>1-.4*pair/5;
  return <>
    <g transform="translate(38 196) rotate(3)"><Breeze bend={Math.max(1,4.4-leaves*.27)}>
      <path strokeWidth="1.5" d={`M0 0 V${-height}`}/>
      {Array.from({length:leaves},(_,index)=>{const pair=Math.floor(index/2);return <Sprout key={index} x={0} y={at(pair)} fresh={last==='leaf'&&index===leaves-1}><Leaf x={0} y={at(pair)} length={28*size(pair)} width={8*size(pair)} turn={index%2?-60:60} colour="blue2"/></Sprout>;})}
      <Leaf x={0} y={-height} length={15} width={4.4} turn={0} colour="blue2"/>
      {[[4,-1],[2,1],[5,1]].slice(0,blooms).map(([pair,side],index)=>{const x=side*22*size(pair),y=at(pair)-13*size(pair);return <Sprout key={'b'+index} x={x} y={y} fresh={last==='bloom'&&index===blooms-1}><circle cx={round(x)} cy={round(y)} r="5" style={fill('cloud')}/><circle cx={round(x)} cy={round(y)} r="1.7" strokeWidth=".8" style={fill('must')}/></Sprout>;})}
      {count('robin')>0&&<Sprout x={-14} y={-70} fresh={last==='robin'}><Robin x={-13} y={-82}/></Sprout>}
    </Breeze></g>
    <Breeze x={16} y={196} bend={3} late><Sprout x={16} y={196} fresh={last==='grass'}><Grass x={16} y={196} blades={count('grass')?5:2} length={count('grass')?40:18}/></Sprout></Breeze>
    {count('blade')>0&&<Breeze x={52} y={196} bend={2.4}><Sprout x={52} y={196} fresh={last==='blade'}><Leaf x={52} y={196} length={44} width={11} turn={12} colour="teal"/></Sprout></Breeze>}
  </>;
}
export function ReadingPlant({side,books=0}){
  const picture=useRestOutOfSight();
  if(side==='left')return <svg ref={picture} className="rd-plant rd-plant-left rd-draw" viewBox="0 0 74 210" aria-hidden="true" focusable="false"><LeftGarden step={Math.floor(books/2)} fresh={books>0&&books%2===0}/></svg>;
  return <svg ref={picture} className="rd-plant rd-plant-right rd-draw" viewBox="0 0 62 196" aria-hidden="true" focusable="false"><RightGarden step={Math.ceil(books/2)} fresh={books%2===1}/></svg>;
}

// The year as a landscape: for every month a stack of the books finished in it, with a flag on the best month.
// months are twelve {label,colours}.
// It lives like the sea of the year: the same sky, the stacks come up from January to December and then rock one after the other, a paper boat sails through the months.
const LAND_LIGHT={morning:{x:112,y:102,size:22},day:{x:288,y:50,size:23},evening:{x:270,y:104,size:26},night:{x:288,y:50,size:21}};
const LAND_STARS=[[30,30,.9],[62,58,.7],[112,24,1.1],[150,48,.7],[196,26,.9],[232,56,1.1],[326,92,.7],[24,96,.8],[330,22,.8],[92,78,.6]];
function PaperBoat(){
  return <g className="rd-boat"><g className="rd-boat-rock">
    <path strokeWidth="1.2" style={{stroke:'var(--rd-foam)'}} opacity=".7" d="M-19 3.4 h-13 M-17 6.4 h-20 M16 5 h8"/>
    <path strokeWidth="1.1" d="M0 -20 L11 -4 H-11Z" style={fill('cloud')}/><path strokeWidth=".8" d="M0 -20 V-4"/>
    <path strokeWidth="1.1" d="M-19 -8 L0 -3 L19 -8 L12 4 H-12Z" style={fill('snow')}/><path strokeWidth=".8" d="M0 -3 L-5 4 M0 -3 L5 4"/>
  </g></g>;
}
export function ReadingLandscape({months,label}){
  const picture=useRestOutOfSight(),sky=useContext(SkyContext),high=LAND_LIGHT[sky.phase],clip='rd-land-'+useId().replace(/[^a-zA-Z0-9]/g,'');
  // The cap of Christmas needs room above the sun.
  const light=sky.christmas&&high.y<90?{...high,y:high.y+14}:high;
  const sea=150,foot=304,base=264,most=Math.max(1,...months.map(month=>month.colours.length)),tall=Math.min(15,190/most);
  const best=months.findIndex(month=>month.colours.length===most&&month.colours.length>0),at=index=>round(30+index*26.4);
  const frame=`M5 5 H345 V${foot} H5 Z`;
  return <svg ref={picture} className="rd-land rd-draw" viewBox="0 0 350 346" role="img" aria-label={label} focusable="false">
    <defs><clipPath id={clip}><path d={frame}/></clipPath><clipPath id={clip+'line'}><rect x="0" y="0" width="350" height={base+.7}/></clipPath><clipPath id={clip+'whale'}><rect x="0" y="0" width="350" height="185"/></clipPath></defs>
    <g clipPath={`url(#${clip})`}>
      <g className={'rd-world rd-world-'+sky.phase}>
      <rect x="3" y="3" width="344" height={foot} stroke="none" style={fill('sky')}/>
      {sky.phase==='night'&&<Stars list={LAND_STARS}/>}
      <Light {...light} phase={sky.phase} hat={sky.christmas}/>
      <path d={`M14 ${sea} L40 ${sea-30} L54 ${sea-18} L72 ${sea-27} L94 ${sea}Z`} style={fill('coral')}/><path strokeWidth=".8" d={`M40 ${sea-30} L46 ${sea-12} M72 ${sea-27} L70 ${sea-10}`}/>
      <g className="rd-drift rd-drift-slow"><Cloud x={190} y={sea} size={1.4}/></g><g className="rd-drift"><RainCloud x={76} y={sea} size={.8} lift={38}/></g><g className="rd-drift rd-drift-back"><RainCloud x={304} y={sea} size={.78} lift={38}/></g>
      <g className="rd-hover"><Birds d="M96 46 q6 -6 11 0 q5 -6 11 0 M144 72 q5 -5 9 0 q4 -5 9 0 M60 84 q4 -4 7 0 q3 -4 7 0"/></g><g transform="translate(-26 -24) scale(1.16 1)">{sky.christmas?<PassingSleigh/>:<PassingBird/>}</g>
      <Falling kind={sky.falling} left={5} right={345} top={-4} bottom={sea+6}/>
      <rect x="3" y={sea} width="344" height={foot-sea} stroke="none" style={fill('sea')}/><path d={`M5 ${sea} H345`}/>
      <path className="rd-swell" strokeWidth="1" opacity=".55" style={{stroke:'var(--rd-foam)'}} d={`M22 ${sea+14} h16 M298 ${sea+20} h20 M150 ${sea+12} h12 M214 ${sea+26} h14 M82 ${sea+30} h10 M40 ${sea+62} h14 M172 ${sea+72} h12 M286 ${sea+66} h16`}/>
      {(sky.phase==='evening'||sky.phase==='night')&&<path className="rd-swell" strokeWidth="1.8" style={{stroke:'var(--rd-sun)'}} d={`M${light.x-14} ${sea+7} h28 M${light.x-9} ${sea+13} h20 M${light.x-12} ${sea+19} h15 M${light.x-4} ${sea+37} h12`}/>}
      {sky.whale>0&&<g clipPath={`url(#${clip}whale)`}><Whale key={sky.whale} after={sky.whaleAfter} hat={sky.christmas}/></g>}
      <PaperBoat/>
      {months.map((month,index)=><g key={index}><Ripple x={at(index)} y={base} size={10}/>{!month.colours.length&&<path strokeWidth="1" d={`M${round(at(index)-7)} ${base} q3 -9 8 -6 q5 -2 6 6Z`} style={fill('rock')}/>}</g>)}
      <g clipPath={`url(#${clip}line)`}>{months.map((month,index)=>{
        if(!month.colours.length)return null;
        const x=at(index),stack=tower({x,base,colours:month.colours,width:23,height:tall,loose:tall>=9?1.4:0,salt:index}),top=round(stack.top-24);
        return <g key={index} className="rd-month-rise" style={{'--rd-deep':round(base-stack.top+34)+'px',animationDelay:`${index*70}ms`}}><g className="rd-month-rock" style={{transformOrigin:`${x}px ${base}px`,animationDelay:`${round(index*.42-9)}s`}}>
          {stack.books}
          {index===best&&<g><path style={{stroke:'var(--rd-place)'}} d={`M${x} ${round(stack.top)} v-24`}/><path className="rd-flag" style={{...fill('coral'),transformOrigin:`${x}px ${top+5.5}px`}} d={`M${x} ${top} l15 5.5 l-15 5.5Z`}/></g>}
        </g></g>;
      })}</g>
      </g>
      <path d={`M3 ${foot} V${foot-16} Q40 ${foot-27} 84 ${foot-13} T180 ${foot-11} T270 ${foot-16} T347 ${foot-13} V${foot}Z`} style={fill('teal2')}/>
      <Breeze x={26} y={foot} bend={2.8}><Grass x={26} y={foot} blades={4} colour="teal" length={32}/></Breeze><Mushroom x={52} y={foot-3}/><Breeze x={316} y={foot} bend={2.8} late><Grass x={322} y={foot} blades={4} colour="mint" length={30}/><Leaf x={298} y={foot} length={34} width={9} turn={-22} colour="teal"/></Breeze>
    </g>
    <Frame d={frame}/>
    {months.map((month,index)=><g key={index} aria-hidden="true"><text x={at(index)} y={foot+19} textAnchor="middle" fontSize="11" fontWeight="700" style={{fill:'var(--rd-muted)'}}>{month.label}</text>{month.colours.length>0&&<text x={at(index)} y={foot+35} textAnchor="middle" fontSize="12" fontWeight="700" style={{fill:'var(--rd-ink)'}}>{month.colours.length}</text>}</g>)}
  </svg>;
}

// The goal of the year as a lighthouse on the same sea. Every book of the goal has its place in the wall: the finished ones lie there in
// their own colours, the missing ones are dashed. When the last place is filled the lamp is lit.
// Up to 28 books each one is a storey; larger goals share the storeys, so that even 200 books can be seen one by one.
const TOWER={x:236,base:210,tall:126,bottom:27,top:17,storeys:28};
function lighthouse(goal){
  const {x,base,tall,bottom,top,storeys}=TOWER,rows=Math.min(goal,Math.ceil(goal/Math.ceil(goal/storeys))),high=Math.min(20,tall/rows),head=base-rows*high;
  // Half the width of the tower at a height; it becomes narrower towards the top.
  const half=y=>bottom-(bottom-top)*(base-y)/tall;
  const places=[];
  for(let row=0;row<rows;row++){
    const first=Math.floor(row*goal/rows),count=Math.floor((row+1)*goal/rows)-first,y=base-(row+1)*high,wide=2*half(y+high/2)/count;
    for(let at=0;at<count;at++)places.push({row,x:x-half(y+high/2)+at*wide,y,width:wide,height:high,last:at===count-1});
  }
  return {places,head,high,half};
}
const LIGHTHOUSE_SKY={morning:{x:66,y:150,size:22},day:{x:78,y:58,size:22},evening:{x:98,y:156,size:26},night:{x:78,y:58,size:20}};
const LIGHTHOUSE_STARS=[[30,34,.8],[48,92,.7],[128,40,1.1],[150,88,.7],[178,30,.9],[196,72,.7],[282,38,1.1],[318,72,.8],[300,112,.7],[118,112,.6]];
function Gull({x,y}){return <g transform={`translate(${round(x)} ${round(y)})`}><g className="rd-hop">
  <path strokeWidth=".9" d="M0 -1.5 v1.5 M3 -1.5 v1.5"/><path strokeWidth="1.1" d="M-10 -3 C-5 -3 -4 -8 1 -9 C1 -14 8 -14 8 -9.5 C8 -4 5 -1.4 0 -1.4 C-4 -1.4 -7 -2 -10 -3Z" style={fill('snow')}/>
  <path strokeWidth=".9" d="M-9 -3 C-5 -4.5 -3 -7.6 3 -6.4 C2 -3 -3 -2 -9 -3Z" style={fill('lilac')}/><path strokeWidth=".8" d="M8 -10.6 l4.4 1.4 l-4.4 1Z" style={fill('must')}/><circle cx="5.2" cy="-10.2" r=".8" stroke="none" style={fill('draw')}/>
</g></g>;}
export function ReadingLighthouse({goal,colours,label}){
  const picture=useRestOutOfSight(),sky=useContext(SkyContext),clip='rd-light-'+useId().replace(/[^a-zA-Z0-9]/g,''),high=LIGHTHOUSE_SKY[sky.phase];
  // The cap of Christmas needs room above the sun.
  const light=sky.christmas&&high.y<90?{...high,y:high.y+10}:high,sea=190,foot=276,frame=`M5 5 H345 V${foot} H5 Z`;
  const {places,head,high:storey,half}=lighthouse(goal),{x}=TOWER,built=Math.min(goal,colours.length),reached=colours.length>=goal,more=colours.slice(goal);
  const rows=places[places.length-1].row+1,next=places[built],lamp=head-15,wide=half(head)+4;
  // What is still missing: the rest of the storey that is being built, then one outline for each storey above it.
  let missing='';
  if(next){
    const end=places.filter(place=>place.row===next.row).pop();
    missing=`M${round(next.x)} ${round(next.y+storey)} V${round(next.y)} H${round(end.x+end.width)} V${round(next.y+storey)}`;
    places.forEach(place=>{if(place.row>next.row&&place.last){const side=round(place.x+place.width-x);missing+=` M${round(x-side)} ${round(place.y+storey)} V${round(place.y)} H${round(x+side)} V${round(place.y+storey)}`;}});
  }
  // The gull sits on the highest finished storey.
  const top=built?places[built-1]:null,seat=reached?[x,head-37]:built?[top.x+Math.min(top.width/2,14),top.y-.6]:[x+48,214];
  const dashed={stroke:'var(--rd-place)',fill:'var(--rd-place-fill)'},room=reached?undefined:{strokeDasharray:'3.4 2.6'},paint=name=>reached?fill(name):dashed;
  return <svg ref={picture} className="rd-light rd-draw" viewBox="0 0 350 282" role="img" aria-label={label} focusable="false">
    <defs><clipPath id={clip}><path d={frame}/></clipPath><clipPath id={clip+'whale'}><rect x="0" y="0" width="350" height="185"/></clipPath>
      <linearGradient id={clip+'beam'} gradientUnits="userSpaceOnUse" x1={x} y1="0" x2={x-280} y2="0"><stop offset="0" style={{stopColor:'var(--rd-sun)'}}/><stop offset=".45" style={{stopColor:'var(--rd-sun)',stopOpacity:.75}}/><stop offset="1" style={{stopColor:'var(--rd-sun)',stopOpacity:0}}/></linearGradient></defs>
    <g className={'rd-world rd-world-'+sky.phase} clipPath={`url(#${clip})`}>
      <rect x="3" y="3" width="344" height={foot} stroke="none" style={fill('sky')}/>
      {sky.phase==='night'&&<Stars list={LIGHTHOUSE_STARS}/>}
      <Light {...light} phase={sky.phase} hat={sky.christmas}/>
      <g className="rd-drift rd-drift-slow"><Cloud x={160} y={sea} size={1.12}/></g><g className="rd-drift"><RainCloud x={48} y={sea} size={.62}/></g><g className="rd-drift rd-drift-back"><RainCloud x={306} y={sea} size={.86}/></g>
      {sky.fireworks&&<Fireworks sea={sea}/>}
      <g className="rd-hover"><Birds d="M128 62 q5 -5 9 0 q4 -5 9 0 M156 84 q4 -4 7 0 q3 -4 7 0"/></g><g transform="translate(-26 -14) scale(1.16 1)">{sky.christmas?<PassingSleigh/>:<PassingBird/>}</g>
      <Falling kind={sky.falling} left={5} right={345} top={-4} bottom={sea+6}/>
      <rect x="3" y={sea} width="344" height={foot-sea} stroke="none" style={fill('sea')}/><path d={`M5 ${sea} H345`}/>
      <path className="rd-swell" strokeWidth="1" opacity=".55" style={{stroke:'var(--rd-foam)'}} d={`M20 ${sea+16} h16 M118 ${sea+12} h12 M150 ${sea+38} h14 M58 ${sea+58} h18 M306 ${sea+20} h18 M196 ${sea+70} h12 M112 ${sea+72} h10 M314 ${sea+62} h14`}/>
      {(sky.phase==='evening'||sky.phase==='night')&&<path className="rd-swell" strokeWidth="1.8" style={{stroke:'var(--rd-sun)'}} d={`M${light.x-14} ${sea+7} h28 M${light.x-9} ${sea+13} h20 M${light.x-12} ${sea+19} h15 M${light.x-4} ${sea+45} h12`}/>}
      {sky.fireworks&&<FireOnWater sea={sea}/>}
      {sky.whale>0&&<g transform="translate(0 22)"><g clipPath={`url(#${clip}whale)`}><Whale key={sky.whale} after={sky.whaleAfter} hat={sky.christmas}/></g></g>}
      <g transform="translate(-30 26)"><PaperBoat/></g>
      {reached&&<g className="rd-beam" style={{transformOrigin:`${x}px ${round(lamp)}px`}}><path stroke="none" opacity=".4" fill={`url(#${clip}beam)`} d={`M${x} ${round(lamp)} L${x-300} ${round(lamp-44)} V${round(lamp+62)}Z`}/><path stroke="none" opacity=".55" fill={`url(#${clip}beam)`} d={`M${x} ${round(lamp)} L${x-300} ${round(lamp-18)} V${round(lamp+34)}Z`}/></g>}
      <g className="rd-ring" style={{transformOrigin:`${x}px 236px`,stroke:'var(--rd-foam)'}}><ellipse cx={x} cy="237" rx="82" ry="12" strokeWidth="1.1"/><ellipse cx={x} cy="238" rx="94" ry="16" strokeWidth=".8" opacity=".6"/></g>
      <path d={`M${x-72} 238 Q${x-70} 226 ${x-56} 227 Q${x-50} 216 ${x-36} 219 L${x+34} 217 Q${x+48} 211 ${x+56} 221 Q${x+70} 220 ${x+74} 238 Q${x+30} 246 ${x} 244 Q${x-40} 246 ${x-72} 238Z`} style={fill('rock')}/>
      <path strokeWidth=".9" d={`M${x-54} 233 q8 -4 14 0 M${x+34} 228 q8 -5 16 0 M${x-18} 238 q8 -3 14 0 M${x+14} 236 q6 -3 11 0`}/>
      {more.length>0&&tower({x:x+52,base:218,colours:more.slice(0,8),width:20,height:6.4,loose:1.6,salt:3}).books}
      <path d={`M${x-34} 226 L${x-30} 210 H${x+30} L${x+34} 226Z`} style={fill('cloud')}/><path strokeWidth=".9" d={`M${x-32} 218 h20 M${x+12} 218 h20 M${x-22} 210 v8 M${x+22} 210 v8`}/><path strokeWidth="1.1" d={`M${x-7} 226 v-8 a7 7 0 0 1 14 0 v8Z`} style={fill('coral')}/><circle cx={x+3.6} cy="220.5" r=".9" stroke="none" style={fill('draw')}/>
      {missing&&<path strokeWidth="1.2" strokeDasharray="3.4 2.6" style={dashed} d={missing}/>}
      <g strokeWidth={storey<7?.9:undefined}>{places.slice(0,built).map((place,index)=><g key={index} className="rd-storey" style={{animationDelay:`${Math.round(place.row*Math.min(60,900/rows))}ms`}}><Lying {...place} colour={colours[index]} flip={index%2===1}/></g>)}</g>
      <g className={reached?'rd-storey':undefined} style={{animationDelay:'950ms'}}>
        <path {...room} style={paint('coral')} d={`M${round(x-half(head)+1)} ${round(head-23)} Q${x} ${round(head-42)} ${round(x+half(head)-1)} ${round(head-23)}Z`}/><path {...room} style={{stroke:reached?undefined:'var(--rd-place)'}} d={`M${x} ${round(head-32)} v-5`}/>
        <rect {...room} x={x-11} y={round(head-23)} width="22" height="18" style={paint('sun')}/>
        <rect {...room} x={round(x-wide)} y={round(head-5)} width={round(wide*2)} height="5" rx="1.5" style={paint('cloud')}/>
        {reached&&<><path strokeWidth=".9" d={`M${x-4} ${round(head-23)} v18 M${x+4} ${round(head-23)} v18`}/><path strokeWidth=".9" d={`M${round(x-wide+1)} ${round(head-5)} v-7 H${round(x+wide-1)} v7 M${round(x-wide+5)} ${round(head-5)} v-7 M${round(x+wide-5)} ${round(head-5)} v-7`}/></>}
      </g>
      {reached&&<circle className="rd-lamp" cx={x} cy={round(lamp+1)} r="15" stroke="none" opacity=".5" style={{...fill('sun'),transformOrigin:`${x}px ${round(lamp+1)}px`}}/>}
      <Gull x={seat[0]} y={seat[1]}/>
    </g>
    <Frame d={frame}/>
  </svg>;
}

// The month in a small picture: its books as one stack in the sea. Eight books fit, a fuller month shows its first eight.
export function ReadingMonthStack({colours}){
  const clip='rd-month-'+useId().replace(/[^a-zA-Z0-9]/g,''),arch='M4 78 V40 A36 36 0 0 1 76 40 V78 Z';
  const shown=colours.slice(0,8),stack=tower({x:40,base:72,colours:shown,width:34,height:Math.min(11,46/Math.max(1,shown.length)),loose:2,salt:4});
  return <svg className="rd-month-art rd-draw" viewBox="0 0 80 82" aria-hidden="true" focusable="false">
    <defs><clipPath id={clip}><path d={arch}/></clipPath></defs>
    <g clipPath={`url(#${clip})`}>
      <rect x="2" y="2" width="76" height="78" stroke="none" style={fill('sky')}/><Sun x={59} y={27} size={7}/><Cloud x={26} y={56} size={.4}/><Cloud x={62} y={56} size={.34}/>
      <rect x="2" y="56" width="76" height="24" stroke="none" style={fill('sea')}/><path d="M4 56 H76"/><Ripple x={40} y={72} size={20}/>{stack.books}
    </g>
    <Frame d={arch}/>
  </svg>;
}
// The sun of a day that was read on, in the calendar of the month. The number of the day stands on it.
const DAY_RAYS=Array.from({length:12},(_,index)=>{const turn=index*Math.PI/6,at=(r)=>`${round(20+Math.cos(turn)*r)} ${round(20+Math.sin(turn)*r)}`;return `M${at(15.2)} L${at(index%2?17.4:18.8)}`;}).join('');
export function ReadingSun(){return <svg className="rd-day-sun rd-draw" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d={DAY_RAYS}/><circle cx="20" cy="20" r="12.6" style={fill('must')}/></svg>;}
// The kept sentences: an open book on the sea under an arch, with quotation marks in the sky.
export function ReadingQuoteArt(){
  const clip='rd-words-'+useId().replace(/[^a-zA-Z0-9]/g,''),arch='M4 78 V40 A36 36 0 0 1 76 40 V78 Z';
  return <svg className="rd-month-art rd-draw" viewBox="0 0 80 82" aria-hidden="true" focusable="false">
    <defs><clipPath id={clip}><path d={arch}/></clipPath></defs>
    <g clipPath={`url(#${clip})`}>
      <rect x="2" y="2" width="76" height="78" stroke="none" style={fill('sky')}/><Cloud x={14} y={56} size={.36}/><Cloud x={66} y={56} size={.36}/>
      <rect x="2" y="56" width="76" height="24" stroke="none" style={fill('sea')}/><path d="M4 56 H76"/><Ripple x={40} y={72} size={20}/>
      <path strokeWidth="1.1" d="M27 34 31 15 h8 l-5 19z M42 34 46 15 h8 l-5 19z" style={fill('must')}/>
      <path d="M14 47 Q28 43 40 49 Q52 43 66 47 V68 Q52 64 40 70 Q28 64 14 68Z" style={fill('coral')}/>
      <path d="M17 45 Q29 41 40 47 Q51 41 63 45 V64 Q51 60 40 66 Q29 60 17 64Z M40 47 V66" style={fill('cloud')}/>
      <path strokeWidth=".8" d="M21 49.5 q8 -2 15 1.4 M21 54 q8 -2 15 1.4 M21 58.5 q8 -2 11 .4 M44 50.9 q7 -3.4 15 -1.4 M44 55.4 q7 -3.4 15 -1.4 M44 59.9 q5 -2.6 10 -1.8"/>
    </g>
    <Frame d={arch}/>
  </svg>;
}
// The stage for a suggested book: an arched window on the sea with a shelf board in front. The cover stands on the board at y=170.
export function ReadingPickScene(){
  const clip='rd-pick-'+useId().replace(/[^a-zA-Z0-9]/g,''),arch='M65 170 V118 A110 110 0 0 1 285 118 V170 Z';
  return <svg className="rd-pick-scene rd-draw" viewBox="0 0 350 190" aria-hidden="true" focusable="false">
    <defs><clipPath id={clip}><path d={arch}/></clipPath></defs>
    <g clipPath={`url(#${clip})`}>
      <rect x="60" y="4" width="230" height="170" stroke="none" style={fill('sky')}/><Sun x={246} y={74} size={17}/>
      <Cloud x={112} y={136} size={.8}/><Cloud x={246} y={136} size={.75}/><Birds d="M92 82 q5 -5 9 0 q4 -5 9 0 M106 98 q4 -4 7 0 q3 -4 7 0"/>
      <rect x="60" y="136" width="230" height="38" stroke="none" style={fill('sea')}/><path d="M65 136 H285"/>
      <path strokeWidth="1" opacity=".55" style={{stroke:'var(--rd-foam)'}} d="M76 150 h16 M252 148 h18 M92 162 h12 M240 161 h12"/>
    </g>
    <Frame d={arch}/>
    <Branch x={32} y={172} height={104} pairs={5} turn={-4} colour="blue2" length={24} width={7}/><Grass x={52} y={172} blades={5} length={34}/>
    <Leaf x={302} y={172} length={48} width={12} turn={-14} colour="teal2"/><Bud from={[312,172]} to={[322,72]} bend={-18} size={8}/><Mushroom x={334} y={172} size={1.1}/>
    <rect x="14" y="170" width="322" height="11" rx="2" style={fill('primary')}/>
  </svg>;
}

// A strip of plants to end a page with.
export function ReadingVignette(){
  const {christmas}=useContext(SkyContext);
  if(christmas)return <svg className="rd-vignette rd-draw" viewBox="0 0 350 150" aria-hidden="true" focusable="false">
    <FirTree x={62} y={150} height={142}/><FirTree x={22} y={150} height={84}/><Present x={96} y={150} width={34} height={26} colour="bauble" ribbon="must"/><Present x={126} y={150} width={24} height={17} colour="blue2" ribbon="snow"/>
    <Bud from={[186,150]} to={[170,62]} bend={20} size={9}/><Bud from={[196,150]} to={[218,88]} bend={-16} size={8}/><Leaf x={190} y={150} length={50} width={13} turn={-10} colour="teal2"/>
    <Present x={232} y={150} width={28} height={20} colour="fir" ribbon="must"/><FirTree x={296} y={150} height={128}/><FirTree x={334} y={150} height={72}/><Mushroom x={270} y={150} size={.9}/>
  </svg>;
  return <svg className="rd-vignette rd-draw" viewBox="0 0 350 150" aria-hidden="true" focusable="false">
    <Branch x={40} y={150} height={112} pairs={5} turn={-8} colour="blue2" length={28} width={8}/><Grass x={70} y={150} blades={6} length={46}/><Mushroom x={98} y={149} size={1.3}/><Mushroom x={116} y={150} size={.9}/><Mushroom x={86} y={150} size={.7}/>
    <Bud from={[170,150]} to={[150,54]} bend={22} size={9}/><Bud from={[182,150]} to={[206,84]} bend={-18} size={8}/><Leaf x={176} y={150} length={58} width={15} turn={-10} colour="teal2"/><Leaf x={196} y={150} length={44} width={12} turn={22} colour="teal"/>
    <Branch x={300} y={150} height={120} pairs={5} turn={7} colour="mint" length={28} width={8}/><Grass x={262} y={150} blades={5} colour="teal" length={38}/><Bud from={[326,150]} to={[334,70]} bend={-16} size={7.5}/><Leaf x={338} y={150} length={50} width={13} turn={16} colour="teal2"/>
  </svg>;
}
// The star at the head of a five-star spine.
export function ReadingSpineStar(){return <svg className="rd-spine-star rd-draw" viewBox="0 0 13 13" aria-hidden="true" focusable="false"><Star x={6.5} y={6.9} size={5.6}/></svg>;}

// The parts the clock of the reading timer is drawn with (ReadingClock.jsx).
export {Birds,Branch,Bud,Cloud,Frame,Grass,Leaf,Lying,Mushroom,Ripple,Star,Stars,fill,hatch};
