// Draws a reading year as a picture to share: the headline numbers and the year's bookcase.
// It repeats the look of the shelves in reading.css on a canvas, because a page cannot be turned into an image reliably on iPhone.
import {SHELF_ROW,SPINE_LEAN_DEGREES,booksLabel,formatReadingNumber,yearPictureLayout} from "../core/reading.mjs";

// Feed posts are 4:5. A story is 9:16 and the apps lay their own controls over its head and foot, so nothing is drawn into those bands.
export const YEAR_PICTURE_FORMATS={
  post:{width:1080,height:1350,head:68,foot:64,type:1,gap:44,stack:70},
  story:{width:1080,height:1920,head:270,foot:330,type:1.1,gap:56,stack:92},
};
export const YEAR_PICTURE=YEAR_PICTURE_FORMATS.post;
const EDGE=64,SIDE=20,TOP=22,PAD=10,BOARD=12,CROWN=14,PLINTH=26,OVER=10;
// The storybook palette of reading.css, as plain colours: paper, ink, slate and a few pastels.
export const PAPER='#f1ece2',PLATE='#e9e2d5',LINE='#3a3f5c',SLATE='#60668a',MUTED='#565c82',TEXT='#33385a',CLOUD='#fcf6ee',CORAL='#e7a08e',MUSTARD='#ebc65a',TEAL='#74a3a1',TEAL2='#a3c8c0';
export const HEAVY='900 expanded',HEAVY_FACE='Archivo, "Arial Black", Impact, sans-serif',SANS='Montserrat, "DM Sans", system-ui, sans-serif';

// `text` are the words to be drawn, so that letters outside the basic set are loaded too.
export async function loadPictureFonts(text){
  if(!document.fonts?.load)return;
  try{await Promise.all(['900 expanded 120px Archivo','600 20px Montserrat','700 40px Montserrat','500 30px Montserrat'].map(font=>document.fonts.load(font,text||undefined)));}catch(error){/* the fallback faces are drawn instead */}
}

