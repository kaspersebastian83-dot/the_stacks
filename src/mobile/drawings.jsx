import React,{useEffect,useId,useRef} from "react";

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
const HERO_ROOM={middle:11,left:6,right:5};
export function ReadingHero({colours,open}){
  const picture=useRestOutOfSight();
  const clip='rd-hero-'+useId().replace(/[^a-zA-Z0-9]/g,'');
  const x=45,y=14,w=260,h=222,r=w/2,sea=170,cx=x+r,cy=y+r;
  const arch=`M${x} ${y+h} V${y+r} A${r} ${r} 0 0 1 ${x+w} ${y+r} V${y+h} Z`;
  const piles={middle:[],left:[],right:[]};let turn=0;
  colours.forEach(colour=>{
    for(let tries=0;tries<HERO_ORDER.length;tries++){const pile=HERO_ORDER[(turn+tries)%HERO_ORDER.length];if(piles[pile].length<HERO_ROOM[pile]){piles[pile].push(colour);turn=(turn+tries+1)%HERO_ORDER.length;return;}}
  });
  const left=tower({x:126,base:198,colours:piles.left,width:29,height:10.5,loose:3,salt:1});
  const right=tower({x:232,base:194,colours:piles.right,width:26,height:9.5,loose:3,salt:2});
  const middle=tower({x:178,base:216,colours:piles.middle,salt:5});
  const R=r+4,angle=degrees=>[round(cx+R*Math.cos(degrees*Math.PI/180)),round(cy+R*Math.sin(degrees*Math.PI/180))],[p1x,p1y]=angle(188),[p2x,p2y]=angle(258);
  const corner=<g>
    <path d={`M${x-8} ${y-8} L${p2x} ${y-8} L${p2x} ${p2y} A${R} ${R} 0 0 0 ${p1x} ${p1y} L${x-8} ${p1y} Z`} style={fill('coral')}/>
    <path strokeWidth="1" d={[16,30,44,58,72].map(step=>`M${x-8} ${y-8+step} L${x-8+step} ${y-8}`).join('')}/>
    <circle cx={x-1} cy={y-1} r="3.6" style={fill('bg')}/>
    <rect x={x-8} y={p1y} width="4.6" height={round(y+h-p1y)} strokeWidth="1" style={fill('sea')}/>
  </g>;
  const top=middle.top;
  return <svg ref={picture} className="rd-hero rd-draw" viewBox="0 0 350 284" aria-hidden="true" focusable="false">
    <defs><clipPath id={clip}><path d={arch}/></clipPath>{[198,194,216].map(line=><clipPath key={line} id={clip+line}><rect x="0" y="0" width="350" height={line+.7}/></clipPath>)}</defs>
    <g clipPath={`url(#${clip})`}>
      <rect x={x-2} y={y-2} width={w+4} height={h+4} stroke="none" style={fill('sky')}/>
      <Sun x={246} y={86} size={21}/>
      <path d={`M66 ${sea} L88 ${sea-20} L99 ${sea-12} L112 ${sea-17} L126 ${sea}Z`} style={fill('coral')}/>
      <g className="rd-drift rd-drift-slow"><Cloud x={176} y={sea} size={1.45}/></g><g className="rd-drift"><Cloud x={104} y={sea} size={.82}/></g><g className="rd-drift rd-drift-back"><Cloud x={252} y={sea} size={.74}/></g>
      <g className="rd-hover"><Birds d="M112 62 q5 -5 9 0 q4 -5 9 0 M140 80 q4 -4 7 0 q3 -4 7 0"/></g><PassingBird/>
      <rect x={x-2} y={sea} width={w+4} height={y+h-sea+2} stroke="none" style={fill('sea')}/><path d={`M${x} ${sea} H${x+w}`}/>
      <path className="rd-swell" strokeWidth="1" opacity=".55" style={{stroke:'var(--rd-foam)'}} d={`M70 ${sea+14} h16 M262 ${sea+10} h20 M84 ${sea+44} h12 M250 ${sea+48} h18 M150 ${sea+56} h10`}/>
      <g className="rd-ring rd-at-left"><Ripple x={126} y={198} size={20}/></g><g className="rd-ring rd-at-right"><Ripple x={232} y={194} size={17}/></g><g className="rd-ring rd-at-middle"><Ripple x={178} y={216} size={26}/></g>
      {!piles.left.length&&<path strokeWidth="1" d="M118 198 q3 -9 8 -6 q5 -2 6 6Z" style={fill('rock')}/>}
      {!piles.right.length&&<path strokeWidth="1" d="M225 194 q3 -8 7 -5 q5 -2 6 5Z" style={fill('rock')}/>}
      {!piles.middle.length&&<path strokeWidth="1" d="M166 216 q5 -15 13 -10 q9 -4 11 10Z" style={fill('rock')}/>}
      <g clipPath={`url(#${clip}198)`}><g className="rd-bob rd-at-left">{left.books}</g></g><g clipPath={`url(#${clip}194)`}><g className="rd-bob rd-at-right">{right.books}</g></g>
      <g clipPath={`url(#${clip}216)`}><g className={piles.middle.length?'rd-bob rd-at-middle':undefined}>{middle.books}
      {open&&<g><path d={`M178 ${round(top)} l-15 -7 v-9 l15 7 l15 -7 v9 Z`} style={fill('cloud')}/><path strokeWidth="1" d={`M178 ${round(top)} v-9`}/><path strokeWidth=".6" d={`M167 ${round(top-9.5)} l8 3.6 M167 ${round(top-6.5)} l8 3.6 M181 ${round(top-5.9)} l8 -3.6 M181 ${round(top-2.9)} l8 -3.6`}/></g>}
      </g></g>
    </g>
    {corner}<g transform={`translate(${2*cx} 0) scale(-1 1)`}>{corner}</g>
    <Frame d={arch}/>
    <rect x={x-9} y={y+h} width={w+18} height="11" rx="2" style={fill('sea')}/>
    <path strokeWidth=".9" opacity=".7" style={{stroke:'var(--rd-foam)'}} d={hatch(x-9,y+h,26,11,4)+hatch(x+w-17,y+h,26,11,4)}/>
    <Branch x={30} y={284} height={152} pairs={6} turn={-5} colour="blue2" length={30} width={8}/><Grass x={52} y={284} blades={5} length={44}/><Mushroom x={66} y={283} size={1.1}/><Mushroom x={80} y={284} size={.8}/>
    <Leaf x={310} y={284} length={74} width={17} turn={-16} colour="teal2"/><Leaf x={334} y={284} length={58} width={15} turn={14} colour="teal"/><Bud from={[318,284]} to={[300,118]} bend={26} size={9}/><Bud from={[330,284]} to={[338,176]} bend={-22} size={7.5}/>
  </svg>;
}

