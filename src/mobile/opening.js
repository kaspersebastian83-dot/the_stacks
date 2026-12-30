// A tapped book opens: it comes off the shelf, turns from its spine to its cover, and the cover swings aside to show the details.
// The cover lies on top of a sheet that is already complete, so nothing waits for it, and a tap on it skips the rest.
// Closed again, the cover swings back over the page and the book returns to its place. That is only a picture of the sheet, which is
// already gone: it takes no taps, so nothing waits for it either.

export const OPENING={land:240,swing:400};
export const CLOSING={shut:280,back:270};
const EYE='perspective(1400px)',PARTS='.rd-spine-body,.rd-cover,.rd-list-spine,.rd-bookline-spine,.rd-shop-cover';

const wantsStillness=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Where the drawn book is that was tapped, or null when the sheet should simply appear.
export function bookPlace(element){
  const part=element?.querySelector?.(PARTS)||element;
  if(!part?.animate||wantsStillness())return null;
  const {left,top,width,height}=part.getBoundingClientRect();
  return width>0&&height>0?{left,top,width,height,picture:part.tagName==='IMG'}:null;
}

// The hinge is the left edge of the page. A spine is as narrow as its cover would be when turned away, so the angle follows from the width.
const pose=(x,y,size,turn)=>`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${EYE} scale(${size.toFixed(4)}) rotateY(${turn.toFixed(1)}deg)`;
const FLAT=pose(0,0,1,0),OPEN=pose(0,0,1,-96);
function atPlace(place,page){
  const scale=place.height/page.height,turned=Math.min(80,Math.acos(Math.min(1,place.width/(page.width*scale)))*180/Math.PI);
  return pose(place.left-page.left,place.top+place.height/2-page.top-page.height/2,scale,turned);
}
export function openingFrames(from,page){
  const {land,swing}=OPENING;
  return [
    {offset:0,transform:atPlace(from,page),easing:'cubic-bezier(.25,.7,.4,1)'},
    {offset:land/(land+swing),transform:FLAT,easing:'cubic-bezier(.5,.05,.5,1)'},
    {offset:1,transform:OPEN}
  ];
}
// `to` is null when the book has no place in sight, for example after a tap in the look back at a month. Then it sinks out of the picture.
export function closingFrames(to,page){
  const {shut,back}=CLOSING;
  return [
    {offset:0,transform:OPEN,easing:'cubic-bezier(.3,.3,.45,1)'},
    {offset:shut/(shut+back),transform:FLAT,easing:'cubic-bezier(.45,0,.5,1)'},
    {offset:.94,opacity:1},
    {offset:1,transform:to?atPlace(to,page):pose(0,page.height,1,0),opacity:to?0:1}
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

// Plays the closing once and calls `done` when the book is back. `home` is the drawing of the book that waits there; it hops as the book lands.
export function closeBook({cover,shade,sheet,back,home},to,done){
  cover.style.height=shade.style.height=sheet.offsetHeight+'px';
  const {shut,back:away}=CLOSING,main=cover.animate(closingFrames(to,sheet.getBoundingClientRect()),{duration:shut+away,fill:'both'});
  const others=[
    // Once the cover is shut, the page behind it is gone.
    sheet.animate([{opacity:0},{opacity:0}],{duration:away,delay:shut,fill:'forwards'}),
    shade.animate([{opacity:0},{opacity:1,offset:.99},{opacity:0}],{duration:shut,fill:'both',easing:'ease-out'}),
    back.animate([{opacity:1},{opacity:0}],{duration:shut+away,fill:'both',easing:'ease-in'})
  ];
  main.onfinish=()=>{if(to)home?.animate([{transform:'none',easing:'ease-out'},{transform:'translateY(-4px)',offset:.4,easing:'ease-in'},{transform:'none'}],{duration:200});done();};
  main.oncancel=done;
  return()=>{main.onfinish=main.oncancel=null;[main,...others].forEach(animation=>animation.cancel());};
}

// What stays to be seen of an open sheet when it closes: a copy without life, scrolled as it was. Null while its cover is still opening.
export function lastPage(root){
  const sheet=root?.querySelector('.rd-sheet-wrap .rd-sheet-opens');
  if(!sheet||root.querySelector('.rd-opening'))return null;
  const page=sheet.cloneNode(true);
  [page,...page.querySelectorAll('[id]')].forEach(part=>part.removeAttribute('id'));
  ['role','aria-modal','aria-label'].forEach(name=>page.removeAttribute(name));
  return {page,scrolled:sheet.scrollTop,height:root.offsetHeight};
}
// Where the book `id` is drawn now, {place,home}, or null when it is not in sight. The drawing that was tapped comes first:
// the same book can stand on two shelves. After a change it may stand somewhere else or not at all.
export function bookHome(main,id,tapped){
  if(!main)return null;
  const found=tapped&&main.contains(tapped)?tapped:[...main.querySelectorAll('[data-book]')].find(element=>element.dataset.book===String(id));
  const place=found?bookPlace(found):null;
  if(!place)return null;
  const view=main.getBoundingClientRect(),x=place.left+place.width/2,y=place.top+place.height/2;
  if(x<view.left||x>view.right||y<view.top||y>view.bottom)return null;
  return {place,home:found.matches('.rd-spine')?found:found.querySelector(PARTS)||found};
}