function roundedTop(ctx,x,y,width,height,radius){
  ctx.beginPath();ctx.moveTo(x,y+height);ctx.lineTo(x,y+radius);ctx.quadraticCurveTo(x,y,x+radius,y);ctx.lineTo(x+width-radius,y);ctx.quadraticCurveTo(x+width,y,x+width,y+radius);ctx.lineTo(x+width,y+height);ctx.closePath();
}
export function rounded(ctx,x,y,width,height,radius){ctx.beginPath();ctx.moveTo(x+radius,y);ctx.arcTo(x+width,y,x+width,y+height,radius);ctx.arcTo(x+width,y+height,x,y+height,radius);ctx.arcTo(x,y+height,x,y,radius);ctx.arcTo(x,y,x+width,y,radius);ctx.closePath();}
// A title reads from the foot of the spine to its head. Long titles take two lines, the first one on the left.
function titleLines(ctx,title,room){
  if(ctx.measureText(title).width<=room)return [title];
  const words=title.split(/\s+/);let best=null;
  for(let cut=1;cut<words.length;cut++){
    const lines=[words.slice(0,cut).join(' '),words.slice(cut).join(' ')],widest=Math.max(...lines.map(line=>ctx.measureText(line).width));
    if(!best||widest<best.widest)best={lines,widest};
  }
  return best?best.lines:[title];
}
export const stroke=(ctx,width)=>{ctx.lineWidth=width;ctx.strokeStyle=LINE;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();};
function star(ctx,x,y,size,line){
  ctx.beginPath();
  for(let point=0;point<10;point++){const r=point%2?size*.45:size,angle=-Math.PI/2+point*Math.PI/5;ctx[point?'lineTo':'moveTo'](x+r*Math.cos(angle),y+r*Math.sin(angle));}
  ctx.closePath();ctx.fillStyle=MUSTARD;ctx.fill();stroke(ctx,line);
}
// A spine is a flat colour with an ink outline; the binding is drawn as ink lines, a book with five stars carries a star at its head.
function drawSpine(ctx,entry,scale,colours){
  const {size,binding}=entry,width=size.width*scale,height=size.height*scale,{background,color}=colours(entry.book),five=Number(entry.book?.rating)===5;
  const unit=value=>value*scale,line=Math.max(1.2,unit(1.3));
  ctx.save();
  roundedTop(ctx,0,-height,width,height,unit(2.5));ctx.fillStyle=background;ctx.fill();
  ctx.save();roundedTop(ctx,0,-height,width,height,unit(2.5));ctx.clip();
  ctx.fillStyle='rgba(20,23,48,.13)';ctx.fillRect(width-unit(5),-height,unit(5),height);
  const rule=(fromTop,thick=1)=>{ctx.fillStyle=LINE;ctx.fillRect(0,fromTop>=0?-height+unit(fromTop):unit(fromTop)-Math.max(1,unit(thick)),width,Math.max(1,unit(thick)));};
  const band=(fromTop,tall)=>{ctx.fillStyle='rgba(20,23,48,.16)';ctx.fillRect(0,-height+unit(fromTop),width,unit(tall));rule(fromTop);rule(fromTop+tall);};
  let head=9,foot=9;
  if(binding==='lines'){rule(6);rule(-6);}
  if(binding==='double'){rule(4);rule(8);rule(-4);rule(-8);}
  if(binding==='band'){band(8,13);rule(-6);head=28;foot=13;}
  if(binding==='ribs'){head=23;foot=23;[7,11.5,16].forEach(at=>{rule(at);rule(-at);});}
  ctx.restore();
  roundedTop(ctx,0,-height,width,height,unit(2.5));stroke(ctx,line);
  if(five){if(head<20)head=20;else head=28;if(unit(5.6)>=3)star(ctx,width/2,-height+unit(10.5),unit(5.6),Math.max(.8,unit(.8)));}
  const fontSize=unit(11.5);
  if(fontSize>=6){
    const label=binding==='label',room=height-unit(head+foot)-(label?unit(14):0);
    ctx.translate(width/2,-unit(foot)-(height-unit(head+foot))/2);ctx.rotate(-Math.PI/2);
    let fitted=fontSize,lines;
    for(;;){ctx.font=`600 ${fitted}px ${SANS}`;lines=size.width>=42?titleLines(ctx,entry.title,room):[entry.title];if(Math.max(...lines.map(text=>ctx.measureText(text).width))<=room||fitted<=fontSize*.6)break;fitted*=.94;}
    const longest=Math.max(...lines.map(text=>ctx.measureText(text).width)),lineHeight=fitted*1.15,block=lineHeight*lines.length;
    if(label){
      ctx.fillStyle=CLOUD;ctx.beginPath();ctx.rect(-longest/2-unit(6),-block/2-unit(2.5),longest+unit(12),block+unit(5));ctx.fill();stroke(ctx,Math.max(1,unit(1)));
    }
    ctx.fillStyle=label?TEXT:color;ctx.textAlign='left';ctx.textBaseline='middle';
    lines.forEach((text,index)=>ctx.fillText(text,-longest/2,(index-(lines.length-1)/2)*lineHeight));
  }
  ctx.restore();
}

