// A new book by its title: what is asked for, and which of the answers are worth showing. Open Library names for every work the
// edition that fits the words best, so a German title is found under its German title and with that edition's ISBN and cover.

import {isValidISBN,normalizeISBN,toISBN13} from './isbn.mjs';
import {authorsAgree,searchText,shopCheck,workKey} from './reading.mjs';

export const TITLE_HITS=6;
const FIELDS=['title','author_name','cover_i','number_of_pages_median','isbn','editions','editions.title','editions.isbn','editions.cover_i','editions.publisher','editions.publish_date'];
const text=value=>String(value??'').trim();
const compact=value=>searchText(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();

// Shorter than this nothing sensible is found. An ISBN has its own lookup.
export function canSearchTitle(query){return compact(query).replace(/ /g,'').length>=3;}
export function titleSearchUrl(query,language='de'){
  // Colons, quotes and the like mean something to the search and are left out.
  return 'https://openlibrary.org/search.json?'+new URLSearchParams({q:text(query).replace(/[^\p{L}\p{N}]+/gu,' ').trim(),limit:'12',lang:language,fields:FIELDS.join(',')});
}

// Whether every word of a title was typed; there may be more, such as the author.
function typed(title,query){const words=compact(query).split(' '),own=compact(title).split(' ').filter(Boolean);return own.length>0&&own.every(word=>words.includes(word));}
function isbnFrom(values){const isbn=(values||[]).map(normalizeISBN).find(value=>value&&isValidISBN(value));return isbn?toISBN13(isbn):'';}
function coverById(id){return Number(id)>0?`https://covers.openlibrary.org/b/id/${Number(id)}-L.jpg`:'';}
export function hitsFromOpenLibrary(data,query=''){
  return (Array.isArray(data?.docs)?data.docs:[]).map(doc=>{
    const edition=doc?.editions?.docs?.[0],work=text(doc?.title);
    // The work itself bears the typed title but the edition named with it does not, for example a translation: then it is the work.
    const own=edition&&text(edition.title)&&!(typed(work,query)&&!typed(edition.title,query))?edition:null;
    return {
      title:own?text(own.title):work,authors:(doc?.author_name||[]).slice(0,3).join(', '),
      isbn:own?isbnFrom(own.isbn):'',cover:coverById(own?.cover_i)||coverById(doc?.cover_i),
      publisher:own?text(own.publisher?.[0]):'',year:own?(/\b(1[5-9]|20)\d{2}\b/.exec(text(own.publish_date?.[0]))||[''])[0]:'',
      // The middle of all editions of the work.
      pages:Number(doc?.number_of_pages_median)>0?String(Math.round(Number(doc.number_of_pages_median))):'',source:'Open Library'
    };
  });
}
// The catalogue's own search over several sources, for when Open Library is silent.
export function hitsFromCandidates(candidates){
  return (candidates||[]).filter(Boolean).map(({title,authors,isbn,isbns,cover,publisher,year,pages,metadataSource})=>({
    title:text(title),authors:text(authors),isbn:(isbns||[]).length>1?'':isbnFrom([isbn]),cover:text(cover),publisher:text(publisher),year:text(year),pages:text(pages),source:text(metadataSource)
  }));
}
// Each work once, in the order of the answer, without the books that are already in the library. `known` says how many those were.
export function newTitleHits(hits,books,limit=TITLE_HITS){
  const seen=[];
  for(const hit of hits||[]){
    const key=workKey(hit.title);if(!key)continue;
    if(!seen.some(other=>other.key===key&&authorsAgree(other.hit.authors,hit.authors)))seen.push({key,hit});
  }
  const fresh=seen.map(({hit})=>hit).filter(hit=>shopCheck(books,hit).verdict==='new');
  // Entries without an author are mostly stubs; they only count when there is nothing better.
  const named=fresh.filter(hit=>hit.authors);
  return {hits:(named.length?named:fresh).slice(0,limit),known:seen.length-fresh.length};
}
export function hitLine({publisher,year,pages}){return [[publisher,year].filter(Boolean).join(' '),pages&&`etwa ${pages} Seiten`].filter(Boolean).join(', ');}
// What is stored of a chosen answer. Pages and cover are marked as looked up, so a value entered by hand wins on every device.
export function bookFromHit({title,authors,isbn,cover,publisher,year,pages,source}){
  const filled={...(pages?{pages}:{}),...(cover?{cover}:{})};
  return {title,authors,isbn,cover,publisher,year,pages,metadataSource:source,metadataConfidence:'Medium',metadataMatchMethod:'Title/author search',...(Object.keys(filled).length?{filled}:{})};
}
