// Missing covers and page counts, looked up in the background. A wrong value is worse than a gap, so only the ISBN decides
// which edition a book is, and only gaps are filled. What was filled is noted on the edition as `filled`, for example
// {pages:'666'}: a value is a looked up one as long as it is still the one noted there. The sync needs that to let a value
// entered by hand win on every device.

import {isValidISBN,normalizeISBN,toISBN13} from './isbn.mjs';

const DAY=86400000,DONE_WAIT=30*DAY,RETRY_WAIT=6*3600000,FIELDS=['pages','cover'];
const PLACEHOLDER=/^(?:unknown ·.*|unidentified book|unknown book|untitled(?: book)?)$/i;
// In which order the sources are believed: the libraries count the pages of the printed book they have in hand.
const PAGES_ORDER=['dnb','loc','openlibrary','google'],COVER_ORDER=['openlibrary','google'];

const text=value=>String(value??'').trim();
function isbnOf(book){const isbn=normalizeISBN(book?.isbn);return isbn&&isValidISBN(isbn)?toISBN13(isbn):'';}
function coverFromIsbn(isbn){return `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;}
// Open Library answers such an address with an empty picture when it has no cover. Addresses with a cover's own number are sure.
function isGuessedCover(url){return /^https?:\/\/covers\.openlibrary\.org\/b\/isbn\//.test(text(url));}

// The pause after a lookup that was cut short grows from six hours to a month, in case a source never answers for this book.
function isWaiting(entry,now){
  const at=Number(entry?.at),wait=entry?.state==='retry'?Math.min(DONE_WAIT,RETRY_WAIT*4**(Number(entry.tries||1)-1)):DONE_WAIT;
  return at>0&&at<=now&&now-at<wait;
}
export function noteTry(log,isbn,state,now){
  const kept=Object.fromEntries(Object.entries(log&&typeof log==='object'&&!Array.isArray(log)?log:{}).filter(([,entry])=>now-Number(entry?.at)<2*DONE_WAIT));
  return {...kept,[isbn]:state==='retry'?{at:now,state,tries:(kept[isbn]?.state==='retry'?Number(kept[isbn].tries)||1:0)+1}:{at:now,state}};
}

// The next edition with a gap, or null. Copies of one edition are asked for together; ISBNs in `skip` had their turn.
export function nextGap(books,log,now,skip=new Set()){
  const open=(books||[]).filter(book=>book&&!book.demo&&!book.needsIdentification&&isbnOf(book)&&text(book.title)&&!PLACEHOLDER.test(text(book.title)));
  const missing=book=>!text(book.pages)||!text(book.cover)||isGuessedCover(book.cover);
  const first=open.find(book=>missing(book)&&!skip.has(isbnOf(book))&&!isWaiting(log?.[isbnOf(book)],now));
  if(!first)return null;
  const isbn=isbnOf(first),same=open.filter(book=>isbnOf(book)===isbn);
  return {isbn,title:text(first.title),pages:same.some(book=>!text(book.pages)),cover:same.some(book=>!text(book.cover)),guessedCover:text(same.find(book=>isGuessedCover(book.cover))?.cover)};
}

function words(title){return [...new Set(text(title).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])];}
function sameTitle(a,b){
  const [few,many]=[words(a),words(b)].sort((x,y)=>x.length-y.length);
  return few.length>0&&few.filter(word=>many.includes(word)).length/few.length>=.6;
}
// A record speaks for this edition only if it names this ISBN and no other. Results of Open Library's search describe the
// work: their page count is the middle of all its editions.
function aboutThisEdition(candidates,isbn,title){
  return (candidates||[]).filter(candidate=>{
    const named=(candidate?.reportedIsbns||[]).map(value=>isbnOf({isbn:value}));
    return named.length>0&&named.every(value=>value===isbn)&&sameTitle(candidate.title,title)&&!/search/i.test(text(candidate.metadataMatchMethod));
  });
}
function inOrder(candidates,order){return order.flatMap(provider=>candidates.filter(candidate=>candidate.metadataProvider===provider));}

export function choosePages(candidates,isbn,title){
  const counts=inOrder(aboutThisEdition(candidates,isbn,title),PAGES_ORDER)
    .filter(candidate=>!/e-?book|online|electronic|audio/i.test(text(candidate.format)))
    .map(candidate=>({provider:candidate.metadataProvider,count:Number(text(candidate.pages))})).filter(({count})=>Number.isInteger(count)&&count>=10&&count<10000);
  // Sources count blank and front pages differently. Further apart than that, they mean different books.
  const close=(a,b)=>Math.abs(a.count-b.count)<=Math.max(a.count,b.count)*.1;
  // A source may have several records. They do not confirm each other against another source.
  const alone=new Set(counts.map(({provider})=>provider)).size===1;
  const agreed=counts.find(one=>alone?counts.every(other=>close(one,other)):counts.some(other=>other.provider!==one.provider&&close(one,other)));
  return agreed?String(agreed.count):'';
}
export function coverChoices(candidates,isbn,title){
  const urls=inOrder(aboutThisEdition(candidates,isbn,title),COVER_ORDER).map(candidate=>text(candidate.cover).replace(/^http:/,'https:'))
    // Google can draw a turned page corner onto the cover.
    .map(url=>/^https:\/\/books\.google\./.test(url)?url.replace(/&edge=curl/,''):url)
    .filter(url=>url.startsWith('https://')&&!isGuessedCover(url));
  return [...new Set([...urls,coverFromIsbn(isbn)])];
}

// Asks for one edition. quick and slow are lookups that resolve with {candidates,incomplete}; the slow ones have no covers and
// are asked only while the page count is unknown. loadCover(url) resolves with 'ok', 'blank' or 'failed'.
// state 'retry': something did not answer, so the same question is worth asking again soon.
export async function findFill({gap,quick,slow,loadCover}){
  const found={isbn:gap.isbn,pages:'',cover:'',blankCover:'',state:'done'};
  let cover=gap.cover;
  if(gap.guessedCover){
    const seen=await loadCover(gap.guessedCover);
    if(seen==='blank'){cover=true;found.blankCover=gap.guessedCover;}
    if(seen==='failed')found.state='retry';
  }
  if(!gap.pages&&!cover)return found;
  const candidates=[];
  const ask=async lookup=>{
    try{const answer=await lookup(gap.isbn);candidates.push(...answer.candidates);if(answer.incomplete)found.state='retry';}
    catch{found.state='retry';}
  };
  await Promise.all(quick.map(ask));
  if(gap.pages){
    found.pages=choosePages(candidates,gap.isbn,gap.title);
    for(const lookup of slow){if(found.pages)break;await ask(lookup);found.pages=choosePages(candidates,gap.isbn,gap.title);}
  }
  if(cover){
    let unseen=false;
    for(const url of coverChoices(candidates,gap.isbn,gap.title)){
      if(url===found.blankCover)continue;
      const seen=await loadCover(url);
      if(seen==='ok'){found.cover=url;break;}
      if(seen==='failed')unseen=true;
    }
    if(unseen&&!found.cover)found.state='retry';
  }
  return found;
}

// The change for one book as it is right now, or null. Whatever has been entered in the meantime stays.
export function fillPatch(book,found){
  if(!found||isbnOf(book)!==found.isbn)return null;
  const patch={};
  if(found.pages&&!text(book.pages))patch.pages=found.pages;
  if(found.cover&&(!text(book.cover)||found.blankCover&&book.cover===found.blankCover))patch.cover=found.cover;
  return Object.keys(patch).length?{...patch,filled:{...filledOf(book),...patch}}:null;
}
function filledOf(record){return Object.fromEntries(FIELDS.filter(field=>text(record?.[field])&&text(record.filled?.[field])===text(record[field])).map(field=>[field,record.filled[field]]));}

// Two devices changed the same edition: `winner` was changed last. For covers and pages that does not count, because a
// lookup is no decision. Entered by hand beats looked up, looked up beats nothing.
export function keepEntered(winner,other){
  const rank=(record,field)=>!text(record[field])?0:field==='cover'&&isGuessedCover(record.cover)?1:filledOf(record)[field]?2:3;
  const taken=FIELDS.filter(field=>rank(other,field)>rank(winner,field));
  if(!taken.length)return winner;
  const {filled,...rest}=winner,marks=filledOf(winner),theirs=filledOf(other);
  taken.forEach(field=>{rest[field]=other[field];delete marks[field];if(theirs[field])marks[field]=theirs[field];});
  return {...rest,...(Object.keys(marks).length?{filled:marks}:{})};
}
