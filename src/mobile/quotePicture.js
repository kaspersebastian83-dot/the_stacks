// Draws a kept sentence as a picture to share. The picture is the cover of its book: the book's colour with the dark edge of the spine,
// and in it a window on the sea, where the sentence stands in the sky and the book lies open on the water.
import {fitQuote} from "../core/quote-picture.mjs";
import {CLOUD,CORAL,HEAVY,HEAVY_FACE,LINE,MUSTARD,PAPER,SANS,SLATE,TEAL,TEAL2,TEXT,MUTED,YEAR_PICTURE_FORMATS,branch,bud,hatch,leaf,mushroom,rounded,speckle,stroke} from "./yearPicture.js";

const SPINE=40,SIDE=92,BLUE='#8aa8d3',BLUSH='#f2dcd5';
const channels=hex=>[1,3,5].map(at=>parseInt(hex.slice(at,at+2),16));
// The sky is the book's colour, thinned with the cream of the clouds. Slate would turn grey and cream would swallow the clouds, so they get the blush of the drawings.
function skyOf(background){
  if(background===CLOUD||background===SLATE)return BLUSH;
  const book=channels(background),cream=channels(CLOUD);
  return `rgb(${book.map((value,at)=>Math.round(value*.3+cream[at]*.7)).join(',')})`;
}

function cloud(ctx,x,y,size){
  const blobs=[[-46,-9,14],[-27,-20,19],[0,-30,25],[29,-21,20],[50,-9,13]],line=1.5;
  const shape=grow=>{ctx.beginPath();blobs.forEach(([dx,dy,r])=>{ctx.moveTo(x+dx*size+r*size+grow,y+dy*size);ctx.arc(x+dx*size,y+dy*size,r*size+grow,0,Math.PI*2);});ctx.rect(x-60*size-grow,y-10*size-grow,123*size+2*grow,10*size+grow+6);ctx.fill();};
  ctx.fillStyle=LINE;shape(line);ctx.fillStyle=CLOUD;shape(-line);
  ctx.beginPath();[[-14,-24,8,-8,18,-2],[20,-12,7,-6,15,-1],[-40,-9,6,-5,12,0]].slice(0,size<1.3?1:3).forEach(([dx,dy,a,b,c,d])=>{const px=x+dx*size,py=y+dy*size;ctx.moveTo(px,py);ctx.quadraticCurveTo(px+a*size,py+b*size,px+c*size,py+d*size);});stroke(ctx,2.2);
}
function birds(ctx,list){
  ctx.beginPath();list.forEach(([x,y,wing])=>{ctx.moveTo(x-wing,y);ctx.quadraticCurveTo(x-wing/2,y-wing*.7,x,y);ctx.quadraticCurveTo(x+wing/2,y-wing*.7,x+wing,y);});stroke(ctx,2.6);
}
// Two slanted strokes, as on the knob that keeps a sentence.
function marks(ctx,x,y,size){
  [-1,1].forEach(side=>{const left=x+side*size*.36-size*.3;ctx.beginPath();ctx.moveTo(left,y+size/2);ctx.lineTo(left+size*.2,y-size/2);ctx.lineTo(left+size*.62,y-size/2);ctx.lineTo(left+size*.3,y+size/2);ctx.closePath();ctx.fillStyle=MUSTARD;ctx.fill();stroke(ctx,3.4);});
}
// The open book on the water, in the colour of its cover.
function openBook(ctx,x,y,size,colour){
  const at=(dx,dy)=>[x+dx*size,y+dy*size];
  const wings=(wide,top,foot,dip)=>{ctx.beginPath();ctx.moveTo(...at(-wide,top));ctx.quadraticCurveTo(...at(-wide/2,top-15),...at(0,top+dip));ctx.quadraticCurveTo(...at(wide/2,top-15),...at(wide,top));ctx.lineTo(...at(wide,foot));ctx.quadraticCurveTo(...at(wide/2,foot-13),...at(0,foot+dip));ctx.quadraticCurveTo(...at(-wide/2,foot-13),...at(-wide,foot));ctx.closePath();};
  ctx.save();ctx.globalAlpha=.75;ctx.lineWidth=2.4;ctx.strokeStyle=CLOUD;[1.18,1.42].forEach((wide,index)=>{ctx.beginPath();ctx.ellipse(x,y+4*size,100*wide*size,(17+index*8)*size,0,0,Math.PI*2);ctx.stroke();});ctx.restore();
  wings(100,-52,4,10);ctx.fillStyle=colour;ctx.fill();stroke(ctx,3.4);
  wings(90,-60,-6,10);ctx.fillStyle=CLOUD;ctx.fill();stroke(ctx,3);
  ctx.beginPath();ctx.moveTo(...at(0,-50));ctx.lineTo(...at(0,4));
  [0,1,2].forEach(row=>{const dy=-51+row*13;ctx.moveTo(...at(-78,dy));ctx.quadraticCurveTo(...at(-44,dy-9),...at(row===2?-30:-14,dy+(row===2?-3:2)));ctx.moveTo(...at(14,dy+2));ctx.quadraticCurveTo(...at(44,dy-9),...at(row===1?60:78,dy+(row===1?-5:0)));});
  stroke(ctx,2);
}
function windowPath(ctx,{x,top,width,bottom,rise},out=0){
  ctx.beginPath();ctx.moveTo(x-out,bottom+out);ctx.lineTo(x-out,top+rise);ctx.ellipse(x+width/2,top+rise,width/2+out,rise+out,0,Math.PI,2*Math.PI);ctx.lineTo(x+width+out,bottom+out);ctx.closePath();
}
// The words on the sign: the title on two lines at most, the author before the page. Set smaller before anything is shortened.
function signRows(ctx,title,author,page,room){
  const wide=(font,text)=>{ctx.font=font;return ctx.measureText(text).width;},shorten=(font,text,left)=>{let shown=text;while(shown.length>2&&wide(font,shown)>left)shown=`${shown.replace(/…$/,'').slice(0,-1).trimEnd()}…`;return shown;};
  const row=(weight,size,colour,tall,text)=>{const font=`${weight} ${size}px ${SANS}`;return {font,size,colour,tall,text,width:wide(font,text)};},rows=[];
  if(title){
    const bold=size=>`700 ${size}px ${SANS}`;let size=42;while(size>34&&wide(bold(size),title)>room)size--;
    if(wide(bold(size),title)<=room)rows.push(row(700,size,TEXT,52,title));
    else{
      const words=title.split(/\s+/);size=32;let first=words.shift();
      while(words.length&&wide(bold(size),`${first} ${words[0]}`)<=room)first+=` ${words.shift()}`;
      [first,words.join(' ')].filter(Boolean).forEach(line=>rows.push(row(700,size,TEXT,40,shorten(bold(size),line,room))));
    }
  }
  const place=page?`Seite ${page}`:'';
  if(author||place){
    const thin=size=>`500 ${size}px ${SANS}`,all=[author,place].filter(Boolean).join(', ');let size=31;while(size>25&&wide(thin(size),all)>room)size--;
    const rest=author&&place?`, ${place}`:'';
    rows.push(row(500,size,MUTED,42,wide(thin(size),all)<=room?all:shorten(thin(size),author,room-wide(thin(size),rest))+rest));
  }
  return rows;
}