// A fine speckle of paper grain, the same on every device. It also keeps the flat colours from banding when an app compresses the picture.
export function speckle(ctx,canvas,width,height){
  const tile=canvas.ownerDocument?.createElement?.('canvas');if(!tile)return;
  tile.width=tile.height=160;const tileCtx=tile.getContext('2d'),image=tileCtx.createImageData(160,160);
  let seed=11;const next=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let at=0;at<image.data.length;at+=4){const dark=next()>.35;image.data[at]=dark?70:255;image.data[at+1]=dark?66:255;image.data[at+2]=dark?72:255;image.data[at+3]=Math.round(next()*next()*(dark?46:60));}
  tileCtx.putImageData(image,0,0);
  ctx.fillStyle=ctx.createPattern(tile,'repeat');ctx.fillRect(0,0,width,height);
}
// Diagonal ink hatching inside a rectangle.
export function hatch(ctx,x,y,width,height,step,alpha=1,line=1.6){
  ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();ctx.globalAlpha=alpha;ctx.beginPath();
  for(let at=step;at<width+height;at+=step){ctx.moveTo(x+at,y);ctx.lineTo(x+at-height,y+height);}
  stroke(ctx,line);ctx.restore();
}
// A plate with an ink outline: the boards, the crown and the plinth of the case.
function plate(ctx,x,y,width,height,colour=PLATE,line=3){ctx.beginPath();ctx.rect(x,y,width,height);ctx.fillStyle=colour;ctx.fill();stroke(ctx,line);}
// The small things that grow around the case.
export function leaf(ctx,x,y,length,width,turn,colour,rib=true){
  ctx.save();ctx.translate(x,y);ctx.rotate(turn*Math.PI/180);
  ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(width,-length*.25,width,-length*.7,0,-length);ctx.bezierCurveTo(-width,-length*.7,-width,-length*.25,0,0);ctx.closePath();ctx.fillStyle=colour;ctx.fill();stroke(ctx,3);
  if(rib){ctx.beginPath();ctx.moveTo(0,-length*.1);ctx.lineTo(0,-length*.8);stroke(ctx,2);}
  ctx.restore();
}
export function branch(ctx,x,y,height,pairs,turn,colour,length=64,width=18){
  ctx.save();ctx.translate(x,y);ctx.rotate(turn*Math.PI/180);
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-height);stroke(ctx,3.6);
  for(let pair=0;pair<pairs;pair++){const at=(pair+.6)/pairs,size=1-.45*at;leaf(ctx,0,-height*at,length*size,width*size,-60,colour);leaf(ctx,0,-height*at,length*size,width*size,60,colour);}
  leaf(ctx,0,-height,length*.6,width*.6,0,colour);
  ctx.restore();
}
export function bud(ctx,x0,y0,x1,y1,bend,size){
  const path=()=>{ctx.beginPath();ctx.moveTo(x0,y0);ctx.bezierCurveTo(x0+bend,y0-(y0-y1)*.4,x1-bend,y1+(y0-y1)*.35,x1,y1);};
  path();stroke(ctx,9);path();ctx.lineWidth=4.6;ctx.strokeStyle=TEAL;ctx.stroke();
  leaf(ctx,x1,y1+5,size*1.5,size*.6,-140,TEAL,false);leaf(ctx,x1,y1+5,size*1.5,size*.6,140,TEAL,false);
  ctx.beginPath();ctx.arc(x1,y1-size*.55,size,0,Math.PI*2);ctx.fillStyle=CLOUD;ctx.fill();stroke(ctx,3);
  ctx.beginPath();ctx.moveTo(x1-size*.5,y1-size*.7);ctx.quadraticCurveTo(x1,y1-size*1.2,x1+size*.5,y1-size*.7);stroke(ctx,2);
}
export function mushroom(ctx,x,y,size){
  rounded(ctx,x-5.5*size,y-22*size,11*size,22*size,3);ctx.fillStyle=CLOUD;ctx.fill();stroke(ctx,2.6);
  ctx.beginPath();ctx.moveTo(x-20*size,y-20*size);ctx.quadraticCurveTo(x,y-58*size,x+20*size,y-20*size);ctx.closePath();ctx.fillStyle=MUSTARD;ctx.fill();stroke(ctx,2.8);
  [[-6,-30,2.8],[7,-28,2.2]].forEach(([dx,dy,r])=>{ctx.beginPath();ctx.arc(x+dx*size,y+dy*size,r*size,0,Math.PI*2);ctx.fillStyle=CLOUD;ctx.fill();stroke(ctx,1.5);});
}

