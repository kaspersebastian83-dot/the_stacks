// Hidden surprises in the drawings. They answer a tap on the sun or on a small cloud and are over after a moment.
// With "reduce motion" there are none, and the tap does what it does everywhere else in the picture.

const still=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function surprise(play,lasts){
  return event=>{
    const part=event.currentTarget;
    if(!part.animate||still())return;
    event.stopPropagation();
    if(part.dataset.busy)return;
    part.dataset.busy='1';setTimeout(()=>{delete part.dataset.busy;},lasts);
    play(part);
  };
}
// The sun opens its eyes, blinks and dozes off again.
export const blink=surprise(part=>{
  const face=part.querySelector('.rd-face');
  part.querySelector('.rd-disc').animate([{transform:'none'},{transform:'scale(1.14)',offset:.12},{transform:'scale(1.06)',offset:.3},{transform:'scale(1.06)',offset:.85},{transform:'none'}],{duration:2200,easing:'ease-in-out'});
  face.animate([{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.86},{opacity:0}],{duration:2200});
  face.querySelectorAll('.rd-eye').forEach(eye=>eye.animate([{transform:'scaleY(.1)'},{transform:'none',offset:.2},{transform:'none',offset:.42},{transform:'scaleY(.1)',offset:.48},{transform:'none',offset:.55},{transform:'none',offset:.68},{transform:'scaleY(.1)',offset:.73},{transform:'none',offset:.79},{transform:'none'}],{duration:2200}));
},2200);
// The cloud goes up a little, rains and lies down on the horizon again.
export const rain=surprise(part=>{
  const lift=Number(part.dataset.lift)||30;
  part.querySelector('.rd-puff').animate([{transform:'none',easing:'cubic-bezier(.3,.9,.4,1)'},{transform:`translateY(${-lift}px)`,offset:.2},{transform:`translateY(${-lift}px)`,offset:.8,easing:'ease-in-out'},{transform:'none'}],{duration:3200});
  part.querySelectorAll('.rd-drop').forEach((drop,index)=>drop.animate([{transform:`translateY(${-lift}px)`,opacity:0},{transform:`translateY(${-lift*.8}px)`,opacity:1,offset:.2},{transform:'translateY(-4px)',opacity:1,offset:.9},{transform:'none',opacity:0}],{duration:460,delay:640+(index*130)%460,iterations:4,easing:'linear'}));
},3200);
