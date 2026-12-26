#!/usr/bin/env node
'use strict';

// The Christmas colours and drawings: there from 24 to 26 December, and nothing of them on any other day.
process.env.TZ='Europe/Berlin';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.join(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');

async function dates(){
  const {isChristmas}=await import(pathToFileURL(path.join(root,'src/core/christmas.mjs')).href);
  const {skyOf,fallingOf}=await import(pathToFileURL(path.join(root,'src/core/daylight.mjs')).href);
  assert.deepEqual([[23,23,59],[24,0,0],[25,12,0],[26,23,59],[27,0,0]].map(([day,hour,minute])=>isChristmas(new Date(2026,11,day,hour,minute))),[false,true,true,true,false]);
  for(let year=2026;year<2030;year++){
    const days=Array.from({length:365},(_,day)=>new Date(year,0,1+day,12)).filter(isChristmas);
    assert.deepEqual(days.map(day=>[day.getMonth()+1,day.getDate()]),[[12,24],[12,25],[12,26]],'It comes back every year');
    days.forEach(day=>assert.ok(skyOf(day).christmas&&skyOf(day).falling==='snow'));
  }
  const after=new Date(2026,11,27,0,0);
  assert.ok(!skyOf(after).christmas&&skyOf(after).falling===fallingOf(after),'On the 27th the ordinary weather is back');
}

async function drawings(){
  const {createServer}=await import('vite'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
  const server=await createServer({root,configFile:false,logLevel:'error',appType:'custom',server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true},cacheDir:path.join(require('node:os').tmpdir(),'stacks-christmas-'+process.pid)});
  try{
    const {ReadingHero,ReadingCrown,ReadingVignette,SkyContext,PLAIN_SKY}=await server.ssrLoadModule('/src/mobile/drawings.jsx');
    const draw=(part,sky)=>renderToStaticMarkup(React.createElement(SkyContext.Provider,{value:{...PLAIN_SKY,...sky}},React.createElement(part,{colours:['#e8c04a'],open:true})));
    const sign=/--rd-(bauble|fir|fir2|ribbon|deer)\)|rd-bulbs|rd-greeting/;
    [ReadingHero,ReadingCrown,ReadingVignette].forEach(part=>['morning','day','evening','night'].forEach(phase=>{
      const sky={phase,season:'winter',falling:'snow',whale:1};
      assert.ok(!sign.test(draw(part,sky)),'An ordinary winter day has nothing of Christmas');
      const merry=draw(part,{...sky,christmas:true});
      assert.ok(sign.test(merry)&&!/NaN|undefined/.test(merry));
    }));
    assert.ok(draw(ReadingHero,{christmas:true}).includes('Frohe Weihnachten'));
    assert.ok(draw(ReadingHero,{christmas:true,greeting:'Merry Christmas'}).includes('Merry Christmas'));
  }finally{await server.close();}
}

// How well two colours can be told apart (WCAG).
function contrast(...colours){
  const [a,b]=colours.map(colour=>[1,3,5].map(at=>parseInt(colour.slice(at,at+2),16)/255).map(value=>value<=.03928?value/12.92:((value+.055)/1.055)**2.4)).map(([red,green,blue])=>.2126*red+.7152*green+.0722*blue);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}

(async()=>{
  await Promise.all([dates(),drawings()]);
  const css=read('src/christmas.css').replace(/\/\*[\s\S]*?\*\//g,'');
  css.split('}').map(rule=>rule.split('{')).filter(rule=>/--(blue|sb-|rd-(primary|title|coral|teal|back|sea))/.test(rule[rule.length-1])).forEach(rule=>{
    rule[rule.length-2].split(',').forEach(selector=>assert.ok(selector.trim().startsWith('body.christmas'),`${selector.trim()} changes colours only at Christmas`));
  });
  const [light,dark]=[/body\.christmas \.rd-root\{([^}]*)\}/,/body\.christmas\.theme-dark \.rd-root\{([^}]*)\}/].map(rule=>css.match(rule)[1]),colour=(rule,name)=>rule.match(new RegExp(`--rd-${name}:(#[0-9a-f]{6})`))[1];
  [[colour(light,'primary'),'#fcf6ee'],[colour(light,'title'),'#f1ece2'],[colour(light,'title'),'#e9e2d5'],[colour(dark,'primary'),'#1a1d2f'],[colour(dark,'title'),'#22263a'],[colour(dark,'title'),'#2b3048']].forEach(pair=>assert.ok(contrast(...pair)>=4.5,`${pair.join(' on ')} can be read`));
  assert.ok(css.indexOf('.rd-bulbs{')>css.indexOf('@media (prefers-reduced-motion:no-preference){'),'The lights change only without "reduce motion"');
  assert.ok(!/\.rd-bulbs\{[^}]*animation:/.test(css),'The lights rest out of sight and under a sheet');
  const season=read('src/ChristmasSeason.jsx');
  assert.ok(/setInterval\(look,60000\)/.test(season)&&season.includes("addEventListener('visibilitychange',look)"),'An app left open changes back too');
  console.log('Christmas regression checks passed: days, drawings, colours, change back.');
})().catch(error=>{console.error(error);process.exit(1);});
