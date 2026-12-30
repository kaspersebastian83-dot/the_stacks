#!/usr/bin/env node
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');

(async()=>{
  const reading=await import('../src/core/reading.mjs');
  const book=(id,title,authors,pages,status,startedAt,finishedAt,rating=0,extra={})=>({id,title,authors,pages,status,startedAt,finishedAt,rating,...extra});
  const library=[
    book('a','Der Zauberberg','Thomas Mann','1008','read','2026-01-02','2026-02-03',5),
    book('b','Tschick','Wolfgang Herrndorf',254,'read','2026-02-05','2026-02-06',4),
    book('c','Buddenbrooks','Thomas Mann',768,'read','2026-03-01','2026-04-20',5),
    book('d','Krabat','Otfried Preußler',256,'read','','2025-03-08',0),
    book('e','Effi Briest','Theodor Fontane',354,'read','','2025-12-31',0),
    book('f','Der kleine Prinz','Antoine de Saint-Exupéry',96,'read','','',0),
    book('g','Austerlitz','W. G. Sebald',424,'reading','2026-12-20','',0),
    book('h','Der Meister und Margarita','Michail Bulgakow',512,'reading','2026-12-12','',0),
    book('i','Kassandra','Christa Wolf',178,'want','','',0),
    book('j','Malina','Ingeborg Bachmann',368,'dnf','2026-05-01','',0),
    book('k','Krieg und Frieden','Lew Tolstoi',1536,'unread','','',0),
    book('l','Duden','Dudenredaktion',1200,'reference','','',0),
    null
  ];

  // Calendar days in the reader's own time zone.
  assert.equal(reading.localISODate(new Date(2027,0,1,0,30)),'2027-01-01','Half past midnight on New Year belongs to the new year');
  assert.equal(reading.readingDate('2026-02-03T10:00:00.000Z'),'2026-02-03');
  assert.equal(reading.readingDate('2026-02-30'),'','An impossible date is no date');
  assert.equal(reading.readingDate('03.02.2026'),'');
  assert.equal(reading.readingDays('2026-12-12','2026-12-24'),13,'Both ends count');
  assert.equal(reading.readingDays('2026-02-05','2026-02-05'),1);
  assert.equal(reading.readingDays('2026-02-05','2026-02-04'),0,'A finish before the start has no duration');
  assert.equal(reading.readingDays('2026-03-28','2026-03-30'),3,'The clock change does not add or lose a day');
  assert.equal(reading.daysInYear(2028),366);
  assert.equal(reading.dayOfYear('2026-12-24'),358);
  assert.equal(reading.formatReadingNumber(9100),'9.100');
  assert.equal(reading.booksLabel(1),'1 Buch');
  assert.equal(reading.booksLabel(24),'24 Bücher');
  assert.equal(reading.formatReadingDay('2026-12-02'),'2. Dezember');
  assert.equal(reading.formatReadingDate('2026-03-08'),'8. März 2026');

  // What is being read, oldest start first.
  assert.deepEqual(reading.currentlyReading(library).map(b=>b.id),['h','g']);

  // Shelves per year, newest year first; read books without a date count in no year.
  const shelves=reading.readingShelves(library);
  assert.equal(shelves.total,6);
  assert.deepEqual(shelves.years.map(y=>y.year),[2026,2025]);
  assert.deepEqual(shelves.years[0].books.map(b=>b.id),['a','b','c'],'A year is sorted by finish date');
  assert.deepEqual(shelves.years[1].books.map(b=>b.id),['d','e']);
  assert.deepEqual(shelves.undated.map(b=>b.id),['f']);
  assert.equal(reading.readInYear(library,2026).length,3,'Books being read or put aside do not count as read');

  // Year review.
  const review=reading.yearReview(library,2026);
  assert.equal(review.count,3);
  assert.equal(review.pages,2030,'Page counts stored as text are added up');
  assert.equal(review.previousCount,2);
  assert.equal(review.comparison,'1 Buch mehr als 2025.');
  assert.deepEqual(review.months.map(m=>m.count),[0,2,0,1,0,0,0,0,0,0,0,0]);
  assert.equal(review.months[2].label,'M');
  assert.equal(review.months[2].name,'März');
  assert.equal(review.thickest.id,'a');
  assert.equal(review.fastest.book.id,'b');
  assert.equal(review.fastest.days,2);
  assert.equal(review.longest.book.id,'c');
  assert.equal(review.longest.days,51);
  assert.equal(review.topAuthor.name,'Thomas Mann');
  assert.deepEqual(review.topAuthor.books.map(b=>b.id),['a','c']);
  assert.deepEqual(review.fiveStars.map(b=>b.id),['a','c']);
  const earlier=reading.yearReview(library,2025);
  assert.equal(earlier.comparison,'','No comparison without an earlier year');
  assert.equal(earlier.fastest,null,'Books without a start date have no reading time');
  assert.equal(earlier.topAuthor,null);
  assert.equal(reading.yearReview(library,2026).comparison,'1 Buch mehr als 2025.');
  assert.equal(reading.yearReview([book('x','A','B',10,'read','','2026-01-01'),book('y','C','D',10,'read','','2025-01-01')],2026).comparison,'Genauso viele Bücher wie 2025.');
  assert.equal(reading.yearReview([],2026).count,0);

  // Which year the review and the goal are about.
  assert.deepEqual(reading.readingPeriods('2026-12-24'),{today:'2026-12-24',year:2026,month:12,isDecember:true,goalYear:2027,reviewYear:2026,defaultSegment:'rueckblick'});
  assert.deepEqual(reading.readingPeriods('2027-01-05'),{today:'2027-01-05',year:2027,month:1,isDecember:false,goalYear:2027,reviewYear:2026,defaultSegment:'rueckblick'});
  assert.equal(reading.readingPeriods('2027-05-14').defaultSegment,'ziel');

  // Goals are stored per year inside the settings and survive a settings round trip.
  const settings={theme:'dark',readingGoals:{'2027':24,'2028':'12','abc':5,'2029':0,'2030':900,'2031':-3}};
  assert.deepEqual(reading.readingGoals(settings),{'2027':24,'2028':12,'2030':200},'Only usable goals are kept; a goal is capped at 200');
  assert.equal(reading.readingGoalFor(settings,2027),24);
  assert.equal(reading.readingGoalFor({},2027),0);
  assert.equal(reading.readingGoalFor(null,2027),0);
  const changed=reading.withReadingGoal(settings,2027,26);
  assert.equal(changed.readingGoals['2027'],26);
  assert.equal(changed.theme,'dark','Other settings stay as they are');
  assert.equal(settings.readingGoals['2027'],24,'The settings passed in are not changed');
  assert.equal(reading.readingGoalFor(reading.withReadingGoal(settings,2027,0),2027),0,'A goal can be removed');
  assert.equal(reading.clampReadingGoal(0),0);
  assert.equal(reading.clampReadingGoal(12.4),12);
  assert.equal(reading.goalPace(24),'Etwa alle 15 Tage ein Buch.');
  assert.equal(reading.goalPace(365),'Etwa jeden Tag ein Buch.');
  assert.equal(reading.suggestedReadingGoal(library,2027),3,'The suggestion is what was read the year before');
  assert.equal(reading.suggestedReadingGoal([],2027),12);

  // Goal progress.
  const planned=reading.goalProgress({goal:24,done:0,year:2027,today:'2026-12-24'});
  assert.equal(planned.state,'planned');
  assert.equal(planned.headline,'24 Bücher für 2027');
  const onPlan=reading.goalProgress({goal:26,done:9,year:2027,today:'2027-05-14'});
  assert.equal(onPlan.state,'running');
  assert.equal(onPlan.headline,'9 von 26 Büchern');
  assert.equal(onPlan.detail,'Du liegst genau im Plan. Noch 17 Bücher, etwa alle 14 Tage eins.');
  assert.equal(reading.goalProgress({goal:26,done:12,year:2027,today:'2027-05-14'}).detail,'3 Bücher vor dem Plan. Noch 14 Bücher, etwa alle 17 Tage eins.');
  assert.equal(reading.goalProgress({goal:26,done:8,year:2027,today:'2027-05-14'}).detail,'1 Buch hinter dem Plan. Noch 18 Bücher, etwa alle 13 Tage eins.');
  assert.equal(reading.goalProgress({goal:26,done:26,year:2027,today:'2027-11-01'}).detail,'Ziel erreicht.');
  assert.equal(reading.goalProgress({goal:26,done:28,year:2027,today:'2027-11-01'}).detail,'Ziel erreicht. 2 Bücher mehr als geplant.');
  assert.equal(reading.goalProgress({goal:1,done:0,year:2027,today:'2027-02-01'}).headline,'0 von 1 Buch');
  // The short pace line for the Jetzt tab.
  assert.equal(reading.goalProgress({goal:26,done:12,year:2027,today:'2027-05-14'}).plan,'3 Bücher vor dem Plan.');
  assert.equal(reading.goalProgress({goal:26,done:8,year:2027,today:'2027-05-14'}).plan,'1 Buch hinter dem Plan.');
  assert.equal(reading.goalProgress({goal:26,done:9,year:2027,today:'2027-05-14'}).plan,'Du liegst genau im Plan.');
  assert.equal(reading.goalProgress({goal:24,done:0,year:2027,today:'2027-01-01'}).plan,'Du liegst genau im Plan.','Nobody is behind on New Year');
  assert.equal(reading.goalProgress({goal:26,done:28,year:2027,today:'2027-11-01'}).plan,'Ziel erreicht.');
  assert.equal(reading.goalProgress({goal:24,done:0,year:2027,today:'2026-12-24'}).plan,undefined,'A goal for next year has no pace yet');
  assert.equal(reading.goalProgress({goal:26,done:20,year:2026,today:'2027-01-02'}).plan,undefined,'A past year has no pace');
  assert.equal(reading.goalProgress({goal:26,done:20,year:2026,today:'2027-01-02'}).state,'past');
  assert.match(reading.goalProgress({goal:26,done:20,year:2027,today:'2027-12-31'}).detail,/bis Jahresende\.$/);

  // Spines: stable colour and size for the same book on every device.
  const spine=reading.spineSize(library[0]);
  assert.deepEqual(spine,reading.spineSize({...library[0],id:'other-device'}),'Size and colour do not depend on the id');
  assert.equal(spine.width,54,'1.008 pages are capped at the widest spine');
  assert.equal(reading.spineSize({title:'Kurz',pages:''}).width,34,'A book without a page count gets a medium spine');
  assert.ok(reading.spineSize({title:'Ein ziemlich langer Buchtitel',pages:90}).width>=42,'A long title gets room');
  library.filter(Boolean).forEach(b=>{const index=reading.spineColourIndex(b);assert.ok(index>=0&&index<reading.SPINE_COLOUR_COUNT);const size=reading.spineSize(b);assert.ok(size.height>=114&&size.height<150);});
  assert.equal(reading.spineSize(null).width,34,'A broken record does not crash the shelf');

  // The bookcase: bindings and leaning books are the same on every device and never cost a title its room.
  const titles=['Der Zauberberg','Tschick','Die Vermessung der Welt','Der Vorleser','Unterleuten','Stiller','Das Parfum','Momo','Homo faber','Klara und die Sonne','Der Steppenwolf','Stolz und Vorurteil','Über Menschen','Die Wand','Siddhartha','Der Wüstenplanet','Tyll','Was vom Tage übrig blieb','Corpus Delicti','Der Prozess','Die unendliche Geschichte','Schachnovelle','Im Westen nichts Neues','Das Geisterhaus','Krabat','1984','Ruhm','Fabian','Herkunft','Effi Briest'];
  const row=titles.map((title,index)=>({id:'row'+index,title,authors:'Autorin '+index%7,pages:120+index*31}));
  const drawn=reading.shelfLayout(row);
  assert.deepEqual(drawn.map(entry=>entry.book.id),row.map(b=>b.id),'The shelf keeps the order of the books');
  assert.deepEqual(drawn.map(({book,...look})=>look),reading.shelfLayout(row.map(b=>({...b,id:'x'+b.id}))).map(({book,...look})=>look),'The look does not depend on the id');
  drawn.forEach((entry,index)=>{
    const title=entry.book.title,rich=reading.SPINE_BINDINGS.indexOf(entry.binding)>2;
    assert.ok(reading.SPINE_BINDINGS.includes(entry.binding));
    assert.equal(entry.binding,reading.spineBinding(entry.book));
    if(rich){assert.ok(title.length<=12,'Only a short title gets a band, a label or ribs');assert.ok(entry.size.height>=134,'and such a book is tall enough for both');}
    if(title.length<=17)assert.ok(entry.size.height>=Math.min(139,title.length*7+20),'A one-line title fits its spine: '+title);
    else assert.ok(entry.size.width>=42&&entry.size.height>=128,'A long title gets two lines: '+title);
    if(!entry.lean){assert.equal(entry.gap,0);return;}
    assert.ok(entry.gap>=Math.ceil(entry.size.height*Math.sin(reading.SPINE_LEAN_DEGREES*Math.PI/180)),'A leaning book gets the room its top needs');
    assert.ok(index>=5&&drawn[index-1].size.height>=entry.size.height-2,'A book never leans against a shorter one');
    drawn.slice(index-5,index).forEach(other=>assert.equal(other.lean,false,'Leaning books stay rare'));
  });
  assert.ok(new Set(drawn.map(entry=>entry.binding)).size>=4,'A shelf mixes bindings');
  assert.ok(drawn.some(entry=>entry.lean)&&drawn.filter(entry=>entry.lean).length<=5,'Some books lean, most stand');
  assert.deepEqual(reading.shelfLayout([...row,{id:'new',title:'Neu',authors:'',pages:200}]).slice(0,row.length).map(entry=>entry.lean),drawn.map(entry=>entry.lean),'A new book at the end leaves the others standing as they were');
  assert.deepEqual(reading.shelfLayout(null),[]);
  assert.equal(reading.shelfLayout([null])[0].binding,reading.spineBinding(null),'A broken record does not crash the bookcase');
  const sheet=fs.readFileSync(path.join(root,'src/mobile/reading.css'),'utf8');
  assert.ok(sheet.includes(`.rd-spine-lean .rd-spine-body{transform:rotate(-${reading.SPINE_LEAN_DEGREES}deg);transform-origin:0 100%}`),'The stylesheet leans a book by the angle its room was measured for');
  reading.SPINE_BINDINGS.slice(1).forEach(binding=>assert.ok(sheet.includes('.rd-bind-'+binding),'Every binding is drawn: '+binding));

  // Bookshop check: the same ISBN, another edition of the same title, only on the list, or new.
  const shelfAtHome=[
    {id:'s1',title:'Der Zauberberg: Roman',authors:'Thomas Mann',isbn:'978-3-596-29433-6',status:'read',finishedAt:'2024-03-01',rating:5},
    {id:'s2',title:'Kassandra',authors:'Christa Wolf',isbn:'',status:'want',queuedAt:'2026-01-01T00:00:00.000Z'},
    {id:'s3',title:'Ulysses',authors:'James Joyce',isbn:'3518390015',status:'unread'},
    {id:'s4',title:'Ulysses',authors:'James Joyce',isbn:'9783518390016',status:'reading',startedAt:'2026-12-01'},
    {id:'s5',title:'Unidentified book',authors:'',isbn:'',status:'unread'},
    {id:'s6',title:'Doktor Faustus',authors:'Mann, Thomas',isbn:'',status:'dnf'},
    null,
  ];
  const shop=query=>reading.shopCheck(shelfAtHome,query);
  assert.equal(shop({isbn:'9783596294336'}).verdict,'owned','The very same ISBN is found without a title');
  assert.equal(shop({isbn:'3-596-29433-9'}).verdict,'owned','An ISBN-10 finds its ISBN-13');
  assert.deepEqual(shop({isbn:'9783518390016'}).same.map(b=>b.id),['s4','s3'],'Both copies are named, the one being read first');
  const edition=shop({isbn:'9783103481280',title:'Der Zauberberg',authors:'Mann, Thomas'});
  assert.equal(edition.verdict,'edition','Another edition of a book at home is recognised by its title');
  assert.deepEqual(edition.other.map(b=>b.id),['s1']);assert.deepEqual(edition.same,[]);
  assert.equal(shop({isbn:'9783103481280',title:'Der Zauberberg',authors:'Heinrich Böll'}).verdict,'new','The same title by someone else is another book');
  assert.equal(shop({isbn:'9783103481280',title:'Der Zauberberg'}).verdict,'edition','Without an author the title decides');
  assert.equal(shop({isbn:'9783103481280',title:'Doktor Faustus: Das Leben des deutschen Tonsetzers',authors:'Thomas Mann'}).verdict,'edition','A subtitle does not hide the book');
  assert.equal(shop({isbn:'9783423118705',title:'Kassandra. Erzählung',authors:'Christa Wolf'}).verdict,'listed','A book that is only on the list is wanted, not owned');
  assert.equal(shop({isbn:'9783103481280'}).verdict,'new','An unknown ISBN without a title is new');
  assert.equal(shop({isbn:'9783103481280',title:'Unidentified book'}).verdict,'new','Unidentified books never match each other');
  assert.equal(shop({isbn:'12345'}).isbn,'','A broken ISBN is not checked');
  assert.equal(shop({isbn:'9783103481280',title:'Der Zauberberg',authors:'Thomas Bernhard'}).verdict,'new','A shared first name is not the same author');
  assert.equal(shop({isbn:'9783103481280',title:'Doktor Faustus',authors:'Thomas Mann'}).verdict,'edition','A name written "Mann, Thomas" is the same author');
  assert.equal(shop({isbn:'9783103481280',title:'Der Zauberberg',authors:'Mann'}).verdict,'edition','A surname alone is enough');
  const twoEditions=[
    {id:'t1',title:'Malina',authors:'Ingeborg Bachmann',isbn:'9783518371411',status:'want',queuedAt:'2026-02-01T00:00:00.000Z'},
    {id:'t2',title:'Malina: Roman',authors:'Bachmann, Ingeborg',isbn:'',status:'read',finishedAt:'2020-05-05'},
    {id:'t3',title:'Malina',authors:'Ingeborg Bachmann',isbn:'',status:'want',queuedAt:'2026-03-01T00:00:00.000Z'},
  ];
  const listedButOwned=reading.shopCheck(twoEditions,{isbn:'9783518371411'});
  assert.equal(listedButOwned.verdict,'edition','A listed ISBN whose other edition is at home is not "only on the list"');
  assert.deepEqual(listedButOwned.other.map(b=>b.id),['t2','t3'],'The other editions are found from the catalogue record, without a looked-up title');
  assert.equal(reading.shopCheck(twoEditions.filter(b=>b.id!=='t2'),{isbn:'9783518371411'}).verdict,'listed');
  assert.equal(reading.shopCheck(twoEditions,{isbn:'9783103481280',title:'Malina',authors:'Ingeborg Bachmann'}).verdict,'edition','An owned copy counts before a listed one');
  assert.equal(reading.shopCheck(null,{isbn:'9783596294336'}).verdict,'new');
  assert.deepEqual(['owned','edition','listed','new'].map(reading.shopHeadline),['Hast du schon','Hast du in einer anderen Ausgabe','Steht auf deiner Liste','Noch nicht bei dir']);
  // Without a title (no internet, or an ISBN nobody knows) another edition may be at home, so only this one is ruled out.
  assert.equal(reading.shopHeadline('new',false),'Diese Ausgabe hast du nicht');
  assert.equal(reading.shopHeadline('owned',false),'Hast du schon');
  assert.equal(reading.shopStatus(shelfAtHome[0],shelfAtHome),'Gelesen 2024, 5 Sterne');
  assert.equal(reading.shopStatus({status:'read',rating:1},[]),'Gelesen, 1 Stern');
  assert.equal(reading.shopStatus(shelfAtHome[1],shelfAtHome),'Auf deiner Liste, Platz 1');
  assert.equal(reading.shopStatus(shelfAtHome[3],shelfAtHome),'Liest du gerade');
  assert.equal(reading.shopStatus(shelfAtHome[5],shelfAtHome),'Im Katalog, weggelegt');
  assert.equal(reading.shopStatus(shelfAtHome[2],shelfAtHome),'Im Katalog, ungelesen');
  assert.deepEqual(reading.shopSearch(shelfAtHome,'mann').books.map(b=>b.id),['s6','s1'],'A typed author finds every book, whatever its state');
  assert.deepEqual(reading.shopSearch(shelfAtHome,'  '),{total:0,books:[]});
  const limited=reading.shopSearch(shelfAtHome,'u',1);
  assert.equal(limited.books.length,1);assert.equal(limited.total,5,'The count tells how many more there are');

  // The year as a picture: every book of the year fits the case, at the largest scale that does.
  const room={width:912,height:860};
  const fewBooks=reading.yearPictureLayout(row.slice(0,3),room);
  assert.equal(fewBooks.scale,3,'A few books are drawn large');
  assert.equal(fewBooks.rows.length,1);assert.equal(fewBooks.left,0);
  const year24=reading.yearPictureLayout(row.slice(0,24),room);
  assert.deepEqual(year24.rows.flat().map(entry=>entry.book.id),row.slice(0,24).map(b=>b.id),'The picture keeps the order of the shelf');
  const fullYear=Array.from({length:140},(_,index)=>({...row[index%row.length],id:'many'+index}));
  [fewBooks,year24,reading.yearPictureLayout(fullYear,room)].forEach(layout=>{
    assert.equal(layout.left,0);
    assert.ok(layout.rows.length*reading.SHELF_ROW*layout.scale<=room.height,'The rows fit the height');
    layout.rows.forEach(line=>line.forEach((entry,index)=>{
      assert.ok(entry.x>=entry.gap&&(entry.x+entry.size.width)*layout.scale<=room.width+0.001,'No book leaves the case');
      if(index>0){const before=line[index-1];assert.ok(entry.x-entry.gap>=before.x+before.size.width,'Books do not overlap');}
    }));
  });
  assert.ok(reading.yearPictureLayout(fullYear,room).scale<year24.scale,'A full year is drawn smaller');
  const flood=reading.yearPictureLayout(Array.from({length:1500},(_,index)=>({...row[index%row.length],id:'flood'+index})),room);
  assert.equal(flood.scale,0.4);
  assert.equal(flood.rows.flat().length+flood.left,1500,'What does not fit is counted, not dropped silently');
  assert.ok(flood.left>0&&flood.rows.length*reading.SHELF_ROW*flood.scale<=room.height);
  assert.deepEqual(reading.yearPictureLayout([],room),{scale:3,rows:[],left:0});
  const picture=fs.readFileSync(path.join(root,'src/mobile/yearPicture.js'),'utf8');
  assert.ok(/post:\{width:1080,height:1350,/.test(picture)&&/story:\{width:1080,height:1920,head:270,foot:330,/.test(picture),'The picture comes as a 4:5 post and as a 9:16 story that leaves the head and foot free');
  assert.ok(/\.rd-picture\{width:min\(100%,calc\(min\(54vh,500px\)\*var\(--rd-ratio,\.8\)\)\)/.test(fs.readFileSync(path.join(root,'src/mobile/reading.css'),'utf8'))&&fs.readFileSync(path.join(root,'src/mobile/ReadingApp.jsx'),'utf8').includes("'--rd-ratio':size.width/size.height"),'The preview keeps the ratio of the picture on narrow phones');
  // The storybook look: one palette for the page and the picture, a colour for every spine index, drawings fed from the books.
  {
    const css=fs.readFileSync(path.join(root,'src/mobile/reading.css'),'utf8'),app=fs.readFileSync(path.join(root,'src/mobile/ReadingApp.jsx'),'utf8'),drawings=fs.readFileSync(path.join(root,'src/mobile/drawings.jsx'),'utf8');
    const palette=/READING_SPINE_COLOURS=(\[\[.*?\]\]);/.exec(app);
    assert.ok(palette,'The spine palette is one list in ReadingApp.jsx');
    const pairs=JSON.parse(palette[1].replace(/'/g,'"'));
    assert.equal(pairs.length,reading.SPINE_COLOUR_COUNT,'Every spine colour index has a colour');
    const light=hex=>{const [r,g,b]=[1,3,5].map(at=>parseInt(hex.slice(at,at+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;};
    pairs.forEach(([background,ink])=>{const [high,low]=[light(background),light(ink)].sort((x,y)=>y-x);assert.ok((high+.05)/(low+.05)>=4.5,`A title on ${background} stays readable`);});
    ['ReadingHero','ReadingCrown','ReadingPlant','ReadingLandscape','ReadingVignette','ReadingSpineStar'].forEach(name=>assert.ok(drawings.includes(`export function ${name}(`)&&app.includes(`<${name}`),`${name} is drawn in the phone view`));
    assert.ok(/<div className="rd-head">[\s\S]*\{hero\}[\s\S]*className=\{'rd-yearline'[\s\S]*<\/div>\s*(?:\{freeze\.phase[^\n]*className="rd-freeze"[^\n]*\s*)?<h1 className="rd-h1 rd-hero-title">/.test(app)&&/\.rd-hero\{[^}]*max-width:min\(330px,32vh,/.test(css),'The first screen keeps the drawing, the year plate and the heading together, with only the book freeze between them while it is on, and the drawing never takes more than a third of the height');
    assert.ok(!/Math\.random/.test(drawings)&&!/Math\.random/.test(picture),'The drawings look the same on every visit');
    assert.ok(css.includes('@media (prefers-color-scheme:dark)')&&css.includes('body.theme-dark .rd-root'),'The night colours follow the device and the catalogue setting');
    assert.ok(picture.includes("PAPER='#f1ece2'")&&/--rd-bg:#f1ece2/.test(css),'The picture to share is drawn on the same paper as the page');
    assert.ok(!/foil|labelInk/.test(picture)&&!/foil|labelInk/.test(app),'The picture asks for nothing the spine colours no longer give');
    assert.ok(/Archivo:wdth,wght@[^&"]*125,900/.test(fs.readFileSync(path.join(root,'index.html'),'utf8'))&&picture.includes("'900 expanded 120px Archivo'"),'The heavy lettering is loaded for the page and for the picture');
  }
  // The living drawings: movement only where the device allows it, none that never ends outside the one picture, none that takes taps.
  {
    const css=fs.readFileSync(path.join(root,'src/mobile/reading.css'),'utf8'),app=fs.readFileSync(path.join(root,'src/mobile/ReadingApp.jsx'),'utf8'),shelving=fs.readFileSync(path.join(root,'src/mobile/shelving.js'),'utf8');
    const from=css.indexOf('@media (prefers-reduced-motion:no-preference){'),to=css.indexOf('\n}',from),still=css.slice(0,from)+css.slice(to);
    assert.ok(from>0&&!/animation[^;}]*infinite/.test(still),'Endless movement exists only without "reduce motion"');
    assert.ok(/\.rd-resting \*,\.rd-root:has\(\.rd-sheet-wrap\) \.rd-crown \*,\.rd-root:has\(\.rd-sheet-wrap\) \.rd-hero \*\{animation-play-state:paused\}/.test(css.slice(from,to)),'The sea rests out of sight and under a sheet');
    assert.ok(/\.rd-glints\{[^}]*pointer-events:none/.test(css),'The light of the star takes no taps');
    const {shelveSpine}=await import('data:text/javascript,'+encodeURIComponent(shelving));
    const calls=[],sprout={animate(frames,options){calls.push([sprout,frames,options]);}},spine=(left,top)=>({offsetLeft:left,offsetTop:top,offsetWidth:40,firstElementChild:{offsetHeight:130},style:{},classList:{add(){},remove(){}},querySelector:()=>null,closest(name){return name==='.rd-case'?{querySelectorAll:part=>part==='.rd-newest'?[sprout]:[]}:this.shelf;},animate(frames,options){calls.push([this,frames,options]);}});
    const row=[spine(10,0),spine(51,0),spine(92,0)],shelf={children:row,offsetLeft:4,offsetWidth:300};row.forEach(entry=>{entry.shelf=shelf;});
    const before=global.window;
    global.window={matchMedia:()=>({matches:true})};
    assert.equal(shelveSpine(row[1]),0,'With "reduce motion" the book simply stands there and the next one is offered at once');
    assert.equal(calls.length,0);
    global.window={matchMedia:()=>({matches:false})};
    const takes=shelveSpine(row[1]);
    assert.ok(takes>1000&&takes<2500,'The arrival is short');
    const grown=calls.filter(([entry])=>entry===sprout);
    assert.ok(grown.length===1&&grown[0][2].delay+grown[0][2].duration<takes&&grown[0][2].fill==='backwards','What the book brings to the garden sprouts within the arrival');
    const turns=target=>calls.filter(([entry])=>entry===target).flatMap(([,frames])=>frames).map(frame=>Number(/rotate\((-?[\d.]+)deg\)/.exec(frame.transform)?.[1]||0));
    assert.ok(Math.min(...turns(row[0]))<0&&Math.max(...turns(row[2]))>0,'The neighbours lean away from the new book');
    assert.ok(Math.abs(Math.min(...turns(row[0])))<=2,'A book at the edge does not lean through the frame of the case');
    global.window=before;
    assert.ok(/pause\(takes\)\.then/.test(app)&&/if\(turn===landing\.current&&document\.getElementById\('rd-spine-'\+id\)\)setSheet\(open=>open\|\|\{kind:'offer',id,/.test(app),'The next book is offered once the finished one stands, and never over another sheet or after taking it back');
  }
  const factsOf=review=>reading.yearPictureFacts(review).map(fact=>`${fact.value} ${fact.label}`);
  assert.deepEqual(factsOf({year:2026,count:24,previousCount:18,pages:9100,fiveStars:[{},{}],topAuthor:{name:'Thomas Mann',books:[{},{}]}}),['9.100 Seiten','2 mit fünf Sternen','6 mehr als 2025']);
  assert.deepEqual(factsOf({year:2026,count:5,previousCount:9,pages:0,fiveStars:[],topAuthor:{name:'Thomas Mann',books:[{},{},{}]}}),['3 von Thomas Mann'],'Fewer books than last year is not put on the picture');
  assert.deepEqual(factsOf({year:2026,count:1,previousCount:0,pages:0,fiveStars:[],topAuthor:null}),[]);
  const pictureMonths=reading.yearPictureMonths([{id:'a',status:'read',finishedAt:'2026-02-03'},{id:'b',status:'read',finishedAt:'2026-02-20'},{id:'c',status:'read',finishedAt:'2026-12-01'},{id:'d',status:'read',finishedAt:'2025-02-01'},{id:'e',status:'reading',finishedAt:''}],2026);
  assert.deepEqual(pictureMonths.map(month=>month.books.map(book=>book.id).join('')),['','ab','','','','','','','','','','c']);
  assert.equal(pictureMonths[1].label,'F');
  assert.ok(picture.includes('yearPictureLayout(books,room)')&&picture.includes('SPINE_LEAN_DEGREES'),'The picture is drawn from the same layout as the shelves');

  // Books that can be started.
  const all=reading.startCandidates(library);
  assert.deepEqual(all.books.map(b=>b.id),['i','j','k'],'Wish list first, then put aside, then unread; read, reading and reference books are not offered');
  assert.deepEqual(reading.startCandidates(library,'tolstoi krieg').books.map(b=>b.id),['k'],'Every word has to match, in title or author');
  assert.deepEqual(reading.startCandidates(library,'KASSANDRA').books.map(b=>b.id),['i']);
  assert.deepEqual(reading.startCandidates([book('s','Die Straße','Cormac McCarthy',250,'want','','')],'strasse').books.map(b=>b.id),['s'],'ß and ss find each other');
  assert.deepEqual(reading.startCandidates([book('u','Über Menschen','Juli Zeh',400,'want','','')],'uber').books.map(b=>b.id),['u'],'Umlauts can be typed without dots');
  assert.equal(reading.startCandidates(library,'gibt es nicht').total,0);
  assert.deepEqual(reading.startCandidates([book('n','Ulysses','James Joyce',1008,'unread','','',0,{isbn:'9783518390016'})],'978-3-518-39001-6').books.map(b=>b.id),['n'],'An ISBN typed with hyphens finds the book');
  const known=reading.startCandidates(library,'zauberberg');
  assert.equal(known.total,0);
  assert.deepEqual(known.known.map(b=>b.id),['a'],'A typed title that is already read is recognised');
  assert.equal(known.knownExact,false);
  assert.equal(reading.startCandidates(library,'der zauberberg').knownExact,true,'An exact title match must not be entered a second time');
  assert.deepEqual(reading.startCandidates(library).known,[],'Without a search nothing is reported as known');
  const many=Array.from({length:60},(_,i)=>book('m'+i,'Band '+String(i).padStart(2,'0'),'Autor',100,'unread','',''));
  assert.equal(reading.startCandidates(many).books.length,40);
  assert.equal(reading.startCandidates(many).total,60);

  // "Als Nächstes": the books marked "Want to read", in the order they were put on the list.
  const queued=(id,title,queuedAt,addedAt,status='want')=>({id,title,authors:'Autor',status,queuedAt,addedAt});
  const list=[
    queued('q1','Zuletzt vorgemerkt','2026-12-24T09:00:00.000Z','2019-01-01T00:00:00.000Z'),
    queued('q2','Im Katalog markiert','','2026-12-01T00:00:00.000Z'),
    queued('q3','Zuerst vorgemerkt','2026-12-20T10:00:00.000Z','2026-12-23T00:00:00.000Z'),
    queued('q4','Ohne jede Zeit','',''),
    queued('q5','Ungelesen','','2018-01-01T00:00:00.000Z','unread'),
    queued('q6','Weggelegt','2026-01-01T00:00:00.000Z','2018-01-01T00:00:00.000Z','dnf'),
    queued('q7','Gelesen','','2018-01-01T00:00:00.000Z','read'),
    null
  ];
  assert.deepEqual(reading.upNext(list).map(b=>b.id),['q2','q3','q1','q4'],'The place on the list decides; a book marked in the catalogue counts from the day it was added; a book without any time comes last');
  assert.deepEqual(reading.upNext(library).map(b=>b.id),['i']);
  assert.deepEqual(reading.upNext(null),[]);
  assert.deepEqual(reading.queuePatch(new Date('2026-12-24T18:00:00.000Z')),{status:'want',queuedAt:'2026-12-24T18:00:00.000Z'});
  const first=reading.queueFirstPatch(list,list[0],new Date('2026-12-24T18:00:00.000Z'));
  assert.deepEqual(first,{status:'want',queuedAt:'2026-11-30T23:59:59.000Z'},'The first place is just ahead of the book that was first');
  assert.deepEqual(reading.upNext(list.map(b=>b&&b.id==='q1'?{...b,...first}:b)).map(b=>b.id),['q1','q2','q3','q4']);
  const alone=reading.queueFirstPatch([list[3]],list[3],new Date('2026-12-24T18:00:00.000Z'));
  assert.deepEqual(alone,{status:'want',queuedAt:'2026-12-24T18:00:00.000Z'},'The only book on the list is already first');
  assert.equal(reading.queueFirstPatch([list[3],list[4]],list[4],new Date('2026-12-24T18:00:00.000Z')).queuedAt,'2026-12-24T17:59:59.000Z','Ahead of a book without any time');
  assert.deepEqual(reading.unqueuePatch(),{status:'unread',queuedAt:''},'Taken off the list, the book is simply unread again');
  assert.deepEqual(reading.startBookPatch(list[0],'2026-12-24'),{status:'reading',startedAt:'2026-12-24',queuedAt:''},'A started book gives up its place on the list');
  assert.deepEqual(reading.startBookPatch(list[4],'2026-12-24'),{status:'reading',startedAt:'2026-12-24'},'A book that was never on the list is not touched beyond the start');
  assert.deepEqual(reading.revertPatch(list[0],reading.startBookPatch(list[0],'2026-12-24')),{status:'want',startedAt:'',queuedAt:'2026-12-24T09:00:00.000Z'},'Undo puts the book back in its place');
  assert.deepEqual(reading.queueCandidates(list).books.map(b=>b.id),['q5','q6'],'Only unread and put-aside books can be put on the list');
  assert.deepEqual(reading.queueCandidates(list,'zuerst').known.map(b=>b.id),['q3'],'A typed title that is already on the list is recognised');
  assert.deepEqual(reading.startCandidates(list).books.map(b=>b.id),['q2','q3','q1','q4','q6','q5'],'The start list shows the "Als Nächstes" books first, in their order');

  // Patches.
  assert.deepEqual(reading.startReadingPatch('2026-12-24'),{status:'reading',startedAt:'2026-12-24'});
  assert.deepEqual(reading.finishReadingPatch(library[6],'2026-12-24',4),{status:'read',finishedAt:'2026-12-24',rating:4,readCount:1});
  assert.deepEqual(reading.finishReadingPatch({...library[6],readCount:1},'2026-12-24',9),{status:'read',finishedAt:'2026-12-24',rating:5,readCount:2},'Reading a book again counts once more');
  assert.deepEqual(reading.finishReadingPatch({...library[0],readCount:1},'2026-02-04',5),{status:'read',finishedAt:'2026-02-04',rating:5},'Correcting the date of a read book does not count as another read');
  assert.deepEqual(reading.finishReadingPatch(library[5],'',0),{status:'read',finishedAt:'',rating:0,readCount:1},'A read book may stay without a date; nothing is invented');
  assert.equal(reading.finishReadingPatch(library[6],'2026-12-01',0).startedAt,'','A finish date before the start date drops the start date');
  assert.deepEqual(reading.putAsidePatch(),{status:'dnf'});
  assert.deepEqual(reading.revertPatch(library[6],{status:'read',finishedAt:'2026-12-24',rating:4,readCount:1}),{status:'reading',finishedAt:'',rating:0,readCount:''});

  // The app must not invent a finish date for a book that is marked as read without one.
  const app=fs.readFileSync(path.join(root,'src/App.jsx'),'utf8');
  assert.doesNotMatch(app,/if\(!b\.finishedAt\)b=\{\.\.\.b,finishedAt:todayISO\(\)\}/,'Saving a read book without a finish date does not set today');

  // The place on the "Als Nächstes" list is a field of the copy. It is only stored when there is one, so copies
  // that never were on the list stay byte for byte what they were, and the Dropbox sync does not see them as changed.
  assert.match(app,/const queuedAt=String\(c\.queuedAt\|\|''\)\.trim\(\);if\(queuedAt\)copy\.queuedAt=queuedAt;/,'A loaded copy keeps its place on the list');
  assert.match(app,/if\(queuedAt\)copy\.queuedAt=queuedAt;else delete copy\.queuedAt;/,'A cleared place is removed from the copy instead of coming back from the previous one');
  assert.match(app,/queuedAt:copy\.queuedAt\|\|'',/,'The book view carries the place');
  assert.ok(app.includes('b=followStatus(b,booksRef.current.find(x=>x.id===b.id));'),'Marking a book "Want to read" in the catalogue puts it at the end of the list, see book-changes-regression');
  const phone=fs.readFileSync(path.join(root,'src/mobile/ReadingApp.jsx'),'utf8');
  assert.ok(phone.includes("onOpenShop={onLookupIsbn?()=>setSheet({kind:'shop'}):undefined}")&&app.includes('onLookupIsbn={resolveFindMetadata}'),'The Jetzt tab opens the bookshop check, which looks a book up without adding it');
  assert.ok(/if\(first\.same\.length\)\{setChecked\([^}]*looked:false\}\);return;\}/.test(phone),'A book with a known ISBN is answered without the network');
  assert.ok(/onShare=\{year=>setSheet\(\{kind:'picture',year\}\)\}/.test(phone)&&phone.includes('Als Bild teilen'),'The year review offers the picture');
  assert.ok(phone.includes("navigator.canShare({files:[file]})")&&phone.includes('download={picture.name}')&&phone.includes("canvas.toBlob(resolve,'image/jpeg',.92)")&&phone.includes("${shape==='story'?'-story':''}.jpg"),'The picture can be shared where the phone allows it and saved everywhere');
  assert.match(phone,/const pace=leaving\?`Auf Wiedersehen, \$\{shownYear\}!`:goal\?goalProgress\(\{goal,done:mine\.length,year,today\}\)\.plan:'';/,'The Jetzt tab shows the pace of this year\'s goal');
  assert.match(phone,/if\(finishing\)\{\s*land\(book\.id\);/,'Finishing a book leads to the shelf and to the offer');
  assert.match(phone,/className="rd-cover-button" data-book=\{head\.id\} onClick=\{event=>onOpenQueued\(head,event\.currentTarget\)\}/,'The first book of the list can still be taken off when it is shown as a card');
  assert.match(phone,/sheet\.kind==='queued'&&sheetBook\.status!=='want'\|\|sheet\.kind==='home'&&\['read','reading','want'\]\.includes\(sheetBook\.status\)\|\|sheet\.kind==='offer'&&!offer\|\|sheet\.kind==='time'&&[^;]*setSheet\(null\);/,'A sheet about a listed book closes when the book left the list elsewhere');

  // Catalogue keyboard shortcuts (n = new book, Ctrl+K ...) must not act behind the phone view.
  assert.match(app,/const h=e=>\{if\(activeView==='easy'\|\|deviceView==='reading'\|\|!loadedRef\.current\)return;/,'Catalogue shortcuts are off in the reading view');

  // Two books in progress stand side by side on one shelf; a single book and the odd one out keep the wide card.
  {
    const rows=new Function(phone.match(/function readingRows\(books\)\{[^\n]*\}/)[0]+';return readingRows;')();
    assert.deepStrictEqual([0,1,2,3,4,5].map(count=>rows(Array.from({length:count},(_,index)=>index)).map(row=>row.length)),[[],[1],[2],[2,1],[2,2],[2,2,1]],'Books in progress are laid out two to a shelf');
    assert.ok(phone.includes('readingRows(reading).map(row=>row.length===2')&&phone.includes('className="rd-pair"')&&phone.includes("'rd-now'+(stand?' rd-now-stand':'')"),'The Jetzt page puts two books on one shelf');
    const css=fs.readFileSync(path.join(root,'src/mobile/reading.css'),'utf8');
    assert.ok(/\.rd-pair::before\{[^}]*top:142px/.test(css)&&/\.rd-pair\{[^}]*padding:16px /.test(css)&&/\.rd-now-stand \.rd-cover\{width:84px;height:126px\}/.test(css),'The shelf board sits right under the two covers');
  }

  // How long a book has been in progress.
  assert.deepEqual(['2026-12-13','2026-12-24','2026-12-25','2026-12-26','','2023-12-25'].map(day=>reading.startedAgo(day,'2026-12-25')),['Vor 12 Tagen angefangen','Gestern angefangen','Heute angefangen','','','Vor 1.096 Tagen angefangen']);
  assert.deepEqual(['2026-12-13','2026-12-24','2026-12-25'].map(day=>reading.startedAgo(day,'2026-12-25',true)),['Seit 12 Tagen','Seit gestern','Seit heute']);
  assert.equal(reading.startedAgo('2026-12-31','2027-01-02'),'Vor 2 Tagen angefangen','Counts across the turn of the year');

  // The monthly look back.
  {
    const done=(id,finishedAt,rating=0,pages=100,startedAt='')=>({id,title:id,authors:'Autor '+id,status:'read',finishedAt,rating,pages,startedAt});
    const shelf=[done('n1','2026-11-10'),done('n2','2026-11-20'),done('d1','2026-12-02',5,300,'2026-11-30'),done('d2','2026-12-10',3,200,'2026-12-01'),done('d3','2026-12-20',4,0),done('u',''),done('future','2027-06-01'),{...done('r','2026-10-01'),status:'reading'}];
    assert.deepEqual(reading.readingMonths(shelf,'2026-12-25'),['2026-12','2026-11'],'Only months with a finished book, newest first, nothing from the future');
    assert.equal(reading.lookBackMonth(shelf,'2026-12-25'),'2026-12');
    assert.equal(reading.lookBackMonth(shelf,'2026-12-03'),'2026-11','In the first week the month before gets its look back');
    assert.equal(reading.lookBackMonth(shelf,'2027-01-01'),'2026-12','December gets it in January');
    assert.equal(reading.lookBackMonth(shelf,'2027-03-20'),'2026-12','A month without a book shows the last one that has some');
    assert.equal(reading.lookBackMonth([],'2026-12-25'),'');
    const december=reading.monthReview(shelf,'2026-12','2027-01-02');
    assert.deepEqual([december.label,december.count,december.pages,december.comparison,december.favourite.id,december.fastest.book.id,december.fastest.days,december.running],['Dezember 2026',3,500,'1 Buch mehr als im November.','d1','d1',3,false]);
    assert.equal(reading.monthReview(shelf,'2026-12','2026-12-25').label,'Dezember');
    const behind=[...shelf.slice(0,2),done('d1','2026-12-02')];
    assert.equal(reading.monthReview(behind,'2026-12','2026-12-05').comparison,'','A running month is not told that it is behind');
    assert.equal(reading.monthReview(behind,'2026-12','2027-01-01').comparison,'1 Buch weniger als im November.');
    assert.equal(reading.monthReview(behind,'2026-12','2027-01-01').favourite,null);
    assert.equal(reading.monthReview([done('j','2027-01-05'),done('d','2026-12-05')],'2027-01','2027-02-01').comparison,'Genauso viele wie im Dezember.');
  }

  // Reading time of the finished books of a month or year.
  {
    const timed=(id,finishedAt,readMinutes)=>book(id,'Titel '+id,'A',100,'read','',finishedAt,0,{readMinutes});
    const shelf=[timed('a','2026-12-03',380),timed('b','2026-12-10',45),timed('c','2026-12-11',0),timed('d','2026-11-02',60),{...timed('e','',600),status:'reading'}];
    const month=reading.monthReview(shelf,'2026-12','2027-01-02').time;
    assert.deepEqual([month.minutes,month.label,month.line,month.most.id],[425,'7 Std. 5 Min.','7 Std. 5 Min. Lesezeit, bei 2 von 3 Büchern notiert','a']);
    assert.equal(reading.monthReview(shelf,'2026-11','2027-01-02').time.line,'1 Std. Lesezeit');
    assert.equal(reading.yearReview(shelf,2026).time.minutes,485,'A book still being read does not count yet');
    assert.deepEqual(reading.readingTime([shelf[2]]),{minutes:0,noted:0,label:'',line:'',most:null},'Without a noted time nothing is said');
  }

  // Suggestions for the next book.
  {
    const entry=(id,authors,pages,status='want',extra={})=>({id,title:'Titel '+id,authors,pages,status,...extra});
    const wishes=[entry('w1','Christa Wolf',300),entry('w2','Neu Hier',150),entry('w3','Andere Person',900),entry('w4','Noch Jemand',''),entry('x1','Ungelesen',100,'unread'),entry('r1','Wolf, Christa',200,'read',{rating:5}),entry('r2','Andere Person',200,'read',{rating:2})];
    for(const seed of [0,.2,.5,.77,.999]){
      const picks=reading.nextPicks(wishes,seed);
      assert.deepEqual(picks.map(pick=>pick.book.id).sort(),['w1','w2','w3','w4'],'Every listed book comes up once; unread books stay out while the list offers a choice');
      const why=Object.fromEntries(picks.map(pick=>[pick.book.id,pick.reason]));
      assert.equal(why.w1,'Von Christa Wolf hat dir schon „Titel r1“ gefallen.');
      assert.match(why.w2,/^Schnell gelesen/);assert.match(why.w3,/^Ein dickes Buch/);assert.equal(why.w4,'Zufällig gezogen.');
      assert.equal(picks[3].book.id,'w4','Suggestions with a reason come first');
      assert.deepEqual(reading.nextPicks(wishes,seed),picks,'The same seed draws the same order');
    }
    assert.ok(new Set(Array.from({length:20},(_,index)=>reading.nextPicks(wishes,index/20)[0].book.id)).size>1,'The first suggestion is not always the same');
    assert.deepEqual(reading.pickPool([wishes[0],wishes[4],wishes[5],entry('d','A',1,'dnf'),{id:'no',title:'Unidentified book',status:'unread'}]).map(b=>b.id),['w1','x1'],'With one book on the list the unread ones join in, but nothing put aside, read or unidentified');
    assert.deepEqual(reading.nextPicks(null,.5),[]);
  }
  assert.ok(phone.includes('startedAgo(book.startedAt,today,stand)'),'A book in progress says how long ago it was started');
  assert.ok(/pickPool\(books\)\.length>1/.test(phone)&&phone.includes('nextPicks(books,Math.random())'),'The button is there when there is something to choose from');
  assert.ok(phone.includes('lookBackMonth(books,today)')&&phone.includes("setSheet({kind:'month',month})"),'The Jetzt tab shows the look back card');

  console.log('Reading tracker regression checks passed: dates, shelves per year, year review, goals, spines, start list, the "Als Nächstes" list, and patches.');
})().catch(error=>{console.error(error);process.exit(1);});
