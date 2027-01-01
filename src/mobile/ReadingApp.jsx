import React,{useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {isValidISBN,normalizeISBN} from "../core/isbn.mjs";
import {READING_GOAL_MAX,READING_GOAL_MIN,booksLabel,clampReadingGoal,currentlyReading,detailsPatch,finishReadingPatch,formatReadingDay,formatReadingNumber,goalPace,goalProgress,localISODate,lookBackMonth,monthBooksTime,monthReview,monthTotals,nextPicks,ownSearch,pickPool,queueCandidates,queueFirstPatch,queuePatch,readInYear,readingBookPages,readingCalendar,readingDate,readingGoalFor,readingMonths,readingPeriods,readingShelves,readingTime,reopenPatch,shelfLayout,shopCheck,shopHeadline,shopSearch,shopStatus,spineColourIndex,startBookPatch,startCandidates,startedAgo,suggestedReadingGoal,unqueuePatch,upNext,yearPictureFacts,yearPictureMonths,yearReview} from "../core/reading.mjs";
import {clampRating,starFill,starsLabel,starsNumber,tapStar} from "../core/stars.mjs";
import {YEAR_PICTURE_FORMATS,drawYearPicture,loadPictureFonts} from "./yearPicture.js";
import {drawQuotePicture} from "./quotePicture.js";
import {quotePictureName} from "../core/quote-picture.mjs";
import {ReadingCrown,ReadingHero,ReadingLandscape,ReadingLighthouse,ReadingMonthStack,ReadingPickScene,ReadingPlant,ReadingQuoteArt,ReadingSpineStar,ReadingSun,ReadingVignette,SkyContext} from "./drawings.jsx";
import {fitDaysPatch} from "../core/reading-days.mjs";
import {TIMER_FOCUS,TIMER_REST,TIMER_RHYTHMS,minutesFromFields,readMinutesOf,readingTimeLabel,setMinutesPatch} from "../core/reading-timer.mjs";
import {bookmarkOf,bookmarkPage,bookmarkPatch,bookmarkWords} from "../core/bookmark.mjs";
import {keepQuotePatch,keptLabel,keptWords,newQuoteId,quoteOfTheDay,quotePage,quotesOf,removeQuotePatch,thoughtOf,thoughtPatch} from "../core/quotes.mjs";
import {earlierReadings,latestTime,minutesBefore,newReadingId,nthLabel,restoreReadings,timesRead} from "../core/readings.mjs";
import {putDownPatch,readAgainPatch,removeTimePatch,saveTimePatch} from "../core/book-changes.mjs";
import {lookupSeries,nextOffer,volumeLabel} from "../core/series.mjs";
import {bookFromHit,canSearchTitle,hitLine} from "../core/title-search.mjs";
import {ReadingTimerScreen,useReadingTimer} from "./ReadingTimer.jsx";
import {shelveSpine} from "./shelving.js";
import {bookHome,bookPlace,closeBook,lastPage,openBook} from "./opening.js";
import {useSky} from "./useSky.js";
import {useNewYear} from "./useNewYear.js";
import {FREEZE_WORDS,FreezeDates,FreezeSummary,FreezeSurprises,GiftReveal,PurchaseQuestion,SlipRows,WishForm,WishRows,useUnwrapped} from "../BookFreeze.jsx";
import "./reading.css";

// Phone view of The Stacks: what I am reading now, what I have read, the year review and the reading goal.
// It works on the same books as the full catalogue and only ever changes reading fields of a copy.

// Pastel covers with ink lettering; the first one is the slate of the frames with pale lettering.
const READING_SPINE_COLOURS=[['#60668a','#fcf6ee'],['#fcf6ee','#33385a'],['#e9c0b6','#33385a'],['#a3c8c0','#33385a'],['#a8c5ea','#33385a'],['#bfdccb','#33385a'],['#e7a08e','#33385a'],['#c9cae2','#33385a'],['#8aa8d3','#2a2f4e'],['#ebc65a','#33385a']];
const READING_PLACEHOLDER_TITLES=new Set(['','unidentified book','untitled book']);

function readingTitle(book){const title=String(book?.title||'').trim();return READING_PLACEHOLDER_TITLES.has(title.toLowerCase())?'Buch ohne Titel':title;}
function readingAuthor(book){return String(book?.authors||'').trim()||(book?.needsIdentification&&book?.isbn?`ISBN ${book.isbn}`:'Autor noch offen');}
function readingColours(book){const [background,color]=READING_SPINE_COLOURS[spineColourIndex(book)];return {background,color};}
// The book towers of the drawing, one book per book finished in the year. The catalogue's Home page draws the same towers.
export function readingHeroColours(books,year){return readInYear(books,year).map(book=>readingColours(book).background);}
// The same colours as plain values, for the picture of the year (a canvas knows no CSS variables).
function readingPictureColours(book){return readingColours(book);}
function readingBinding(book){const {background,color}=readingColours(book);return {'--rd-cover':background,color};}
function readingFiveStars(book){return Number(book?.rating)===5;}
function readingLabel(book){return `${readingTitle(book)} von ${readingAuthor(book)}`;}

// The same book can stand on the shelves several times, once for each time it was read.
function readingKey(book){return book.id+(book.readingId?'-'+book.readingId:'');}

export function useReadingToday(){
  const [today,setToday]=useState(()=>localISODate());
  useEffect(()=>{
    const refresh=()=>setToday(localISODate());
    const timer=setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
  },[]);
  return today;
}

function ReadingSpine({book,size,binding,lean,gap,onOpen,domId}){
  return <button type="button" id={domId} data-book={book.id} className={'rd-spine'+(lean?' rd-spine-lean':'')+(readingFiveStars(book)?' rd-spine-five':'')} style={{width:size.width+gap}} onClick={event=>onOpen(book,event.currentTarget)} aria-label={readingLabel(book)}>
    <span className={'rd-spine-body rd-bind-'+binding} style={{width:size.width,height:size.height,...readingBinding(book)}}>{readingFiveStars(book)&&<ReadingSpineStar/>}<span className="rd-spine-title">{readingTitle(book)}</span></span>
  </button>;
}
function ReadingShelf({books,onOpen,spineId}){
  return <div className="rd-shelf">{shelfLayout(books).map(({book,...look})=><ReadingSpine key={readingKey(book)} book={book} {...look} onOpen={onOpen} domId={spineId?spineId(book):undefined}/>)}</div>;
}
function ReadingCover({book,small=false}){
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[book.cover]);
  const size=small?' rd-cover-small':'';
  if(book.cover&&!failed)return <img className={'rd-cover rd-cover-image'+size} src={book.cover} alt="" loading="lazy" onLoad={event=>{if(event.currentTarget.naturalWidth<=1)setFailed(true);}} onError={()=>setFailed(true)}/>;
  return <div className={'rd-cover rd-cover-drawn'+size} aria-hidden="true" style={readingColours(book)}><span className="rd-cover-title">{readingTitle(book)}</span><span className="rd-cover-author">{readingAuthor(book)}</span></div>;
}
// A second tap on the same star makes it a half: two halves to aim at would be too small for a thumb.
function ReadingStars({value,onChange}){
  const shown=clampRating(value);
  return <div className="rd-field"><span className="rd-label" id="rd-rating-label">Bewertung</span>
    <div className="rd-stars" role="group" aria-labelledby="rd-rating-label">{[1,2,3,4,5].map(n=>{const filled=starFill(value,n);return <button key={n} type="button" className="rd-star" aria-label={starsLabel(n)} aria-pressed={filled==='half'?'mixed':filled==='full'} onClick={()=>onChange(tapStar(value,n))}>
      <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill={filled==='full'?'#f2a51f':'none'} strokeWidth="1.5" strokeLinejoin="round">{filled==='half'&&<path fill="#f2a51f" stroke="none" d="M12 3v14.2L6.4 20.3l1.2-6.3L3 9.6l6.3-.8z"/>}<path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z"/></svg>
    </button>;})}</div>
    <span className="rd-quiet rd-small rd-starhint" role="status">{!shown?'Tippe zweimal auf einen Stern für einen halben.':<><strong>{starsLabel(shown)}</strong>{Number.isInteger(shown)?`. Nochmal tippen macht ${starsNumber(shown-.5)}.`:'. Nochmal tippen löscht die Bewertung.'}</>}</span>
  </div>;
}
function ReadingBookLine({book,info}){
  return <div className="rd-bookline"><span className="rd-bookline-spine" aria-hidden="true" style={{background:readingColours(book).background}}/><div className="rd-bookline-text"><span className="rd-bookline-title">{readingTitle(book)}</span><span className="rd-quiet">{readingAuthor(book)}</span>{info&&<span className="rd-quiet">{info}</span>}</div></div>;
}

