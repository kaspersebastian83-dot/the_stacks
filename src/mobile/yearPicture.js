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
const WOOD={face:'#c59b66',light:'#ebd0a3',dark:'#86603a',side:'#b0875a',wall:'#6f5034'};
const SKY='#a9d2f7',SERIF='Fraunces, Georgia, serif',SANS='"DM Sans", system-ui, sans-serif';

export async function loadPictureFonts(){
  if(!document.fonts?.load)return;
  try{await Promise.all(['500 120px Fraunces','600 20px Fraunces','600 40px "DM Sans"','500 30px "DM Sans"'].map(font=>document.fonts.load(font)));}catch(error){/* the fallback faces are drawn instead */}
}

function roundedTop(ctx,x,y,width,height,radius){
  ctx.beginPath();ctx.moveTo(x,y+height);ctx.lineTo(x,y+radius);ctx.quadraticCurveTo(x,y,x+radius,y);ctx.lineTo(x+width-radius,y);ctx.quadraticCurveTo(x+width,y,x+width,y+radius);ctx.lineTo(x+width,y+height);ctx.closePath();
}
function rounded(ctx,x,y,width,height,radius){ctx.beginPath();ctx.moveTo(x+radius,y);ctx.arcTo(x+width,y,x+width,y+height,radius);ctx.arcTo(x+width,y+height,x,y+height,radius);ctx.arcTo(x,y+height,x,y,radius);ctx.arcTo(x,y,x+width,y,radius);ctx.closePath();}
function stops(gradient,list){list.forEach(([at,colour])=>gradient.addColorStop(at,colour));return gradient;}
function across(ctx,x,width,list){return stops(ctx.createLinearGradient(x,0,x+width,0),list);}
function down(ctx,y,height,list){return stops(ctx.createLinearGradient(0,y,0,y+height),list);}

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
function drawSpine(ctx,entry,scale,colours){
  const {size,binding}=entry,width=size.width*scale,height=size.height*scale,{background,color,foil,labelInk}=colours(entry.book);
  const unit=value=>value*scale;
  ctx.save();
  ctx.shadowColor='rgba(0,0,0,.42)';ctx.shadowBlur=unit(5);ctx.shadowOffsetX=unit(3);
  roundedTop(ctx,0,-height,width,height,unit(3));ctx.fillStyle=background;ctx.fill();
  ctx.restore();
  ctx.save();roundedTop(ctx,0,-height,width,height,unit(3));ctx.clip();
  ctx.fillStyle=across(ctx,0,width,[[0,'rgba(0,0,0,.34)'],[.11,'rgba(0,0,0,.06)'],[.25,'rgba(255,255,255,.16)'],[.44,'rgba(255,255,255,.04)'],[.6,'rgba(0,0,0,0)'],[.86,'rgba(0,0,0,.1)'],[1,'rgba(0,0,0,.36)']]);ctx.fillRect(0,-height,width,height);
  ctx.fillStyle=down(ctx,-height,unit(3),[[0,'rgba(255,255,255,.24)'],[1,'rgba(255,255,255,0)']]);ctx.fillRect(0,-height,width,unit(3));
  ctx.fillStyle=down(ctx,-unit(12),unit(12),[[0,'rgba(0,0,0,0)'],[1,'rgba(0,0,0,.26)']]);ctx.fillRect(0,-unit(12),width,unit(12));
  const foilLine=(fromTop,thick,alpha=.8)=>{ctx.globalAlpha=alpha;ctx.fillStyle=foil;ctx.fillRect(0,fromTop>=0?-height+unit(fromTop):unit(fromTop)-unit(thick),width,unit(thick));ctx.globalAlpha=1;};
  let head=9,foot=9;
  if(binding==='lines'){foilLine(5,1.5);foilLine(-5,1.5);}
  if(binding==='double'){foilLine(4,1.5);foilLine(7,1);foilLine(-4,1.5);foilLine(-7,1);}
  if(binding==='band'){foilLine(10,11,.5);foilLine(-6,1.5);head=28;foot=13;}
  if(binding==='ribs'){
    head=23;foot=23;
    [-height+unit(7),-height+unit(16),-unit(11),-unit(20)].forEach(y=>{ctx.fillStyle=down(ctx,y,unit(4),[[0,'rgba(255,255,255,.34)'],[1,'rgba(0,0,0,.3)']]);ctx.fillRect(0,y,width,unit(4));});
  }
  const fontSize=unit(12.5);
  if(fontSize>=6.5){
    const label=binding==='label',room=height-unit(head+foot)-(label?unit(14):0);
    ctx.translate(width/2,-unit(foot)-(height-unit(head+foot))/2);ctx.rotate(-Math.PI/2);
    let fitted=fontSize,lines;
    for(;;){ctx.font=`600 ${fitted}px ${SERIF}`;lines=size.width>=42?titleLines(ctx,entry.title,room):[entry.title];if(Math.max(...lines.map(line=>ctx.measureText(line).width))<=room||fitted<=fontSize*.6)break;fitted*=.94;}
    const longest=Math.max(...lines.map(line=>ctx.measureText(line).width)),lineHeight=fitted*1.15,block=lineHeight*lines.length;
    if(label){
      ctx.shadowColor='rgba(0,0,0,.3)';ctx.shadowBlur=unit(2);ctx.fillStyle=foil;
      ctx.fillRect(-longest/2-unit(7),-block/2-unit(2.5),longest+unit(14),block+unit(5));ctx.shadowColor='transparent';
    }
    ctx.fillStyle=label?labelInk:color;ctx.textAlign='left';ctx.textBaseline='middle';
    lines.forEach((line,index)=>ctx.fillText(line,-longest/2,(index-(lines.length-1)/2)*lineHeight));
  }
  ctx.restore();
}

