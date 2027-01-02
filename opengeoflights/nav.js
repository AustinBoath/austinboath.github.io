// OpenGeoFlights · shared site navigation.
// Edit the MENU below ONCE: every page that includes this script gets the same navbar.
// Usage in each page:  <link rel="stylesheet" href="nav.css?v=1"> in <head>,
//                      <script src="nav.js?v=1"></script> where the old <header> was.
(function(){
'use strict';

const ICONS={
  plane:'<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.4.7c-.2.4-.1.9.3 1.1L9 12l-3 3H3l-1 1 3 2 2 3 1-1v-3l3-3 3.5 5.3c.2.4.7.5 1.1.3l.7-.4c.4-.2.6-.6.5-1.1z"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  map:'<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  network:'<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8.5 6h7M7 8l4 8M17 8l-4 8"/>',
  chart:'<path d="M4 20V11M10 20V4M16 20V13M21 20H3"/>',
  ticket:'<path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  route:'<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H14a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h5.5"/>',
  pencil:'<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
  wrench:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
  ruler:'<path d="M3 17 17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  mountain:'<path d="m3 20 6-11 4 7 3-5 5 9z"/>',
  wind:'<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>'
};

// file: page file name ('' = index). Add or move entries here.
const MENU=[
  {label:'Explore',icon:'compass',items:[
    {label:'Live viewer',file:'',href:'./',icon:'map',desc:'Flights on the map'},
    {label:'Topo map',file:'topo.html',icon:'mountain',desc:'Terrain and elevation'},
    {label:'Wind map',file:'wind.html',icon:'wind',desc:'Simulated surface wind'},
    {label:'Route connections',file:'connections.html',icon:'network',desc:'Who connects where'},
    {label:'Stats',file:'stats.html',icon:'chart',desc:'Rankings and numbers'}]},
  {label:'Travel',icon:'ticket',items:[
    {label:'Booking',file:'booking.html',icon:'ticket',desc:'Search and book itineraries'},
    {label:'Flight planner',file:'planner.html',icon:'route',desc:'Single-flight planner'},
    {label:'Timetable',file:'board.html',icon:'chart',desc:'Weekly schedules and frequencies'}]},
  {label:'Tools',icon:'wrench',items:[
    {label:'Airline studio',file:'editor.html',icon:'pencil',desc:'Create and edit airlines'},
    {label:'Distance tool',file:'measure.html',icon:'ruler',desc:'Great-circle distance A to B'},
    {label:'Maintenance',file:'maintenance.html',icon:'wrench',desc:'Database errors to fix'}]}
];

const svg=(n,c)=>`<svg class="ogf-i${c?' '+c:''}" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');

let cur=location.pathname.split('/').pop()||'';
if(cur==='index.html')cur='';
const forced=document.currentScript&&document.currentScript.dataset.page;
if(forced!==undefined)cur=forced;

const groups=MENU.map((g,i)=>{
  const active=g.items.some(it=>it.file===cur);
  return `<li class="ogf-group${active?' is-active':''}">
    <button type="button" class="ogf-top" aria-haspopup="true" aria-expanded="false" aria-controls="ogf-sub-${i}">${svg(g.icon)}<span>${esc(g.label)}</span>${svg('chevron','ogf-chev')}</button>
    <ul class="ogf-sub" id="ogf-sub-${i}">${g.items.map(it=>
      `<li><a href="${esc(it.href||it.file)}"${it.file===cur?' aria-current="page" class="is-current"':''}>${svg(it.icon)}<span><b>${esc(it.label)}</b><small>${esc(it.desc||'')}</small></span></a></li>`).join('')}</ul>
  </li>`;
}).join('');

const ds=document.currentScript.dataset;
const html=`<nav class="ogf-nav" id="siteNav" aria-label="Main">
  <a class="ogf-brand" href="./">${svg('plane')}<span>OpenGeoFlights</span>${ds.version?`<small class="ogf-ver">${esc(ds.version)}</small>`:''}</a>
  ${ds.clock!==undefined?'<time id="utcClock" class="ogf-clock" aria-label="Current UTC time"></time>':''}
  <button type="button" class="ogf-burger" aria-label="Menu" aria-expanded="false" aria-controls="ogf-menu">${svg('menu')}</button>
  <ul class="ogf-menu" id="ogf-menu">${groups}</ul>
</nav>`;

const old=document.getElementById('siteNav');
if(old)old.remove();
document.currentScript.insertAdjacentHTML('beforebegin',html);

const nav=document.getElementById('siteNav');
const tops=[...nav.querySelectorAll('.ogf-top')];
const burger=nav.querySelector('.ogf-burger');
const closeAll=except=>tops.forEach(b=>{if(b!==except){b.setAttribute('aria-expanded','false');b.parentElement.classList.remove('open');}});

tops.forEach(b=>{
  b.addEventListener('click',e=>{
    e.stopPropagation();
    const open=b.getAttribute('aria-expanded')!=='true';
    closeAll(b);
    b.setAttribute('aria-expanded',open);
    b.parentElement.classList.toggle('open',open);
  });
});
burger.addEventListener('click',e=>{
  e.stopPropagation();
  const open=burger.getAttribute('aria-expanded')!=='true';
  burger.setAttribute('aria-expanded',open);
  nav.classList.toggle('menu-open',open);
});
document.addEventListener('click',e=>{if(!nav.contains(e.target))closeAll();});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){closeAll();burger.setAttribute('aria-expanded','false');nav.classList.remove('menu-open');}
});
})();