// The cover of a book that was just tapped, as large as the sheet. It swings open once and is gone.
// A tapped picture opens as that picture; a spine opens as the drawn cover in its own colour.
function ReadingOpeningCover({book,tapped,sheet,onOpened}){
  const cover=useRef(null),shade=useRef(null);
  useLayoutEffect(()=>openBook({cover:cover.current,shade:shade.current,sheet:sheet.current,back:sheet.current.previousElementSibling},tapped,onOpened),[]);
  return <><div ref={shade} className="rd-opening-shade" aria-hidden="true"/>
    <div ref={cover} className="rd-opening" aria-hidden="true" style={readingBinding(book)} onClick={onOpened}><ReadingCoverFace book={book} picture={tapped.picture}/></div></>;
}
function ReadingCoverFace({book,picture}){
  return <><span className="rd-opening-title">{readingTitle(book)}</span><span className="rd-opening-author">{readingAuthor(book)}</span>{picture&&book.cover&&<img src={book.cover} alt=""/>}</>;
}
// The way back: `last` is the copy of the closed sheet, `target` the place the book returns to. All of it is a picture that takes no taps.
// It keeps the height the view had, so it does not jump when the on-screen keyboard goes away at the same time.
function ReadingClosingBook({book,last,target,picture,onClosed}){
  const cover=useRef(null),shade=useRef(null),back=useRef(null);
  useLayoutEffect(()=>{
    const {page,scrolled}=last;
    shade.current.before(page);page.scrollTop=scrolled;
    const stop=closeBook({cover:cover.current,shade:shade.current,sheet:page,back:back.current,home:target?.home},target?.place||null,onClosed);
    return()=>{stop();page.remove();};
  },[]);
  return <div className="rd-closing" aria-hidden="true" inert="" style={{height:last.height}}><div ref={back} className="rd-closing-back"/>
    <div ref={shade} className="rd-opening-shade"/><div ref={cover} className="rd-opening" style={readingBinding(book)}><ReadingCoverFace book={book} picture={picture}/></div></div>;
}
// Keeps a sheet from dropping what was changed in it: whoever leaves without saving is asked first, in the sheet itself.
// `values` is what the sheet would save; the first render tells what it was opened with.
function useUnsaved(values){
  const now=JSON.stringify(values),[first]=useState(now),changed=now!==first;
  const [going,setGoing]=useState(null);
  return {asking:Boolean(going&&changed),leave(action){if(changed)setGoing(()=>action);else action();},stay(){setGoing(null);},drop(){const action=going;setGoing(null);action?.();}};
}
function ReadingUnsaved({guard}){
  const stay=useRef(null);
  useEffect(()=>{stay.current?.focus();},[]);
  return <div className="rd-unsaved" role="alertdialog" aria-label="Änderungen verwerfen?"><strong>Änderungen verwerfen?</strong><span className="rd-quiet">Du hast etwas geändert und noch nicht gespeichert.</span>
    <button ref={stay} type="button" className="rd-primary" onClick={guard.stay}>Weiter bearbeiten</button><button type="button" className="rd-link rd-center" onClick={guard.drop}>Verwerfen</button></div>;
}
// A sheet about one book is a page of it: `book` gives the edge of its cover, `tapped` the place of the tapped book it opens from.
function ReadingSheet({title,onClose:close,book,tapped,guard,children}){
  const onClose=()=>!guard?close():guard.asking?guard.stay():guard.leave(close);
  const ref=useRef(null);
  const [opens]=useState(()=>!!(book&&tapped));
  const [closed,setClosed]=useState(opens);
  useEffect(()=>{
    const previous=document.activeElement;
    ref.current?.focus();
    return()=>{if(previous&&typeof previous.focus==='function'&&document.contains(previous))previous.focus({preventScroll:true});};
  },[]);
  // When the focused control disappears (a button that led on), the sheet takes the focus back, so Escape and Tab keep working.
  useEffect(()=>{if(document.activeElement===document.body)ref.current?.focus();});
  const onKeyDown=event=>{
    if(event.key==='Escape'){event.stopPropagation();onClose();return;}
    if(event.key!=='Tab'||!ref.current)return;
    const items=[...ref.current.querySelectorAll('button,input,select,textarea,a[href]')].filter(el=>!el.disabled&&el.offsetParent!==null);
    if(!items.length)return;
    const first=items[0],last=items[items.length-1];
    if(event.shiftKey&&(document.activeElement===first||document.activeElement===ref.current)){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  };
  return <div className="rd-sheet-wrap" onKeyDown={onKeyDown}>
    <button type="button" className="rd-sheet-back" tabIndex={-1} onClick={onClose} aria-label="Schließen"/>
    <div ref={ref} className={'rd-sheet'+(book?' rd-sheet-book':'')+(opens?' rd-sheet-opens':'')} style={book?{'--rd-cover':readingColours(book).background}:undefined} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
      <div className="rd-sheet-head"><h2>{title}</h2><button type="button" className="rd-close" onClick={onClose} aria-label="Schließen"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 4l12 12M16 4L4 16"/></svg></button></div>
      {children}
      {guard?.asking&&<ReadingUnsaved guard={guard}/>}
    </div>
    {closed&&<ReadingOpeningCover book={book} tapped={tapped} sheet={ref} onOpened={()=>setClosed(false)}/>}
  </div>;
}

// The total reading time of a book, to correct what the timer noted or to add what was read without it. Closed until it is needed.
// `value` is null while closed, then {from,hours,minutes} with the minutes shown at first and the two fields as typed.
// Of a book that is read again only the minutes of the latest time are shown and changed.
function ReadingTimeField({book,value,running=false,onChange}){
  const time=latestTime(book),minutes=readMinutesOf(time);
  if(!value)return <button type="button" className="rd-link rd-time-open" onClick={()=>onChange({from:minutes,hours:String(Math.floor(minutes/60)),minutes:String(minutes%60)})}>{minutes?'Lesezeit korrigieren':'Lesezeit eintragen'}</button>;
  const input=(name,label,unit,first)=><label><input className="rd-input" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={4} autoFocus={first} aria-label={label} value={value[name]} onFocus={event=>event.target.select()} onChange={event=>onChange({...value,[name]:event.target.value.replace(/\D/g,'')})}/><span aria-hidden="true">{unit}</span></label>;
  return <div className="rd-field" role="group" aria-labelledby="rd-time-label"><span className="rd-label" id="rd-time-label">{time.nth>1?'Lesezeit dieses Mal':'Lesezeit insgesamt'}</span>
    <div className="rd-time">{input('hours','Stunden','Std.',true)}{input('minutes','Minuten','Min.',false)}</div>
    {running&&<span className="rd-quiet rd-small">Weitere Runden mit dem Timer kommen dazu.</span>}</div>;
}
function readingTimePatch(book,value){
  const patch=value?setMinutesPatch(value.from,minutesFromFields(value.hours,value.minutes),readMinutesOf(latestTime(book))):{};
  if(!('readMinutes' in patch))return patch;
  const readMinutes=patch.readMinutes+minutesBefore(book);
  return {...patch,readMinutes,...fitDaysPatch(book,readMinutes)};
}
// Words that are typed but not saved yet. An accidental tap beside the sheet or an app that the phone closed must not cost them,
// so they are kept on this device until they are saved. `base` is the saved text they started from; once that has changed, they are stale.
const READING_DRAFTS_KEY='bookCatalog:readingDrafts:v1';
function loadDrafts(){try{const stored=JSON.parse(localStorage.getItem(READING_DRAFTS_KEY)||'{}');return stored&&typeof stored==='object'&&!Array.isArray(stored)?stored:{};}catch{return {};}}
function loadDraft(key,base){const draft=loadDrafts()[key];return draft&&typeof draft==='object'&&typeof draft.text==='string'&&draft.base===base?draft:null;}
function keepDraft(key,draft){
  try{
    const all=loadDrafts();if(draft)all[key]=draft;else delete all[key];
    if(Object.keys(all).length)localStorage.setItem(READING_DRAFTS_KEY,JSON.stringify(all));else localStorage.removeItem(READING_DRAFTS_KEY);
  }catch{/* Private mode or a full store: the words then live only as long as the sheet. */}
}
// A field for words that grows with them.
function ReadingTextArea({value,onChange,fieldRef,...rest}){
  const own=useRef(null),ref=fieldRef||own;
  useLayoutEffect(()=>{const field=ref.current;if(!field)return;field.style.height='auto';field.style.height=field.scrollHeight+3+'px';},[value]);
  return <textarea ref={ref} className="rd-input rd-textarea" rows={2} maxLength={8000} value={value} onChange={event=>onChange(event.target.value)} {...rest}/>;
}
function ReadingQuoteText({quote}){return <span className="rd-quote-text">„{quote.text}“{quote.page&&<span className="rd-quiet rd-small rd-quote-page">Seite {quote.page}</span>}</span>;}
function ReadingArrow(){return <svg className="rd-arrow" aria-hidden="true" width="10" height="17" viewBox="0 0 12 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3l7 7-7 7"/></svg>;}
function ReadingShareSign(){return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13V3M6.5 6.2 10 2.7l3.5 3.5M4.5 10v6.3h11V10"/></svg>;}
// A kept sentence. Tapping it opens it to be changed or deleted, the sign beside it turns it into a picture.
function ReadingQuote({book,quote,onQuote,onShare}){
  return <div className="rd-quote-row"><button type="button" className="rd-quote" onClick={()=>onQuote(book,quote.id)}><ReadingQuoteText quote={quote}/></button>
    <button type="button" className="rd-quote-share" onClick={()=>onShare(book,quote.id)} aria-label={`Als Bild teilen: ${quote.text.length>60?quote.text.slice(0,60).trimEnd()+' …':quote.text}`}><ReadingShareSign/></button></div>;
}
// The kept sentences of one book, with the way to the next one.
function ReadingQuotes({book,onQuote,onShareQuote}){
  const quotes=quotesOf(book);
  return <section className="rd-quotes" aria-label="Lieblingssätze">
    <span className="rd-label">Lieblingssätze</span>
    {quotes.map(quote=><ReadingQuote key={quote.id} book={book} quote={quote} onQuote={onQuote} onShare={onShareQuote}/>)}
    <button type="button" className="rd-link" onClick={()=>onQuote(book)}>Satz festhalten</button>
  </section>;
}
// Keep a sentence from a book, or change one that was kept.
function ReadingQuoteSheet({book,quoteId,onSave,onRemove,onClose}){
  const quote=quoteId?quotesOf(book).find(entry=>entry.id===quoteId):null;
  const [from]=useState(()=>({text:quote?.text||'',page:quote?.page||''}));
  const draftKey=`quote:${book.id}:${quoteId||'new'}`;
  const [draft]=useState(()=>loadDraft(draftKey,from.text));
  const [text,setText]=useState(draft?draft.text:from.text);
  const [page,setPage]=useState(draft?quotePage(draft.page):from.page);
  const field=useRef(null);
  useEffect(()=>{if(!quoteId)field.current?.focus();},[]);
  const type=(nextText,nextPage)=>{setText(nextText);setPage(nextPage);keepDraft(draftKey,nextText===from.text&&nextPage===from.page?null:{base:from.text,text:nextText,page:nextPage});};
  const done=action=>{keepDraft(draftKey,null);action();};
  return <ReadingSheet title={quoteId?'Satz ändern':'Satz festhalten'} onClose={onClose}>
    <ReadingBookLine book={book}/>
    {draft&&<p className="rd-quiet rd-note" role="status">Dein Entwurf von vorhin, noch nicht gespeichert.</p>}
    <label className="rd-field"><span className="rd-label">Der Satz</span><ReadingTextArea fieldRef={field} value={text} onChange={value=>type(value,page)}/></label>
    {!quoteId&&!text&&<p className="rd-quiet rd-small rd-note">Auf dem iPhone musst du nicht abtippen: Halte den Finger ins Feld und wähle „Text scannen“.</p>}
    <label className="rd-field rd-page-field"><span className="rd-label">Seite, wenn du magst</span><input className="rd-input" type="text" inputMode="numeric" autoComplete="off" value={page} onChange={event=>type(text,quotePage(event.target.value))}/></label>
    <button type="button" className="rd-primary" disabled={!text.trim()} onClick={()=>done(()=>onSave(book,{id:quoteId,text,page}))}>{quoteId?'Speichern':'Festhalten'}</button>
    {quoteId&&<button type="button" className="rd-link rd-center" onClick={()=>done(()=>onRemove(book,quoteId))}>Satz löschen</button>}
  </ReadingSheet>;
}
// All kept sentences and thoughts, book by book.
function ReadingWordsSheet({books,onOpen,onQuote,onShareQuote,onClose}){
  const kept=useMemo(()=>keptWords(books),[books]);
  return <ReadingSheet title="Sätze und Gedanken" onClose={onClose}>
    {!kept.books.length&&<p className="rd-empty rd-words-none">Hier steht noch nichts.</p>}
    {kept.books.map(({book,quotes,thought})=><section key={book.id} className="rd-words" aria-label={readingLabel(book)}>
      {book.status==='read'||book.status==='reading'?<button type="button" className="rd-words-book" onClick={event=>onOpen(book,event.currentTarget)}><ReadingBookLine book={book}/></button>:<ReadingBookLine book={book}/>}
      {quotes.map(quote=><ReadingQuote key={quote.id} book={book} quote={quote} onQuote={onQuote} onShare={onShareQuote}/>)}
      {thought&&<p className="rd-thought"><span className="rd-label">Mein Gedanke</span>{thought}</p>}
    </section>)}
  </ReadingSheet>;
}
// The other times a book was read, each one tap away, and the way to enter one more. `shown` is the time the sheet is about.
function ReadingTimes({book,shown='',onTime}){
  const others=timesRead(book).filter(time=>(time.readingId||'')!==shown),running=book.status==='reading'&&shown;
  return <section className="rd-quotes rd-times" aria-label="Andere Male">
    {(others.length>0||running)&&<span className="rd-label">Auch gelesen</span>}
    {others.map(time=><button key={readingKey(time)} type="button" className="rd-time-row" onClick={()=>onTime(book,time.readingId||'')}><span>{nthLabel(time.nth)}<span className="rd-quiet">{[time.finishedAt?`${formatReadingDay(time.finishedAt)} ${time.finishedAt.slice(0,4)}`:'Ohne Datum',starsLabel(time.rating)].filter(Boolean).join(', ')}</span></span><ReadingArrow/></button>)}
    {running&&<button type="button" className="rd-time-row" onClick={()=>onTime(book,'')}><span>{nthLabel(latestTime(book).nth)}<span className="rd-quiet">Liest du gerade</span></span><ReadingArrow/></button>}
    <button type="button" className="rd-link" onClick={()=>onTime(book)}>Früheres Mal eintragen</button>
  </section>;
}
// One earlier time of a book, to put it right or take it away. Without a `readingId` it is entered now.
function ReadingEarlierSheet({book,readingId,today,tapped,onSave,onRemove,onTime,onClose}){
  const time=readingId?timesRead(book).find(entry=>entry.readingId===readingId):null;
  const [start,setStart]=useState(()=>readingDate(time?.startedAt)),[date,setDate]=useState(()=>readingDate(time?.finishedAt));
  const [stars,setStars]=useState(()=>clampRating(time?.rating)),[removing,setRemoving]=useState(false);
  const end=date>today?today:date,crossed=Boolean(start&&end&&start>end),taken=Boolean(end)&&timesRead(book).some(other=>(other.readingId||'')!==readingId&&readingDate(other.finishedAt)===end);
  const ready=!crossed&&!taken&&Boolean(end||time&&!readingDate(time.finishedAt));
  const guard=useUnsaved([start,date,stars]);
  return <ReadingSheet title={time?`${nthLabel(time.nth)} gelesen`:'Früheres Mal eintragen'} book={book} tapped={tapped} guard={guard} onClose={onClose}>
    <ReadingBookLine book={book} info={time&&readMinutesOf(time)?`in ${readingTimeLabel(readMinutesOf(time)).replace(/ /g,'\u00a0')} gelesen`:''}/>
    <ReadingDates start={start} end={date} today={today} onStart={setStart} onEnd={setDate}/>
    {crossed&&<p className="rd-note rd-warn" role="alert">Der Anfang liegt nach dem Ende. Ändere eins der beiden Daten.</p>}
    {taken&&<p className="rd-note rd-warn" role="alert">An diesem Tag hast du das Buch schon einmal fertig gelesen.</p>}
    {!time&&!date&&<p className="rd-quiet rd-note">Der Tag muss nicht genau stimmen. Er sagt, in welchem Jahr dieses Mal zählt.</p>}
    <ReadingStars value={stars} onChange={setStars}/>
    <button type="button" className="rd-primary" disabled={!ready} onClick={()=>onSave(book,{id:readingId,startedAt:start,finishedAt:end,rating:stars})}>{time?'Speichern':'Ins Regal stellen'}</button>
    {time&&<ReadingTimes book={book} shown={readingId} onTime={(...place)=>guard.leave(()=>onTime(...place))}/>}
    {time&&(removing?<div className="rd-aside rd-confirm"><p className="rd-quiet">Nur dieses Mal verschwindet aus dem Regal{readMinutesOf(time)?', mit seiner Lesezeit':''}. Das Buch und die anderen Male bleiben.</p><button type="button" className="rd-secondary" onClick={()=>onRemove(book,readingId)}>Wirklich löschen</button></div>
      :<div className="rd-aside"><button type="button" className="rd-link" onClick={()=>setRemoving(true)}>Dieses Mal löschen</button></div>)}
  </ReadingSheet>;
}
function ReadingDates({start,end,today,onStart,onEnd}){
  return <div className="rd-dates">
    <label className="rd-field"><span className="rd-label">Angefangen am</span><input className="rd-input" type="date" value={start} max={end||today} onChange={event=>onStart(event.target.value)}/></label>
    <label className="rd-field"><span className="rd-label">Fertig gelesen am</span><input className="rd-input" type="date" value={end} max={today} onChange={event=>onEnd(event.target.value)}/></label>
  </div>;
}
// Three occasions: `finishing` a book in progress, `past` for one that was finished before the app knew of it (it may not be in the
// library yet and has no id then), and otherwise a book that already stands on the shelf.
function ReadingFinishSheet({book,today,finishing=false,past=false,tapped,onSave,onAgain,onTime,onQuote,onShareQuote,onFix,onReopen,onClose}){
  const [date,setDate]=useState(()=>finishing?today:readingDate(book.finishedAt));
  const [start,setStart]=useState(()=>readingDate(book.startedAt));
  const [stars,setStars]=useState(()=>clampRating(book.rating));
  const [time,setTime]=useState(null);
  const draftKey='thought:'+(book.id||'new:'+book.title);
  const [from]=useState(()=>thoughtOf(book));
  const [draft]=useState(()=>loadDraft(draftKey,from));
  const [thought,setThought]=useState(draft?draft.text:from);
  const think=text=>{setThought(text);keepDraft(draftKey,text===from?null:{base:from,text});};
  const end=date>today?today:date,crossed=!finishing&&Boolean(start&&end&&start>end);
  // Reading it again keeps what was typed for this time, too.
  const leave=action=>{
    if(crossed)return;
    keepDraft(draftKey,null);
    action(book,end,stars,{...(finishing||start===readingDate(book.startedAt)?{}:{startedAt:start}),...readingTimePatch(book,time),...thoughtPatch(from,thought)});
  };
  // What is typed as a thought is kept as a draft anyway, so it does not count here.
  const guard=useUnsaved([date,start,stars,readingTimePatch(book,time)]);
  const pages=readingBookPages(book),mine=latestTime(book);
  const info=[mine.nth>1?nthLabel(mine.nth):'',pages?`${formatReadingNumber(pages)} Seiten`:'',finishing&&readingDate(book.startedAt)?`angefangen am ${formatReadingDay(book.startedAt)}`:'',readMinutesOf(mine)?`in ${readingTimeLabel(readMinutesOf(mine)).replace(/ /g,'\u00a0')} gelesen`:''].filter(Boolean).join(', ');
  return <ReadingSheet title={finishing?'Fertig gelesen':past?'Schon gelesen':'Gelesenes Buch'} book={book} tapped={tapped} guard={guard} onClose={onClose}>
    <ReadingBookLine book={book} info={info}/>
    {finishing?<label className="rd-field"><span className="rd-label">Fertig gelesen am</span><input className="rd-input" type="date" value={date} max={today} onChange={event=>setDate(event.target.value)}/></label>
      :<ReadingDates start={start} end={date} today={today} onStart={setStart} onEnd={setDate}/>}
    {crossed&&<p className="rd-note rd-warn" role="alert">Der Anfang liegt nach dem Ende. Ändere eins der beiden Daten.</p>}
    {!finishing&&!date&&<p className="rd-quiet rd-note">Ohne Datum zählt das Buch in keinem Jahr mit.</p>}
    <ReadingStars value={stars} onChange={setStars}/>
    <label className="rd-field"><span className="rd-label">Mein Gedanke dazu</span><ReadingTextArea value={thought} placeholder="Was bleibt dir von diesem Buch?" onChange={think}/></label>
    {draft&&thought!==from&&<p className="rd-quiet rd-small rd-note" role="status">Noch nicht gespeichert.</p>}
    <ReadingTimeField book={book} value={time} onChange={setTime}/>
    <button type="button" className="rd-primary" disabled={crossed} onClick={()=>leave(onSave)}>{finishing||past?'Ins Regal stellen':'Speichern'}</button>
    {!finishing&&!past&&<div className="rd-again"><button type="button" className="rd-secondary" disabled={crossed} onClick={()=>leave(onAgain)}>Noch einmal lesen</button><span className="rd-quiet rd-small">Was du schon gelesen hast, bleibt im Regal und zählt weiter.</span></div>}
    {!finishing&&!past&&<ReadingQuotes book={book} onQuote={onQuote} onShareQuote={onShareQuote}/>}
    {!finishing&&!past&&<ReadingTimes book={book} onTime={(...place)=>guard.leave(()=>onTime(...place))}/>}
    {!finishing&&!past&&<div className="rd-aside"><button type="button" className="rd-link" onClick={()=>onFix(book)}>Angaben ändern oder Buch löschen</button><button type="button" className="rd-link" onClick={()=>guard.leave(()=>onReopen(book))}>Doch noch nicht fertig</button><span className="rd-quiet">Dann steht das Buch wieder unter „Ich lese gerade“.</span></div>}
  </ReadingSheet>;
}
function ReadingEditSheet({book,today,tapped,onSave,onTime,onQuote,onShareQuote,onFix,onPutAside,onClose}){
  const [date,setDate]=useState(()=>readingDate(book.startedAt));
  const [time,setTime]=useState(null);
  const mine=latestTime(book),spent=readMinutesOf(mine);
  const [marked]=useState(()=>bookmarkOf(book)),[page,setPage]=useState(marked);
  const guard=useUnsaved([date,page,readingTimePatch(book,time)]);
  const save=()=>{const timed=readingTimePatch(book,time);onSave(book,date&&date<=today?date:readingDate(book.startedAt)||today,{...timed,...(page===marked?{}:bookmarkPatch({...book,...timed},page))});};
  return <ReadingSheet title="Ich lese gerade" book={book} tapped={tapped} guard={guard} onClose={onClose}>
    <ReadingBookLine book={book} info={[mine.nth>1?nthLabel(mine.nth):'',spent?`${readingTimeLabel(spent)} gelesen`:''].filter(Boolean).join(', ')}/>
    <label className="rd-field"><span className="rd-label">Angefangen am</span><input className="rd-input" type="date" value={date} max={today} onChange={event=>setDate(event.target.value)}/></label>
    {marked&&<label className="rd-field rd-page-field"><span className="rd-label">Lesezeichen auf Seite</span><input className="rd-input" type="text" inputMode="numeric" autoComplete="off" value={page} onFocus={event=>event.target.select()} onChange={event=>setPage(bookmarkPage(event.target.value))}/></label>}
    <ReadingTimeField running={true} book={book} value={time} onChange={setTime}/>
    <button type="button" className="rd-primary" onClick={save}>Speichern</button>
    <ReadingQuotes book={book} onQuote={onQuote} onShareQuote={onShareQuote}/>
    <ReadingTimes book={book} onTime={(...place)=>guard.leave(()=>onTime(...place))}/>
    <div className="rd-aside"><button type="button" className="rd-link" onClick={()=>onPutAside(book)}>Weglegen</button><span className="rd-quiet">{mine.nth>1?'Das Buch verschwindet aus „Ich lese gerade“. Dieses Mal zählt nicht, was du früher gelesen hast, bleibt im Regal.':'Das Buch verschwindet aus „Ich lese gerade“ und zählt nicht als gelesen. Du kannst es später wieder anfangen.'}</span><button type="button" className="rd-link" onClick={()=>onFix(book)}>Angaben ändern oder Buch löschen</button></div>
  </ReadingSheet>;
}
// What the library knows about a book, to put it right, and the way to delete it. It lies on top of the sheet it was opened from.
function ReadingDetailsSheet({book,synced,onSave,onDelete,onClose}){
  const [title,setTitle]=useState(()=>readingTitle(book)==='Buch ohne Titel'?'':readingTitle(book));
  const [authors,setAuthors]=useState(()=>String(book.authors||''));
  const [pages,setPages]=useState(()=>String(book.pages||''));
  const [deleting,setDeleting]=useState(false);
  const guard=useUnsaved([title,authors,pages]);
  const field=(label,value,onChange,rest)=><label className="rd-field"><span className="rd-label">{label}</span><input className="rd-input" type="text" autoComplete="off" value={value} onChange={event=>onChange(event.target.value)} {...rest}/></label>;
  return <ReadingSheet title="Angaben ändern" guard={guard} onClose={onClose}>
    {field('Titel',title,setTitle)}
    {field('Autor',authors,setAuthors)}
    <div className="rd-page-field">{field('Seiten',pages,value=>setPages(value.replace(/\D/g,'')),{inputMode:'numeric',maxLength:5})}</div>
    <button type="button" className="rd-primary" disabled={!title.trim()} onClick={()=>onSave(book,{title,authors,pages})}>Speichern</button>
    {deleting?<div className="rd-aside rd-confirm"><p className="rd-quiet">„{readingTitle(book)}“ verschwindet aus deinem Katalog{synced?' auf allen Geräten':''}, mit Lesezeit, Sätzen und Gedanken.</p><button type="button" className="rd-secondary" onClick={()=>onDelete(book)}>Wirklich löschen</button></div>
      :<div className="rd-aside"><button type="button" className="rd-link" onClick={()=>setDeleting(true)}>Buch löschen</button></div>}
  </ReadingSheet>;
}
// A book that is neither read, in progress nor on the list, as it is found by searching.
function ReadingHomeSheet({book,books,tapped,onStart,onQueue,onPast,onFix,onClose}){
  const place=readingPlace(book),open=book.status!=='reference';
  return <ReadingSheet title="In deinem Katalog" book={book} tapped={tapped} onClose={onClose}>
    <ReadingBookLine book={book} info={[readingPages(book),place&&`steht hier: ${place}`].filter(Boolean).join(', ')||shopStatus(book,books)}/>
    {open&&<><button type="button" className="rd-primary" onClick={()=>onStart(book)}>Jetzt anfangen</button>
      <button type="button" className="rd-secondary" onClick={()=>onQueue(book)}>Vormerken</button></>}
    <div className="rd-aside rd-aside-close">
      {open&&<button type="button" className="rd-link" onClick={()=>onPast(book)}>Schon gelesen</button>}
      <button type="button" className="rd-link" onClick={()=>onFix(book)}>Angaben ändern oder Buch löschen</button>
    </div>
  </ReadingSheet>;
}
// One answer of the search by title. What is shown here is what gets stored.
function ReadingHit({hit,label,onPick}){
  const [failed,setFailed]=useState(false),line=hitLine(hit);
  return <button type="button" className="rd-hit" onClick={()=>onPick(hit)}>
    <span className="rd-shop-cover" aria-hidden="true" style={{background:readingColours(hit).background}}>{hit.cover&&!failed&&<img src={hit.cover.replace(/-L\.jpg$/,'-M.jpg')} alt="" onLoad={event=>{if(event.currentTarget.naturalWidth<=1)setFailed(true);}} onError={()=>setFailed(true)}/>}</span>
    <span className="rd-list-text"><span className="rd-list-title">{hit.title}</span><span className="rd-quiet">{hit.authors||'Autor noch offen'}</span>{line&&<span className="rd-quiet rd-small">{line}</span>}</span>
    <span className="rd-list-do">{label}</span>
  </button>;
}
// One sheet for the three ways of picking a book: start it now, put it on the "Als Nächstes" list (queue), or enter one that is
// already read (read). A book that is not in the catalogue is searched online by its title, or entered as typed.
const READING_START_WORDS={
  start:{title:'Buch anfangen',verb:'anfangen',label:'Anfangen',none:'Alle Bücher im Katalog sind gelesen oder angefangen.'},
  queue:{title:'Buch vormerken',verb:'vormerken',label:'Vormerken',none:'Alle Bücher im Katalog sind gelesen, angefangen oder vorgemerkt.'},
  read:{title:'Gelesenes Buch eintragen',verb:'eintragen',label:'Eintragen',none:'Alle Bücher im Katalog sind gelesen oder angefangen.'}
};
// A book that is already read is offered below the others: `onAgain` starts it once more, or enters one more time of it.
function ReadingStartSheet({books,Scanner,mode='start',onStart,onAgain,onStartNew,onStartIsbn,onSearchTitle,onClose}){
  const queue=mode==='queue',words=READING_START_WORDS[mode],verb=words.verb;
  const [query,setQuery]=useState('');const [scanning,setScanning]=useState(false);const [busy,setBusy]=useState(false);const [note,setNote]=useState('');
  // The answer of the online search: {query,state:'busy'|'done'|'offline',hits,known}. It belongs to the words it was asked for.
  const [online,setOnline]=useState(null);const asked=useRef(0);
  const busyRef=useRef(false);
  const trimmed=query.trim();
  const found=useMemo(()=>(queue?queueCandidates:startCandidates)(books,trimmed),[books,trimmed,queue]);
  // Found by typing, or by its barcode.
  const [scanned,setScanned]=useState('');
  const again=onAgain?[...found.known.filter(book=>book.status==='read').slice(0,8),...books.filter(book=>book.id===scanned&&book.status==='read'&&!found.known.includes(book))]:[];
  const known=found.known.filter(book=>!onAgain||book.status!=='read');
  const failed=`Das Buch ließ sich nicht anlegen. Tippe den Titel ein.`;
  const typedIsbn=/^[\d\s-]{9,}[\dxX]$/.test(trimmed)&&isValidISBN(normalizeISBN(trimmed))?normalizeISBN(trimmed):'';
  const knownNote=known.length?`${known.slice(0,2).map(book=>`„${readingTitle(book)}“`).join(' und ')}${known.length>2?' und weitere':''} ${known.length===1?(known[0].status==='read'?'hast du schon gelesen':known[0].status==='want'?'steht schon auf deiner Liste':'liest du gerade'):'stehen schon bei dir'}.`:'';
  const head=found.books.length?(trimmed?booksLabel(found.total)+' in deinem Katalog':'Ungelesen in deinem Katalog'):knownNote?knownNote:again.length?'':trimmed?'Nicht in deinem Katalog.':books.length?words.none:'Dein Katalog ist noch leer.';
  const searchable=!typedIsbn&&canSearchTitle(trimmed),answer=online&&online.query===trimmed?online:null;
  async function lookUp(code){
    if(busyRef.current)return;
    busyRef.current=true;setBusy(true);setScanned('');setNote('Suche das Buch …');
    try{
      const result=await onStartIsbn(code);
      if(result.state==='read')setScanned(result.book.id);
      if(result.state==='chosen')return;
      if(result.state==='started'){onClose();return;}
      setNote(result.state==='reading'?`„${readingTitle(result.book)}“ liest du ${mode==='read'?'gerade':'schon'}.`:result.state==='listed'?`„${readingTitle(result.book)}“ steht schon auf deiner Liste.`:result.state==='read'?`„${readingTitle(result.book)}“ steht schon als gelesen im Regal.`:result.state==='invalid'?READING_NO_BARCODE:result.state==='unknown'?'Zu dieser ISBN finde ich gerade keinen Titel. Tippe ihn ein.':failed);
    }catch{setNote(failed);}
    finally{busyRef.current=false;setBusy(false);}
  }
  async function searchOnline(){
    if(!searchable||answer?.state==='busy')return;
    const turn=++asked.current,mine={query:trimmed,hits:[],known:0};
    if(navigator.onLine===false){setOnline({...mine,state:'offline'});return;}
    setOnline({...mine,state:'busy'});
    let result=null;
    try{result=await onSearchTitle(trimmed);}catch{/* Counts as nothing found. */}
    if(turn===asked.current)setOnline({...mine,...result,state:'done'});
  }
  return <ReadingSheet title={words.title} onClose={onClose}>
    <form onSubmit={event=>{event.preventDefault();if(typedIsbn){if(!found.books.length&&!found.known.length)lookUp(typedIsbn);}else searchOnline();}}><label className="rd-field"><span className="rd-label">Titel oder Autor</span><input className="rd-input" type="search" value={query} autoComplete="off" autoCorrect="off" enterKeyHint="search" onChange={event=>{setQuery(event.target.value);setNote('');setScanned('');}}/></label></form>
    {Scanner&&<button type="button" className="rd-secondary" aria-pressed={scanning} onClick={()=>{setScanning(on=>!on);setNote('');}}><svg aria-hidden="true" width="22" height="18" viewBox="0 0 22 18" stroke="currentColor" strokeWidth="2"><path d="M2 2v14M6 2v14M9 2v14M13 2v14M16 2v14M20 2v14"/></svg>{scanning?'Kamera schließen':'Barcode scannen'}</button>}
    {Scanner&&scanning&&<div className="rd-scan"><Scanner active={scanning&&!busy} minimal={true} onDetected={code=>lookUp(code)} onInvalidDetected={()=>setNote(READING_NO_BARCODE)} onStop={()=>setScanning(false)} onUnavailable={()=>{setScanning(false);setNote('Die Kamera lässt sich nicht starten. Erlaube den Kamerazugriff im Browser oder tippe den Titel ein.');}}/></div>}
    {note&&<p className="rd-quiet rd-note" role="status">{note}</p>}
    <div className="rd-list">
      {head&&<span className="rd-quiet rd-list-head">{head}</span>}
      {found.books.map(book=><button key={book.id} type="button" className={'rd-list-row'+(mode!=='start'?' rd-list-row-action':'')} onClick={()=>onStart(book)}><span className="rd-list-spine" aria-hidden="true" style={{background:readingColours(book).background}}/><span className="rd-list-text"><span className="rd-list-title">{readingTitle(book)}</span><span className="rd-quiet">{readingAuthor(book)}{book.status==='dnf'?' · weggelegt':!queue&&book.status==='want'?' · vorgemerkt':''}</span></span>{mode!=='start'&&<span className="rd-list-do">{words.label}</span>}</button>)}
      {found.total>found.books.length&&<span className="rd-quiet rd-list-more">Und {booksLabel(found.total-found.books.length)} mehr. Tippe einen Titel ein, um sie zu finden.</span>}
      {again.length>0&&<div className="rd-list rd-list-again"><span className="rd-quiet rd-list-head">Schon gelesen</span>
        {again.map(book=><button key={book.id} type="button" className="rd-list-row rd-list-row-action" onClick={()=>onAgain(book)}><span className="rd-list-spine" aria-hidden="true" style={{background:readingColours(book).background}}/><span className="rd-list-text"><span className="rd-list-title">{readingTitle(book)}</span><span className="rd-quiet">{readingAuthor(book)}</span><span className="rd-quiet rd-small">{shopStatus(book,books)}</span></span><span className="rd-list-do">{mode==='read'?'Weiteres Mal':'Noch einmal'}</span></button>)}</div>}
      {!found.books.length&&typedIsbn&&!found.known.length&&<button type="button" className="rd-primary rd-list-action" disabled={busy} onClick={()=>lookUp(typedIsbn)}>ISBN nachschlagen und {verb}</button>}
      {searchable&&!answer&&<button type="button" className={(found.books.length||again.length?'rd-secondary':'rd-primary')+' rd-list-action'} onClick={searchOnline}>Online suchen</button>}
    </div>
    {answer&&<div className="rd-list rd-hits">
      <span className="rd-quiet rd-list-head" role="status">{answer.state==='busy'?'Suche online …':answer.state==='offline'?'Ohne Internet geht die Suche nicht.':answer.hits.length?'Online gefunden':answer.known?'Online finde ich nur, was schon bei dir steht.':'Online finde ich dazu gerade nichts.'}</span>
      {answer.hits.map(hit=><ReadingHit key={hit.isbn+hit.title+hit.authors} hit={hit} label={words.label} onPick={picked=>onStartNew(picked.title,bookFromHit(picked))}/>)}
    </div>}
    {trimmed&&!typedIsbn&&!found.knownExact&&(!searchable||answer&&answer.state!=='busy')&&<button type="button" className={(answer?.hits.length||found.books.length||again.length?'rd-link rd-center':'rd-primary')} onClick={()=>onStartNew(trimmed)}>Nur „{trimmed}“ {verb}, ohne weitere Angaben</button>}
  </ReadingSheet>;
}

// How long the offer after finishing waits for an answer about the series once the book stands. After that it goes without.
const READING_SERIES_WAIT=1200;
const pause=ms=>new Promise(resolve=>{setTimeout(resolve,ms);});
function readingPages(book){const pages=readingBookPages(book);return pages?`${formatReadingNumber(pages)} Seiten`:'';}
// One book of the "Als Nächstes" list: start it, move it to the front, or take it off.
function ReadingQueuedSheet({book,place,total,tapped,onStart,onFirst,onRemove,onPast,onFix,onClose}){
  return <ReadingSheet title="Vorgemerkt" book={book} tapped={tapped} onClose={onClose}>
    <ReadingBookLine book={book} info={[readingPages(book),`Platz ${place} von ${total}`].filter(Boolean).join(', ')}/>
    <button type="button" className="rd-primary" onClick={()=>onStart(book)}>Jetzt anfangen</button>
    <div className="rd-aside rd-aside-close">
      {place>1&&<button type="button" className="rd-link" onClick={()=>onFirst(book)}>An den Anfang der Liste</button>}
      <button type="button" className="rd-link" onClick={()=>onRemove(book)}>Von der Liste nehmen</button>
      <span className="rd-quiet">Das Buch bleibt ungelesen in deinem Katalog.</span>
      <button type="button" className="rd-link" onClick={()=>onPast(book)}>Schon gelesen</button>
      <button type="button" className="rd-link" onClick={()=>onFix(book)}>Angaben ändern oder Buch löschen</button>
    </div>
  </ReadingSheet>;
}
// Shown right after a book went onto the shelf. When it was a volume of a series, the next one comes first and the first book
// of the list stands below it, so there is only ever one offer. Otherwise it is the first book of the list, one tap away.
function ReadingOfferSheet({offer:{volume,listed},done,onStart,onQueue,onQueueVolume,onClose}){
  // A volume that is not in the catalogue is drawn as a book all the same. Of a mere gap not even the title is known.
  const missing=volume?.state==='missing',book=volume?(missing?volume.title&&volume:volume.book):listed;
  const place=volume&&`${volumeLabel(volume.number)} von „${volume.series}“`;
  return <ReadingSheet title={volume?'So geht es weiter':'Als Nächstes'} onClose={onClose}>
    {done&&<p className="rd-quiet rd-note">„{done}“ steht im Regal.</p>}
    {!book&&<p className="rd-offer-gap"><strong>{place}</strong> ist nicht in deinem Katalog. Dort steht erst ein späterer Band.</p>}
    {book&&<div className="rd-offer"><ReadingCover book={book} small={true}/><div className="rd-offer-text">{place&&<span className="rd-quiet rd-small rd-over">{place}</span>}<span className="rd-offer-title">{readingTitle(book)}</span><span className="rd-quiet">{readingAuthor(book)}</span>{readingPages(book)&&<span className="rd-quiet">{readingPages(book)}</span>}{missing&&<span className="rd-quiet rd-small">Noch nicht in deinem Katalog.</span>}</div></div>}
    <div className="rd-now-actions">
      {book&&(missing?<button type="button" className="rd-primary" onClick={()=>onQueueVolume(volume)}>Vormerken</button>:<button type="button" className="rd-primary" onClick={()=>onStart(book)}>Jetzt anfangen</button>)}
      <span className="rd-offer-links">{volume?.state==='home'&&book.status!=='want'&&<button type="button" className="rd-link rd-center" onClick={()=>onQueue(book)}>Vormerken</button>}
        <button type="button" className="rd-link rd-center" onClick={onClose}>Später</button></span>
    </div>
    {volume&&listed&&<div className="rd-list rd-offer-listed"><span className="rd-quiet rd-list-head">Oder von deiner Liste</span>
      <button type="button" className="rd-list-row rd-list-row-action" onClick={()=>onStart(listed)}><span className="rd-list-spine" aria-hidden="true" style={{background:readingColours(listed).background}}/><span className="rd-list-text"><span className="rd-list-title">{readingTitle(listed)}</span><span className="rd-quiet">{readingAuthor(listed)}</span></span><span className="rd-list-do">Anfangen</span></button></div>}
  </ReadingSheet>;
}

// "Such eins aus": one suggestion at a time, with its reason. The order is drawn once when the sheet opens.
function ReadingPickSheet({books,onStart,onFirst,onClose}){
  const [draw]=useState(()=>nextPicks(books,Math.random()).map(pick=>({id:pick.book.id,reason:pick.reason})));
  const [turn,setTurn]=useState(0);
  // A book that was started or removed on another device in the meantime is no longer offered.
  const picks=draw.map(pick=>({...pick,book:books.find(book=>book.id===pick.id)})).filter(pick=>pick.book&&(pick.book.status==='want'||pick.book.status==='unread'));
  const pick=picks.length?picks[turn%picks.length]:null;
  const listed=upNext(books),place=pick?listed.indexOf(pick.book)+1:0;
  return <ReadingSheet title="Wie wäre es damit?" onClose={onClose}>
    {!pick&&<p className="rd-empty">Es gibt gerade kein Buch, das ich vorschlagen kann.</p>}
    {pick&&<>
      <div className="rd-pick" role="status">
        <div className="rd-pick-stage"><ReadingPickScene/><div key={pick.id} className="rd-pick-book"><ReadingCover book={pick.book}/></div></div>
        <span className="rd-offer-title">{readingTitle(pick.book)}</span>
        <span className="rd-quiet">{[readingAuthor(pick.book),readingPages(pick.book)].filter(Boolean).join(', ')}</span>
        <span className="rd-pick-why">{pick.reason}</span>
      </div>
      <div className="rd-pick-actions">
        <button type="button" className="rd-primary" onClick={()=>onStart(pick.book)}>Jetzt anfangen</button>
        {picks.length>1&&<button type="button" className="rd-secondary" onClick={()=>setTurn(turn+1)}>Anderer Vorschlag</button>}
        {place!==1&&<button type="button" className="rd-link rd-center" onClick={()=>onFirst(pick.book)}>{place?'An den Anfang der Liste':'Auf die Liste setzen'}</button>}
      </div>
    </>}
  </ReadingSheet>;
}
// The days of a month, with a sun on each one that was read on. A tap on a sun tells what was read.
const READING_WEEK=['Mo','Di','Mi','Do','Fr','Sa','So'];
function ReadingCalendar({calendar,label}){
  const [picked,setPicked]=useState('');
  const day=calendar.days.find(entry=>entry.date===picked&&entry.minutes);
  return <section className="rd-calendar" aria-label={`Lesetage im ${label}`}>
    <div className="rd-days">
      {READING_WEEK.map(name=><span key={name} className="rd-weekday" aria-hidden="true">{name}</span>)}
      {calendar.days.map(entry=>{
        const place={gridColumnStart:entry.day===1?calendar.lead+1:undefined},look='rd-day'+(entry.today?' rd-day-today':'')+(entry.ahead?' rd-day-ahead':'');
        return entry.minutes?<button key={entry.date} type="button" className={look+' rd-day-read'} style={place} aria-pressed={entry===day} aria-label={`${entry.name}, ${readingTimeLabel(entry.minutes)} gelesen`} onClick={()=>setPicked(entry===day?'':entry.date)}><ReadingSun/><span>{entry.day}</span></button>
          :<span key={entry.date} className={look} style={place} aria-current={entry.today?'date':undefined}><span>{entry.day}</span></span>;})}
    </div>
    <p className="rd-days-line" role="status">{day?<><strong>{day.name}</strong>{day.books.map(({book,minutes})=><span key={book.id}>{readingTitle(book)}, {readingTimeLabel(minutes)}</span>)}</>
      :<><span>{calendar.line}</span>{calendar.since&&<span className="rd-quiet rd-small">Gezählt seit dem {formatReadingDay(calendar.since)}.</span>}</>}</p>
  </section>;
}
// The look back at one month: its reading days, its books on the shelf, a few facts, and a way to the months before.
function ReadingMonthSheet({books,month,today,onMonth,onOpen,onClose}){
  const review=useMemo(()=>monthReview(books,month,today),[books,month,today]);
  const months=useMemo(()=>readingMonths(books,today),[books,today]);
  const calendar=useMemo(()=>readingCalendar(books,month,today),[books,month,today]);
  const totals=monthTotals(review,calendar),booksTime=monthBooksTime(review);
  const at=months.indexOf(month),older=months[at+1],newer=at>0?months[at-1]:'';
  const name=key=>monthReview(books,key,today).label;
  const facts=[];
  if(review.favourite)facts.push({key:'Am besten gefallen',book:review.favourite,detail:starsLabel(review.favourite.rating)});
  if(review.fastest)facts.push({key:'Am schnellsten gelesen',book:review.fastest.book,detail:review.fastest.days===1?'An einem Tag':`In ${formatReadingNumber(review.fastest.days)} Tagen`});
  return <ReadingSheet title={`Dein ${review.label}`} onClose={onClose}>
    {calendar&&<ReadingCalendar key={month} calendar={calendar} label={review.label}/>}
    <div className={'rd-month-sum'+(calendar?' rd-month-books':'')}>
      {totals.length>0&&<dl className="rd-totals">{totals.map(total=><div key={total.key}><dt>{total.label}</dt><dd>{total.parts.map(({value,unit},index)=><React.Fragment key={index}>{index>0&&' '}{value}{unit&&<small> {unit}</small>}</React.Fragment>)}</dd></div>)}</dl>}
      {!review.count&&<span className="rd-quiet">{review.running?'Noch kein Buch fertig gelesen.':'Kein Buch fertig gelesen.'}</span>}
      {review.comparison&&<span className="rd-quiet">{review.comparison}</span>}
      {booksTime&&<span className="rd-quiet">{booksTime}</span>}
    </div>
    {review.count>0&&<div className="rd-case rd-month-case"><ReadingCrown/><ReadingShelf books={review.books} onOpen={onOpen}/></div>}
    {facts.length>0&&<section className="rd-facts">{facts.map(fact=><div key={fact.key} className="rd-fact"><span className="rd-fact-spine" aria-hidden="true" style={{background:readingColours(fact.book).background}}/><div className="rd-fact-text"><span className="rd-quiet rd-small">{fact.key}</span><span className="rd-fact-value">{readingTitle(fact.book)}</span><span className="rd-quiet">{fact.detail}</span></div></div>)}</section>}
    {(older||newer)&&<div className="rd-month-nav">
      {older?<button type="button" className="rd-link" onClick={()=>onMonth(older)}>‹ {name(older)}</button>:<span/>}
      {newer&&<button type="button" className="rd-link" onClick={()=>onMonth(newer)}>{name(newer)} ›</button>}
    </div>}
  </ReadingSheet>;
}

const READING_KEPT='Auf diesem Gerät bleiben deine Bücher gespeichert, auch wenn du die App länger nicht öffnest.';
const READING_SYNC_SHORT={offline:'Abgleich wartet auf Verbindung',busy:'Abgleich wird gleich wiederholt',unsaved:'Abgleich wartet',auth:'Dropbox neu verbinden',scope:'Dropbox-Berechtigung fehlt'};
function readingSyncTime(iso,today){
  const at=iso?new Date(iso):null;
  if(!at||Number.isNaN(at.getTime()))return '';
  const clock=`${String(at.getHours()).padStart(2,'0')}:${String(at.getMinutes()).padStart(2,'0')}`;
  return localISODate(at)===today?`heute um ${clock}`:`am ${formatReadingDay(localISODate(at))} um ${clock}`;
}
function readingSyncLine(sync,today,atRisk){
  if(!sync.connected)return atRisk?'Bücher noch nicht geschützt':'Mit Dropbox abgleichen';
  if(sync.phase==='syncing')return 'Gleiche mit Dropbox ab …';
  if(sync.phase==='error')return READING_SYNC_SHORT[sync.error]||'Abgleich hat nicht geklappt';
  const when=readingSyncTime(sync.syncedAt,today);
  return when?`Mit Dropbox abgeglichen, ${when}`:'Mit Dropbox verbunden';
}
// Safari clears a website that is not used for a while; the app on the Home Screen is spared, but starts with its own empty library.
function ReadingHomeScreenHint(){
  return <div className="rd-keep"><h3 className="rd-h3">Am sichersten: die App auf dem Home-Bildschirm</h3>
    <p className="rd-quiet">Dort räumt Safari nichts weg. Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“. Die neue App ist zuerst leer. Verbinde sie auch mit Dropbox, dann kommen deine Bücher dazu.</p></div>;
}
function ReadingSyncSheet({sync,message,today,protection,atRisk,onClose}){
  const [leaving,setLeaving]=useState(false);
  const when=readingSyncTime(sync.syncedAt,today);
  if(!sync.connected&&atRisk)return <ReadingSheet title="Bücher schützen" onClose={onClose}>
    <p className="rd-quiet">Deine Bücher liegen nur hier in Safari. Safari darf sie löschen, wenn du Safari an sieben Tagen benutzt, ohne in dieser App etwas anzutippen.</p>
    <p className="rd-quiet">Mit Dropbox hast du eine zweite Kopie, und alle deine Geräte zeigen dieselben Bücher. Du meldest dich einmal an und kommst danach hierher zurück. Die App sieht in deiner Dropbox nur ihren eigenen Ordner.</p>
    <button type="button" className="rd-primary" onClick={()=>sync.connect()}>Mit Dropbox verbinden</button>
    <ReadingHomeScreenHint/>
  </ReadingSheet>;
  if(!sync.connected)return <ReadingSheet title="Abgleich mit Dropbox" onClose={onClose}>
    <p className="rd-quiet">Dein Katalog und diese Ansicht zeigen dann auf allen Geräten dieselben Bücher. Die Bibliothek liegt als eine Datei in deiner Dropbox, im eigenen Ordner dieser App. Auf andere Dateien hat die App keinen Zugriff.</p>
    <p className="rd-quiet">Du meldest dich einmal bei Dropbox an und kommst danach hierher zurück.</p>
    <button type="button" className="rd-primary" onClick={()=>sync.connect()}>Mit Dropbox verbinden</button>
    {protection==='kept'&&<p className="rd-quiet">{READING_KEPT}</p>}
  </ReadingSheet>;
  const needsSignIn=sync.phase==='error'&&(sync.error==='auth'||sync.error==='scope');
  return <ReadingSheet title="Abgleich mit Dropbox" onClose={onClose}>
    <p className="rd-quiet" role="status">{sync.phase==='syncing'?'Gleiche gerade ab …':sync.phase==='error'?message(sync.error):when?`Alles abgeglichen, zuletzt ${when}.`:'Verbunden. Der erste Abgleich steht noch aus.'}</p>
    {sync.phase==='error'&&when&&<p className="rd-quiet">Zuletzt abgeglichen {when}.</p>}
    {needsSignIn&&sync.error==='auth'?<button type="button" className="rd-primary" onClick={()=>sync.connect()}>Dropbox neu verbinden</button>:<button type="button" className="rd-primary" aria-disabled={sync.phase==='syncing'} onClick={()=>{if(sync.phase!=='syncing')sync.syncNow();}}>Jetzt abgleichen</button>}
    {protection==='kept'&&<p className="rd-quiet">{READING_KEPT}</p>}
    {protection==='may-be-cleared'&&<p className="rd-quiet">Safari darf die Bücher auf diesem Gerät löschen, wenn du die App länger nicht benutzt. Was abgeglichen ist, bleibt in Dropbox. Dann verbindest du Dropbox einfach neu.</p>}
    {leaving?<div className="rd-confirm"><p className="rd-quiet">Die Bücher bleiben auf diesem Gerät und in Dropbox. Sie werden nur nicht mehr abgeglichen.</p><button type="button" className="rd-secondary" onClick={()=>{sync.disconnect();onClose();}}>Wirklich trennen</button></div>:<button type="button" className="rd-link rd-center" onClick={()=>setLeaving(true)}>Dropbox trennen</button>}
    {protection==='may-be-cleared'&&<ReadingHomeScreenHint/>}
  </ReadingSheet>;
}

const READING_NEXT_SHOWN=4;
// Where a book stands at home, as far as the catalogue knows.
function readingPlace(book){
  const place=book?.location;
  if(!place)return '';
  if(typeof place==='string')return place.trim();
  return [place.room,place.bookcase,place.shelf&&`Fach ${place.shelf}`,place.box&&`Kiste ${place.box}`].map(part=>String(part||'').trim()).filter(Boolean).join(', ');
}
const READING_NO_BARCODE='Das ist kein Buch-Barcode. Halte die Kamera auf den Strichcode mit der ISBN.';
const READING_VERDICT_ICONS={
  owned:<path d="M5 10.5l3.2 3.2L15 7"/>,
  edition:<><rect x="3.5" y="6.5" width="8.5" height="10" rx="1"/><path d="M8 6.5V4.5a1 1 0 0 1 1-1h6.5a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H12"/></>,
  listed:<path d="M6 3.5h8v13l-4-3-4 3z"/>,
  new:<path d="M10 4.5v11M4.5 10h11"/>,
};
const READING_FREEZE_LOOK={wrap:'rd-field',label:'rd-label',input:'rd-input',primary:'rd-primary',secondary:'rd-secondary',link:'rd-link',quiet:'rd-quiet'};
// The book freeze: the bar, what was just unwrapped, a slip, the surprises, the wishlist, and the dates at the end.
function ReadingFreezeSheet({freeze,gifts,wishes,tools,onClose}){
  const words=FREEZE_WORDS.de,look=READING_FREEZE_LOOK,running=freeze.phase==='running',on=freeze.phase!=='off';
  const [wishing,setWishing]=useState(false),opened=useUnwrapped(gifts);
  return <ReadingSheet title={words.title} onClose={onClose}>
    <div className="rd-stack rd-freeze-sheet">
      {on&&<FreezeSummary freeze={freeze} gifts={gifts} german/>}
      {on&&<GiftReveal gifts={opened} words={words}/>}
      {running&&<button type="button" className="rd-secondary" onClick={tools.logSlip}>{words.log}</button>}
      <SlipRows freeze={freeze} onUndo={tools.undoSlip} words={words} look={look} german/>
      {on&&gifts&&<FreezeSurprises freeze={freeze} gifts={gifts} opened={opened} words={words}/>}
      <div className="rd-freeze-part"><h3 className="rd-h2">{words.wishes}</h3>
        {wishing?<WishForm onAdd={wish=>{tools.addWish(wish);setWishing(false);}} words={words} look={look}/>:<button type="button" className="rd-primary" onClick={()=>setWishing(true)}>Buch wünschen</button>}
        <WishRows wishes={wishes} canMove={!running} onMove={tools.moveWish} onRemove={tools.removeWish} words={words} look={look} german/></div>
      <div className="rd-freeze-part"><FreezeDates freeze={freeze} onChange={tools.setDates} words={words} look={look}/>
        <button type="button" className="rd-timer-switch" role="switch" aria-checked={on} onClick={()=>tools.setDates({on:!on})}><span>{words.on}</span><i aria-hidden="true"/></button></div>
    </div>
  </ReadingSheet>;
}
// Bookshop check: scan the barcode of the book in your hand, or type, and see at once whether it is already in the catalogue.
// A book with a known ISBN is answered without the network, so it also works in a shop with no reception.
function ReadingShopSheet({books,Scanner,onLookupIsbn,onQueueIsbn,onQueueNew,onWish,onOpen,onClose}){
  const [query,setQuery]=useState('');const [scanning,setScanning]=useState(Boolean(Scanner));const [busy,setBusy]=useState(false);const [note,setNote]=useState('');
  const [checked,setChecked]=useState(null);
  const busyRef=useRef(false);
  const trimmed=query.trim();
  const typedIsbn=/^[\d\s-]{9,}[\dxX]$/.test(trimmed)&&isValidISBN(normalizeISBN(trimmed))?normalizeISBN(trimmed):'';
  const result=useMemo(()=>checked?shopCheck(books,checked):null,[books,checked]);
  const found=useMemo(()=>checked||typedIsbn?{total:0,books:[]}:shopSearch(books,trimmed),[books,checked,typedIsbn,trimmed]);
  async function check(code){
    if(busyRef.current)return;
    const first=shopCheck(books,{isbn:code});
    if(!first.isbn){setNote(READING_NO_BARCODE);return;}
    setScanning(false);setNote('');
    if(first.same.length){setChecked({isbn:first.isbn,title:'',authors:'',looked:false});return;}
    busyRef.current=true;setBusy(true);setChecked(null);setNote('Suche das Buch …');
    let meta=null;
    const offline=navigator.onLine===false;
    if(!offline)try{meta=await onLookupIsbn(first.isbn);}catch{meta=null;}
    busyRef.current=false;setBusy(false);setNote('');
    const title=String(meta?.title||'').trim();
    setChecked({isbn:first.isbn,title,authors:String(meta?.authors||'').trim(),looked:true,offline});
  }
  async function list(){
    if(busyRef.current)return;
    busyRef.current=true;setBusy(true);setNote('');
    let done=null;
    try{done=await onQueueIsbn(checked.isbn);}catch{done=null;}
    busyRef.current=false;setBusy(false);
    if(done?.state==='started')onClose();
    else setNote('Das Buch ließ sich nicht vormerken. Tippe den Titel ein und setze es so auf die Liste.');
  }
  function again(){setChecked(null);setQuery('');setNote('');setScanning(Boolean(Scanner));}
  const mine=result?[...result.same,...result.other]:[];
  return <ReadingSheet title="Habe ich das Buch?" onClose={onClose}>
    {!checked&&<label className="rd-field"><span className="rd-label">ISBN, Titel oder Autor</span><input className="rd-input" type="search" value={query} autoComplete="off" autoCorrect="off" enterKeyHint="search" onChange={event=>{setQuery(event.target.value);setNote('');}}/></label>}
    {!checked&&Scanner&&<button type="button" className="rd-secondary" aria-pressed={scanning} onClick={()=>{setScanning(on=>!on);setNote('');}}><svg aria-hidden="true" width="22" height="18" viewBox="0 0 22 18" stroke="currentColor" strokeWidth="2"><path d="M2 2v14M6 2v14M9 2v14M13 2v14M16 2v14M20 2v14"/></svg>{scanning?'Kamera schließen':'Barcode scannen'}</button>}
    {!checked&&Scanner&&scanning&&<div className="rd-scan"><Scanner active={scanning&&!busy} minimal={true} onDetected={code=>check(code)} onInvalidDetected={()=>setNote(READING_NO_BARCODE)} onStop={()=>setScanning(false)} onUnavailable={()=>{setScanning(false);setNote('Die Kamera lässt sich nicht starten. Erlaube den Kamerazugriff im Browser oder tippe ISBN oder Titel ein.');}}/></div>}
    {note&&<p className="rd-quiet rd-note" role="status">{note}</p>}
    {result&&<div className={'rd-verdict rd-verdict-'+result.verdict} role="status">
      <div className="rd-verdict-head"><span className="rd-verdict-badge" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{READING_VERDICT_ICONS[result.verdict]}</svg></span><h3>{shopHeadline(result.verdict,Boolean(checked.title))}</h3></div>
      {!result.same.length&&<p className="rd-verdict-book">{mine.length>0&&<span className="rd-verdict-label">Im Laden</span>}{checked.title?<><span>„{checked.title}“</span>{checked.authors&&<span className="rd-quiet">{checked.authors}</span>}</>:<span>ISBN {checked.isbn}</span>}</p>}
      {!result.same.length&&mine.length>0&&<span className="rd-verdict-label rd-verdict-rule">Bei dir</span>}
      {mine.map(book=><button key={book.id} type="button" className="rd-shop-row" onClick={event=>onOpen(book,event.currentTarget)}><span className="rd-shop-cover" aria-hidden="true" style={{background:readingColours(book).background}}/><span className="rd-list-text"><span className="rd-list-title">{readingTitle(book)}</span><span className="rd-quiet">{readingAuthor(book)}</span><span className="rd-shop-state">{shopStatus(book,books)}</span>{readingPlace(book)&&book.status!=='want'&&<span className="rd-quiet">Steht hier: {readingPlace(book)}</span>}</span><ReadingArrow/></button>)}
      {result.verdict==='new'&&checked.looked&&!checked.title&&<p className="rd-quiet">{checked.offline?'Ohne Internet finde ich zu dieser ISBN keinen Titel.':'Zu dieser ISBN finde ich gerade keinen Titel.'} Eine andere Ausgabe erkenne ich nur am Titel, tippe ihn dafür ein.</p>}
      {result.verdict==='new'&&checked.title&&<p className="rd-quiet">Weder diese noch eine andere Ausgabe steht in deinem Katalog.</p>}
    </div>}
    {result&&<div className="rd-now-actions">
      {result.verdict==='new'&&<button type="button" className="rd-primary" disabled={busy} onClick={onWish?()=>onWish({title:checked.title||`ISBN ${checked.isbn}`,author:checked.authors}):list}>{onWish?FREEZE_WORDS.de.addWish:'Auf die Liste setzen'}</button>}
      <button type="button" className={result.verdict==='new'?'rd-link rd-center':'rd-primary'} onClick={again}>Nächstes Buch prüfen</button>
    </div>}
    {!checked&&trimmed&&<div className="rd-list">
      {typedIsbn?<button type="button" className="rd-primary rd-list-action" disabled={busy} onClick={()=>check(typedIsbn)}>ISBN prüfen</button>:<>
        <span className="rd-quiet rd-list-head">{found.total?`${booksLabel(found.total)} in deinem Katalog`:'Kein Buch mit diesem Titel oder Autor in deinem Katalog.'}</span>
        {found.books.map(book=><button key={book.id} type="button" className="rd-shop-row rd-shop-row-line" onClick={event=>onOpen(book,event.currentTarget)}><span className="rd-shop-cover" aria-hidden="true" style={{background:readingColours(book).background}}/><span className="rd-list-text"><span className="rd-list-title">{readingTitle(book)}</span><span className="rd-quiet">{readingAuthor(book)}</span><span className="rd-shop-state">{shopStatus(book,books)}</span></span><ReadingArrow/></button>)}
        {found.total>found.books.length&&<span className="rd-quiet rd-list-more">Und {booksLabel(found.total-found.books.length)} mehr. Tippe genauer, um sie zu finden.</span>}
        {!found.total&&(/^[\d\s-]+[xX]?$/.test(trimmed)?<span className="rd-quiet">Eine ISBN hat 10 oder 13 Ziffern und steht meist über dem Strichcode.</span>:<button type="button" className="rd-primary rd-list-action" onClick={()=>onWish?onWish({title:trimmed}):onQueueNew(trimmed)}>„{trimmed}“ auf die {onWish?'Wunschliste':'Liste'} setzen</button>)}
      </>}
    </div>}
  </ReadingSheet>;
}

// A picture to share, in the two shapes social apps take. It is drawn when the sheet opens and when the shape changes, so that "Teilen" can hand it over within the tap.
// `draw(canvas,shape)` paints it and may give back {cut:true} when not everything found room; `words` are the letters it needs.
const READING_PICTURE_SHAPES=[{id:'post',label:'Beitrag',hint:'Hochformat 4:5, für den Feed.'},{id:'story',label:'Story',hint:'Hochformat 9:16, oben und unten bleibt Platz für die Bedienelemente der App.'}];
function ReadingPictureSheet({title,shareTitle,alt,words,draw,fileName,cutHint='',onClose}){
  const [shape,setShape]=useState('post');
  const [picture,setPicture]=useState(null);
  const [failed,setFailed]=useState(false);
  const [unsent,setUnsent]=useState(false);
  useEffect(()=>{
    let gone=false,url='';
    setPicture(null);setFailed(false);setUnsent(false);
    (async()=>{
      try{
        await loadPictureFonts(words);
        const canvas=document.createElement('canvas');
        const cut=!!draw(canvas,shape)?.cut;
        // JPEG, because the fine grain of the paper makes a PNG several megabytes large and social apps turn pictures into JPEG anyway.
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));
        if(gone)return;
        if(!blob)throw new Error('no picture');
        const name=fileName(shape);
        const file=typeof File==='function'?new File([blob],name,{type:'image/jpeg'}):null;
        url=URL.createObjectURL(blob);
        setPicture({url,file,name,cut,shareable:!!file&&typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[file]})});
      }catch(error){if(!gone)setFailed(true);}
    })();
    return()=>{gone=true;if(url)URL.revokeObjectURL(url);};
  },[draw,words,fileName,shape]);
  async function share(){
    setUnsent(false);
    try{await navigator.share({files:[picture.file],title:shareTitle});}
    catch(error){if(error?.name!=='AbortError')setUnsent(true);}
  }
  const size=YEAR_PICTURE_FORMATS[shape],current=READING_PICTURE_SHAPES.find(entry=>entry.id===shape);
  return <ReadingSheet title={title} onClose={onClose}>
    <div className="rd-seg" role="group" aria-label="Format des Bildes">
      {READING_PICTURE_SHAPES.map(entry=><button key={entry.id} type="button" aria-pressed={shape===entry.id} onClick={()=>setShape(entry.id)}>{entry.label}</button>)}
    </div>
    <div className={'rd-picture rd-picture-'+shape} style={{aspectRatio:`${size.width} / ${size.height}`,'--rd-ratio':size.width/size.height}}>
      {picture?<img src={picture.url} alt={alt}/>:<p className="rd-quiet" role="status">{failed?'Das Bild ließ sich nicht zeichnen. Schließe das Blatt und versuche es noch einmal.':'Das Bild wird gezeichnet …'}</p>}
    </div>
    <p className="rd-quiet rd-centered rd-picture-hint">{current.hint}</p>
    {picture?.cut&&cutHint&&<p className="rd-quiet rd-centered" role="status">{cutHint}</p>}
    {unsent&&<p className="rd-quiet" role="status">Teilen hat nicht geklappt. Sichere das Bild und verschicke es selbst.</p>}
    {picture&&<div className="rd-now-actions">
      {picture.shareable&&<button type="button" className="rd-primary" onClick={share}>Teilen</button>}
      <a className={picture.shareable?'rd-link rd-center':'rd-primary rd-download'} href={picture.url} download={picture.name}>Bild sichern</a>
    </div>}
  </ReadingSheet>;
}
// The year as a picture.
function ReadingYearPictureSheet({books,year,onClose}){
  const review=useMemo(()=>yearReview(books,year),[books,year]);
  const draw=useCallback((canvas,shape)=>{drawYearPicture(canvas,{year,books:readInYear(books,year),count:review.count,facts:yearPictureFacts(review),months:yearPictureMonths(books,year),colours:readingPictureColours,title:readingTitle,format:shape});},[books,review,year]);
  const fileName=useCallback(shape=>`lesejahr-${year}${shape==='story'?'-story':''}.jpg`,[year]);
  const summary=`${booksLabel(review.count)}${review.pages>0?`, ${formatReadingNumber(review.pages)} Seiten`:''}`;
  return <ReadingPictureSheet title={`Dein Lesejahr ${year}`} shareTitle={`Mein Lesejahr ${year}`} alt={`Bild deines Lesejahrs ${year}: ${summary}, dazu alle gelesenen Bücher im Regal und die Bücher je Monat.`} draw={draw} fileName={fileName} onClose={onClose}/>;
}
// A kept sentence as a picture: the cover of its book with a window on the sea. A title or an author that is not known yet is left out, not made up.
function ReadingQuotePictureSheet({book,quote,onClose}){
  const title=readingTitle(book)==='Buch ohne Titel'?'':readingTitle(book),author=String(book.authors||'').trim(),{background,color}=readingColours(book),{text,page=''}=quote;
  const draw=useCallback((canvas,shape)=>drawQuotePicture(canvas,{text,title,author,page,colours:{background,color},format:shape}),[text,title,author,page,background,color]);
  const fileName=useCallback(shape=>quotePictureName(title,shape),[title]);
  return <ReadingPictureSheet title="Satz als Bild" shareTitle={title?`Ein Satz aus ${title}`:'Ein Satz aus einem Buch'} alt={`Bild mit dem Satz: ${text}${title||author?` Aus ${[title,author].filter(Boolean).join(' von ')}.`:''}`} words={`${text} ${title} ${author}`} draw={draw} fileName={fileName} cutHint="Der Satz ist zu lang für ein Bild und endet dort mit drei Punkten." onClose={onClose}/>;
}