// Light streaks of grain, the same on every device. They run along the board: across by default, down for the side panels.
function grain(ctx,x,y,width,height,upright=false){
  let seed=7+Math.round(x+y);const next=()=>(seed=(seed*16807)%2147483647)/2147483647;
  ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();ctx.lineWidth=1.5;
  const long=upright?height:width,short=upright?width:height;
  for(let line=0;line<Math.round(short/5);line++){
    const at=next()*short,from=next()*long,length=80+next()*340,drift=(next()-.5)*3;
    ctx.strokeStyle=`rgba(0,0,0,${(.04+next()*.07).toFixed(3)})`;ctx.beginPath();
    if(upright){ctx.moveTo(x+at,y+from);ctx.lineTo(x+at+drift,y+from+length);}else{ctx.moveTo(x+from,y+at);ctx.lineTo(x+from+length,y+at+drift);}
    ctx.stroke();
  }
  ctx.restore();
}
// A fine speckle over the wall, so that the flat colour does not band when an app compresses the picture.
function speckle(ctx,canvas,width,height){
  const tile=canvas.ownerDocument?.createElement?.('canvas');if(!tile)return;
  tile.width=tile.height=160;const tileCtx=tile.getContext('2d'),image=tileCtx.createImageData(160,160);
  let seed=11;const next=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let at=0;at<image.data.length;at+=4){const light=next()>.5?255:0;image.data[at]=image.data[at+1]=image.data[at+2]=light;image.data[at+3]=Math.round(next()*13);}
  tileCtx.putImageData(image,0,0);
  ctx.fillStyle=ctx.createPattern(tile,'repeat');ctx.fillRect(0,0,width,height);
}
function board(ctx,x,y,width,height){
  ctx.fillStyle=down(ctx,y,height,[[0,WOOD.light],[.2,WOOD.face],[.75,WOOD.face],[1,WOOD.dark]]);ctx.fillRect(x,y,width,height);
  grain(ctx,x,y,width,height);
  ctx.fillStyle='rgba(255,255,255,.3)';ctx.fillRect(x,y,width,1.5);
}

