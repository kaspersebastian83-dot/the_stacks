#!/usr/bin/env node
'use strict';

// Runs the real public/sw.js against a small server, cache and clock.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');

const APP='https://example.test/the_stacks/';
const FONT_CSS='https://fonts.googleapis.com/css2?family=Archivo&display=swap';
const LATIN='https://fonts.gstatic.com/s/archivo/latin.woff2',VIETNAMESE='https://fonts.gstatic.com/s/archivo/vietnamese.woff2';
const page=version=>`<!doctype html><link href="${FONT_CSS.replace('&','&amp;')}" rel="stylesheet"><script type="module" crossorigin src="/the_stacks/assets/index-${version}.js"></script><link rel="stylesheet" crossorigin href="/the_stacks/assets/index-${version}.css"><div id="root"></div>`;

function world(){
  const server=new Map(),requests=[],stores=new Map(),timers=[],listeners={};
  const state={online:true,full:false,hold:null};
  const publish=version=>{
    [...server.keys()].filter(url=>url.startsWith(APP)).forEach(url=>server.delete(url));
    server.set(APP,page(version));
    server.set(`${APP}assets/index-${version}.js`,`js ${version}`);
    server.set(`${APP}assets/index-${version}.css`,`css ${version}`);
  };
  server.set(FONT_CSS,`/* vietnamese */@font-face{src:url(${VIETNAMESE}) format('woff2');unicode-range:U+0102-0103}/* latin */@font-face{src:url(${LATIN}) format('woff2');unicode-range:U+0000-00FF, U+0131}`);
  server.set(LATIN,'latin');server.set(VIETNAMESE,'vietnamese');
  const address=input=>new URL(typeof input==='string'?input:input.url,APP).href;
  const caches={open:async name=>{
    if(!stores.has(name))stores.set(name,new Map());
    const values=stores.get(name);
    return {
      async match(input){const text=values.get(address(input));return text===undefined?undefined:new Response(text);},
      async put(input,response){const text=await response.text();if(state.full)throw new Error('QuotaExceededError');values.set(address(input),text);},
      async delete(input){return values.delete(address(input));},
      async keys(){return [...values.keys()].map(url=>({url}));}
    };
  }};
  async function fetch(input){
    const url=address(input);requests.push(url);
    if(state.hold)await state.hold;
    if(!state.online)throw new TypeError('Failed to fetch');
    const body=server.get(url);
    return body===undefined?new Response('Not found',{status:404}):new Response(body);
  }
  const self={registration:{scope:APP},location:new URL(APP+'sw.js'),skipWaiting:async()=>{},clients:{claim:async()=>{}},addEventListener:(name,run)=>{listeners[name]=run;}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'public/sw.js'),'utf8'),{self,caches,fetch,Response,URL,Promise,Error,
    setTimeout:run=>timers.push(run)});
  function dispatch(name,extra={}){
    const waits=[];let answer;
    listeners[name]({...extra,waitUntil:promise=>{waits.push(promise);},respondWith:promise=>{answer=Promise.resolve(promise);answer.catch(()=>{});}});
    return {answer,settled:async()=>{for(let i=0;i<waits.length;i++)await waits[i];}};
  }
  const request=(url,mode='no-cors',method='GET')=>dispatch('fetch',{request:{url:new URL(url,APP).href,mode,method}});
  async function open(url=APP){const event=request(url,'navigate');const text=await(await event.answer).text();await event.settled();return text;}
  const load=async url=>(await request(url).answer).text();
  const stored=()=>[...stores.values()].flatMap(values=>[...values.keys()]);
  return {server,requests,state,timers,publish,dispatch,request,open,load,stored,install:()=>dispatch('install').settled()};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