// Books in progress, two to a shelf. An odd last book gets a row of its own.
function readingRows(books){const rows=[];for(let index=0;index<books.length;index+=2)rows.push(books.slice(index,index+2));return rows;}
// One book in progress. Standing on the shared shelf (stand) the column is narrow, so the time since the start is written shorter.
function ReadingNowCard({book,today,stand=false,onFinish,onEdit,onQuote}){
  const since=startedAgo(book.startedAt,today,stand),mine=latestTime(book),spent=readMinutesOf(mine);
  return <article className={'rd-now'+(stand?' rd-now-stand':'')}>
    <div className="rd-now-cover"><button type="button" className="rd-cover-button" data-book={book.id} onClick={event=>onEdit(book,event.currentTarget)} aria-label={`${readingTitle(book)} aufschlagen`}><ReadingCover book={book}/></button><button type="button" className="rd-quote-knob" onClick={()=>onQuote(book)} aria-label={`Satz aus ${readingTitle(book)} festhalten`}><svg aria-hidden="true" width="18" height="14" viewBox="0 0 18 14" fill="currentColor"><path d="M1 13.2 3.2 1h4.6L5 13.2zM10 13.2 12.2 1h4.6L14 13.2z"/></svg></button></div>
    <div className="rd-now-side">
      <div className="rd-now-text"><h2>{readingTitle(book)}</h2><span className="rd-quiet">{readingAuthor(book)}</span>{since&&<span className="rd-since">{since}</span>}{mine.nth>1&&<span className="rd-quiet">{nthLabel(mine.nth)}</span>}{spent>0&&<span className="rd-quiet">{readingTimeLabel(spent)} gelesen</span>}</div>
      <div className="rd-now-actions"><button type="button" className="rd-primary rd-compact" onClick={()=>onFinish(book)}>Fertig gelesen</button><button type="button" className="rd-link rd-center" onClick={()=>onEdit(book)} aria-label={`${readingTitle(book)} ändern`}>Ändern</button></div>
    </div>
  </article>;
}
function ReadingNow({books,settings,freeze,gifts,periods,sync,newYear,atRisk,onFinish,onEdit,onQuote,onStart,onOpenStart,onOpenTimer,onOpenQueue,onOpenQueued,onOpenPick,onOpenMonth,onOpenShop,onGoRead,onGoGoal,onOpenCatalog,onOpenSync,onOpenFreeze}){
  const {today,year,isDecember,goalYear}=periods;
  const reading=currentlyReading(books);
  const [allNext,setAllNext]=useState(false);
  // With nothing in progress the first book of the list takes the place of the current book.
  const next=upNext(books);const free=!reading.length&&next.length>0;const head=free?next[0]:null;
  const rest=free?next.slice(1):next;const shown=allNext||rest.length<=READING_NEXT_SHOWN?rest:rest.slice(0,READING_NEXT_SHOWN-1);
  const mine=readInYear(books,year);
  const goal=readingGoalFor(settings,year);
  const nextGoal=isDecember?readingGoalFor(settings,goalYear):0;
  const canPick=pickPool(books).length>1;
  const lookBack=lookBackMonth(books,today),month=lookBack?monthReview(books,lookBack,today):null;
  const days=lookBack?readingCalendar(books,lookBack,today):null;
  // Once the days are kept, the card speaks of them alone, so that no second reading time of the month stands beside them.
  const monthTime=days?days.label:month?.time.label?`${month.time.label} Lesezeit`:'';
  // In the first days of January the books of the old year say goodbye, then the places for the new goal are free.
  const leaving=newYear.stage==='sail',shownYear=leaving?year-1:year,shownBooks=leaving?readInYear(books,shownYear):mine,shownGoal=leaving?readingGoalFor(settings,shownYear):goal;
  const askGoal=newYear.stage!==''&&!leaving&&!goal;
  const hero=<ReadingHero colours={shownBooks.map(book=>readingColours(book).background)} open={reading.length>0} goal={newYear.stage==='done'?goal:0} farewell={newYear.stage?{stage:newYear.stage,year,onNext:newYear.next}:null}/>;
  const pace=leaving?`Auf Wiedersehen, ${shownYear}!`:goal?goalProgress({goal,done:mine.length,year,today}).plan:'';
  return <div className="rd-page rd-page-now">
    <div className="rd-head">
    <div className="rd-top"><span className="rd-brand">The Stacks</span>{onOpenShop&&<button type="button" className="rd-round rd-shop" onClick={onOpenShop} aria-label="Im Buchladen prüfen, ob du ein Buch schon hast"><svg aria-hidden="true" width="24" height="20" viewBox="0 0 24 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 3v14M7 3v14M10.5 3v14M14 3v6M17.5 3v4M21 3v3"/><circle cx="17.5" cy="14" r="3.6"/><path d="m20.2 16.8 2.3 2.3"/></svg></button>}</div>
    {/* With a book in progress the window is the way into the reading timer; the little sign hanging in it says so. */}
    {onOpenTimer&&reading.length>0
      ?<button type="button" className="rd-hero rd-hero-button" onClick={onOpenTimer} aria-label="Lesezeit starten">{hero}<span className="rd-hero-sign" aria-hidden="true">Lesezeit</span></button>
      :hero}
    {/* The drawing shows the books of this year, the plate under it says how many they are. */}
    <button type="button" key={shownYear} className={'rd-yearline'+(newYear.stage==='year'?' rd-plate-turn':'')} onClick={askGoal?onGoGoal:onGoRead}>
      {askGoal?<><strong>Ziel für {year} festlegen</strong><span className="rd-quiet rd-pace">Wie viele Bücher sollen es werden?</span></>:<>
      <span>{shownYear} gelesen: <strong>{shownGoal?`${formatReadingNumber(shownBooks.length)} von ${shownGoal===1?'1 Buch':`${formatReadingNumber(shownGoal)} Büchern`}`:booksLabel(shownBooks.length)}</strong></span>
      {pace&&<span className="rd-quiet rd-pace">{pace}</span>}</>}
    </button>
    </div>
    {freeze.phase!=='off'&&<button type="button" className="rd-freeze" onClick={onOpenFreeze}><FreezeSummary freeze={freeze} gifts={gifts} parcel german/></button>}
    <h1 className="rd-h1 rd-hero-title">Ich lese gerade</h1>
    {!reading.length&&!free&&<p className="rd-empty rd-centered">Kein Buch angefangen. Such dir eins aus deinem Katalog aus.</p>}
    {free&&<div className="rd-stack rd-stack-free">
      <p className="rd-empty rd-centered">Gerade kein Buch angefangen.</p>
      <article className="rd-now">
        {/* The promoted book is still a book of the list: its cover opens the same sheet as a row, so it can be taken off. */}
        <button type="button" className="rd-cover-button" data-book={head.id} onClick={event=>onOpenQueued(head,event.currentTarget)} aria-label={`${readingLabel(head)}, vorgemerkt. Von der Liste nehmen`}><ReadingCover book={head}/></button>
        <div className="rd-now-side">
          <div className="rd-now-text"><span className="rd-quiet rd-over">Als Nächstes</span><h2>{readingTitle(head)}</h2><span className="rd-quiet">{readingAuthor(head)}</span>{readingPages(head)&&<span className="rd-quiet">{readingPages(head)}</span>}</div>
          <div className="rd-now-actions"><button type="button" className="rd-primary rd-compact" onClick={()=>onStart(head)}>Jetzt anfangen</button><button type="button" className="rd-link rd-center" onClick={onOpenStart}>Anderes Buch</button></div>
        </div>
      </article>
    </div>}
    {/* Two books at a time stand side by side on one shelf board. A single book, or the odd one out, keeps the wide card. */}
    {readingRows(reading).map(row=>row.length===2
      ?<div key={row[0].id} className="rd-pair">{row.map(book=><ReadingNowCard key={book.id} book={book} today={today} stand onFinish={onFinish} onEdit={onEdit} onQuote={onQuote}/>)}</div>
      :<ReadingNowCard key={row[0].id} book={row[0]} today={today} onFinish={onFinish} onEdit={onEdit} onQuote={onQuote}/>)}
    {!free&&<div className="rd-stack">
      <button type="button" className="rd-add" onClick={onOpenStart}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 3v12M3 9h12"/></svg>Buch anfangen</button>
    </div>}
    <section className="rd-next" aria-label={free?'Danach':'Als Nächstes'}>
      <div className="rd-headrow rd-next-head"><h2 className="rd-h2 rd-next-title">{free?'Danach':'Als Nächstes'}</h2>{canPick?<button type="button" className="rd-pickme" onClick={onOpenPick}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="M8 1.2l1.7 4.6 4.9.2-3.8 3 1.3 4.8L8 11.1l-4.1 2.7L5.2 9 1.4 6l4.9-.2z"/></svg>Such eins aus</button>:rest.length>0&&<span className="rd-quiet">{booksLabel(rest.length)}</span>}</div>
      {!rest.length&&<p className="rd-quiet rd-next-empty">{free?'Sonst steht nichts auf der Liste.':'Noch nichts vorgemerkt.'}</p>}
      {rest.length>0&&<ol className="rd-next-list">{shown.map(book=><li key={book.id} className="rd-next-row">
        <button type="button" className="rd-list-row rd-next-book" data-book={book.id} onClick={event=>onOpenQueued(book,event.currentTarget)}><span className="rd-list-spine" aria-hidden="true" style={{background:readingColours(book).background}}/><span className="rd-list-text"><span className="rd-list-title">{readingTitle(book)}</span><span className="rd-quiet">{readingAuthor(book)}</span></span></button>
        <button type="button" className="rd-link rd-next-start" onClick={()=>onStart(book)} aria-label={`${readingTitle(book)} anfangen`}>Anfangen</button>
      </li>)}</ol>}
      <div className="rd-next-foot">
        <button type="button" className="rd-link rd-next-add" onClick={onOpenQueue}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 3v12M3 9h12"/></svg>Buch vormerken</button>
        {rest.length>shown.length&&<button type="button" className="rd-link rd-next-all" onClick={()=>setAllNext(true)}>Alle {formatReadingNumber(rest.length)} zeigen</button>}
      </div>
    </section>
    {month&&<button type="button" className="rd-month" onClick={()=>onOpenMonth(lookBack)}>
      <ReadingMonthStack colours={month.books.map(book=>readingColours(book).background)}/>
      <span className="rd-month-text"><span className="rd-month-name">{month.label}</span>{month.count>0?<><strong>{booksLabel(month.count)}{month.running?' bisher':''}</strong><span className="rd-quiet">{month.comparison||(month.pages>0?`${formatReadingNumber(month.pages)} Seiten`:monthTime?'':'Monat ansehen')}</span>{monthTime&&<span className="rd-quiet">{monthTime}</span>}</>:<><strong>{days?.label}</strong><span className="rd-quiet">{readingTimeLabel(days?.minutes)} Lesezeit</span></>}</span>
      <svg aria-hidden="true" width="12" height="20" viewBox="0 0 12 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3l7 7-7 7"/></svg>
    </button>}
    <div className="rd-foot">
    {isDecember&&<button type="button" className="rd-link rd-goalhint" onClick={onGoGoal}>{nextGoal?`Ziel für ${goalYear}: ${booksLabel(nextGoal)}`:`Ziel für ${goalYear} festlegen`}</button>}
    <button type="button" className="rd-link rd-catalog" onClick={onOpenCatalog}>Ganzen Katalog öffnen</button>
    {freeze.phase==='off'&&<button type="button" className="rd-link rd-catalog" onClick={onOpenFreeze}>{FREEZE_WORDS.de.open}</button>}
    {sync?.available&&<button type="button" className={'rd-link rd-sync'+(sync.phase==='error'||atRisk?' rd-sync-problem':'')} onClick={onOpenSync}>{readingSyncLine(sync,today,atRisk)}</button>}
    </div>
    <ReadingVignette/>
  </div>;
}

