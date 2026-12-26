// Sets a kept sentence into the window of its picture: which size, which lines. Pure functions only, so the regression tests can run them.
// The window has a round top, so a line high up is shorter than one below. `measure(text,size)` gives the width of a text.

// A dash stays with the word before it, and one empty line is enough between two verses.
function prepared(text){return String(text??'').replace(/\r\n?/g,'\n').replace(/[ \t]+/g,' ').replace(/ ([–—-])(?= )/g,'\u00a0$1').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();}

// Breaks a text into lines, line `index` being at most `widthAt(index)` wide. A word too long for its line gives null, or is broken when `hard` is set.
// After `most` lines it stops with one more, which is enough to know that the text is too long.
export function wrapQuote(text,widthAt,measure,hard=false,most=Infinity){
  const lines=[];
  for(const verse of text.split('\n')){
    let line='';
    for(let word of verse.split(' ')){
      if(lines.length>most)return lines;
      if(line&&measure(`${line} ${word}`)<=widthAt(lines.length)){line+=` ${word}`;continue;}
      if(line)lines.push(line);
      while(measure(word)>widthAt(lines.length)){
        if(!hard)return null;
        const letters=[...word];let take=1,over=letters.length;
        if(over<2||lines.length>most)break;
        while(over-take>1){const half=(take+over)>>1;if(measure(letters.slice(0,half).join(''))<=widthAt(lines.length))take=half;else over=half;}
        // Between two letters the break gets a hyphen, in an address or a number it would be read as part of it.
        const hyphen=take>1&&/\p{L}/u.test(letters[take-1])&&/\p{L}/u.test(letters[take]);if(hyphen)take--;
        lines.push(letters.slice(0,take).join('')+(hyphen?'-':''));word=letters.slice(take).join('');
      }
      line=word;
    }
    lines.push(line);
  }
  return lines;
}

// How wide a line may be whose upper edge is at `y` in a window with an elliptic top.
export function windowWidth({top,rise,width},y,pad){
  const above=Math.max(0,top+rise-y),half=width/2;
  return Math.max(0,2*half*Math.sqrt(Math.max(0,1-(above/rise)**2))-2*pad);
}

// `room` is {top,rise,width,pad,from,to}: the window and the heights between which the words may stand.
// `whole` keeps every verse on one line, `hard` breaks words that are too long.
function setIn(text,room,size,measure,{whole=false,hard=false}={}){
  const step=size*room.leading,most=Math.floor((room.to-room.from)/step),wide=value=>measure(value,size),verses=text.split('\n').length;
  // Fewer lines than the words fill side by side need not be tried.
  for(let count=Math.max(verses,Math.ceil(wide(text)/room.width));count<=most;count++){
    const start=room.from+(room.to-room.from-count*step)/2,widthAt=index=>windowWidth(room,start+index*step,room.pad);
    const lines=wrapQuote(text,widthAt,wide,hard,count);
    if(!lines||lines.length>count||whole&&lines.length>verses)continue;
    // The lines are made as even as they can be without needing one more, so no single word is left over at the end.
    let low=0,high=room.width,even=lines;
    for(let round=0;round<9;round++){
      const cap=(low+high)/2,next=hard?null:wrapQuote(text,index=>Math.min(cap,widthAt(index)),wide,false,lines.length);
      if(next&&next.length<=lines.length){even=next;high=cap;}else low=cap;
    }
    return {size,step,start:room.from+(room.to-room.from-even.length*step)/2,lines:even};
  }
  return null;
}

// `plans` are the windows to try, roomiest lettering first: [{...room,sizes:[largest,smallest],leading,verse}], `verse` being the smallest size that keeps verses whole.
// What does not fit even in the smallest letters of the last plan ends with "…" and is marked as `cut`.
export function fitQuote(typed,plans,measure){
  const text=prepared(typed),last=plans.length-1;
  // Verse is set a little smaller before one of its lines is broken; a word is only broken when no size can hold it.
  const ways=[...(text.includes('\n')?[{whole:true}]:[]),{},{hard:true}];
  for(const way of ways)for(const [plan,room] of plans.entries()){
    if(way.hard&&plan<last)continue;
    const least=way.whole&&plan===last?Math.max(room.sizes[1],room.verse||0):room.sizes[1];
    for(let size=room.sizes[0];size>=least;size-=2){const set=setIn(text,room,size,measure,way);if(set)return {...set,plan,cut:false};}
  }
  const plan=last,room=plans[plan],size=room.sizes[1],step=size*room.leading,most=Math.floor((room.to-room.from)/step);
  const start=room.from+(room.to-room.from-most*step)/2,widthAt=index=>windowWidth(room,start+index*step,room.pad),wide=value=>measure(value,size);
  const all=wrapQuote(text,widthAt,wide,true,most),lines=all.slice(0,most);
  if(all.length>most){
    while(lines.length>1&&!lines[lines.length-1])lines.pop();
    let end=lines.pop();
    while(end&&wide(end+' …')>widthAt(lines.length))end=end.includes(' ')?end.slice(0,end.lastIndexOf(' ')):end.slice(0,-1);
    lines.push(`${end.replace(/[\s,;:–—-]+$/,'')} …`);
  }
  return {size,step,start,lines,plan,cut:all.length>most};
}

// A file name every system takes.
export function quotePictureName(title,shape){
  const plain=String(title||'').toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').slice(0,40).replace(/^-+|-+$/g,'');
  return `satz${plain?`-${plain}`:''}${shape==='story'?'-story':''}.jpg`;
}