(async()=>{
  // Loaded once, the app opens without internet, with its fonts.
  let app=world();app.publish('one');await app.install();
  app.state.online=false;
  assert.equal(await app.open(),page('one'));
  assert.equal(await app.load('assets/index-one.js'),'js one');
  assert.equal(await app.load('assets/index-one.css'),'css one');
  assert.match(await app.load(FONT_CSS),/latin/);
  assert.equal(await app.load(LATIN),'latin');
  assert.ok(!app.stored().includes(VIETNAMESE),'only the letters the app needs are stored ahead');
  assert.equal(await app.open(APP+'index.html'),page('one'));

  // The way back from the Dropbox sign-in is the app too, and the one-time code is not stored.
  assert.equal(await app.open(APP+'?code=secret&state=abc'),page('one'));
  assert.ok(!app.stored().some(url=>url.includes('secret')));

  // Nothing new online: the files are not downloaded again.
  app.state.online=true;app.requests.length=0;
  assert.equal(await app.open(),page('one'));
  assert.deepEqual(app.requests,[APP]);

  // A new version shows on the very next open, and is then the one that opens offline.
  app.publish('two');
  assert.equal(await app.open(),page('two'));
  app.state.online=false;
  assert.equal(await app.open(),page('two'));
  assert.equal(await app.load('assets/index-two.js'),'js two');
  // A tab that was just opening the version before still finds its files; older ones are cleared away.
  assert.equal(await app.load('assets/index-one.js'),'js one');
  app.state.online=true;app.publish('three');await app.open();
  assert.ok(!app.stored().some(url=>url.includes('-one.')));
  assert.ok(app.stored().some(url=>url.includes('-two.')));

  // The page arrives but its script does not: the stored version opens, not an empty page.
  app.publish('four');app.server.delete(APP+'assets/index-four.js');
  assert.equal(await app.open(),page('three'));
  app.state.online=false;
  assert.equal(await app.open(),page('three'));
  app.state.online=true;

  // A server error or a strange page in between never replaces the app.
  app.server.delete(APP);
  assert.equal(await app.open(),page('three'));
  app.server.set(APP,'<h1>Welcome to the shop Wi-Fi</h1>');
  assert.equal(await app.open(),page('three'));

  // A connection that hangs: the stored version opens after a moment, the new one is ready next time.
  app.publish('five');
  let release;app.state.hold=new Promise(resolve=>{release=resolve;});app.timers.length=0;
  const slow=app.request(APP,'navigate');
  for(let i=0;i<5;i++)await tick();
  assert.equal(app.timers.length,1);
  app.timers[0]();
  assert.equal(await(await slow.answer).text(),page('three'));
  app.state.hold=null;release();await slow.settled();
  app.state.online=false;
  assert.equal(await app.open(),page('five'));
  app.state.online=true;

  // Storage is full: the new version still opens while online, the stored one stays whole.
  app.publish('six');app.state.full=true;
  assert.equal(await app.open(),page('six'));
  app.state.full=false;app.state.online=false;
  assert.equal(await app.open(),page('five'));
  assert.equal(await app.load('assets/index-five.js'),'js five');

  // Fonts that cannot be loaded do not keep the app from being stored.
  app=world();app.publish('one');app.server.delete(FONT_CSS);await app.install();
  app.state.online=false;
  assert.equal(await app.open(),page('one'));

  // Everything else goes straight to the network: other pages, book lookups, Dropbox, writes.
  for(const [url,mode,method] of [
    [APP+'the_stacks_v3_3_native_wec.html','navigate'],
    ['https://example.test/other-project/','navigate'],
    ['https://api.dropboxapi.com/oauth2/token','cors','POST'],
    ['https://content.dropboxapi.com/2/files/download','cors','POST'],
    ['https://openlibrary.org/search.json?q=a','cors'],
    [APP+'icons/icon-192.png','no-cors'],
    [APP,'navigate','POST']
  ])assert.equal(app.request(url,mode,method).answer,undefined,url);

  // What the page loads has to be named in index.html, or it would be missing offline.
  const dist=path.join(root,'dist');
  if(fs.existsSync(path.join(dist,'index.html'))){
    const html=fs.readFileSync(path.join(dist,'index.html'),'utf8');
    fs.readdirSync(path.join(dist,'assets')).forEach(file=>assert.ok(html.includes('/the_stacks/assets/'+file),`${file} is not named in index.html`));
    assert.ok(fs.existsSync(path.join(dist,'sw.js')));
  }
  assert.match(fs.readFileSync(path.join(root,'src/main.jsx'),'utf8'),/serviceWorker\.register\(import\.meta\.env\.BASE_URL\+'sw\.js',\{updateViaCache:'none'\}\)/);

  console.log('Offline regression checks passed: opening offline, new versions, weak networks, full storage.');
})().catch(err=>{console.error(err);process.exitCode=1;});