// What the search on the "Gelesen" page finds: read books first, below them the rest of the catalogue.
function ReadingFound({books,query,onOpen}){
  const found=useMemo(()=>ownSearch(books,query),[books,query]);
  const rows=list=>list.map(book=><button key={book.id} type="button" className="rd-list-row rd-found-row" data-book={book.id} onClick={event=>onOpen(book,event.currentTarget)}><span className="rd-list-spine" aria-hidden="true" style={{background:readingColours(book).background}}/><span className="rd-list-text"><span className="rd-list-title">{readingTitle(book)}</span><span className="rd-quiet">{readingAuthor(book)}</span><span className="rd-quiet rd-small">{shopStatus(book,books)}</span></span><ReadingArrow/></button>);
  return <>
    <p className="rd-quiet rd-found-count" role="status">{found.total?`${booksLabel(found.total)} gefunden`:'Kein Buch mit diesem Titel oder Autor.'}</p>
    {found.read.length>0&&<section className="rd-list" aria-label="Gelesen">{rows(found.read)}</section>}
    {found.other.length>0&&<section className="rd-list" aria-label="Noch nicht gelesen"><h2 className="rd-h2 rd-found-head">Noch nicht gelesen</h2>{rows(found.other)}</section>}
    {found.more>0&&<p className="rd-quiet">Und {booksLabel(found.more)} mehr. Tippe genauer, um sie zu finden.</p>}
  </>;
}
function ReadingRead({books,today,search,onSearch,onOpen,onOpenWords,onOpenPast}){
  const shelves=readingShelves(books);
  const kept=useMemo(()=>keptWords(books),[books]),daily=quoteOfTheDay(books,today);
  const spineId=book=>'rd-spine-'+readingKey(book);
  return <div className="rd-page rd-page-read">
    <div className="rd-headrow"><h1 className="rd-h1">Gelesen</h1>{shelves.total>0&&<span className="rd-quiet rd-count">{booksLabel(shelves.total)}</span>}</div>
    {shelves.total>0&&<form role="search" onSubmit={event=>{event.preventDefault();document.activeElement?.blur();}}><input className="rd-input rd-search" type="search" value={search} placeholder="Titel oder Autor suchen" aria-label="Titel oder Autor suchen" autoComplete="off" autoCorrect="off" enterKeyHint="search" onChange={event=>onSearch(event.target.value)}/></form>}
    {search.trim()&&shelves.total>0?<ReadingFound books={books} query={search} onOpen={onOpen}/>:<>
    <button type="button" className="rd-link rd-past-add" onClick={onOpenPast}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 3v12M3 9h12"/></svg>Gelesenes Buch eintragen</button>
    {!shelves.total&&<><p className="rd-empty">Noch kein Buch im Regal. Sobald du eins fertig gelesen hast, steht es hier.</p><div className="rd-case" aria-hidden="true"><ReadingCrown/><div className="rd-shelf rd-shelf-empty"/><ReadingPlant side="left"/><ReadingPlant side="right"/></div></>}
    {/* One of the kept sentences, another one every day, and the way to all of them. */}
    {kept.books.length>0&&<button type="button" className="rd-month rd-words-card" onClick={onOpenWords}>
      <ReadingQuoteArt/>
      <span className="rd-month-text"><span className="rd-month-name">Sätze und Gedanken</span>{daily&&<><span className="rd-words-daily">„{daily.quote.text}“</span><span className="rd-quiet">{readingTitle(daily.book)}</span></>}<span className="rd-quiet">{keptLabel(kept)}</span></span>
      <svg aria-hidden="true" width="12" height="20" viewBox="0 0 12 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3l7 7-7 7"/></svg>
    </button>}
    {shelves.years.some(entry=>entry.books.some(readingFiveStars))&&<p className="rd-quiet rd-small rd-starnote">Ein Stern am Buchrücken heißt fünf Sterne.</p>}
    {shelves.years.map((entry,index)=>{const time=readingTime(entry.books).label;return <section key={entry.year} className="rd-year" aria-label={`${entry.year}, ${booksLabel(entry.books.length)}`}>
      <div className="rd-headrow"><h2 className="rd-h2">{entry.year}</h2><span className="rd-quiet rd-count">{booksLabel(entry.books.length)}{time&&`, ${time}`}</span></div>
      {/* The newest year stands in the full bookcase, with its pediment and what grows around it. */}
      {index===0?<div className="rd-case"><ReadingCrown/><ReadingShelf books={entry.books} onOpen={onOpen} spineId={spineId}/><ReadingPlant side="left" books={entry.books.length}/><ReadingPlant side="right" books={entry.books.length}/></div>:<ReadingShelf books={entry.books} onOpen={onOpen} spineId={spineId}/>}
    </section>;})}
    {shelves.undated.length>0&&<section className="rd-year" aria-label={`Ohne Datum, ${booksLabel(shelves.undated.length)}`}>
      <div className="rd-headrow"><h2 className="rd-h2">Ohne Datum</h2><span className="rd-quiet rd-count">{booksLabel(shelves.undated.length)}</span></div>
      <p className="rd-quiet rd-small">Zählen in keinem Jahr mit. Zum Nachtragen antippen.</p>
      <ReadingShelf books={shelves.undated} onOpen={onOpen} spineId={spineId}/>
    </section>}
    </>}
  </div>;
}