// One little stack of lying books for each month, on a long board.
function drawMonths(ctx,months,colours,x,y,width,room){
  const column=width/12,most=Math.max(1,...months.map(month=>month.books.length)),step=Math.min(room>80?17:15,room/most),thick=Math.max(1,step-(step>5?2:step>2.5?1:0));
  months.forEach((month,index)=>{
    const middle=x+column*(index+.5);
    month.books.forEach((book,level)=>{
      const mark=String(book.title||'').length+level*3,wide=(room>80?48:42)+(mark%5)*4.5,shift=((mark*7)%9)-4,top=y+room-level*step-thick;
      ctx.save();if(thick>=5){ctx.shadowColor='rgba(0,0,0,.35)';ctx.shadowBlur=3;ctx.shadowOffsetY=1;}
      rounded(ctx,middle-wide/2+shift,top,wide,thick,Math.min(2.5,thick/3));ctx.fillStyle=colours(book).background;ctx.fill();ctx.restore();
      if(thick>=5){ctx.fillStyle=down(ctx,top,thick,[[0,'rgba(255,255,255,.22)'],[.45,'rgba(255,255,255,0)'],[1,'rgba(0,0,0,.28)']]);ctx.fillRect(middle-wide/2+shift,top,wide,thick);ctx.fillStyle='rgba(255,255,255,.3)';ctx.fillRect(middle-wide/2+shift+1,top,wide-2,1);}
    });
    ctx.font=`600 24px ${SANS}`;ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle=SKY;ctx.globalAlpha=month.books.length?.95:.45;
    ctx.fillText(month.label,middle,y+room+8+34);ctx.globalAlpha=1;
  });
  ctx.save();ctx.shadowColor='rgba(0,0,0,.4)';ctx.shadowBlur=10;ctx.shadowOffsetY=5;ctx.fillStyle=WOOD.face;ctx.fillRect(x,y+room,width,8);ctx.restore();
  board(ctx,x,y+room,width,8);
}
const MONTHS_FOOT=8+38;

// A brass bookend keeps the last row upright where the shelf has room left.
function drawBookend(ctx,x,floor,scale){
  const plate=4*scale,tall=58*scale,foot=24*scale,thin=3*scale;
  ctx.save();ctx.shadowColor='rgba(0,0,0,.4)';ctx.shadowBlur=4*scale;ctx.shadowOffsetX=2*scale;
  ctx.fillStyle=across(ctx,x,plate,[[0,'#f3dc9a'],[.5,'#c79a45'],[1,'#8a6426']]);roundedTop(ctx,x,floor-tall,plate,tall,plate/2);ctx.fill();ctx.restore();
  ctx.fillStyle=down(ctx,floor-thin,thin,[[0,'#f3dc9a'],[1,'#9a7230']]);ctx.fillRect(x+plate-1,floor-thin,foot,thin);
}