// `title` and `author` may be empty, `page` too; colours is the book's {background,color}. Gives back whether the sentence had to be cut.
export function drawQuotePicture(canvas,{text,title='',author='',page='',colours,format='post'}){
  const {width,height}=YEAR_PICTURE_FORMATS[format]||YEAR_PICTURE_FORMATS.post,story=format==='story';
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d'),{background,color}=colours,middle=(width+SPINE)/2;
  // The apps lay their controls over the head and foot of a story, so only the plain cover is there.
  const {head,foot}=story?YEAR_PICTURE_FORMATS.story:{head:78,foot:58},base=height-foot;

  // The cover
  ctx.fillStyle=background;ctx.fillRect(0,0,width,height);
  ctx.fillStyle='rgba(20,23,48,.2)';ctx.fillRect(0,0,SPINE,height);
  ctx.beginPath();ctx.moveTo(SPINE,0);ctx.lineTo(SPINE,height);stroke(ctx,3);

  const box={x:SPINE+SIDE,top:head,width:width-SPINE-2*SIDE,bottom:base-152};
  const words=(value,size)=>{ctx.font=`600 ${size}px ${SANS}`;return ctx.measureText(value).width;};
  // A short sentence stands large under a round arch. A long one gets a flatter arch and less sea.
  const scenes=[{rise:box.width/2,sea:236,cloud:1,mark:84,markAt:112,from:176},{rise:210,sea:176,cloud:.62,mark:60,markAt:78,from:124}];
  const set=fitQuote(text,scenes.map((scene,index)=>({top:box.top,rise:scene.rise,width:box.width,pad:index?52:58,from:box.top+scene.from,to:box.bottom-scene.sea-122*scene.cloud,sizes:index?[50,28]:[84,46],leading:index?1.36:1.28,verse:34})),words);
  const scene=scenes[set.plan],view={...box,rise:scene.rise},sea=box.bottom-scene.sea;

  // Hatched corners beside the arch
  const reach=story?250:210;
  ctx.save();ctx.beginPath();ctx.rect(SPINE,0,width-SPINE,view.top+view.rise);windowHole(ctx,view);ctx.clip('evenodd');
  ctx.globalAlpha=.42;ctx.beginPath();
  for(let at=30;at<=reach;at+=22){const y=view.top-30;ctx.moveTo(box.x-22,y+at);ctx.lineTo(box.x-22+at,y);ctx.moveTo(box.x+box.width+22,y+at);ctx.lineTo(box.x+box.width+22-at,y);}
  stroke(ctx,2.4);ctx.restore();

  // The window on the sea
  ctx.save();windowPath(ctx,view);ctx.clip();
  ctx.fillStyle=skyOf(background);ctx.fillRect(box.x,box.top,box.width,box.bottom-box.top);
  const size=scene.cloud,right=box.x+box.width;
  const sunX=right-228*size-40,sunY=sea-74*size,sunR=48*size+6;
  ctx.beginPath();ctx.arc(sunX,sunY,sunR,0,Math.PI*2);ctx.fillStyle=CLOUD;ctx.fill();stroke(ctx,3);
  ctx.beginPath();ctx.arc(sunX,sunY,sunR*.66,-2.5,-1.3);stroke(ctx,2.2);
  cloud(ctx,box.x+118,sea,2*size);cloud(ctx,right-96,sea,1.75*size);cloud(ctx,box.x+292*(size<1?.86:1),sea,1.05*size);
  birds(ctx,[[middle-30,sea-62*size,15],[middle+22,sea-38*size,11]]);
  ctx.fillStyle=SLATE;ctx.fillRect(box.x,sea,box.width,box.bottom-sea);
  ctx.beginPath();ctx.moveTo(box.x,sea);ctx.lineTo(right,sea);stroke(ctx,3);
  ctx.beginPath();[[60,34,46],[box.width-150,26,58],[118,78,30],[box.width-104,92,40],[34,120,40]].forEach(([dx,dy,wide])=>{if(dy<scene.sea-60){ctx.moveTo(box.x+dx,sea+dy);ctx.lineTo(box.x+dx+wide,sea+dy);}});
  ctx.save();ctx.globalAlpha=.6;ctx.lineWidth=2.4;ctx.strokeStyle=CLOUD;ctx.lineCap='round';ctx.stroke();ctx.restore();
  openBook(ctx,middle,sea+(size<1?74:112),size<1?1.05:1.45,background);
  ctx.restore();
  // Its frame, a double line
  windowPath(ctx,view,7);ctx.lineWidth=17;ctx.strokeStyle=LINE;ctx.lineJoin='miter';ctx.stroke();
  windowPath(ctx,view,7);ctx.lineWidth=11;ctx.strokeStyle=PAPER;ctx.stroke();

  // The sentence
  marks(ctx,middle,box.top+scene.markAt,scene.mark);
  ctx.font=`600 ${set.size}px ${SANS}`;ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle=TEXT;
  set.lines.forEach((line,index)=>ctx.fillText(line,middle,set.start+index*set.step+set.step/2+set.size*.35));

  // Plants grow over the corners of the window.
  const ground=box.bottom+16;
  branch(ctx,box.x-14,ground,250,5,-4,BLUE,50,15);leaf(ctx,box.x+10,ground,92,25,26,TEAL);leaf(ctx,box.x-26,ground,70,20,-32,TEAL2);
  bud(ctx,right+4,ground-8,right+34,ground-236,34,18);bud(ctx,right-8,ground-8,right-24,ground-128,-22,13);leaf(ctx,right-2,ground,96,26,-30,TEAL2);leaf(ctx,right+18,ground,78,22,22,TEAL);
  mushroom(ctx,box.x+66,ground,.9);mushroom(ctx,box.x+98,ground,.6);

  // The sign on the sill: what it is from. Without a title there is only the author, without both no sign.
  const rows=signRows(ctx,title,author,page,660);
  if(rows.length){
    const wide=Math.max(300,...rows.map(row=>row.width+96)),tall=rows.reduce((sum,row)=>sum+row.tall,44),x=middle-wide/2,y=box.bottom+(rows.length>2?94:78)-tall;
    rounded(ctx,x,y,wide,tall,20);ctx.fillStyle=PAPER;ctx.fill();stroke(ctx,3);
    rounded(ctx,x+8,y+8,wide-16,tall-16,13);stroke(ctx,2.6);
    let at=y+22;ctx.textAlign='center';rows.forEach(row=>{ctx.font=row.font;ctx.fillStyle=row.colour;ctx.fillText(row.text,middle,at+row.tall/2+row.size*.35);at+=row.tall;});
  }

  // Foot: three small lying books and the name.
  ctx.font=`${HEAVY} 23px ${HEAVY_FACE}`;const name='THE STACKS',long=ctx.measureText(name).width+44,left=middle-long/2;
  [[SLATE,30,0],[CORAL,24,3],[MUSTARD,27,1]].forEach(([colour,wide,shift],index)=>{rounded(ctx,left+shift,base-9*(index+1),wide,9,2);ctx.fillStyle=colour;ctx.fill();stroke(ctx,1.8);});
  ctx.textAlign='left';ctx.fillStyle=color;ctx.fillText(name,left+44,base-4);
  speckle(ctx,canvas,width,height);
  return {cut:set.cut};
}
// The opening of the window as a hole in the shape around it.
function windowHole(ctx,{x,top,width,rise}){ctx.moveTo(x-16,top+rise);ctx.ellipse(x+width/2,top+rise,width/2+16,rise+16,0,Math.PI,2*Math.PI);ctx.closePath();}