function ReadingReview({books,year,onOpen,onShare}){
  const review=useMemo(()=>yearReview(books,year),[books,year]);
  if(!review.count)return <div className="rd-stack"><h1 className="rd-h1 rd-big">Noch kein Buch</h1><p className="rd-empty">{year} steht noch nichts im Regal. Der Rückblick füllt sich mit jedem Buch, das du fertig liest.</p><div className="rd-chart"><ReadingLandscape label={`${year}: noch kein Buch fertig gelesen`} months={yearPictureMonths(books,year).map(month=>({label:month.label,colours:[]}))}/></div></div>;
  const facts=[];
  if(review.thickest)facts.push({key:'Dickstes Buch',book:review.thickest,value:readingTitle(review.thickest),detail:`${formatReadingNumber(readingBookPages(review.thickest))} Seiten`});
  if(review.fastest)facts.push({key:'Am schnellsten gelesen',book:review.fastest.book,value:readingTitle(review.fastest.book),detail:review.fastest.days===1?'An einem Tag':`In ${formatReadingNumber(review.fastest.days)} Tagen`});
  if(review.longest)facts.push({key:'Am längsten daran gelesen',book:review.longest.book,value:readingTitle(review.longest.book),detail:`${formatReadingNumber(review.longest.days)} Tage`});
  if(review.time.most)facts.push({key:'Die meiste Lesezeit',book:review.time.most,value:readingTitle(review.time.most),detail:readingTimeLabel(readMinutesOf(review.time.most))});
  if(review.again.length)facts.push({key:'Noch einmal gelesen',book:review.again[0],value:review.again.map(readingTitle).join(', '),detail:review.again.length>1?booksLabel(review.again.length):nthLabel(review.again[0].nth)});
  if(review.topAuthor)facts.push({key:'Am meisten gelesen von',book:review.topAuthor.books[0],value:review.topAuthor.name,detail:review.topAuthor.books.map(readingTitle).join(', ')});
  const landscape=yearPictureMonths(books,year).map(month=>({label:month.label,colours:month.books.map(book=>readingColours(book).background)}));
  const chartLabel='Bücher je Monat: '+review.months.map(month=>`${month.name} ${month.count}`).join(', ');
  return <div className="rd-stack rd-stack-wide">
    <div className="rd-stack rd-stack-tight"><h1 className="rd-h1 rd-big">{booksLabel(review.count)}{review.pages>0&&<><br/>{formatReadingNumber(review.pages)} Seiten</>}</h1>{review.time.line&&<p className="rd-empty">{review.time.line}.</p>}{review.comparison&&<p className="rd-empty">{review.comparison}</p>}<button type="button" className="rd-secondary rd-start rd-share" onClick={onShare}><ReadingShareSign/>Als Bild teilen</button></div>
    <section className="rd-stack rd-stack-close">
      <h2 className="rd-h3">Fertig gelesen, Monat für Monat</h2>
      <div className="rd-chart"><ReadingLandscape label={chartLabel} months={landscape}/></div>
    </section>
    {facts.length>0&&<section className="rd-facts">{facts.map(fact=><div key={fact.key} className="rd-fact"><span className="rd-fact-spine" aria-hidden="true" style={{background:readingColours(fact.book).background}}/><div className="rd-fact-text"><span className="rd-quiet rd-small">{fact.key}</span><span className="rd-fact-value">{fact.value}</span><span className="rd-quiet">{fact.detail}</span></div></div>)}</section>}
    {review.fiveStars.length>0&&<section className="rd-year"><h2 className="rd-h3">Mit fünf Sternen bewertet</h2><ReadingShelf books={review.fiveStars} onOpen={onOpen}/></section>}
  </div>;
}

