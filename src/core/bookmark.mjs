// The page where the reading stopped. Optional, and only ever one per book: a bookmark, not a measure of progress.
//
// The copy keeps it as `bookmark`: {page:'212',at,minutes}. `at` is the moment it was set, so the sync can tell the later one.
// `minutes` is the reading time the book had then: once there is more, somebody read on without moving the bookmark.
// A bookmark that was taken out stays as page ''. Without that mark the other device would put it back.
import {quotePage} from './quotes.mjs';

const known=mark=>Boolean(mark&&typeof mark==='object'&&mark.at);
const minutesOf=book=>Math.max(0,Math.round(Number(book?.readMinutes)||0));
export function bookmarkPage(value){return quotePage(value).replace(/^0+/,'');}
// A finished book has no page to go on from.
export function bookmarkOf(book){return known(book?.bookmark)&&book.status!=='read'?bookmarkPage(book.bookmark.page):'';}
// Is this still the place to go on from, or has the timer counted more reading since?
export function isBookmarkCurrent(book){return bookmarkOf(book)!==''&&minutesOf(book)<=(Number(book.bookmark.minutes)||0);}
export function bookmarkPatch(book,typed,now=Date.now()){
  const page=bookmarkPage(typed),before=known(book?.bookmark)?book.bookmark:null;
  if(page===bookmarkPage(before?.page)&&(!page||isBookmarkCurrent(book)))return {};
  // Later than the one before, even when the clock was set back in between.
  const last=Date.parse(String(before?.at||'')),at=new Date(Math.max(Number(now),Number.isFinite(last)?last+1:0)).toISOString();
  return {bookmark:{page,at,minutes:minutesOf(book)}};
}
// The book's reading time became less for a reason that has nothing to do with the bookmark: it still marks the same place.
export function lessMinutesPatch(book,less,now=Date.now()){
  if(!bookmarkOf(book))return {};
  const last=Date.parse(String(book.bookmark.at)),at=new Date(Math.max(Number(now),Number.isFinite(last)?last+1:0)).toISOString();
  return {bookmark:{...book.bookmark,at,minutes:Math.max(0,(Number(book.bookmark.minutes)||0)-less)}};
}
export function laterBookmark(...marks){return marks.filter(known).reduce((best,mark)=>!best||String(mark.at)>String(best.at)?mark:best,null);}
export function bookmarkWords(book){const page=bookmarkOf(book);return !page?'':isBookmarkCurrent(book)?`Weiter auf Seite ${page}`:`Lesezeichen auf Seite ${page}`;}
