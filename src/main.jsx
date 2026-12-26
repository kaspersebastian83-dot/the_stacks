import React from 'react';
import {createRoot} from 'react-dom/client';
import App,{StartupErrorBoundary} from './App.jsx';
import './styles.css';
import './storybook.css';
import ChristmasSeason from './ChristmasSeason.jsx';

createRoot(document.getElementById('root')).render(
  <StartupErrorBoundary><ChristmasSeason><App/></ChristmasSeason></StartupErrorBoundary>
);

// Keeps the app on the device, so it opens without internet (public/sw.js).
if(import.meta.env.PROD&&'serviceWorker' in navigator){
  const store=()=>navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js',{updateViaCache:'none'}).catch(()=>{});
  if(document.readyState==='complete')store();else window.addEventListener('load',store,{once:true});
}