function ReadingGoal({books,settings,periods,onSetGoal}){
  const {today,isDecember,goalYear,reviewYear}=periods;
  const stored=readingGoalFor(settings,goalYear);
  const [draft,setDraft]=useState(null);
  const planning=!stored||draft!==null;
  const count=planning?(draft??(stored||suggestedReadingGoal(books,goalYear))):stored;
  const done=readInYear(books,goalYear);
  const lastYear=readInYear(books,reviewYear).length;
  const progress=goalProgress({goal:count,done:done.length,year:goalYear,today});
  const step=delta=>setDraft(clampReadingGoal(Math.max(READING_GOAL_MIN,Math.min(READING_GOAL_MAX,count+delta))));
  return <div className="rd-stack rd-stack-goal">
    {planning?<div className="rd-stack rd-stack-plan">
      <h1 className="rd-h1 rd-question">Wie viele Bücher willst du {goalYear} lesen?</h1>
      <div className="rd-stepper">
        <button type="button" className="rd-round" onClick={()=>step(-1)} disabled={count<=READING_GOAL_MIN} aria-label="Ein Buch weniger"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 11h14"/></svg></button>
        <span className="rd-number" role="status" aria-label={booksLabel(count)}>{count}</span>
        <button type="button" className="rd-round" onClick={()=>step(1)} disabled={count>=READING_GOAL_MAX} aria-label="Ein Buch mehr"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 11h14M11 4v14"/></svg></button>
      </div>
      <p className="rd-empty rd-centered">{goalPace(count)}{lastYear>0&&<><br/>{reviewYear} {isDecember?'sind es bisher':'waren es'} {formatReadingNumber(lastYear)}.</>}</p>
      <button type="button" className="rd-primary" onClick={()=>{onSetGoal(goalYear,count);setDraft(null);}}>Ziel festlegen</button>
    </div>:<div className="rd-stack rd-stack-tight"><h1 className="rd-h1 rd-big rd-balance">{progress.headline}</h1><p className="rd-empty">{progress.detail}</p></div>}
    <ReadingLighthouse goal={count} colours={done.map(book=>readingColours(book).background)} label={`Leuchtturm aus Büchern: ${formatReadingNumber(Math.min(done.length,count))} von ${formatReadingNumber(count)} Plätzen gefüllt${done.length>=count?', die Lampe leuchtet':''}`}/>
    {!planning&&<button type="button" className="rd-secondary rd-start" onClick={()=>setDraft(stored)}>Ziel ändern</button>}
  </div>;
}

