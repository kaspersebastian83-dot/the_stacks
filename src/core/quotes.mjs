// Sentences worth keeping from a book, and the reader's own thought about it. Pure functions only, so the regression tests can run them.
//
// The sentences live on the copy as `quotes`: [{id,text,page,addedAt,at}], `at` being the moment of the last change.
// A deleted sentence leaves {id,addedAt,at,removed:true} behind. Without that mark the sync could not tell "deleted here"
// from "never arrived there", and a sentence somebody typed by hand must not vanish because of a guess.
// The thought is the copy's `privateReview`, the same text the catalogue calls "Private review / reading notes".
import {readingDate} from './reading.mjs';

const text=value=>String(value??'').replace(/\r\n?/g,'\n').trim();
export function quotePage(value){return String(value??'').replace(/\D/g,'').slice(0,5);}
// Quotation marks are drawn by the app, so a pair typed around the whole sentence goes.
const PAIRS=[['„','“'],['„','”'],['“','”'],['»','«'],['«','»'],['"','"'],['‚','‘'],['›','‹']];
export function cleanQuote(value){
  const typed=text(value);
  const pair=PAIRS.find(([open,close])=>typed.length>2&&typed.startsWith(open)&&typed.endsWith(close));
  if(!pair)return typed;
  const inner=typed.slice(1,-1);
  return inner.includes(pair[0])||inner.includes(pair[1])?typed:inner.trim();
}

function entries(value){
  return (Array.isArray(value)?value:[]).filter(entry=>entry&&typeof entry==='object'&&entry.id&&(entry.removed||text(entry.text)));
}
const order=(a,b)=>String(a.addedAt||'').localeCompare(String(b.addedAt||''))||String(a.id).localeCompare(String(b.id));
// The sentences of a book, in the order they were kept.
export function quotesOf(book){return entries(book?.quotes).filter(entry=>!entry.removed).sort(order);}

export function newQuoteId(now=Date.now(),random=Math.random()){return `q-${Number(now).toString(36)}-${Math.floor(random*2**40).toString(36)}`;}
// Later than the change before, even when the clock was set back in between.
function stamp(before,now){const last=Date.parse(String(before?.at||''));return new Date(Math.max(Number(now),Number.isFinite(last)?last+1:0)).toISOString();}
// Each of these is a patch for the book as it is at that moment, so sentences that arrived meanwhile stay.
export function keepQuotePatch(book,{id,text:typed,page=''},now=Date.now()){
  const all=entries(book?.quotes),before=all.find(entry=>entry.id===id),clean=cleanQuote(typed);
  if(!id||!clean)return {};
  const at=stamp(before,now),number=quotePage(page);
  return {quotes:[...all.filter(entry=>entry.id!==id),{id,text:clean,...(number?{page:number}:{}),addedAt:before?.addedAt||at,at}].sort(order)};
}
export function removeQuotePatch(book,id,now=Date.now()){
  const all=entries(book?.quotes),before=all.find(entry=>entry.id===id);
  if(!before)return {};
  return {quotes:[...all.filter(entry=>entry.id!==id),{id,addedAt:before.addedAt||'',at:stamp(before,now),removed:true}].sort(order)};
}

// Both lists together: every sentence once, in its latest version. The answer does not depend on which list comes first.
export function mergeQuotes(...lists){
  const out=new Map();
  const later=(a,b)=>String(a.at||'')!==String(b.at||'')?String(a.at||'')>String(b.at||''):Boolean(a.removed)!==Boolean(b.removed)?Boolean(a.removed):JSON.stringify([a.text,a.page])>JSON.stringify([b.text,b.page]);
  lists.flatMap(entries).forEach(entry=>{const known=out.get(entry.id);if(!known||later(entry,known))out.set(entry.id,entry);});
  return [...out.values()].sort(order);
}

export function thoughtOf(book){return text(book?.privateReview);}
// `from` is what the field showed at first. Untouched text changes nothing, so it cannot overwrite what another device wrote.
export function thoughtPatch(from,typed,now=Date.now()){
  return text(typed)===text(from)?{}:{privateReview:text(typed),privateReviewSetAt:new Date(now).toISOString()};
}

// Everything kept, book by book, the latest first.
export function keptWords(books){
  const kept=(books||[]).filter(Boolean).map(book=>({book,quotes:quotesOf(book),thought:thoughtOf(book)})).filter(entry=>entry.quotes.length||entry.thought);
  const last=({book,quotes})=>[...quotes.map(quote=>String(quote.addedAt||'')),String(book.privateReviewSetAt||''),readingDate(book.finishedAt)].sort().pop();
  const groups=kept.map(entry=>({...entry,last:last(entry)})).sort((a,b)=>b.last.localeCompare(a.last)||String(a.book.title||'').localeCompare(String(b.book.title||''),'de'));
  return {books:groups,quotes:groups.reduce((sum,entry)=>sum+entry.quotes.length,0),thoughts:groups.filter(entry=>entry.thought).length};
}
// One kept sentence for the day: the same all day, another one tomorrow.
export function quoteOfTheDay(books,today){
  const all=(books||[]).filter(Boolean).flatMap(book=>quotesOf(book).map(quote=>({book,quote}))).sort((a,b)=>order(a.quote,b.quote));
  if(!all.length)return null;
  const day=Math.floor(Date.parse(`${readingDate(today)||'2026-01-01'}T00:00:00Z`)/86400000);
  return all[day%all.length];
}
export function keptLabel({quotes,thoughts}){
  return [quotes?quotes===1?'1 Satz':`${quotes} Sätze`:'',thoughts?thoughts===1?'1 Gedanke':`${thoughts} Gedanken`:''].filter(Boolean).join(', ');
}