// The pediment over the bookcase: a small sky in an arch, with a knob on either shoulder.
export function ReadingCrown(){
  return <svg className="rd-crown rd-draw" viewBox="0 0 350 96" aria-hidden="true" focusable="false">
    <path strokeWidth="1" d="M78 92 A97 84 0 0 1 272 92 Z" style={fill('sky')}/>
    <Sun x={175} y={48} size={17}/>
    <Cloud x={126} y={92} size={.52}/><Cloud x={222} y={92} size={.6}/>
    <Birds d="M118 50 q4 -4 7 0 q3 -4 7 0 M214 36 q4 -4 7 0 q3 -4 7 0"/>
    <circle cx="46" cy="85" r="6" style={fill('cloud')}/><circle cx="304" cy="85" r="6" style={fill('cloud')}/>
    <Frame d="M4.3 92.4 H78 A97 84 0 0 1 272 92.4 H345.7"/>
  </svg>;
}
// What grows at the foot of the bookcase, on either side.
export function ReadingPlant({side}){
  if(side==='left')return <svg className="rd-plant rd-plant-left rd-draw" viewBox="0 0 74 210" aria-hidden="true" focusable="false">
    <Bud from={[20,210]} to={[36,18]} bend={-24} size={9}/><Bud from={[14,210]} to={[16,92]} bend={18} size={7.5}/><Leaf x={26} y={210} length={56} width={14} turn={-18} colour="teal2"/><Mushroom x={52} y={209} size={1.15}/><Mushroom x={66} y={210} size={.8}/>
  </svg>;
  return <svg className="rd-plant rd-plant-right rd-draw" viewBox="0 0 62 196" aria-hidden="true" focusable="false">
    <Branch x={38} y={196} height={176} pairs={7} turn={3} colour="blue2" length={28} width={8}/><Grass x={16} y={196} blades={5} length={40}/><Leaf x={52} y={196} length={44} width={11} turn={12} colour="teal"/>
  </svg>;
}

