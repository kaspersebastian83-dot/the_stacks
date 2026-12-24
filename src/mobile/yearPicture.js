// Draws a reading year as a picture to share: the headline numbers and the year's bookcase.
// It repeats the look of the shelves in reading.css on a canvas, because a page cannot be turned into an image reliably on iPhone.
import {SHELF_ROW,SPINE_LEAN_DEGREES,booksLabel,formatReadingNumber,yearPictureLayout} from "../core/reading.mjs";

export const YEAR_PICTURE={width:1080,height:1350};
const EDGE=64,SIDE=18,TOP=24,PAD=10,BOARD=12;
const WOOD={face:'#c59b66',light:'#ebd0a3',dark:'#86603a',side:'#b0875a',wall:'#6f5034'};
const SERIF='Fraunces, Georgia, serif',SANS='"DM Sans", system-ui, sans-serif';

export async function loadPictureFonts(){
  if(!document.fonts?.load)return;
  try{await Promise.all(['500 120px Fraunces','600 20px Fraunces','400 50px Fraunces','600 40px "DM Sans"'].map(font=>document.fonts.load(font)));}catch(error){/* the fallback faces are drawn instead */}
}

function roundedTop(ctx,x,y,width,height,radius){
  ctx.beginPath();ctx.moveTo(x,y+height);ctx.lineTo(x,y+radius);ctx.quadraticCurveTo(x,y,x+radius,y);ctx.lineTo(x+width-radius,y);ctx.quadraticCurveTo(x+width,y,x+width,y+radius);ctx.lineTo(x+width,y+height);ctx.closePath();
}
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

// Light streaks of grain, the same on every device.
function grain(ctx,x,y,width,height){
  let seed=7;const next=()=>(seed=(seed*16807)%2147483647)/2147483647;
  ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();ctx.lineWidth=1.5;
  for(let line=0;line<Math.round(height/5);line++){
    const at=y+next()*height,from=x+next()*width,length=80+next()*340;
    ctx.strokeStyle=`rgba(0,0,0,${(.04+next()*.07).toFixed(3)})`;ctx.beginPath();ctx.moveTo(from,at);ctx.lineTo(from+length,at+(next()-.5)*3);ctx.stroke();
  }
  ctx.restore();
}

// colours(book) gives {background,color,foil,labelInk} as plain colours; title(book) the title as the shelves show it.
export function drawYearPicture(canvas,{year,books,count,pages,colours,title}){
  const {width,height}=YEAR_PICTURE;
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=down(ctx,0,height,[[0,'#1b4470'],[1,'#0c2238']]);ctx.fillRect(0,0,width,height);

  const headHeight=pages>0?316:240,footHeight=96,gap=54;
  const room={width:width-2*EDGE-2*SIDE-2*PAD,height:height-EDGE-headHeight-gap-TOP-footHeight};
  const layout=yearPictureLayout(books,room),{scale,rows}=layout;
  const rowHeight=SHELF_ROW*scale;
  const filled=Math.max(...rows.map(row=>{const last=row[row.length-1];return (last.x+last.size.width+1)*scale;}));
  const innerWidth=rows.length>1?room.width+2*PAD:Math.max(360,Math.ceil(filled)+2*PAD);
  const caseWidth=innerWidth+2*SIDE,caseHeight=TOP+rows.length*rowHeight;
  const top=EDGE+Math.max(0,(height-EDGE-footHeight-headHeight-gap-caseHeight)/2);

  // Headline
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
  ctx.fillStyle='#a9d2f7';ctx.font=`600 40px ${SANS}`;ctx.fillText(`Mein Lesejahr ${year}`,EDGE,top+44);
  ctx.fillStyle='#ffffff';ctx.font=`500 128px ${SERIF}`;ctx.fillText(booksLabel(count),EDGE-4,top+176);
  if(pages>0){ctx.fillStyle='#dcecff';ctx.font=`400 54px ${SERIF}`;ctx.fillText(`${formatReadingNumber(pages)} Seiten`,EDGE,top+252);}

  // Case
  const caseX=EDGE,caseY=top+headHeight+gap,innerX=caseX+SIDE,innerY=caseY+TOP;
  ctx.save();ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=36;ctx.shadowOffsetY=18;ctx.fillStyle=WOOD.side;ctx.fillRect(caseX,caseY,caseWidth,caseHeight);ctx.restore();
  ctx.fillStyle=WOOD.wall;ctx.fillRect(innerX,innerY,innerWidth,caseHeight-TOP);
  rows.forEach((row,index)=>{
    const y=innerY+index*rowHeight,board=BOARD*scale,floor=y+rowHeight-board;
    ctx.fillStyle=down(ctx,y,rowHeight-board,[[0,'rgba(0,0,0,.4)'],[.12,'rgba(0,0,0,0)'],[.86,'rgba(0,0,0,0)'],[1,'rgba(0,0,0,.2)']]);ctx.fillRect(innerX,y,innerWidth,rowHeight-board);
    ctx.fillStyle=down(ctx,floor,board,[[0,WOOD.light],[.18,WOOD.face],[.78,WOOD.face],[1,WOOD.dark]]);ctx.fillRect(innerX,floor,innerWidth,board);
  });
  grain(ctx,innerX,innerY,innerWidth,caseHeight-TOP);
  ctx.fillStyle=across(ctx,innerX,14,[[0,'rgba(0,0,0,.45)'],[1,'rgba(0,0,0,0)']]);ctx.fillRect(innerX,innerY,14,caseHeight-TOP);
  ctx.fillStyle=across(ctx,innerX+innerWidth-14,14,[[0,'rgba(0,0,0,0)'],[1,'rgba(0,0,0,.45)']]);ctx.fillRect(innerX+innerWidth-14,innerY,14,caseHeight-TOP);
  ctx.fillStyle=down(ctx,caseY,TOP,[[0,WOOD.light],[.2,WOOD.face],[1,WOOD.side]]);ctx.fillRect(caseX,caseY,caseWidth,TOP);
  grain(ctx,caseX,caseY,caseWidth,TOP);

  // Books
  rows.forEach((row,index)=>{
    const floor=innerY+(index+1)*rowHeight-BOARD*scale;
    row.forEach(entry=>{
      ctx.save();ctx.translate(innerX+PAD+entry.x*scale,floor);
      if(entry.lean)ctx.rotate(-SPINE_LEAN_DEGREES*Math.PI/180);
      drawSpine(ctx,{...entry,title:title(entry.book)},scale,colours);
      ctx.restore();
    });
  });

  // Foot
  ctx.textBaseline='alphabetic';ctx.font=`600 30px ${SANS}`;ctx.fillStyle='#a9d2f7';
  ctx.textAlign='left';ctx.fillText('The Stacks',EDGE,height-EDGE+8);
  if(layout.left>0){ctx.textAlign='right';ctx.fillText(`und ${booksLabel(layout.left)} mehr`,width-EDGE,height-EDGE+8);}
  return layout;
}