function ReadingYear({books,settings,periods,segment,onSegment,onOpen,onShare,onSetGoal}){
  return <div className="rd-page rd-page-year">
    <div className="rd-seg" role="group" aria-label="Ansicht">
      <button type="button" aria-pressed={segment==='rueckblick'} onClick={()=>onSegment('rueckblick')}>Rückblick {periods.reviewYear}</button>
      <button type="button" aria-pressed={segment==='ziel'} onClick={()=>onSegment('ziel')}>Ziel {periods.goalYear}</button>
    </div>
    {segment==='rueckblick'?<ReadingReview books={books} year={periods.reviewYear} onOpen={onOpen} onShare={()=>onShare(periods.reviewYear)}/>:<ReadingGoal key={periods.goalYear} books={books} settings={settings} periods={periods} onSetGoal={onSetGoal}/>}
  </div>;
}

const READING_TABS=[
  ['jetzt','Jetzt',<path key="p" d="M12 6.5C10 5 7 4.5 3 4.5v13c4 0 7 .5 9 2 2-1.5 5-2 9-2v-13c-4 0-7 .5-9 2zM12 6.5v13"/>],
  ['gelesen','Gelesen',<path key="p" d="M3 20.5h18M5 17V5h3.5v12zM8.5 17V8H12v9zM14 7.5l3.3-.9 2.7 9.7-3.3.9z"/>],
  ['jahr','Jahr',<path key="p" d="M4 6h16v14H4zM4 10.5h16M8 3.5V7M16 3.5V7"/>]
];

// Which book and which rhythm. The last choice is kept, so the next sitting is one tap away.
const READING_RHYTHMS=[['lesen','Lesen'],['studieren','Studieren'],['eigene','Eigene']];
function ReadingTimerSheet({books,choice,onChoose,onStart,onClose}){
  const book=books.find(other=>other.id===choice.bookId)||books[0];
  const stepper=(name,label,{min,max,step},less,more)=>{const value=choice[name],set=next=>onChoose({...choice,[name]:Math.min(max,Math.max(min,next))});return <>
    <span>{label}</span><button type="button" className="rd-round" disabled={value<=min} onClick={()=>set(value-step)} aria-label={less}>−</button><b aria-live="polite">{value} Min.</b><button type="button" className="rd-round" disabled={value>=max} onClick={()=>set(value+step)} aria-label={more}>+</button>
  </>;};
  if(!book)return null;
  return <ReadingSheet title="Lesezeit" onClose={onClose}>
    {books.length===1?<ReadingBookLine book={book} info={bookmarkWords(book)}/>:<div className="rd-field"><span className="rd-label" id="rd-timer-book">Welches Buch?</span>
      <div className="rd-timer-books" role="group" aria-labelledby="rd-timer-book">{books.map(other=><button key={other.id} type="button" className="rd-timer-book" aria-pressed={other.id===book.id} onClick={()=>onChoose({...choice,bookId:other.id})}><span aria-hidden="true" style={{background:readingColours(other).background}}/><b>{readingTitle(other)}{bookmarkOf(other)&&<small>Seite {bookmarkOf(other)}</small>}</b></button>)}</div></div>}
    <div className="rd-field"><span className="rd-label" id="rd-timer-rhythm">Welcher Rhythmus?</span>
      <div className="rd-seg rd-timer-three" role="group" aria-labelledby="rd-timer-rhythm">{READING_RHYTHMS.map(([id,label])=>{const {focus,rest}=TIMER_RHYTHMS[id]||{focus:choice.ownFocus,rest:choice.ownRest};return <button key={id} type="button" aria-pressed={choice.rhythm===id} onClick={()=>onChoose({...choice,rhythm:id})}>{label}<small>{focus} + {rest} Min.</small></button>;})}</div></div>
    {choice.rhythm==='eigene'&&<div className="rd-timer-own">
      {stepper('ownFocus','Lesen',TIMER_FOCUS,'Fünf Minuten weniger lesen','Fünf Minuten mehr lesen')}
      {stepper('ownRest','Pause',TIMER_REST,'Eine Minute weniger Pause','Eine Minute mehr Pause')}
    </div>}
    <button type="button" className="rd-timer-switch" role="switch" aria-checked={choice.sound} onClick={()=>onChoose({...choice,sound:!choice.sound})}>Leiser Gong am Ende der Runde<i aria-hidden="true"/></button>
    <button type="button" className="rd-primary" onClick={()=>onStart(book)}>Anfangen zu lesen</button>
    <p className="rd-quiet rd-small rd-centered">Vier Runden, dann eine lange Pause. Am Zeiger der Uhr stellst du die Länge nach.</p>
  </ReadingSheet>;
}