// The year as a landscape: for every month a stack of the books finished in it, with a flag on the best month.
// months are twelve {label,colours}.
export function ReadingLandscape({months,label}){
  const clip='rd-land-'+useId().replace(/[^a-zA-Z0-9]/g,'');
  const sea=150,foot=304,base=264,most=Math.max(1,...months.map(month=>month.colours.length)),tall=Math.min(15,190/most);
  const best=months.findIndex(month=>month.colours.length===most&&month.colours.length>0);
  const frame=`M5 5 H345 V${foot} H5 Z`;
  return <svg className="rd-land rd-draw" viewBox="0 0 350 346" role="img" aria-label={label} focusable="false">
    <defs><clipPath id={clip}><path d={frame}/></clipPath></defs>
    <g clipPath={`url(#${clip})`}>
      <rect x="3" y="3" width="344" height={foot} stroke="none" style={fill('sky')}/>
      <Sun x={288} y={50} size={23}/>
      <path d={`M14 ${sea} L40 ${sea-30} L54 ${sea-18} L72 ${sea-27} L94 ${sea}Z`} style={fill('coral')}/><path strokeWidth=".8" d={`M40 ${sea-30} L46 ${sea-12} M72 ${sea-27} L70 ${sea-10}`}/>
      <Cloud x={190} y={sea} size={1.4}/><Cloud x={76} y={sea} size={.8}/><Cloud x={304} y={sea} size={.78}/>
      <Birds d="M96 46 q6 -6 11 0 q5 -6 11 0 M144 72 q5 -5 9 0 q4 -5 9 0 M60 84 q4 -4 7 0 q3 -4 7 0"/>
      <rect x="3" y={sea} width="344" height={foot-sea} stroke="none" style={fill('sea')}/><path d={`M5 ${sea} H345`}/>
      <path strokeWidth="1" opacity=".55" style={{stroke:'var(--rd-foam)'}} d={`M22 ${sea+14} h16 M298 ${sea+20} h20 M150 ${sea+12} h12 M214 ${sea+26} h14 M82 ${sea+30} h10`}/>
      {months.map((month,index)=>{
        const x=round(30+index*26.4),stack=tower({x,base,colours:month.colours,width:23,height:tall,loose:tall>=9?1.4:0,salt:index});
        return <g key={index}>
          <Ripple x={x} y={base} size={10}/>
          {month.colours.length?stack.books:<path strokeWidth="1" d={`M${x-7} ${base} q3 -9 8 -6 q5 -2 6 6Z`} style={fill('rock')}/>}
          {index===best&&<g><path d={`M${x} ${round(stack.top)} v-24`}/><path d={`M${x} ${round(stack.top-24)} l15 5.5 l-15 5.5Z`} style={fill('coral')}/></g>}
        </g>;
      })}
      <path d={`M3 ${foot} V${foot-16} Q40 ${foot-27} 84 ${foot-13} T180 ${foot-11} T270 ${foot-16} T347 ${foot-13} V${foot}Z`} style={fill('teal2')}/>
      <Grass x={26} y={foot} blades={4} colour="teal" length={32}/><Mushroom x={52} y={foot-3}/><Grass x={322} y={foot} blades={4} colour="mint" length={30}/><Leaf x={298} y={foot} length={34} width={9} turn={-22} colour="teal"/>
    </g>
    <Frame d={frame}/>
    {months.map((month,index)=><g key={index} aria-hidden="true"><text x={round(30+index*26.4)} y={foot+19} textAnchor="middle" fontSize="11" fontWeight="700" style={{fill:'var(--rd-muted)'}}>{month.label}</text>{month.colours.length>0&&<text x={round(30+index*26.4)} y={foot+35} textAnchor="middle" fontSize="12" fontWeight="700" style={{fill:'var(--rd-ink)'}}>{month.colours.length}</text>}</g>)}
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
  return <svg className="rd-vignette rd-draw" viewBox="0 0 350 150" aria-hidden="true" focusable="false">
    <Branch x={40} y={150} height={112} pairs={5} turn={-8} colour="blue2" length={28} width={8}/><Grass x={70} y={150} blades={6} length={46}/><Mushroom x={98} y={149} size={1.3}/><Mushroom x={116} y={150} size={.9}/><Mushroom x={86} y={150} size={.7}/>
    <Bud from={[170,150]} to={[150,54]} bend={22} size={9}/><Bud from={[182,150]} to={[206,84]} bend={-18} size={8}/><Leaf x={176} y={150} length={58} width={15} turn={-10} colour="teal2"/><Leaf x={196} y={150} length={44} width={12} turn={22} colour="teal"/>
    <Branch x={300} y={150} height={120} pairs={5} turn={7} colour="mint" length={28} width={8}/><Grass x={262} y={150} blades={5} colour="teal" length={38}/><Bud from={[326,150]} to={[334,70]} bend={-16} size={7.5}/><Leaf x={338} y={150} length={50} width={13} turn={16} colour="teal2"/>
  </svg>;
}
// The star at the head of a five-star spine.
export function ReadingSpineStar(){return <svg className="rd-spine-star rd-draw" viewBox="0 0 13 13" aria-hidden="true" focusable="false"><Star x={6.5} y={6.9} size={5.6}/></svg>;}

// The parts the clock of the reading timer is drawn with (ReadingClock.jsx).
export {Birds,Branch,Bud,Cloud,Frame,Grass,Leaf,Lying,Mushroom,Ripple,Star,fill,hatch};
