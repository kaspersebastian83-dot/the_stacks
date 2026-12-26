// A tapped book opens: it comes off the shelf, turns from its spine to its cover, and the cover swings aside to show the details.
// The cover lies on top of a sheet that is already complete, so nothing waits for it, and a tap on it skips the rest.

export const OPENING={land:240,swing:400};
const EYE='perspective(1400px)',PARTS='.rd-spine-body,.rd-cover,.rd-list-spine,.rd-bookline-spine';

const wantsStillness=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Where the drawn book is that was tapped, or null when the sheet should simply appear.
export function bookPlace(element){
  const part=element?.querySelector?.(PARTS)||element;
  if(!part?.animate||wantsStillness())return null;
  const {left,top,width,height}=part.getBoundingClientRect();
  return width>0&&height>0?{left,top,width,height,picture:part.tagName==='IMG'}:null;
}

// The hinge is the left edge of the page. A spine is as narrow as its cover would be when turned away, so the angle follows from the width.
export function openingFrames(from,page){
  const {land,swing}=OPENING,scale=from.height/page.height;
  const turned=Math.min(80,Math.acos(Math.min(1,from.width/(page.width*scale)))*180/Math.PI);
  const pose=(x,y,size,turn)=>`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${EYE} scale(${size.toFixed(4)}) rotateY(${turn.toFixed(1)}deg)`;
  return [
    {offset:0,transform:pose(from.left-page.left,from.top+from.height/2-page.top-page.height/2,scale,turned),easing:'cubic-bezier(.25,.7,.4,1)'},
    {offset:land/(land+swing),transform:pose(0,0,1,0),easing:'cubic-bezier(.5,.05,.5,1)'},
    {offset:1,transform:pose(0,0,1,-96)}
  ];
}

// Plays the opening once and calls `done` when the cover is out of the way. Returns what stops it without calling `done`.
export function openBook({cover,shade,sheet,back},from,done){
  cover.style.height=shade.style.height=sheet.offsetHeight+'px';
  const {land,swing}=OPENING,main=cover.animate(openingFrames(from,sheet.getBoundingClientRect()),{duration:land+swing,fill:'both'});
  const others=[
    // The page is behind the cover from the moment the book has arrived; until then it is not there yet.
    sheet.animate([{opacity:0},{opacity:0}],{duration:land}),
    shade.animate([{opacity:0},{opacity:1,offset:.01},{opacity:0}],{duration:swing,delay:land,fill:'both',easing:'ease-in'}),
    back?.animate([{opacity:0},{opacity:1}],{duration:land})
  ];
  main.onfinish=main.oncancel=done;
  return()=>{main.onfinish=main.oncancel=null;[main,...others].forEach(animation=>animation?.cancel());};
}
