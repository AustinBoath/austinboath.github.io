// Country flags (OGF). Exact file names live in data/images/flags/.
// Add a new flag: upload the file, then add one line here (key = country name, lowercase, letters and digits only).
const flagBase='data/images/flags/';
const flagFiles={
  aden:'Aden.png',
  agawaskway:'Agawaskway.svg',
  alebria:'Alebria.png',
  allendea:'Allendea.png',
  alliria:'Alliria.png',
  alora:'Alora.svg',
  alormen:'Alormen.jpg',
  ambrosia:'Ambrosia.jpg',
  anrovia:'Anrovia.png',
  antharia:'Antharia.png',
  apawiland:'Apawiland.png',
  araguan:'Araguan.jpg',
  ardencia:'Ardencia.svg',
  arecales:'Arecales.png',
  argueil:'Argueil.png',
  artenia:'Artenia.png',
  askanti:'Askanti.png',
  astrantia:'Astrantia.png',
  ateria:'Ateria.png',
  atreisia:'Atreisia.png',
  azurecoast:'AzureCoast.png',
  banuvia:'Banuvia.png',
  barzona:'Barzona.png',
  beldrio:'Beldrio.png',
  bloenland:'Bloenland.JPG',
  bonavista:'Bonavista.png',
  brasonia:'Brasonia.png',
  bromley:'Bromley.png',
  cabelia:'Cabelia.svg',
  canterra:'Canterra.png',
  cariocas:'Cariocas.png',
  castellan:'Castellan.png',
  cinasia:'Cinasia.png',
  clamash:'Clamash.png',
  corsadies:'Corsadies.png',
  cosperica:'Cosperica.png',
  demirhanempire:'DemirhanEmpire.png',
  deodeca:'Deodeca.svg',
  desplaines:'DesPlaines.png',
  dihalox:'Dihalox.png',
  drabantia:'Drabantia.png',
  eastmassodeya:'EastMassodeya.png',
  eelanti:'Eelanti.png',
  eshein:'Eshein.png',
  fayaan:'Fayaan.jpg',
  federalstates:'FederalStates.svg',
  filoislands:'FiloIslands.png',
  freedemia:'Freedemia.png',
  furgenia:'Furgenia.png',
  geare:'Geare.png',
  gekliniadregolesia:'Geklinia-Dregolesia.png',
  gharbiya:'Gharbiya.png',
  gobrassanya:'Gobrassanya.png',
  goytakanya:'Goytakanya.png',
  grodnia:'Grodnia.svg',
  guai:'Guai.svg',
  hakkubon:'Hakkubon.png',
  huaxia:'Huaxia.svg',
  illuvia:'Illuvia.svg',
  ingerishasperia:'IngerishAsperia.png',
  ingrea:'Ingrea.png',
  inxigne:'Inxigne.png',
  iroquesia:'Iroquesia.png',
  iscu:'Iscu.png',
  iviron:'Iviron.png',
  izaland:'Izaland.png',
  joriskjo:'Joriskjo.svg',
  kaarti:'Kaarti.png',
  kalisanjo:'Kalisanjo.png',
  kalkara:'Kalkara.png',
  kalm:'Kalm.svg',
  kapasigan:'Kapasigan.svg',
  kara:'Kara.png',
  kastichetshan:'Kastichetshan.png',
  khaiwoon:'Khaiwoon.png',
  kofuku:'Kofuku.jpg',
  kojo:'Kojo.png',
  kopersiaandalejeverdi:'KopersiaandAlejeverdi.png',
  kotel:'Kotel.png',
  kweledepeir:'Kwelede-peir.png',
  laine:'Laine.png',
  lany:'Lany.png',
  larcetany:'Larcetany.png',
  latina:'Latina.png',
  laubaya:'Laubaya.png',
  lenizaika:'Lenizaika.png',
  lentia:'Lentia.svg',
  leolini:'Leolini.png',
  leresso:'Leresso.png',
  luslandia:'Luslandia.png',
  luthesia:'Luthesia.png',
  maka:'Maka.svg',
  makaska:'Makaska.png',
  malacos:'Malacos.png',
  malesoria:'Malesoria.svg',
  mallyore:'Mallyore.png',
  marada:'Marada.png',
  mardoumakhstan:'Mardoumakhstan.svg',
  mauretia:'Mauretia.svg',
  mazan:'Mazan.png',
  meilan:'Meilan.png',
  mennowa:'Mennowa.svg',
  michisaukee:'Michisaukee.png',
  minnesaugiaw:'Minnesaugiaw.png',
  minnonigan:'Minnonigan.png',
  mitras:'Mitras.png',
  miuro:'Miuro.svg',
  myrcia:'Myrcia.png',
  navenna:'Navenna.svg',
  nawagan:'Nawagan.jpg',
  neberly:'Neberly.png',
  newcambry:'Newcambry.svg',
  newcarnaby:'NewCarnaby.png',
  newingrea:'NewIngrea.png',
  niarica:'Niarica.png',
  nieskiislands:'NieskiIslands.PNG',
  novakia:'Novakia.png',
  nuen:'Nuen.png',
  nusaira:'Nusaira.svg',
  odekadistrict:'OdekaDistrict.png',
  ogdalen:'Ogdalen.png',
  ohemia:'Ohemia.png',
  opelika:'Opelika.png',
  ouanatchkan:'Ouanatchkan.svg',
  paroy:'Paroy.png',
  passamaqueets:'Passamaqueets.png',
  passitania:'Passitania.png',
  peichew:'Peichew.png',
  penquisset:'Penquisset.jpg',
  peralia:'Peralia.png',
  piscipula:'Piscipula.png',
  plevia:'Plevia.svg',
  podolia:'Podolia.png',
  pretannia:'Pretannia.svg',
  qennes:'Qennes.png',
  queenadelaideisland:'QueenAdelaideIsland.png',
  quossovlakhia:'Quossovlakhia.png',
  raqar:'Raqar.png',
  reeland:'Reeland.png',
  remsphalia:'Remsphalia.png',
  riopoderos:'Riopoderos.png',
  saintmargaret:'SaintMargaret.png',
  saiol:'Saiol.svg',
  sanainrepublic:'SanainRepublic.png',
  sangriaislands:'SangriaIslands.png',
  sapvuodma:'Sapvuodma.png',
  semanya:'Semanya.png',
  sierra:'Sierra.png',
  silland:'Silland.png',
  sivalta:'Sivalta.png',
  spengwald:'Spengwald.svg',
  suleihugu:'Suleihugu.svg',
  suria:'Suria.png',
  suvuma:'Suvuma.png',
  taira:'Taira.png',
  tarrumarca:'Tarrumarca.png',
  taseti:'TaSeti.svg',
  tauhon:'Tauhon.svg',
  tayyanar:'Tay_yanar.png',
  telkarnatha:'Telkarnatha.png',
  tempache:'Tempache.png',
  tempeira:'Tempeira.png',
  tennewa:'Tennewa.png',
  teotiyolcan:'Teotiyolcan.png',
  terolask:'Terolask.png',
  tigeria:'Tigeria.png',
  tolulu:'Tolulu.png',
  torola:'Torola.png',
  ugawa:'Ugawa.png',
  urksivo:'Urksivo.png',
  valonianliberia:'ValonianLiberia.png',
  valony:'Valony.png',
  velticia:'Velticia.PNG',
  venary:'Venary.png',
  vodeo:'Vodeo.png',
  wendmarkdzenkuku:'Wendmark-Dzenkuku.svg',
  westmassodeya:'WestMassodeya.png',
  whitestone:'Whitestone.png',
  wiesermoria:'Wiesermoria.png',
  wirramay:'Wirramay.svg',
  wisecota:'Wisecota.png',
  wychelle:'Wychelle.svg',
  wyster:'Wyster.png',
  yosen:'Yosen.png',
  zakahigan:'Zakahigan.png',
  zalivnia:'Zalivnia.png'
};
const flagKeys=Object.keys(flagFiles).sort((a,b)=>b.length-a.length);
const flagCache=new Map();
const flagNorm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
// Exact match first, then a country name that starts with a known flag name (e.g. "Izaland (mainland)").
function flagFor(country){
  const n=flagNorm(country);
  if(!n)return '';
  if(flagCache.has(n))return flagCache.get(n);
  let file=flagFiles[n]||'';
  if(!file){const k=flagKeys.find(k=>k.length>=6&&n.startsWith(k));if(k)file=flagFiles[k];}
  flagCache.set(n,file);
  return file;
}
function flagNode(country,cls='flag-img'){
  const file=flagFor(country);
  if(!file)return document.createTextNode('');
  const img=document.createElement('img');
  img.className=cls;img.alt='';img.title=String(country);img.loading='lazy';
  img.src=flagBase+file;
  img.onerror=()=>img.remove();
  return img;
}
function flagHtml(country,cls='flag-img'){
  const file=flagFor(country);
  if(!file)return '';
  const t=String(country).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  return '<img class="'+cls+'" src="'+flagBase+file+'" alt="" title="'+t+'" loading="lazy" onerror="this.remove()">';
}

