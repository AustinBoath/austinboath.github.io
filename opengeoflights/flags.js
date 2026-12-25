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
  angerscheföderation:'Angeria.png',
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
  astria:'Astria.png',
  ateria:'Ateria.png',
  atresia:'Atreisia.png',
  costaazul:'AzureCoast.png',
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
  demirhanempire:'Demirhan Empire.png',
  deodeca:'Deodeca.svg',
  desplaines:'DesPlaines.png',
  dihalox:'Dihalox.png',
  drabantia:'Drabantia.png',
  eastmassodeya:'EastMassodeya.png',
  eelanti:'Eelanti.png',
  eshein:'Eshein.png',
  fayaan:'Fayaan.jpg',
  federalstates:'Federal States.svg',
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
  ispelia:'Ispelia.png',
  iviron:'Iviron.png',
  izaland:'Izaland.png',
  joriskjo:'Joriskjo.svg',
  kaarti:'Kaarti.png',
  kadah:'Kadah.png',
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
  百州:'Peichew.png',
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
  ostland:'Sapvuodma.png',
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
  liberievalonnaise:'ValonianLiberia.png',
  valony:'Valony.png',
  vartasimalia:'Vartasimalia.png',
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
  zalivnia:'Zalivnia.png',
  벽진:'pyeokchin.png'
};
for(const k of Object.keys(flagFiles)){const n=k.toLowerCase().replace(/[^a-z0-9]/g,'');if(n!==k){flagFiles[n]=flagFiles[k];delete flagFiles[k];}}
const flagKeys=Object.keys(flagFiles).sort((a,b)=>b.length-a.length);
const flagCache=new Map();
const flagNorm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
// Uses only the last part after the final comma ("Tempache, Federal States" -> "Federal States").
function flagFor(country){
  const parts=String(country||'').split(',');
  const n=flagNorm(parts[parts.length-1]);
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