// One little stack of lying books for each month, standing on a double line.
function drawMonths(ctx,months,colours,x,y,width,room){
  const column=width/12,most=Math.max(1,...months.map(month=>month.books.length)),step=Math.min(room>80?17:15,room/most),thick=Math.max(1,step-(step>5?1:0));
  months.forEach((month,index)=>{
    const middle=x+column*(index+.5);
    month.books.forEach((book,level)=>{
      const mark=String(book.title||'').length+level*3,wide=(room>80?48:42)+(mark%5)*4.5,shift=((mark*7)%9)-4,top=y+room-level*step-thick,left=middle-wide/2+shift;
      rounded(ctx,left,top,wide,thick,Math.min(3,thick/3));ctx.fillStyle=colours(book).background;ctx.fill();
      if(thick>=5){
        stroke(ctx,Math.min(2.6,thick/4));
        const pages=wide*.3,flip=level%3===1,px=flip?left+2:left+wide-pages;
        if(thick>=9){ctx.beginPath();ctx.rect(px,top+thick*.2,pages-2,thick*.6);ctx.fillStyle=CLOUD;ctx.fill();stroke(ctx,1.6);}
        ctx.beginPath();const bandX=flip?left+wide*.84:left+wide*.16;ctx.moveTo(bandX,top+1);ctx.lineTo(bandX,top+thick-1);stroke(ctx,1.6);
      }
    });
    ctx.font=`700 24px ${SANS}`;ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle=MUTED;ctx.globalAlpha=month.books.length?1:.5;
    ctx.fillText(month.label,middle,y+room+8+34);ctx.globalAlpha=1;
  });
  ctx.fillStyle=LINE;ctx.fillRect(x,y+room,width,2.6);ctx.fillRect(x,y+room+6,width,1.6);
}
const MONTHS_FOOT=8+38;

// A mustard bookend keeps the last row upright where the shelf has room left.
function drawBookend(ctx,x,floor,scale){
  const plateWidth=5*scale,tall=58*scale,foot=24*scale,thin=4*scale,line=Math.max(1.2,1.3*scale);
  ctx.beginPath();ctx.moveTo(x,floor);ctx.lineTo(x,floor-tall+plateWidth/2);ctx.quadraticCurveTo(x,floor-tall,x+plateWidth/2,floor-tall);ctx.quadraticCurveTo(x+plateWidth,floor-tall,x+plateWidth,floor-tall+plateWidth/2);
  ctx.lineTo(x+plateWidth,floor-thin);ctx.lineTo(x+plateWidth+foot,floor-thin);ctx.lineTo(x+plateWidth+foot,floor);ctx.closePath();ctx.fillStyle=MUSTARD;ctx.fill();stroke(ctx,line);
}

// Heavy lettering in slate with an ink edge and a short hard shadow, as on the headings of the phone view.
function heavy(ctx,text,x,y,size,fill=SLATE){
  ctx.save();ctx.font=`${HEAVY} ${size}px ${HEAVY_FACE}`;ctx.textBaseline='alphabetic';ctx.lineJoin='round';ctx.strokeStyle=LINE;ctx.lineWidth=size*.07;
  const depth=size*.05;
  for(let step=3;step>=0;step--){const shift=depth*step/3;ctx.fillStyle=LINE;ctx.strokeText(text,x+shift,y+shift);ctx.fillText(text,x+shift,y+shift);}
  ctx.fillStyle=fill;ctx.fillText(text,x,y);ctx.restore();
}

