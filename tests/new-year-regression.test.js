#!/usr/bin/env node
'use strict';

// New Year in the phone view: fireworks in the New Year's night, the farewell to the old year's books and the places for the new goal.
process.env.TZ='Europe/Berlin';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.join(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');

async function dates(){
  const {isFireworksNight,newYearOf,digitLights}=await import(pathToFileURL(path.join(root,'src/core/new-year.mjs')).href);
  const hours=[];
  for(let hour=0;hour<72;hour++)if(isFireworksNight(new Date(2026,11,30,hour)))hours.push(hour);
  assert.deepEqual(hours,Array.from({length:hours.length},(_,index)=>hours[0]+index),'One night without a gap');
  assert.ok(hours[0]>=24+16&&hours[0]<=24+18,'It begins at nightfall on 31 December, not in its early morning');
  assert.ok(hours[hours.length-1]>=48+5&&hours[hours.length-1]<=48+8,'It ends at dawn on 1 January');
  assert.equal([1,2,3,4,5,6,7,8,9,10,11].some(month=>isFireworksNight(new Date(2027,month-1,31,23))),false);
  assert.deepEqual(['2026-12-31','2027-01-01','2027-01-31','2027-02-01'].map(newYearOf),[0,2027,2027,0]);
  const shapes=Array.from({length:10},(_,digit)=>JSON.stringify(digitLights(digit)));
  assert.equal(new Set(shapes).size,10);
  shapes.forEach(shape=>assert.ok(JSON.parse(shape).every(([column,row])=>column>=0&&column<5&&row>=0&&row<7)&&JSON.parse(shape).length>6));
}

async function drawings(){
  const {createServer}=await import('vite'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
  const server=await createServer({root,configFile:false,logLevel:'error',appType:'custom',server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true},cacheDir:path.join(require('node:os').tmpdir(),'stacks-new-year-'+process.pid)});
  try{
    const {ReadingHero,SkyContext}=await server.ssrLoadModule('/src/mobile/drawings.jsx');
    const day={phase:'day',season:'winter',falling:'snow',whale:1,whaleAfter:15,fireworks:false};
    const hero=(props,sky={})=>renderToStaticMarkup(React.createElement(SkyContext.Provider,{value:{...day,...sky}},React.createElement(ReadingHero,{colours:[],open:false,...props})));
    const count=(text,part)=>text.split(part).length-1,books=many=>Array(many).fill('#e8c04a'),onNext=()=>{};
    const plain=hero({colours:books(5)});
    assert.ok(!/rd-shell|rd-ship"|rd-year-light|--rd-place\)|"rd-rise"/.test(plain),'An ordinary day has nothing of the New Year');
    assert.ok(count(hero({colours:books(5)},{phase:'night',fireworks:true}),'class="rd-shell"')>=5);
    [1,2,3,4,13,40].forEach(many=>{
      const sail=hero({colours:books(many),farewell:{stage:'sail',year:2027,onNext}});
      assert.equal(count(sail,'class="rd-ship '),Math.min(3,many>3?3:many===3?2:many),`${many} books leave in towers that sail`);
      assert.equal(count(sail,'>2026<'),1,'One sail carries the old year');
      assert.ok(sail.includes('rd-world-night')&&!sail.includes('rd-whale"')&&!/NaN|undefined/.test(sail));
    });
    const year=hero({farewell:{stage:'year',year:2027,onNext}});
    assert.equal(count(year,'class="rd-year-light"'),4);assert.ok(!year.includes('class="rd-ship'));
    const places=(goal,done)=>count(hero({colours:books(done),goal,farewell:{stage:'done',year:2027,onNext}}),'--rd-place)');
    assert.deepEqual([places(0,0),places(1,0),places(12,0),places(12,4),places(12,12),places(12,15)],[0,1,12,8,0,0],'A place for every book still to come');
    assert.equal(places(200,0),19,'The places stay below the sign in the window');
    const done=hero({goal:12,farewell:{stage:'done',year:2027,onNext}});
    assert.ok(done.includes('rd-world-day')&&!done.includes('"rd-rise"'),'After the farewell the hour of the day is back, and the places rise only once');
  }finally{await server.close();}
}

(async()=>{
  await Promise.all([dates(),drawings()]);
  const css=read('src/mobile/reading.css'),moving=css.slice(css.indexOf('@media (prefers-reduced-motion:no-preference){'));
  const block=moving.slice(0,moving.indexOf('\n}\n'));
  ['rd-rocket','rd-shell','rd-ship','rd-sail','rd-year-light','rd-rise','rd-plate-turn'].forEach(name=>{
    assert.ok(block.includes(`.${name}{animation:`),`${name} moves only without "reduce motion"`);
    assert.equal(css.split(`.${name}{animation:`).length,2);
    assert.ok(block.indexOf(`.${name}{animation:`)<block.indexOf('.rd-resting *'),`${name} pauses out of sight and under a sheet`);
  });
  const hook=read('src/mobile/useNewYear.js');
  assert.ok(/still\?'done':at\.year===year\?at\.stage:seen\(year\)\?'done'/.test(hook)&&hook.includes("addEventListener?.('change',listen)"),'It plays once, and with "reduce motion" not at all');
  console.log('New Year regression checks passed: fireworks night, farewell, new places, stillness.');
})().catch(error=>{console.error(error);process.exit(1);});
