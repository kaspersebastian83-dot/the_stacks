#!/usr/bin/env node
'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.join(__dirname,'..');

const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const SAFARI_IPHONE=IPHONE+' Version/26.0 Mobile/15E148 Safari/604.1',HOME_SCREEN=IPHONE+' Mobile/15E148',CHROME_IPHONE=IPHONE+' CriOS/140.0.0.0 Mobile/15E148 Safari/604.1';
const SAFARI_MAC='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const CHROME='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const FIREFOX='Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0';

async function rules(){
  const {isWebKit,openedAsApp,storageProtection,askToKeepStorage}=await import(pathToFileURL(path.join(root,'src/core/storage-protection.mjs')).href);
  [SAFARI_IPHONE,HOME_SCREEN,CHROME_IPHONE,SAFARI_MAC].forEach(agent=>assert.equal(isWebKit(agent),true,agent));
  [CHROME,CHROME+' Edg/140.0.0.0',FIREFOX,'',undefined].forEach(agent=>assert.equal(isWebKit(agent),false,String(agent)));

  assert.equal(openedAsApp({navigator:{standalone:true}}),true);
  assert.equal(openedAsApp({navigator:{},matchMedia:query=>({matches:query==='(display-mode: standalone)'})}),true);
  assert.equal(openedAsApp({navigator:{standalone:false},matchMedia:()=>({matches:false})}),false);
  assert.equal(openedAsApp({navigator:{}}),false);

  // A yes from Safari does not stop its seven-day rule, so a Safari tab is never called safe.
  assert.equal(storageProtection({webkit:true,asApp:false,persisted:true}),'may-be-cleared');
  assert.equal(storageProtection({webkit:true,asApp:true,persisted:false}),'kept');
  assert.equal(storageProtection({webkit:false,asApp:true,persisted:false}),'unknown');
  assert.equal(storageProtection({webkit:false,asApp:false,persisted:true}),'kept');

  let asked=0;const storage=(persisted,answer)=>({persisted:async()=>persisted,persist:async()=>{asked++;return answer;}});
  assert.equal(await askToKeepStorage(storage(true,false)),true);assert.equal(asked,0,'What is already granted is not asked for again');
  assert.equal(await askToKeepStorage(storage(false,true)),true);assert.equal(asked,1);
  assert.equal(await askToKeepStorage(storage(false,false)),false);
  assert.equal(await askToKeepStorage(undefined),false);
  assert.equal(await askToKeepStorage({}),false);
  assert.equal(await askToKeepStorage({persisted:async()=>{throw new Error('blocked');}}),false);
}

async function phoneView(){
  const {createServer}=await import('vite'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
  const server=await createServer({root,configFile:false,logLevel:'error',appType:'custom',server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true},cacheDir:path.join(require('node:os').tmpdir(),'stacks-storage-protection-'+process.pid)});
  const report=console.error;
  try{
    const {freezeState}=await server.ssrLoadModule('/src/core/book-freeze.mjs');
    const {default:ReadingApp}=await server.ssrLoadModule('/src/mobile/ReadingApp.jsx');
    const line=(protection,connected,books=[{id:'a',title:'Momo',status:'reading'}])=>renderToStaticMarkup(React.createElement(ReadingApp,{books,settings:{},freeze:freezeState({bookFreeze:{on:false}},'2026-12-27'),wishes:[],freezeTools:{},purchase:{books:[]},protection,sync:{available:true,connected,phase:'idle',syncedAt:''},notify(){},onOpenCatalog(){}}));
    const warning='Bücher noch nicht geschützt';
    // useLayoutEffect does nothing on a server, and React says so once per component.
    console.error=()=>{};
    assert.ok(line('may-be-cleared',false).includes(warning));
    assert.ok(!line('may-be-cleared',true).includes(warning),'Dropbox holds a second copy');
    assert.ok(!line('may-be-cleared',false,[]).includes(warning),'Nothing to lose yet');
    assert.ok(!line('kept',false).includes(warning));
    assert.ok(!line('unknown',false).includes(warning));
  }finally{console.error=report;await server.close();}
}

(async()=>{await rules();await phoneView();console.log('Storage protection regression checks passed.');})().catch(err=>{console.error(err);process.exitCode=1;});
