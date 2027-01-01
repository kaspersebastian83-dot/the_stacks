#!/usr/bin/env node
'use strict';

const {spawnSync}=require('node:child_process');
const path=require('node:path');

const suites=[
  'search-regression.test.js',
  'visual-browse.test.js',
  'library-browse-refinement.test.js',
  'ai-export-regression.test.js',
  'core-model-regression.test.js',
  'isbn-regression.test.js',
  'isbn-recognition-regression.test.js',
  'isbn-rescue-regression.test.js',
  'bulk-retry-unidentified-regression.test.js',
  'retry-unidentified-regression.test.js',
  'scan-regression.test.js',
  'backup-roundtrip-regression.test.js',
  'location-regression.test.js',
  'find-put-away-regression.test.js',
  'bookcase-navigation-regression.test.js',
  'physical-location-workflow-regression.test.js',
  'visual-bookcase-regression.test.js',
  'move-books-regression.test.js',
  'shelf-audit-regression.test.js',
  'physical-library-integration.test.js',
  'physical-location-migration.test.js',
  'storage-mode-regression.test.js',
  'data-safety-regression.test.js',
  'reading-tracker-regression.test.js',
  'series-regression.test.js',
  'living-picture-regression.test.js',
  'new-year-regression.test.js',
  'christmas-regression.test.js',
  'reading-timer-regression.test.js',
  'reading-days-regression.test.js',
  'bookmark-regression.test.js',
  'clockwork-regression.test.js',
  'quotes-regression.test.js',
  'book-freeze-regression.test.js',
  'library-sync-regression.test.js',
  'fill-gaps-regression.test.js',
  'offline-regression.test.js',
  'storage-protection-regression.test.js',
  'reset-safety-regression.test.js',
  'book-changes-regression.test.js',
  'phone-basics-regression.test.js',
  'read-again-regression.test.js',
  'half-stars-regression.test.js',
  'design-check-regression.test.js'
];

let failures=0;
console.log(`Running ${suites.length} regression suites in deterministic order.\n`);

suites.forEach((suite,index)=>{
  const file=path.join(__dirname,suite);
  console.log(`[${index+1}/${suites.length}] RUN  ${suite}`);
  const result=spawnSync(process.execPath,[file],{
    cwd:path.join(__dirname,'..'),
    encoding:'utf8',
    env:{...process.env,FORCE_COLOR:'0'}
  });
  const stdout=result.stdout||'';
  const stderr=result.stderr||'';

  if(result.status===0&&!result.error){
    if(stdout.trim())console.log(stdout.trim());
    console.log(`[${index+1}/${suites.length}] PASS ${suite}\n`);
    return;
  }

  failures++;
  console.error(`[${index+1}/${suites.length}] FAIL ${suite}`);
  if(result.error)console.error(result.error.stack||result.error.message);
  if(stdout.trim())console.error('--- stdout ---\n'+stdout.trim());
  if(stderr.trim())console.error('--- stderr ---\n'+stderr.trim());
  if(result.signal)console.error(`Terminated by signal: ${result.signal}`);
  else console.error(`Exit code: ${result.status===null?'unknown':result.status}`);
  console.error('');
});

if(failures){
  console.error(`REGRESSION FAIL: ${failures} of ${suites.length} suites failed.`);
  process.exitCode=1;
}else{
  console.log(`REGRESSION PASS: ${suites.length} of ${suites.length} suites passed.`);
}
