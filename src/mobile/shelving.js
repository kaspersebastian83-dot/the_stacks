// A finished book finds its place on the shelf: its neighbours make room, it slides into the gap, they lean aside for a moment,
// and a five-star book lets its star twinkle once. Only transforms move, so every spine can be tapped the whole time.

const BOARD=160; // The top of the board inside a spine's 172px row, see .rd-spine in reading.css.
const LEAN=4.5,NEIGHBOURS=3;
export const SHELVING={slide:1050,landed:.74,settle:560,twinkle:760,rest:350};

const wantsStillness=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function glints(spine,star){
  const from=spine.getBoundingClientRect(),at=star.getBoundingClientRect();
  const x=at.left+at.width/2-from.left,y=at.top+at.height/2-from.top;
  const shape='M0 -6 Q.9 -.9 6 0 Q.9 .9 0 6 Q-.9 .9 -6 0 Q-.9 -.9 0 -6Z';
  const holder=document.createElement('span');
  holder.className='rd-glints';holder.setAttribute('aria-hidden','true');holder.style.left=x+'px';holder.style.top=y+'px';
  holder.innerHTML=[[-15,-8,1.3],[15,-13,1.6],[17,9,1]].map(([dx,dy,size])=>`<svg class="rd-draw" viewBox="-7 -7 14 14" style="left:${dx-7*size}px;top:${dy-7*size}px;width:${14*size}px;height:${14*size}px"><path d="${shape}"/></svg>`).join('');
  return holder;
}

// Plays the arrival of `spine` and returns how long it takes in milliseconds, 0 when nothing moves.
export function shelveSpine(spine){
  const shelf=spine.closest('.rd-shelf');
  if(!shelf||!spine.animate||wantsStillness())return 0;
  const spines=[...shelf.children],others=spines.filter(other=>other!==spine),place=other=>({left:other.offsetLeft,top:other.offsetTop});
  // Where the others stood without the new book. Nothing is painted in between.
  const now=new Map(others.map(other=>[other,place(other)]));
  spine.style.display='none';
  const before=new Map(others.map(other=>[other,place(other)]));
  spine.style.display='';
  others.forEach(other=>{
    const was=before.get(other),is=now.get(other);
    if(was.top===is.top&&was.left!==is.left)other.animate([{transform:`translateX(${was.left-is.left}px)`},{transform:'none'}],{duration:380,delay:120,easing:'cubic-bezier(.4,0,.2,1)',fill:'backwards'});
  });
  const {slide,landed,settle,twinkle,rest}=SHELVING,impact=slide*landed;
  spine.classList.add('rd-spine-new');
  // Measured while the book still stands upright in its place.
  const star=spine.querySelector('.rd-spine-star'),light=star?glints(spine,star):null;
  spine.animate([
    {offset:0,transform:'translate(18px,-128px) rotate(9deg)',opacity:0},
    {offset:.16,transform:'translate(16px,-122px) rotate(8deg)',opacity:1},
    {offset:.44,transform:'translate(6px,-114px) rotate(4deg)',opacity:1,easing:'cubic-bezier(.5,0,.9,.6)'},
    {offset:landed,transform:'none',opacity:1,easing:'ease-out'},
    {offset:.86,transform:'translateY(-5px)',opacity:1,easing:'ease-in'},
    {offset:1,transform:'none',opacity:1}
  ],{duration:slide});
  // The neighbours give way, the nearest most, and stand up again. None leans through the frame of the case.
  const at=spines.indexOf(spine),top=spine.offsetTop,inner=shelf.offsetLeft;
  [-1,1].forEach(side=>{
    for(let step=1;step<=NEIGHBOURS;step++){
      const other=spines[at+side*step];
      if(!other||other.offsetTop!==top)break;
      const height=other.firstElementChild?.offsetHeight||BOARD;
      const room=side<0?other.offsetLeft-inner-2:inner+shelf.offsetWidth-other.offsetLeft-other.offsetWidth-2;
      const degrees=Math.min(LEAN/step,Math.asin(Math.min(1,Math.max(0,room)/height))*180/Math.PI)*side;
      const transformOrigin=side<0?`0 ${BOARD}px`:`100% ${BOARD}px`,turn=share=>({transform:`rotate(${(degrees*share).toFixed(2)}deg)`,transformOrigin});
      other.animate([{...turn(0),easing:'ease-out'},{...turn(1),offset:.28,easing:'ease-in-out'},{...turn(-.12),offset:.66,easing:'ease-in-out'},turn(0)],{duration:settle,delay:impact-60+(step-1)*45});
    }
  });
  if(star){
    spine.append(light);
    const wait=impact+190;
    star.animate([{transform:'none'},{transform:'scale(1.75) rotate(36deg)',offset:.35},{transform:'scale(.9) rotate(72deg)',offset:.75},{transform:'scale(1) rotate(72deg)'}],{duration:twinkle*.85,delay:wait,easing:'ease-in-out'});
    [...light.children].forEach((glint,index)=>glint.animate([{transform:'scale(0) rotate(-30deg)'},{transform:'scale(1)',offset:.45},{transform:'scale(0) rotate(30deg)'}],{duration:twinkle*.6,delay:wait+70+index*110,easing:'ease-in-out',fill:'backwards'}));
  }
  // What the book brings to the garden sprouts once it stands.
  spine.closest('.rd-case')?.querySelectorAll('.rd-newest').forEach(sprout=>sprout.animate([{transform:'scale(0)'},{transform:'scale(1.18)',offset:.65},{transform:'none'}],{duration:620,delay:impact+120,easing:'ease-out',fill:'backwards'}));
  const total=star?impact+190+twinkle:Math.max(slide,impact+settle);
  setTimeout(()=>{light?.remove();spine.classList.remove('rd-spine-new');},total+50);
  return Math.round(total+rest);
}
