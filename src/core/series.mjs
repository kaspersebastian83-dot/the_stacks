// The next volume of a series, offered in the phone view right after a volume was finished.
// Two sources: the series name and number in the catalogue, and Open Library for books whose series nobody typed in.
// Everything here is pure except lookupSeries, which only reads.

import {isValidISBN,normalizeISBN,toISBN13} from './isbn.mjs';
import {authorsAgree,searchText,upNext} from './reading.mjs';

// "3", "2,5", "Band 3", "Bd. 3", "#3", "3 von 7". A range ("1-3", a box set) is no single volume.
export function volumeNumber(value){
  const match=/^(?:(?:band|bd|buch|teil|volume|vol|book|part|no|nr|#)\.?\s*)?(\d{1,4}(?:[.,]\d{1,2})?)(?:\s*(?:von|of|\/)\s*\d+)?\.?$/i.exec(String(value??'').trim());
  return match?Number(match[1].replace(',','.')):null;
}
export function volumeLabel(number){return `Band ${String(number).replace('.',',')}`;}
function clean(value){return searchText(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
function seriesKey(name){return clean(name).replace(/^(?:the|die|der|das) /,'').replace(/ (?:series|reihe|saga|trilogy|trilogie|cycle|zyklus)$/,'');}
function isbn13(value){const isbn=normalizeISBN(value);return isbn&&isValidISBN(isbn)?toISBN13(isbn):'';}

// Titles are written in many ways: "Red Rising: Golden Son", "Golden Son (Red Rising, Band 2)". Every part counts, except those that
// do not tell one volume from another: the name of the series, "Roman", "Band 2".
const EMPTY_PART=/^(?:(?:ein |a |the )?(?:roman|novel|thriller|krimi|kriminalroman|erzahlung|fantasy roman)|(?:.* )?(?:band|bd|buch|teil|volume|vol|book|part) \d+(?: .*)?|\d+)$/;
function titleSegments(title){return String(title||'').split(/[:()[\]/]|\. | [-–—] /).map(part=>part.trim()).filter(Boolean);}
function titleParts(title,series,segments=titleSegments(title)){
  return [...new Set([title,...segments].map(clean))].filter(part=>part&&!EMPTY_PART.test(part)&&seriesKey(part)!==seriesKey(series));
}

const OPEN=['want','unread'];
// What comes after `book` in its series:
//   {state:'home',series,number,book}                  the next volume is in the catalogue and not read yet
//   {state:'missing',series,number,title,authors,cover} it exists but is not in the catalogue; the title is '' when only the gap is known
//   null                                               no series, the last known volume, or the next one is being read or was put aside
// `found` is the answer of lookupSeries, or null.
export function nextVolume(books,book,found=null){
  if(!book)return null;
  const ownNumber=volumeNumber(book.seriesNumber),ownName=String(book.series||'').trim();
  // What was typed in by hand is right. An answer that contradicts it is about another series.
  const online=found&&(!ownName||ownNumber===null||found.number===ownNumber)?found:null;
  const typed=ownName&&ownNumber!==null;
  if(!typed&&!online)return null;
  const series=typed?ownName:online.name,start=typed?ownNumber:online.number;
  const volumes=new Map(),at=number=>{if(!volumes.has(number))volumes.set(number,{number,books:[],info:null});return volumes.get(number);};
  const others=(books||[]).filter(other=>other&&other.id!==book.id);
  const names=new Set([ownName,online?.name].filter(Boolean).map(seriesKey));
  const placed=new Set();
  others.forEach(other=>{
    const number=volumeNumber(other.seriesNumber);
    if(number===null||!names.has(seriesKey(other.series))||!authorsAgree(other.authors,book.authors))return;
    at(number).books.push(other);placed.add(other);
  });
  if(online){
    const entries=online.volumes.map(info=>({info,parts:titleParts(info.title,online.name)})),count=new Map();
    entries.forEach(({info,parts})=>parts.forEach(part=>{if(!count.has(part))count.set(part,new Set());count.get(part).add(info.number);}));
    entries.forEach(({info,parts})=>{
      const volume=at(info.number),telling=parts.filter(part=>count.get(part).size===1);
      volume.info||=info;
      others.forEach(other=>{
        if(placed.has(other))return;
        const code=isbn13(other.isbn),same=code&&info.isbns.includes(code)||authorsAgree(other.authors,info.authors)&&titleParts(other.title,online.name).some(part=>telling.includes(part));
        if(same){volume.books.push(other);placed.add(other);}
      });
    });
  }
  let number=start;
  for(;;){
    const next=Math.floor(number)+1,home=[...volumes.values()].filter(volume=>volume.number>number&&volume.books.length).sort((a,b)=>a.number-b.number)[0];
    if(home&&home.number<=next){
      if(home.books.some(other=>other.status==='read')){number=home.number;continue;}
      if(home.books.some(other=>!OPEN.includes(other.status)))return null;
      return {state:'home',series,number:home.number,book:home.books.find(other=>other.status==='want')||home.books[0]};
    }
    const info=volumes.get(next)?.info;
    if(info)return {state:'missing',series,number:next,title:info.title,authors:info.authors,cover:info.cover};
    // A later volume on the shelf shows that this one exists.
    return home?{state:'missing',series,number:next,title:'',authors:'',cover:''}:null;
  }
}
// The one offer after finishing a book: the next volume first, then the first book of the "Als Nächstes" list.
// null when there is nothing to offer, or when the book is no longer finished (taken back).
export function nextOffer(books,book,found=null){
  if(book?.status!=='read')return null;
  const volume=nextVolume(books,book,found),listed=upNext(books).find(other=>other.id!==book.id&&other.id!==volume?.book?.id)||null;
  return volume||listed?{volume,listed}:null;
}

// Is a search result the book itself? The name of the series does not say which volume it is ("Red Rising: Golden Son" is not
// "Red Rising"), unless the title of the book has nothing else to go by.
function sameVolume(doc,book,series){
  const segments=titleSegments(book.title),telling=titleParts(segments.length>1?'':book.title,series,segments),theirs=titleParts(doc.title,series);
  return telling.length?theirs.some(part=>telling.includes(part)):!theirs.length;
}

// Open Library knows for many novels which series they belong to and at which place. `book` is looked for by its ISBN, then by title and author.
// Answers {name,number,volumes:[{number,title,authors,cover,isbns}]}, or null when nothing is known or the site cannot be reached.
const SEARCH='https://openlibrary.org/search.json?';
export const SERIES_TIMEOUT_MS=7000;
function placesOf(doc){
  const list=value=>Array.isArray(value)?value:[],keys=list(doc?.series_key),names=list(doc?.series_name),positions=list(doc?.series_position);
  // The three lists belong together entry by entry. If one is shorter, it is not known which entry is missing.
  if(!keys.length||names.length!==keys.length||positions.length!==keys.length)return [];
  return keys.map((key,index)=>({key:String(key),name:String(names[index]).trim(),number:volumeNumber(positions[index])})).filter(place=>/^OL\d+L$/.test(place.key)&&place.name&&place.number!==null);
}
function docAuthors(doc){return (Array.isArray(doc?.author_name)?doc.author_name:[]).join(', ');}
export async function lookupSeries(book,{fetchImpl=fetch,timeoutMs=SERIES_TIMEOUT_MS,year=new Date().getFullYear()}={}){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  const search=async params=>{
    const ask=()=>fetchImpl(SEARCH+new URLSearchParams(params),{signal:controller.signal});
    // A connection that drops is tried once more, within the same time limit.
    const response=await ask().catch(error=>{if(controller.signal.aborted)throw error;return ask();});
    if(!response.ok)throw new Error('Open Library '+response.status);
    const docs=(await response.json())?.docs;return Array.isArray(docs)?docs:[];
  };
  try{
    const own='key,title,author_name,series_key,series_name,series_position',code=isbn13(book?.isbn),author=String(book?.authors||'').split(',')[0].trim();
    let places=[];
    if(code)places=(await search({isbn:code,fields:own,limit:'3'})).flatMap(placesOf);
    // Each part of the title may be the one Open Library uses.
    for(const title of author?titleSegments(book?.title).filter(part=>!EMPTY_PART.test(clean(part))).slice(0,3):[]){
      if(places.length)break;
      const docs=(await search({title,author,fields:own,limit:'10'})).filter(doc=>authorsAgree(docAuthors(doc),book.authors));
      places=docs.map(doc=>placesOf(doc).filter(place=>sameVolume(doc,book,place.name))).find(found=>found.length)||[];
    }
    const typed=volumeNumber(book?.seriesNumber);
    const place=places.find(entry=>book.series&&seriesKey(entry.name)===seriesKey(book.series))||places.find(entry=>typed!==null&&entry.number===typed)||places[0];
    if(!place)return null;
    const docs=await search({q:`series_key:${place.key}`,fields:own+',first_publish_year,cover_i,isbn',limit:'100'});
    const volumes=docs.flatMap(doc=>{
      const number=placesOf(doc).find(entry=>entry.key===place.key)?.number??null,authors=docAuthors(doc);
      // Volumes by other authors come from a publisher's series ("Penguin Classics"), where the next number is no sequel.
      // A volume that is announced for a later year cannot be read yet.
      if(number===null||!doc.title||!authors||!authorsAgree(authors,book.authors)||Number(doc.first_publish_year)>year)return [];
      return [{number,title:String(doc.title).trim(),authors,cover:Number(doc.cover_i)>0?`https://covers.openlibrary.org/b/id/${Number(doc.cover_i)}-L.jpg`:'',isbns:(Array.isArray(doc.isbn)?doc.isbn:[]).map(isbn13).filter(Boolean)}];
    }).sort((a,b)=>a.number-b.number);
    return {name:place.name,number:place.number,volumes};
  }catch{return null;}
  finally{clearTimeout(timer);}
}
