// Lets the app open without internet. Copied to the site as it is, never bundled.
//
// Every time the app is opened, this asks the site for index.html first, so a new version shows on
// the next open. The version stored on the device is used when there is no connection, when the new
// version does not arrive completely within PATIENCE_MS, or when the answer is not the app.
// index.html is stored last, after all files it names, so the stored version is always complete.
// Only the app itself and its fonts are kept here. The library lives in the browser's own storage.

const APP_CACHE='the-stacks-app-v1';
const FONT_CACHE='the-stacks-fonts-v1';
const PATIENCE_MS=4000;
const SHELL=self.registration.scope;
const ASSETS=new URL('assets/',SHELL).href;
const FONT_HOSTS=['fonts.googleapis.com','fonts.gstatic.com'];

const linksIn=html=>[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match=>new URL(match[1].replaceAll('&amp;','&'),SHELL).href);
const assetsIn=html=>linksIn(html).filter(url=>url.startsWith(ASSETS));

async function storedShell(){return (await caches.open(APP_CACHE)).match(SHELL,{ignoreVary:true});}

// The whole file, so that a connection that breaks off halfway counts as a failure.
async function download(url){
  const response=await fetch(url);
  if(!response.ok)throw new Error(`${url}: ${response.status}`);
  await response.clone().arrayBuffer();
  return response;
}

// Fetches the version that is online now and stores it. Fails if it cannot be loaded completely.
async function currentVersion(){
  const response=await fetch(SHELL,{cache:'no-cache'});
  if(!response.ok||response.redirected)throw new Error(`The app is not there: ${response.status}`);
  const html=await response.clone().text(),assets=assetsIn(html);
  if(!assets.length||!html.includes('id="root"'))throw new Error('This page is not the app');
  const cache=await caches.open(APP_CACHE);
  const before=await(await cache.match(SHELL,{ignoreVary:true}))?.text()||'';
  const missing=[];
  for(const url of assets)if(!await cache.match(url,{ignoreVary:true}))missing.push(url);
  const files=await Promise.all(missing.map(download));
  if(html===before&&!missing.length)return response;
  try{
    for(let i=0;i<missing.length;i++)await cache.put(missing[i],files[i]);
    await cache.put(SHELL,response.clone());
    // The version before stays, for a page that is opening with it right now.
    const keep=new Set([SHELL,...assets,...assetsIn(before)]);
    for(const request of await cache.keys())if(!keep.has(request.url))await cache.delete(request);
  }catch{/* No room on the device: the new version still opens while there is a connection. */}
  return response;
}

async function openApp(request,current){
  const stored=await storedShell().catch(()=>undefined);
  if(!stored)return current.catch(()=>fetch(request));
  const patience=new Promise(resolve=>{setTimeout(()=>resolve(stored),PATIENCE_MS);});
  return Promise.race([current.catch(()=>stored),patience]);
}

async function asset(request){
  const stored=await caches.open(APP_CACHE).then(cache=>cache.match(request.url,{ignoreVary:true})).catch(()=>undefined);
  return stored||fetch(request);
}

// Font addresses change with their content, so a stored one never goes out of date.
async function font(url){
  const cache=await caches.open(FONT_CACHE).catch(()=>null);
  const stored=await cache?.match(url,{ignoreVary:true});
  if(stored)return stored;
  const response=await fetch(url,{credentials:'omit'});
  if(response.ok)await cache?.put(url,response.clone()).catch(()=>{});
  return response;
}

// The first visit loads its fonts before this file is in charge, so they are fetched once more here.
async function storeFonts(){
  const shell=await storedShell();
  if(!shell)return;
  for(const sheet of linksIn(await shell.text()).filter(url=>FONT_HOSTS.includes(new URL(url).host)&&url.includes('/css'))){
    const css=await(await font(sheet)).text();
    const latin=css.split('@font-face').filter(face=>face.includes('U+0000-00FF')).map(face=>/url\(([^)]+)\)/.exec(face)?.[1]);
    await Promise.all([...new Set(latin.filter(Boolean))].map(font));
  }
}

self.addEventListener('install',event=>{
  self.skipWaiting();
  event.waitUntil(currentVersion().then(()=>storeFonts().catch(()=>{})));
});

self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

self.addEventListener('fetch',event=>{
  const {request}=event,url=new URL(request.url);
  if(request.method!=='GET')return;
  if(request.mode==='navigate'){
    // Compared without the query: Dropbox sends people back with ?code=… after signing in.
    if(url.origin+url.pathname!==SHELL&&url.origin+url.pathname!==SHELL+'index.html')return;
    const current=currentVersion();
    event.waitUntil(current.then(storeFonts).catch(()=>{}));
    event.respondWith(openApp(request,current));
  }else if(url.href.startsWith(ASSETS))event.respondWith(asset(request));
  else if(FONT_HOSTS.includes(url.host))event.respondWith(font(url.href));
});