function ReadingApp({books,settings,sync,protection,syncMessage,onChangeBook,readingMinutes,onSetGoal,onStartNew,onRemoveNew,onDeleteBook,onSearchTitle,onStartIsbn,onLookupIsbn,onOpenCatalog,freeze,gifts,wishes,freezeTools,purchase,notify,Scanner,children}){
  const today=useReadingToday(),daylight=useSky();
  const periods=useMemo(()=>readingPeriods(today),[today]);
  const [tab,setTab]=useState('jetzt');
  const [segment,setSegment]=useState(null);
  const [sheet,setSheet]=useState(null);
  // A sentence is written on top of whatever is open, so half-filled fields underneath stay as they are.
  const [quoting,setQuoting]=useState(null);
  // The sentence whose picture is open, on top of the sheet it was tapped in.
  const [sharing,setSharing]=useState(null);
  // The id of the book whose title, author or pages are being put right, also on top.
  const [fixing,setFixing]=useState('');
  const [search,setSearch]=useState('');
  // The id of the book that was just finished; once it stands, the next one is offered. `landing` counts what calls that off.
  const [shelved,setShelved]=useState(null);const landing=useRef(0);
  // What is known online about the series of the book that is being finished: {id,answer}. Asked while its sheet is open, so nobody waits.
  const seriesRef=useRef(null);
  // An opened book that was just closed, on its way back to its place. `leaving` holds it until the page underneath is up to date.
  const [closing,setClosing]=useState(null);const leaving=useRef(null);
  const mainRef=useRef(null);const rootRef=useRef(null);const shownRef=useRef('');
  const clean=useMemo(()=>(books||[]).filter(book=>book&&typeof book==='object'),[books]);
  const oldBooks=useMemo(()=>readInYear(clean,periods.year-1).length>0,[clean,periods.year]);
  const newYear=useNewYear(today,oldBooks),sky=useMemo(()=>({...daylight,fireworks:newYear.fireworks}),[daylight,newYear.fireworks]);
  // A read book that is still to be entered is not in the library yet; its sheet carries it along.
  const sheetBook=sheet?.id?clean.find(book=>book.id===sheet.id):null,fixingBook=fixing?clean.find(book=>book.id===fixing):null;
  const quotingBook=quoting?clean.find(book=>book.id===quoting.id):null;
  const sharingBook=sharing?clean.find(book=>book.id===sharing.id):null,sharedQuote=sharingBook?quotesOf(sharingBook).find(quote=>quote.id===sharing.quoteId):null;
  const queued=useMemo(()=>upNext(clean),[clean]);
  const offer=useMemo(()=>sheet?.kind==='offer'?nextOffer(clean,sheetBook,sheet.found):null,[clean,sheet,sheetBook]);
  const reading=useMemo(()=>currentlyReading(clean),[clean]);

  // Only this browser has the books, and it may clear them.
  const atRisk=protection==='may-be-cleared'&&clean.length>0&&Boolean(sync?.available)&&!sync.connected;

  const session=useReadingTimer({
    library:readingMinutes,
    onForgotten:(minutes,title)=>notify(`Lesezeit beendet: ${readingTimeLabel(minutes)} für ${title} notiert.`)
  });

  useLayoutEffect(()=>{document.body.classList.add('reading-mode');return()=>document.body.classList.remove('reading-mode');},[]);
  // With the on-screen keyboard open the visible area is smaller than the page; the view follows it so a sheet stays above the keyboard.
  useLayoutEffect(()=>{
    const viewport=window.visualViewport,root=rootRef.current;
    if(!viewport||!root)return undefined;
    const fit=()=>{
      if(Math.abs(viewport.scale-1)>0.01){root.style.removeProperty('--rd-height');root.style.removeProperty('--rd-top');return;}
      root.style.setProperty('--rd-height',viewport.height+'px');root.style.setProperty('--rd-top',viewport.offsetTop+'px');
    };
    fit();viewport.addEventListener('resize',fit);viewport.addEventListener('scroll',fit);
    return()=>{viewport.removeEventListener('resize',fit);viewport.removeEventListener('scroll',fit);};
  },[]);
  // A sheet about a book closes when the book is gone, or when it left the list on another device.
  useEffect(()=>{if(sheet?.id&&(!sheetBook||(sheet.kind==='queued'&&sheetBook.status!=='want'||sheet.kind==='home'&&['read','reading','want'].includes(sheetBook.status)||sheet.kind==='offer'&&!offer||sheet.kind==='time'&&sheet.readingId&&!earlierReadings(sheetBook).some(time=>time.id===sheet.readingId))))setSheet(null);},[sheet,sheetBook,offer]);
  // The same when the sentence itself was deleted on another device.
  useEffect(()=>{if(quoting&&(!quotingBook||quoting.quoteId&&!quotesOf(quotingBook).some(quote=>quote.id===quoting.quoteId)))setQuoting(null);},[quoting,quotingBook]);
  useEffect(()=>{if(sharing&&!sharedQuote)setSharing(null);},[sharing,sharedQuote]);
  useEffect(()=>{if(mainRef.current)mainRef.current.scrollTop=0;},[tab]);
  // Measured after the change, before anything is painted. Any other sheet that opens ends it.
  useLayoutEffect(()=>{
    const left=leaving.current;leaving.current=null;
    const target=left&&!sheet?bookHome(mainRef.current,left.book.id,left.element):null;
    setClosing(left&&!sheet?{...left,target,picture:target?target.place.picture:left.picture}:null);
  },[sheet]);
  // A freshly finished book slides into its place on the shelf. The next book is offered when it stands there, not on top of it.
  useEffect(()=>{
    if(!shelved||tab!=='gelesen'||shownRef.current===shelved.id)return;
    const spine=document.getElementById('rd-spine-'+shelved.id);
    if(!spine)return;
    shownRef.current=shelved.id;
    spine.scrollIntoView({block:'center'});
    const takes=shelveSpine(spine),id=shelved.id,turn=++landing.current;
    const asked=seriesRef.current?.id===id?seriesRef.current.answer:null;
    // Entering old books one after the other is not the moment for the next one.
    if(shelved.past)return;
    pause(takes).then(()=>Promise.race([asked,pause(READING_SERIES_WAIT)])).then(found=>{
      // Not after leaving the page or taking the book back, and never over another sheet.
      if(turn===landing.current&&document.getElementById('rd-spine-'+id))setSheet(open=>open||{kind:'offer',id,found:found||null});
    });
  },[shelved,tab,clean]);
  useEffect(()=>()=>{landing.current++;},[]);
  const finishingId=sheet?.kind==='finish'?sheet.id:'';
  useEffect(()=>{
    if(!finishingId||seriesRef.current?.id===finishingId)return;
    const book=clean.find(entry=>entry.id===finishingId);
    if(!book||navigator.onLine===false)return;
    const answer=lookupSeries(book);
    seriesRef.current={id:finishingId,answer};
    // Without an answer it is asked again the next time.
    answer.then(found=>{if(!found&&seriesRef.current?.answer===answer)seriesRef.current=null;});
  },[finishingId]);

  function change(book,patch,message){
    const previous=onChangeBook(book.id,patch);
    if(!previous){notify('Das Buch gibt es nicht mehr. Es wurde woanders gelöscht.','error');return false;}
    // Taking back a corrected reading time, a thought, a bookmark or an earlier time is a change too, and the later one counts.
    notify(message,'ok',{label:'Rückgängig',onClick:()=>{const now=new Date().toISOString();onChangeBook(book.id,current=>({...previous,...('readMinutesSetAt' in patch?{readMinutesSetAt:now}:{}),...('privateReviewSetAt' in patch?{privateReviewSetAt:now}:{}),...('bookmark' in patch?{bookmark:{...previous.bookmark,at:now}}:{}),...('readings' in patch?{readings:restoreReadings(current,previous.readings,patch.readings,Date.parse(now))}:{})}));}});
    return true;
  }
  function quote(book,quoteId){setQuoting({id:book.id,quoteId});}
  function shareQuote(book,quoteId){setSharing({id:book.id,quoteId});}
  // Sentences change one at a time, on the book as it is at that moment, so none that arrived from another device is lost.
  function changeQuote(book,make,undo,message){
    setQuoting(null);
    const now=Date.now();
    if(!onChangeBook(book.id,current=>make(current,now))){notify('Das Buch gibt es nicht mehr. Es wurde woanders gelöscht.','error');return;}
    notify(message,'ok',{label:'Rückgängig',onClick:()=>{const later=Date.now();onChangeBook(book.id,current=>undo(current,later));}});
  }
  function saveQuote(book,entry){
    const before=quotesOf(book).find(quote=>quote.id===entry.id),id=entry.id||newQuoteId();
    changeQuote(book,(current,now)=>keepQuotePatch(current,{...entry,id},now),(current,now)=>before?keepQuotePatch(current,before,now):removeQuotePatch(current,id,now),before?'Satz gespeichert':'Satz festgehalten');
  }
  function removeQuote(book,id){
    const before=quotesOf(book).find(quote=>quote.id===id);if(!before){setQuoting(null);return;}
    changeQuote(book,(current,now)=>removeQuotePatch(current,id,now),(current,now)=>keepQuotePatch(current,before,now),'Satz gelöscht');
  }
  // `element` is the book under the finger; the sheet opens out of it. A tap on a word such as "Ändern" has none.
  function openSheet(kind,book,element){setSheet({kind,id:book.id,tapped:element?bookPlace(element):null,element});}
  // Closes the sheet at once. A book that was opened with a tap is seen closing and going back to where it stands now.
  function shutSheet(){
    const last=sheet?.tapped&&sheetBook?lastPage(rootRef.current):null;
    leaving.current=last?{last,book:sheetBook,element:sheet.element,picture:sheet.tapped.picture}:null;
    setSheet(null);
  }
  function go(next){landing.current++;setSheet(null);setClosing(null);setSearch('');setTab(next);}
  // The sheet that fits where the book stands.
  function openBook(book,element){
    if(book.readingId)return setSheet({kind:'time',id:book.id,readingId:book.readingId,tapped:element?bookPlace(element):null,element});
    openSheet(book.status==='read'?'book':book.status==='reading'?'edit':book.status==='want'?'queued':'home',book,element);
  }
  // From one time a book was read to another: '' is the latest, none at all a new one.
  function openTime(book,readingId){if(readingId==='')openBook(book);else setSheet({kind:'time',id:book.id,readingId});}
  function land(id,past=false){shownRef.current='';setSearch('');setShelved({id,past});setTab('gelesen');}
  // A book that was read before the app knew of it. One from the library is changed, a new one is entered only now, with everything at once.
  function enterPast(book,date,stars,extra){
    const patch={...finishReadingPatch(book,date,stars),...extra};
    if(book.id){if(!change(book,patch,'Ins Regal gestellt'))return setSheet(null);shutSheet();return land(book.id,true);}
    const entered=onStartNew(book.title,{...book,...patch});
    setSheet(null);
    if(!entered)return;
    notify('Ins Regal gestellt','ok',{label:'Rückgängig',onClick:()=>onRemoveNew(entered.id)});
    land(entered.id,true);
  }
  function readAgain(book,date,stars,extra){
    const patch=date===undefined?{}:{...finishReadingPatch(book,date,stars),...extra};
    if(!change(book,{...patch,...readAgainPatch({...book,...patch},today)},`Noch einmal angefangen: ${readingTitle(book)}`))return setSheet(null);
    shutSheet();setTab('jetzt');
  }
  function saveTime(book,time){
    const id=time.id||newReadingId(book,time);
    if(!change(book,saveTimePatch(book,{...time,id}),time.id?'Gespeichert':'Ins Regal gestellt'))return setSheet(null);
    shutSheet();
    if(!time.id)land(book.id+'-'+id,true);
  }
  function removeTime(book,id){change(book,removeTimePatch(book,id),`Dieses Mal gelöscht: ${readingTitle(book)}`);setSheet(null);}
  async function pastIsbn(code){
    const {isbn,same}=shopCheck(clean,{isbn:code});
    if(!isbn)return {state:'invalid'};
    const mine=same.find(book=>book.status==='reading')||same.find(book=>book.status!=='read')||same[0];
    if(mine&&(mine.status==='read'||mine.status==='reading'))return {state:mine.status,book:mine};
    if(mine){setSheet({kind:'past',id:mine.id});return {state:'chosen'};}
    const meta=await onLookupIsbn(isbn);
    if(!String(meta?.title||'').trim())return {state:'unknown'};
    const {title,authors,cover,pages,publisher,year,language,edition,format,series,seriesNumber,translators,editors,tags,originalPublicationYear,metadataSource,metadataConfidence,metadataMatchMethod}=meta;
    // Only if the sheet is still the one that asked.
    setSheet(open=>open?.kind==='enter'?{kind:'past',book:{title,authors,cover,pages,publisher,year,language,edition,format,series,seriesNumber,translators,editors,tags,originalPublicationYear,metadataSource,metadataConfidence,metadataMatchMethod,isbn}}:open);
    return {state:'chosen'};
  }
  function reopen(book){if(!change(book,reopenPatch(book),`Wieder angefangen: ${readingTitle(book)}`))return setSheet(null);shutSheet();setTab('jetzt');}
  function saveDetails(book,typed){
    setFixing('');
    const patch=detailsPatch(book,typed);
    if(Object.keys(patch).length)change(book,patch,'Gespeichert');
  }
  function deleteBook(book){
    const restore=onDeleteBook(book.id);
    setFixing('');setSheet(null);
    if(restore)notify(`Gelöscht: ${readingTitle(book)}`,'ok',{label:'Rückgängig',onClick:restore});
  }
  function finish(book,date,stars,time){
    const finishing=book.status!=='read';
    if(!change(book,{...finishReadingPatch(book,date,stars),...time},finishing?'Ins Regal gestellt':'Gespeichert'))return setSheet(null);
    shutSheet();
    if(finishing){
      land(book.id);
    }
  }
  function start(book){if(change(book,startBookPatch(book,today),`Angefangen: ${readingTitle(book)}`)){shutSheet();setTab('jetzt');}}
  function queue(book){change(book,queuePatch(),`Vorgemerkt: ${readingTitle(book)}`);setSheet(null);}
  function queueNew(title,known){
    const book=onStartNew(title,{...known,...queuePatch()});
    setSheet(null);
    if(book)notify(`Vorgemerkt: ${readingTitle(book)}`,'ok',{label:'Rückgängig',onClick:()=>onRemoveNew(book.id)});
  }
  async function queueIsbn(code){
    const result=await onStartIsbn(code,true);
    if(result.state==='started')notify(result.incomplete?'Vorgemerkt. Titel und Autor fehlen noch, trag sie im Katalog nach.':`Vorgemerkt: ${readingTitle(result.book)}`,'ok',result.created?{label:'Rückgängig',onClick:()=>onRemoveNew(result.book.id)}:result.previous?{label:'Rückgängig',onClick:()=>onChangeBook(result.book.id,result.previous)}:undefined);
    return result;
  }
  function startNew(title,known){
    const book=onStartNew(title,{...known,...startBookPatch(null,today)});
    setSheet(null);setTab('jetzt');
    if(book)notify(`Angefangen: ${readingTitle(book)}`,'ok',{label:'Rückgängig',onClick:()=>onRemoveNew(book.id)});
  }
  async function startIsbn(code){
    const result=await onStartIsbn(code);
    if(result.state==='started'){
      setTab('jetzt');
      notify(result.incomplete?'Angefangen. Titel und Autor fehlen noch, trag sie im Katalog nach.':`Angefangen: ${readingTitle(result.book)}`,'ok',result.created?{label:'Rückgängig',onClick:()=>onRemoveNew(result.book.id)}:result.previous?{label:'Rückgängig',onClick:()=>onChangeBook(result.book.id,result.previous)}:undefined);
    }
    return result;
  }
  const activeSegment=segment||periods.defaultSegment;

  return <SkyContext.Provider value={sky}><div className="rd-root" lang="de" ref={rootRef}>
    {session.timer?<ReadingTimerScreen session={session} book={clean.find(book=>book.id===session.timer.bookId)} onBookmark={(id,page)=>{const now=Date.now();onChangeBook(id,current=>bookmarkPatch(current,page,now));}}/>:<><main className="rd-main" ref={mainRef} id="main-content" tabIndex={-1}>
      {tab==='jetzt'&&<ReadingNow newYear={newYear} books={clean} settings={settings} freeze={freeze} gifts={gifts} onOpenFreeze={()=>setSheet({kind:'freeze'})} periods={periods} onFinish={book=>setSheet({kind:'finish',id:book.id})} onEdit={(book,element)=>openSheet('edit',book,element)} onQuote={quote} onStart={start} onOpenStart={()=>setSheet({kind:'start'})} onOpenTimer={()=>setSheet({kind:'timer'})} onOpenShop={onLookupIsbn?()=>setSheet({kind:'shop'}):undefined} onOpenQueue={()=>setSheet({kind:'queue'})} onOpenQueued={(book,element)=>openSheet('queued',book,element)} onOpenPick={()=>setSheet({kind:'pick'})} onOpenMonth={month=>setSheet({kind:'month',month})} onGoRead={()=>go('gelesen')} onGoGoal={()=>{setSegment('ziel');go('jahr');}} onOpenCatalog={onOpenCatalog} sync={sync} atRisk={atRisk} onOpenSync={()=>setSheet({kind:'sync'})}/>}
      {tab==='gelesen'&&<ReadingRead books={clean} today={today} search={search} onSearch={setSearch} onOpenPast={()=>setSheet({kind:'enter'})} onOpen={openBook} onOpenWords={()=>setSheet({kind:'words'})}/>}
      {tab==='jahr'&&<ReadingYear books={clean} settings={settings} periods={periods} segment={activeSegment} onSegment={setSegment} onOpen={openBook} onShare={year=>setSheet({kind:'picture',year})} onSetGoal={(year,goal)=>{onSetGoal(year,goal);notify(`Ziel für ${year}: ${booksLabel(goal)}`);}}/>}
    </main>
    <nav className="rd-nav" aria-label="Bereiche">{READING_TABS.map(([id,label,icon])=><button key={id} type="button" aria-current={tab===id?'page':undefined} onClick={()=>go(id)}><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round">{icon}</svg>{label}</button>)}</nav></>}
    {children}
    {sheet?.kind==='sync'&&sync?.available&&<ReadingSyncSheet sync={sync} message={syncMessage} today={today} protection={protection} atRisk={atRisk} onClose={()=>setSheet(null)}/>}
    {sheet?.kind==='timer'&&!session.timer&&reading.length>0&&<ReadingTimerSheet books={reading} choice={session.choice} onChoose={session.choose} onStart={book=>{session.choose({...session.choice,bookId:book.id});setSheet(null);session.start({id:book.id,title:readingTitle(book)});}} onClose={()=>setSheet(null)}/>}
    {sheet?.kind==='shop'&&<ReadingShopSheet books={clean} Scanner={Scanner} onLookupIsbn={onLookupIsbn} onQueueIsbn={queueIsbn} onQueueNew={title=>queueNew(title)} onOpen={openBook} onWish={freeze.phase==='running'?wish=>{freezeTools.addWish(wish);setSheet(null);}:undefined} onClose={()=>setSheet(null)}/>}
    {sheet?.kind==='freeze'&&<ReadingFreezeSheet freeze={freeze} gifts={gifts} wishes={wishes} tools={freezeTools} onClose={()=>setSheet(null)}/>}
    {purchase.books.length>0&&!sheet&&!fixing&&!quoting&&!sharing&&!session.timer&&<ReadingSheet title={FREEZE_WORDS.de.question} onClose={purchase.onNo}><PurchaseQuestion books={purchase.books.map(book=>({...book,title:readingTitle(book)}))} onSlip={bought=>purchase.onSlip(purchase.books.filter(book=>bought.some(other=>other.id===book.id)))} onNo={purchase.onNo} words={FREEZE_WORDS.de} look={READING_FREEZE_LOOK}/></ReadingSheet>}
    {sheet?.kind==='pick'&&<ReadingPickSheet books={clean} onStart={start} onFirst={book=>{change(book,queueFirstPatch(clean,book),book.status==='want'?'Steht jetzt oben auf der Liste':`Vorgemerkt: ${readingTitle(book)}`);setSheet(null);}} onClose={()=>setSheet(null)}/>}
    {sheet?.kind==='month'&&<ReadingMonthSheet books={clean} month={sheet.month} today={today} onMonth={month=>setSheet({kind:'month',month})} onOpen={openBook} onClose={()=>setSheet(null)}/>}
    {sheet?.kind==='picture'&&<ReadingYearPictureSheet books={clean} year={sheet.year} onClose={()=>setSheet(null)}/>}
    {sheet?.kind==='start'&&<ReadingStartSheet books={clean} Scanner={Scanner} onStart={start} onAgain={book=>readAgain(book)} onStartNew={startNew} onStartIsbn={startIsbn} onSearchTitle={onSearchTitle} onClose={()=>setSheet(null)}/>}
    {sheet?.kind==='queue'&&<ReadingStartSheet mode="queue" books={clean} Scanner={Scanner} onStart={queue} onStartNew={queueNew} onStartIsbn={queueIsbn} onSearchTitle={onSearchTitle} onClose={()=>setSheet(null)}/>}
    {sheet?.kind==='enter'&&<ReadingStartSheet mode="read" books={clean} Scanner={Scanner} onStart={book=>setSheet({kind:'past',id:book.id})} onAgain={book=>openTime(book)} onStartNew={(title,known)=>setSheet({kind:'past',book:{...known,title}})} onStartIsbn={pastIsbn} onSearchTitle={onSearchTitle} onClose={()=>setSheet(null)}/>}
    {sheet?.kind==='past'&&(sheetBook||sheet.book)&&<ReadingFinishSheet key={'past'+(sheet.id||'')} past={true} book={sheetBook||sheet.book} today={today} onSave={enterPast} onClose={()=>setSheet(null)}/>}
    {sheetBook&&sheet.kind==='home'&&<ReadingHomeSheet key={sheetBook.id} book={sheetBook} books={clean} tapped={sheet.tapped} onStart={start} onQueue={queue} onPast={book=>setSheet({kind:'past',id:book.id})} onFix={book=>setFixing(book.id)} onClose={shutSheet}/>}
    {sheetBook&&sheet.kind==='queued'&&sheetBook.status==='want'&&<ReadingQueuedSheet key={sheetBook.id} book={sheetBook} tapped={sheet.tapped} place={queued.findIndex(book=>book.id===sheetBook.id)+1} total={queued.length} onStart={start} onFirst={book=>{change(book,queueFirstPatch(clean,book),'Steht jetzt oben auf der Liste');shutSheet();}} onRemove={book=>{change(book,unqueuePatch(),'Von der Liste genommen');shutSheet();}} onPast={book=>setSheet({kind:'past',id:book.id})} onFix={book=>setFixing(book.id)} onClose={shutSheet}/>}
    {sheetBook&&offer&&<ReadingOfferSheet key={sheetBook.id} offer={offer} done={readingTitle(sheetBook)} onStart={start} onQueue={queue} onQueueVolume={({title,authors,cover,series,number})=>queueNew(title,{authors,cover,series,seriesNumber:String(number)})} onClose={()=>setSheet(null)}/>}
    {sheetBook&&(sheet.kind==='finish'||sheet.kind==='book')&&<ReadingFinishSheet key={sheet.kind+sheetBook.id} book={sheetBook} tapped={sheet.tapped} today={today} finishing={sheet.kind==='finish'} onSave={finish} onAgain={readAgain} onTime={openTime} onFix={book=>setFixing(book.id)} onReopen={reopen} onQuote={quote} onShareQuote={shareQuote} onClose={shutSheet}/>}
    {sheetBook&&sheet.kind==='edit'&&<ReadingEditSheet key={sheetBook.id} book={sheetBook} tapped={sheet.tapped} today={today} onSave={(book,date,time)=>{change(book,{startedAt:date,...time},'Gespeichert');shutSheet();}} onQuote={quote} onShareQuote={shareQuote} onTime={openTime} onPutAside={book=>{change(book,putDownPatch(book),earlierReadings(book).length?'Weggelegt. Dieses Mal zählt nicht.':'Weggelegt. Zählt nicht als gelesen.');shutSheet();}} onFix={book=>setFixing(book.id)} onClose={shutSheet}/>}
    {sheetBook&&sheet.kind==='time'&&<ReadingEarlierSheet key={sheetBook.id+(sheet.readingId||'')} book={sheetBook} readingId={sheet.readingId} tapped={sheet.tapped} today={today} onSave={saveTime} onRemove={removeTime} onTime={openTime} onClose={shutSheet}/>}
    {sheet?.kind==='words'&&<ReadingWordsSheet books={clean} onQuote={quote} onShareQuote={shareQuote} onOpen={(book,element)=>openSheet(book.status==='read'?'book':'edit',book,element)} onClose={()=>setSheet(null)}/>}
    {closing&&!sheet&&<ReadingClosingBook {...closing} onClosed={()=>setClosing(null)}/>}
    {fixingBook&&<ReadingDetailsSheet key={'fix'+fixing} book={fixingBook} synced={Boolean(sync?.connected)} onSave={saveDetails} onDelete={deleteBook} onClose={()=>setFixing('')}/>}
    {quotingBook&&<ReadingQuoteSheet key={'quote'+quoting.id+(quoting.quoteId||'')} book={quotingBook} quoteId={quoting.quoteId} onSave={saveQuote} onRemove={removeQuote} onClose={()=>setQuoting(null)}/>}
    {sharedQuote&&<ReadingQuotePictureSheet book={sharingBook} quote={sharedQuote} onClose={()=>setSharing(null)}/>}
  </div></SkyContext.Provider>;
}

export default ReadingApp;