// colours(book) gives {background,color,foil,labelInk} as plain colours; title(book) the title as the shelves show it.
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
    VALUE=`500 ${50*fine}px ${SERIF}`;LABEL=`500 ${30*fine}px ${SANS}`;RULE=58*fine;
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

  // Wall: a pool of light behind the bookcase, darker towards the corners.
  ctx.fillStyle=down(ctx,0,height,[[0,'#1d4877'],[.55,'#143456'],[1,'#0a1c30']]);ctx.fillRect(0,0,width,height);
  const lightY=caseY+caseHeight*.3;
  ctx.fillStyle=stops(ctx.createRadialGradient(width/2,lightY,40,width/2,lightY,860),[[0,'rgba(150,196,242,.26)'],[1,'rgba(150,196,242,0)']]);ctx.fillRect(0,0,width,height);
  ctx.fillStyle=stops(ctx.createRadialGradient(width/2,height/2,Math.min(width,height)*.42,width/2,height/2,Math.hypot(width,height)*.6),[[0,'rgba(3,10,20,0)'],[1,'rgba(3,10,20,.5)']]);ctx.fillRect(0,0,width,height);
  speckle(ctx,canvas,width,height);

  // Headline
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
  ctx.fillStyle=SKY;ctx.font=`600 ${40*type}px ${SANS}`;ctx.fillText(`Mein Lesejahr ${year}`,EDGE,top+38*type);
  ctx.save();ctx.shadowColor='rgba(4,14,28,.45)';ctx.shadowBlur=24;ctx.shadowOffsetY=8;
  ctx.fillStyle='#ffffff';ctx.font=`500 ${156*type}px ${SERIF}`;ctx.fillText(booksLabel(count),EDGE-6*type,top+184*type);ctx.restore();
  let at=EDGE;
  shown.forEach((fact,index)=>{
    if(index){ctx.fillStyle='rgba(169,210,247,.4)';ctx.fillRect(at+RULE/2-1,top+258*type-38*fine,2,40*fine);at+=RULE;}
    ctx.fillStyle='#ffffff';ctx.font=VALUE;ctx.fillText(fact.value,at,top+258*type);at+=ctx.measureText(fact.value).width+12*fine;
    ctx.fillStyle='#c4e0fa';ctx.font=LABEL;ctx.fillText(fact.label,at,top+258*type);at+=ctx.measureText(fact.label).width;
  });

  // Case: shadow on the wall, back wall of planks, side panels, crown and plinth.
  ctx.save();ctx.shadowColor='rgba(0,0,0,.6)';ctx.shadowBlur=54;ctx.shadowOffsetY=28;ctx.fillStyle=WOOD.side;ctx.fillRect(caseX,caseY+CROWN,caseWidth,caseHeight-CROWN);ctx.restore();
  ctx.fillStyle=WOOD.wall;ctx.fillRect(innerX,innerY,innerWidth,innerHeight);
  for(let plank=0,x=innerX;x<innerX+innerWidth;plank++,x+=92){
    const wide=Math.min(92,innerX+innerWidth-x);
    ctx.fillStyle=plank%2?'rgba(255,255,255,.035)':'rgba(0,0,0,.05)';ctx.fillRect(x,innerY,wide,innerHeight);
    if(plank){ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(x,innerY,1.5,innerHeight);}
  }
  grain(ctx,innerX,innerY,innerWidth,innerHeight,true);
  rows.forEach((row,index)=>{
    const y=innerY+index*rowHeight,thick=BOARD*scale,floor=y+rowHeight-thick;
    ctx.fillStyle=down(ctx,y,rowHeight-thick,[[0,'rgba(0,0,0,.5)'],[.14,'rgba(0,0,0,.06)'],[.82,'rgba(0,0,0,0)'],[1,'rgba(0,0,0,.24)']]);ctx.fillRect(innerX,y,innerWidth,rowHeight-thick);
    board(ctx,innerX,floor,innerWidth,thick);
  });
  ctx.fillStyle=across(ctx,innerX,18,[[0,'rgba(0,0,0,.5)'],[1,'rgba(0,0,0,0)']]);ctx.fillRect(innerX,innerY,18,innerHeight);
  ctx.fillStyle=across(ctx,innerX+innerWidth-18,18,[[0,'rgba(0,0,0,0)'],[1,'rgba(0,0,0,.5)']]);ctx.fillRect(innerX+innerWidth-18,innerY,18,innerHeight);
  const sideY=caseY+CROWN,sideHeight=TOP+innerHeight;
  ctx.fillStyle=across(ctx,caseX,SIDE,[[0,WOOD.light],[.3,WOOD.face],[1,WOOD.side]]);ctx.fillRect(caseX,sideY,SIDE,sideHeight);
  ctx.fillStyle=across(ctx,innerX+innerWidth,SIDE,[[0,WOOD.face],[.7,WOOD.side],[1,WOOD.dark]]);ctx.fillRect(innerX+innerWidth,sideY,SIDE,sideHeight);
  grain(ctx,caseX,sideY,SIDE,sideHeight,true);grain(ctx,innerX+innerWidth,sideY,SIDE,sideHeight,true);
  ctx.fillStyle=down(ctx,sideY,TOP,[[0,WOOD.face],[1,WOOD.side]]);ctx.fillRect(innerX,sideY,innerWidth,TOP);grain(ctx,innerX,sideY,innerWidth,TOP);
  ctx.fillStyle=down(ctx,sideY,10,[[0,'rgba(0,0,0,.34)'],[1,'rgba(0,0,0,0)']]);ctx.fillRect(caseX,sideY,caseWidth,10);
  board(ctx,caseX-OVER,caseY,caseWidth+2*OVER,CROWN);
  board(ctx,caseX-OVER,innerY+innerHeight,caseWidth+2*OVER,PLINTH);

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

  if(withMonths)drawMonths(ctx,months,colours,EDGE,caseY+caseHeight+gap,width-2*EDGE,stack);

  // Foot: three small spines and the name.
  const base=height-foot;
  [['#ebd0a3',22],['#ffffff',28],[SKY,18]].forEach(([colour,tall],index)=>{ctx.fillStyle=colour;rounded(ctx,EDGE+index*9,base-tall,6,tall,1.5);ctx.fill();});
  ctx.textBaseline='alphabetic';ctx.font=`600 28px ${SANS}`;ctx.fillStyle=SKY;
  ctx.textAlign='left';ctx.fillText('The Stacks',EDGE+38,base-2);
  if(layout.left>0){ctx.textAlign='right';ctx.fillText(`und ${booksLabel(layout.left)} mehr`,width-EDGE,base-2);}
  return layout;
}
