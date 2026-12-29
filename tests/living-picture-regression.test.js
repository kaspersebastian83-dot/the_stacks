#!/usr/bin/env node
'use strict';

// The sky that follows the day, the garden that grows with the books of the year, and the hidden surprises of the phone view.
process.env.TZ='Europe/Berlin';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.join(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');

async function sky(){
  const {sunTimes,dayPhase,seasonOf,fallingOf,isWhaleDay,skyOf}=await import(pathToFileURL(path.join(root,'src/core/daylight.mjs')).href);
  const at=(month,day,hour,minute=0)=>new Date(2026,month-1,day,hour,minute);
  // Berlin: 21 June about 4:43 to 21:33, 21 December about 8:15 to 15:54. Half an hour or so off is fine for a drawing.
  const near=(value,wanted,text)=>assert.ok(Math.abs(value-wanted)<.7,`${text}: ${value.toFixed(2)} instead of about ${wanted}`);
  near(sunTimes(at(6,21,12)).rise,4.72,'Sunrise in June');near(sunTimes(at(6,21,12)).set,21.55,'Sunset in June');
  near(sunTimes(at(12,21,12)).rise,8.25,'Sunrise in December');near(sunTimes(at(12,21,12)).set,15.9,'Sunset in December');
  assert.deepEqual([3,8,12,18,23].map(hour=>dayPhase(at(12,21,hour))),['night','morning','day','night','night']);
  assert.equal(dayPhase(at(12,21,15)),'evening');
  assert.deepEqual([3,6,12,21,23].map(hour=>dayPhase(at(6,21,hour))),['night','morning','day','evening','night']);
  // Every day of the year goes through its four times in order.
  for(let day=1;day<=365;day++){
    const seen=[];
    for(let minute=0;minute<1440;minute+=10){const phase=dayPhase(new Date(2026,0,day,0,minute));if(phase!==seen[seen.length-1])seen.push(phase);}
    // On the day the clocks change an hour is missing or comes twice.
    if(new Date(2026,0,day).getTimezoneOffset()===new Date(2026,0,day+1).getTimezoneOffset())assert.deepEqual(seen,['night','morning','day','evening','night'],`Day ${day}`);
  }
  assert.deepEqual([1,3,6,9,12].map(month=>seasonOf(at(month,15,12))),['winter','spring','summer','autumn','winter']);
  const year=Array.from({length:3650},(_,day)=>new Date(2026,0,1+day,12));
  const kinds={winter:['snow',1/2],spring:['blossom',1/3],summer:['',1],autumn:['leaves',1/3]};
  Object.entries(kinds).forEach(([season,[kind,share]])=>{
    const days=year.filter(day=>seasonOf(day)===season),falls=days.filter(day=>fallingOf(day)===kind);
    assert.ok(days.every(day=>[kind,''].includes(fallingOf(day))),`Nothing else falls in ${season}`);
    assert.ok(Math.abs(falls.length/days.length-share)<.08,`${season}: ${falls.length} of ${days.length} days`);
  });
  const whales=year.filter(isWhaleDay).length;
  assert.ok(whales>250&&whales<480,`The whale is rare: ${whales} of 3650 days`);
  assert.deepEqual(skyOf(at(12,26,9)),skyOf(at(12,26,9,5)),'The same day has the same weather');
  assert.ok(!/Math\.random/.test(read('src/core/daylight.mjs')+read('src/mobile/surprises.js')));
}

async function drawings(){
  const {createServer}=await import('vite'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
  const server=await createServer({root,configFile:false,logLevel:'error',appType:'custom',server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true},cacheDir:path.join(require('node:os').tmpdir(),'stacks-living-picture-'+process.pid)});
  try{
    const {ReadingPlant,ReadingHero,ReadingCrown,ReadingLandscape,ReadingLighthouse,SkyContext}=await server.ssrLoadModule('/src/mobile/drawings.jsx');
    const plant=(side,books)=>renderToStaticMarkup(React.createElement(ReadingPlant,{side,books}));
    const garden=books=>plant('left',books)+plant('right',books),parts=text=>(text.match(/<(path|circle|ellipse)/g)||[]).length;
    const fresh=text=>(text.match(/rd-newest/g)||[]).length;
    assert.equal(fresh(garden(0)),0,'Nothing is new without a book');
    for(let books=1;books<=35;books++){
      assert.equal(fresh(garden(books)),1,`Book ${books} brings one new thing to the garden`);
      assert.ok(parts(garden(books))>parts(garden(books-1)),`The garden grows with book ${books}`);
    }
    [36,37,80].forEach(books=>{assert.equal(fresh(garden(books)),0);assert.equal(garden(books),garden(36));assert.equal(parts(garden(books)),parts(garden(35)),'After 35 books the garden is full and stays so');});
    assert.ok(!/NaN|undefined/.test([0,1,7,20,35].map(garden).join('')));
    const hero=sky=>renderToStaticMarkup(React.createElement(SkyContext.Provider,{value:{phase:'day',season:'summer',falling:'',whale:0,whaleAfter:15,...sky}},React.createElement(ReadingHero,{colours:['#e8c04a'],open:true})));
    ['morning','day','evening','night'].forEach(phase=>assert.ok(hero({phase}).includes('rd-world-'+phase)&&!/NaN|undefined/.test(hero({phase}))));
    assert.ok(hero({phase:'night'}).includes('rd-twinkle')&&!hero({}).includes('rd-twinkle'),'Stars are there only at night');
    assert.ok(hero({whale:1}).includes('rd-whale')&&!hero({}).includes('rd-whale"'),'The whale comes only on its day');
    assert.equal((hero({season:'winter',falling:'snow'}).match(/class="rd-snow"/g)||[]).length,3,'Snow moves as three sheets, not flake by flake');
    assert.equal((hero({season:'spring',falling:'blossom'}).match(/class="rd-fall"/g)||[]).length,9);
    assert.equal((hero({}).match(/class="rd-secret"/g)||[]).length,3,'The sun and two small clouds hide something');
    // The landscape of the year and the arch of the bookcase live under the same sky.
    const under=(sky,Drawing,props)=>renderToStaticMarkup(React.createElement(SkyContext.Provider,{value:{phase:'day',season:'summer',falling:'',whale:0,whaleAfter:15,...sky}},React.createElement(Drawing,props)));
    const months=[1,0,2,0,0,0,0,0,0,0,0,1].map((count,index)=>({label:'JFMAMJJASOND'[index],colours:Array(count).fill('#e8c04a')})),land=sky=>under(sky,ReadingLandscape,{months,label:'Bücher je Monat'}),crown=sky=>under(sky,ReadingCrown,{});
    const many=(text,name)=>(text.match(new RegExp(`class="(?:[^"]* )?${name}(?: [^"]*)?"`,'g'))||[]).length;
    for(const phase of ['morning','day','evening','night'])for(const christmas of [false,true])[land,crown].forEach(draw=>{const text=draw({phase,christmas,falling:'snow'});assert.ok(text.includes('rd-world-'+phase)&&many(text,'rd-snow')===3&&!/NaN|undefined/.test(text));});
    // The lighthouse of the goal: every finished book lies in the wall, for small and large goals.
    const tower=(goal,done,sky={})=>under(sky,ReadingLighthouse,{goal,colours:Array(done).fill('#e8c04a'),label:'Leuchtturm'});
    for(const goal of [1,2,12,28,29,52,100,200])for(const done of [0,1,goal-1,goal,goal+3]){
      const text=tower(goal,done),lit=done>=goal;
      assert.ok(!/NaN|undefined|Infinity/.test(text)&&/role="img" aria-label="Leuchtturm"/.test(text),`Goal ${goal}, ${done} read`);
      assert.equal(many(text,'rd-storey'),Math.min(done,goal)+(lit?1:0),`Goal ${goal}: ${done} books are in the tower`);
      assert.equal(many(text,'rd-beam'),lit?1:0,'The lamp turns only when the goal is reached');
      const waits=[...text.matchAll(/animation-delay:(\d+)ms/g)].map(match=>Number(match[1]));
      assert.ok(waits.every(wait=>wait<=1000),'The tower stands soon');
    }
    for(const phase of ['morning','day','evening','night'])for(const christmas of [false,true])assert.ok(!/NaN|undefined/.test(tower(12,5,{phase,christmas,falling:'snow',whale:1,fireworks:true})));
    const year=land({});
    assert.ok(/role="img" aria-label="Bücher je Monat"/.test(year),'The landscape still says what it shows');
    assert.equal(many(year,'rd-month-rise'),3,'Only months with books rise from the sea');assert.equal(many(year,'rd-month-rock'),3);
    assert.equal(many(year,'rd-flag'),1,'One month carries the flag');assert.equal(many(year,'rd-boat'),1);
    const rises=[...year.matchAll(/--rd-deep:([\d.]+)px;animation-delay:(\d+)ms/g)].map(match=>[Number(match[1]),Number(match[2])]);
    assert.ok(rises.length===3&&rises.every(([deep,wait],index)=>deep>34&&(!index||wait>rises[index-1][1])&&wait<=770),'The months come up in order, from below the water, within two seconds');
    // The numbers under the picture stand still and are there at once.
    assert.ok(!/<text[^>]*(class|animation)/.test(year)&&(year.match(/<text/g)||[]).length===15);
    const none=under({},ReadingLandscape,{months:months.map(month=>({...month,colours:[]})),label:'leer'});
    assert.ok(many(none,'rd-month-rise')===0&&many(none,'rd-flag')===0&&!/NaN|undefined/.test(none),'A year without books is a calm sea');
    assert.equal(many(crown({}),'rd-drift'),2);assert.equal(many(crown({}),'rd-bird'),1);
    [0,2,13,35].forEach(books=>assert.ok(many(garden(books),'rd-breeze')>=3,'The garden sways from the first seedling on'));
    assert.deepEqual(['rd-flit','rd-hop','rd-crawl'].map(name=>[many(garden(13),name),many(garden(35),name)]),[[0,1],[0,1],[0,1]],'The animals come with the full garden');
  }finally{await server.close();}
}

async function surprises(){
  const {blink,rain}=await import('data:text/javascript,'+encodeURIComponent(read('src/mobile/surprises.js')));
  const before=global.window,timer=global.setTimeout;let later=[];
  const part=()=>{const played=[],node={dataset:{},played,animate(...args){played.push(args);},querySelector:()=>node,querySelectorAll:()=>[node]};return node;};
  const tap=(handler,node)=>{let stopped=false;handler({currentTarget:node,stopPropagation(){stopped=true;}});return stopped;};
  try{
    global.setTimeout=(done,time)=>{later.push([done,time]);};
    for(const handler of [blink,rain]){
      later=[];
      global.window={matchMedia:()=>({matches:true})};
      const quiet=part();
      assert.equal(tap(handler,quiet),false,'With "reduce motion" the tap opens the reading time as everywhere else');assert.equal(quiet.played.length,0);
      global.window={matchMedia:()=>({matches:false})};
      const node=part();
      assert.equal(tap(handler,node),true,'A surprise does not open the reading time');
      const count=node.played.length;assert.ok(count>=2);
      assert.equal(tap(handler,node),true);assert.equal(node.played.length,count,'It does not start again while it plays');
      assert.ok(node.played.every(([,options])=>(options.delay||0)+options.duration*(options.iterations||1)<=later[0][1]),'It is over before the next one can start');
      later[0][0]();tap(handler,node);assert.equal(node.played.length,2*count);
    }
  }finally{global.window=before;global.setTimeout=timer;}
}

// A tapped book opens: the cover starts where the book is, lies exactly on the sheet, and swings out of the way.
async function opening(){
  const {OPENING,bookPlace,openBook,openingFrames}=await import('data:text/javascript,'+encodeURIComponent(read('src/mobile/opening.js')));
  const page={left:0,top:200,width:390,height:600},numbers=frame=>frame.transform.match(/-?[\d.]+(?=px|deg|\))/g).map(Number);
  const spine=openingFrames({left:100,top:300,width:32,height:130},page),cover=openingFrames({left:20,top:300,width:84.5,height:130},page);
  let [x,y,,scale,turn]=numbers(spine[0]);
  assert.ok(x===100&&y===-135&&Math.abs(scale*600-130)<.1,'The cover starts as high as the tapped spine and in its place');
  assert.ok(Math.abs(390*scale*Math.cos(turn*Math.PI/180)-32)<.5,'and turned away until it is as narrow as the spine');
  assert.equal(numbers(cover[0])[4],0,'A cover that is tapped already faces the reader');
  assert.deepEqual(numbers(spine[1]),[0,0,1400,1,0],'Closed, it lies exactly on the sheet');
  assert.ok(numbers(spine[2])[4]<-90,'Open, it is past its edge and hides nothing');
  assert.ok(OPENING.land+OPENING.swing<=700,'The opening is short');
  const before=global.window;
  try{
    const part={tagName:'SPAN',animate(){},getBoundingClientRect:()=>({left:1,top:2,width:3,height:4})},row={querySelector:()=>part};
    global.window={matchMedia:()=>({matches:true})};
    assert.equal(bookPlace(row),null,'With "reduce motion" the details simply appear');
    global.window={matchMedia:()=>({matches:false})};
    assert.deepEqual(bookPlace(row),{left:1,top:2,width:3,height:4,picture:false});
    assert.equal(bookPlace({querySelector:()=>null}),null,'So they do in a browser without animations');
  }finally{global.window=before;}
  const played=[],node=()=>({style:{},offsetHeight:600,getBoundingClientRect:()=>page,animate(frames,options){const animation={options,cancelled:0,cancel(){this.cancelled++;this.oncancel?.();}};played.push(animation);return animation;}});
  let opened=0;const parts={cover:node(),shade:node(),sheet:node(),back:node()};
  const stop=openBook(parts,{left:100,top:300,width:32,height:130},()=>{opened++;});
  assert.ok(parts.cover.style.height==='600px'&&played[0].options.fill==='both','The cover is as high as the sheet and does not fall shut again');
  played[0].onfinish();assert.equal(opened,1,'The cover is taken away when it is open');
  stop();assert.ok(opened===1&&played.every(animation=>animation.cancelled===1),'Closing the sheet early ends everything quietly');
  // Closed again, the cover swings back over the page and the book returns to where it stands now.
  const {CLOSING,bookHome,closeBook,closingFrames,lastPage}=await import('data:text/javascript,'+encodeURIComponent(read('src/mobile/opening.js')));
  const back=closingFrames({left:100,top:300,width:32,height:130},page),poses=frames=>frames.filter(frame=>frame.transform).map(frame=>frame.transform);
  assert.deepEqual(poses(back),poses(spine).reverse(),'It closes the way it opened');
  assert.ok(CLOSING.shut+CLOSING.back<OPENING.land+OPENING.swing,'and is quicker than the opening');
  assert.deepEqual(numbers(closingFrames(null,page).at(-1)),[0,600,1400,1,0],'A book without a place sinks out of the picture');
  played.length=0;let shut=0;const ghost={cover:node(),shade:node(),sheet:node(),back:node(),home:node()},there={left:100,top:300,width:32,height:130};
  const leave=closeBook(ghost,there,()=>{shut++;}),count=played.length;
  played[0].onfinish();assert.ok(shut===1&&played.length===count+1,'The book on the shelf hops once when the other one lands');
  leave();assert.equal(shut,1);
  closeBook(ghost,null,()=>{shut++;});const quiet=played.length;played.at(-4).onfinish();assert.ok(shut===2&&played.length===quiet,'Nothing hops for a book without a place');
  try{
    global.window={matchMedia:()=>({matches:false})};
    const drawn=(id,left,top)=>({dataset:{book:id},matches:()=>true,querySelector:()=>null,animate(){},getBoundingClientRect:()=>({left,top,width:30,height:130})});
    const first=drawn('a',10,20),twin=drawn('a',60,20),low=drawn('b',10,900),shelf=[first,twin,low];
    const main={contains:element=>shelf.includes(element),querySelectorAll:()=>shelf,getBoundingClientRect:()=>({left:0,top:0,right:390,bottom:700})};
    assert.equal(bookHome(main,'a',twin).home,twin,'The drawing that was tapped comes first');
    assert.equal(bookHome(main,'a',drawn('a',0,0)).home,first,'If it is gone, the book is looked up');
    assert.equal(bookHome(main,'b',null),null,'A place out of sight is none');assert.equal(bookHome(main,'c',null),null);assert.equal(bookHome(null,'a',null),null);
  }finally{global.window=before;}
  assert.equal(lastPage({querySelector:()=>null}),null,'A sheet that did not open with a book closes at once');
  {
    const view=read('src/mobile/ReadingApp.jsx'),style=read('src/mobile/reading.css');
    assert.ok(/\.rd-closing\{[^}]*pointer-events:none/.test(style)&&view.includes('className="rd-closing" aria-hidden="true" inert=""'),'The closing book takes no taps and is not read out');
    ['ReadingQueuedSheet','ReadingFinishSheet','ReadingEditSheet'].forEach(name=>assert.ok(new RegExp(`<${name} key[^\\n]*onClose=\\{shutSheet\\}`).test(view),`${name} closes like a book`));
  }
  const app=read('src/mobile/ReadingApp.jsx'),css=read('src/mobile/reading.css');
  assert.ok(app.includes('aria-hidden="true" style={readingBinding(book)} onClick={onOpened}'),'A tap on the cover skips the rest and presses nothing underneath');
  assert.ok(/\.rd-opening-shade\{pointer-events:none/.test(css),'The shade takes no taps');
  assert.ok(app.includes("onEdit={(book,element)=>openSheet('edit',book,element)}")&&/rd-link rd-center" onClick=\{\(\)=>onEdit\(book\)\}/.test(app),'A tap on the book opens it, a tap on "Ändern" leads straight to the details');
}

(async()=>{
  await sky();await drawings();await surprises();await opening();
  // Nothing moves with "reduce motion", and everything rests under a sheet.
  const css=read('src/mobile/reading.css'),from=css.indexOf('@media (prefers-reduced-motion:no-preference){'),moving=css.slice(from,css.indexOf('\n}',from)),still=css.replace(moving,'');
  ['rd-storey','rd-beam','rd-lamp','rd-month-rise','rd-month-rock','rd-flag','rd-boat','rd-boat-rock','rd-breeze','rd-flit','rd-flutter','rd-hop','rd-crawl','rd-spine-star path'].forEach(name=>{assert.ok(moving.includes(`.${name}{`),`${name} moves`);assert.ok(!new RegExp(`\\.${name}\\{[^}]*animation`).test(still),`${name} is still with "reduce motion"`);});
  assert.ok(moving.includes('.rd-root:has(.rd-sheet-wrap) .rd-land *,.rd-root:has(.rd-sheet-wrap) .rd-case *{animation-play-state:paused}'),'Landscape and bookcase rest under a sheet');
  assert.ok(moving.includes('.rd-root:has(.rd-sheet-wrap) .rd-light *,'),'So does the lighthouse');
  assert.ok(/\.rd-plant\{[^}]*pointer-events:none/.test(css),'Plants and animals take no taps from the books');
  const app=read('src/mobile/ReadingApp.jsx');
  assert.ok(app.includes('<SkyContext.Provider value={sky}>')&&app.includes('<ReadingPlant side="left" books={entry.books.length}/>')&&app.includes('<ReadingPlant side="right" books={entry.books.length}/>'),'The phone view hands on the sky and the number of books');
  assert.ok(read('src/mobile/reading.css').includes('.rd-drift-slow{pointer-events:none}'),'The big cloud does not keep taps from the evening sun behind it');
  console.log('Living picture regression checks passed: times of day, weather, garden, surprises, and books that open and close.');
})().catch(error=>{console.error(error);process.exit(1);});