// colours(book) gives {background,color} as plain colours; title(book) the title as the shelves show it.
// facts are short {value,label} pairs under the headline, months the twelve {label,books} of the year.
export function drawYearPicture(canvas,{year,books,count,facts=[],months=[],colours,title,format='post'}){
  const {width,height,head,foot,type,gap,stack}=YEAR_PICTURE_FORMATS[format]||YEAR_PICTURE;
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');

  // Only the facts that fit on one line are shown.
  const measure=(font,text)=>{ctx.font=font;return ctx.measureText(text).width;};
  // The line of facts is set a little smaller before a fact is dropped.
  let shown=facts.slice(0,3),fine=type,VALUE,LABEL,RULE;
  const lineWidth=list=>list.reduce((sum,fact,index)=>sum+(index?RULE:0)+measure(VALUE,fact.value)+12*fine+measure(LABEL,fact.label),0);
  for(;;){
    VALUE=`700 ${42*fine}px ${SANS}`;LABEL=`500 ${30*fine}px ${SANS}`;RULE=56*fine;
    if(!shown.length||lineWidth(shown)<=width-2*EDGE)break;
    if(fine>type*.86)fine-=type*.05;else{shown=shown.slice(0,-1);fine=type;}
  }

  const withMonths=months.some(month=>month.books.length>0);
  const headHeight=(shown.length?270:194)*type,footHeight=58,monthsHeight=withMonths?gap+stack+MONTHS_FOOT:0;
  const free=height-head-foot-footHeight;
  const room={width:width-2*EDGE-2*SIDE-2*PAD,height:free-headHeight-gap-CROWN-TOP-PLINTH-monthsHeight};
  const layout=yearPictureLayout(books,room),{scale,rows}=layout;
  const rowHeight=SHELF_ROW*scale;
  const filled=Math.max(0,...rows.map(row=>{const last=row[row.length-1];return (last.x+last.size.width+1)*scale;}));
  const innerWidth=rows.length>1?room.width+2*PAD:Math.max(360,Math.ceil(filled)+2*PAD);
  const caseWidth=innerWidth+2*SIDE,innerHeight=rows.length*rowHeight,caseHeight=CROWN+TOP+innerHeight+PLINTH;
  const top=head+Math.max(0,(free-headHeight-gap-caseHeight-monthsHeight)/2);
  const caseX=EDGE,caseY=top+headHeight+gap,innerX=caseX+SIDE,innerY=caseY+CROWN+TOP;

  // Paper
  ctx.fillStyle=PAPER;ctx.fillRect(0,0,width,height);
  speckle(ctx,canvas,width,height);

  // Headline: the year in small letters, the number of books in heavy ones, a sun and two birds beside it.
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
  ctx.fillStyle=MUTED;ctx.font=`700 ${38*type}px ${SANS}`;ctx.fillText(`Mein Lesejahr ${year}`,EDGE,top+38*type);
  const sunX=width-EDGE-46*type,sunY=top+34*type,sunR=34*type;
  ctx.beginPath();ctx.arc(sunX,sunY,sunR,0,Math.PI*2);ctx.fillStyle=CLOUD;ctx.fill();stroke(ctx,3);
  ctx.beginPath();ctx.arc(sunX,sunY,sunR*.62,-2.5,-1.2);stroke(ctx,2.2);
  [[-112,-8,1],[-170,22,.8]].forEach(([dx,dy,size])=>{const x=sunX+dx*type,y=sunY+dy*type,wing=15*type*size;ctx.beginPath();ctx.moveTo(x-wing,y);ctx.quadraticCurveTo(x-wing/2,y-wing*.7,x,y);ctx.quadraticCurveTo(x+wing/2,y-wing*.7,x+wing,y);stroke(ctx,2.6);});
  const big=booksLabel(count).toUpperCase();let bigSize=136*type;
  while(bigSize>60&&measure(`${HEAVY} ${bigSize}px ${HEAVY_FACE}`,big)>width-2*EDGE-bigSize*.08)bigSize-=4;
  heavy(ctx,big,EDGE,top+178*type,bigSize);
  let at=EDGE;
  shown.forEach((fact,index)=>{
    if(index){ctx.beginPath();ctx.arc(at+RULE/2,top+258*type-14*fine,5*fine,0,Math.PI*2);ctx.fillStyle=CORAL;ctx.fill();stroke(ctx,2);at+=RULE;}
    ctx.fillStyle=TEXT;ctx.font=VALUE;ctx.fillText(fact.value,at,top+258*type);at+=ctx.measureText(fact.value).width+12*fine;
    ctx.fillStyle=MUTED;ctx.font=LABEL;ctx.fillText(fact.label,at,top+258*type);at+=ctx.measureText(fact.label).width;
  });

  // Case: a slate back with hatching under each board, paper-coloured sides, crown and plinth, all outlined in ink.
  const sideY=caseY+CROWN,sideHeight=TOP+innerHeight;
  ctx.fillStyle=SLATE;ctx.fillRect(innerX,innerY,innerWidth,innerHeight);
  rows.forEach((row,index)=>{
    const y=innerY+index*rowHeight,thick=BOARD*scale;
    hatch(ctx,innerX,y,innerWidth,Math.min(16,rowHeight*.12),9,.55);
    plate(ctx,innerX,y+rowHeight-thick,innerWidth,thick,CLOUD,Math.max(1.6,2.4*Math.min(1,scale)));
  });
  plate(ctx,caseX,sideY,SIDE,sideHeight);plate(ctx,innerX+innerWidth,sideY,SIDE,sideHeight);
  plate(ctx,innerX,sideY,innerWidth,TOP);hatch(ctx,innerX+3,sideY+3,innerWidth-6,TOP-6,11,.5,1.4);
  plate(ctx,caseX-OVER,caseY,caseWidth+2*OVER,CROWN,CLOUD);
  plate(ctx,caseX-OVER,innerY+innerHeight,caseWidth+2*OVER,PLINTH);
  ctx.beginPath();ctx.moveTo(caseX-OVER+8,innerY+innerHeight+PLINTH/2);ctx.lineTo(caseX+caseWidth+OVER-8,innerY+innerHeight+PLINTH/2);stroke(ctx,1.6);

  // Books
  rows.forEach((row,index)=>{
    const floor=innerY+(index+1)*rowHeight-BOARD*scale;
    row.forEach(entry=>{
      ctx.save();ctx.translate(innerX+PAD+entry.x*scale,floor);
      if(entry.lean)ctx.rotate(-SPINE_LEAN_DEGREES*Math.PI/180);
      drawSpine(ctx,{...entry,title:title(entry.book)},scale,colours);
      ctx.restore();
    });
    const last=row[row.length-1],end=PAD+(last.x+last.size.width+2)*scale;
    if(index===rows.length-1&&innerWidth-end>=40*scale)drawBookend(ctx,innerX+end,floor,scale);
  });

  // Plants grow at the foot of the case, over its corners.
  const ground=innerY+innerHeight+PLINTH,grow=Math.min(1,caseHeight/520);
  branch(ctx,caseX-10,ground,190*grow,4,-5,TEAL2,40,13);
  leaf(ctx,caseX+4,ground,70*grow,20,24,TEAL);
  bud(ctx,caseX+caseWidth+6,ground,caseX+caseWidth+26,ground-150*grow,26,13);
  leaf(ctx,caseX+caseWidth-4,ground,62*grow,19,-28,TEAL2);
  mushroom(ctx,caseX+caseWidth+40,ground,.62);

  if(withMonths)drawMonths(ctx,months,colours,EDGE,caseY+caseHeight+gap,width-2*EDGE,stack);

  // Foot: three small lying books and the name.
  const base=height-foot;
  [[SLATE,30,0],[CORAL,24,3],[MUSTARD,27,1]].forEach(([colour,wide,shift],index)=>{rounded(ctx,EDGE+shift,base-9*(index+1),wide,9,2);ctx.fillStyle=colour;ctx.fill();stroke(ctx,1.8);});
  ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font=`${HEAVY} 25px ${HEAVY_FACE}`;ctx.fillStyle=SLATE;ctx.fillText('THE STACKS',EDGE+46,base-3);
  if(layout.left>0){ctx.textAlign='right';ctx.textBaseline='alphabetic';ctx.font=`600 28px ${SANS}`;ctx.fillStyle=MUTED;ctx.fillText(`und ${booksLabel(layout.left)} mehr`,width-EDGE,base-2);}
  return layout;
}