// Airline logos: data/images/airlines/XX.png (XX = two-letter airline code, taken from s.code or the start of s.ident).
const logoBase='data/images/airlines/';
function airlineCodeOf(s){
  if(!s||s.training)return '';
  const m=String(s.code||s.ident||'').toUpperCase().match(/^[A-Z0-9]{2}/);
  return m?m[0]:'';
}
function logoHtml(s,cls='airline-logo'){
  const c=airlineCodeOf(s);
  if(!c)return '';
  const t=String(s.carrier||c).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  return '<img class="'+cls+'" src="'+logoBase+c+'.png" alt="" title="'+t+'" loading="lazy" onerror="this.remove()">';
}
function logoNode(s,cls='airline-logo'){
  const c=airlineCodeOf(s);
  if(!c)return document.createTextNode('');
  const img=document.createElement('img');
  img.className=cls;img.alt='';img.title=String(s.carrier||c);img.loading='lazy';
  img.src=logoBase+c+'.png';
  img.onerror=()=>img.remove();
  return img;
}
function withLogo(el,s){el.prepend(logoNode(s));return el;}
(function(){
  const st=document.createElement('style');
  st.textContent='.airline-logo{height:18px!important;width:auto!important;max-height:18px!important;max-width:40px!important;margin-right:6px;vertical-align:-4px;object-fit:contain;border-radius:2px}';
  document.head.appendChild(st);
})();

// Alliance labels: soft coloured pill around the alliance name.
const allianceColors={
  worldstar:{bg:'#e7ddf6',fg:'#4b3a6e',bd:'#cdbbe8'},
  onestar:{bg:'#e0f0d2',fg:'#3e5c20',bd:'#c3dfa9'},
  geolliance:{bg:'#d9eaf8',fg:'#1f4c70',bd:'#b5d3ee'},
  fourcorners:{bg:'#f7dede',fg:'#7b3434',bd:'#ebbcbc'}
};
function allianceTag(name){
  const label=String(name||'');
  const esc=label.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  const n=label.toLowerCase().replace(/[^a-z0-9]/g,'');
  const k=Object.keys(allianceColors).find(k=>n.startsWith(k));
  if(!k)return esc;
  const c=allianceColors[k];
  return '<span class="alliance-tag" style="background:'+c.bg+';color:'+c.fg+';border:1px solid '+c.bd+'">'+esc+'</span>';
}
(function(){
  const st=document.createElement('style');
  st.textContent='.alliance-tag{display:inline-block;padding:1px 9px;border-radius:999px;font-size:.92em;font-weight:600;white-space:nowrap;line-height:1.5}';
  document.head.appendChild(st);
})();
