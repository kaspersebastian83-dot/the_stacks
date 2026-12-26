// Will the books stay on this device when the app is not opened for a while?
// Two different things can remove them:
// 1. A browser that runs out of room clears websites. navigator.storage.persist() asks it to leave this one alone.
// 2. Safari deletes what a website stored after seven days of using Safari without a tap on that website. persist() is not
//    documented to stop that. An app opened from the Home Screen or the Dock is exempt, and it has its own storage, apart from Safari's.
//    https://webkit.org/blog/11338/cname-cloaking-and-bounce-tracking-defense/ and https://bugs.webkit.org/show_bug.cgi?id=209563

// Safari, and every browser on an iPhone or iPad. An app on the Home Screen names no browser, only the engine.
export function isWebKit(userAgent){return /AppleWebKit\//.test(userAgent||'')&&!/Chrom(e|ium)\//.test(userAgent||'');}
export function openedAsApp(win){
  try{return win.navigator?.standalone===true||win.matchMedia?.('(display-mode: standalone)')?.matches===true;}catch{return false;}
}
// 'kept' | 'may-be-cleared' | 'unknown'
export function storageProtection({webkit,asApp,persisted}){
  if(webkit)return asApp?'kept':'may-be-cleared';
  return persisted===true?'kept':'unknown';
}
// True once the browser has promised to keep the data. Asking again is harmless, and an earlier no can turn into a yes.
export async function askToKeepStorage(storage){
  try{
    if(await storage?.persisted?.())return true;
    return await storage?.persist?.()===true;
  }catch{return false;}
}
