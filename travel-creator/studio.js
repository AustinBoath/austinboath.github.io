import {drawFlightHud, flightHudFrame} from './flight-hud.js';
import {clamp, flightPath, makeRoute, parseCoordinates, positionAt} from './geometry.js';
import {createRenderer} from './renderer.js';
import {bartRedStations, drawRail, railJourney, stations} from './rail.js';

const $ = id => document.getElementById(id);
const canvas = $('map');
const renderer = createRenderer(canvas);
const form = $('controls');
const dimensions = {landscape:[1920,1080], vertical:[1080,1920], square:[1080,1080]};
const australia = [{label:'Adelaide',point:[138.5306,-34.945]}, {label:'Dubai',point:[55.3644,25.2528]}];
const defaults = {
  flight:australia,
  drive:[{label:'Adelaide',point:[138.6007,-34.9285]}, {label:'Victor Harbor',point:[138.6215,-35.551]}],
  pin:[{label:'Adelaide',point:[138.6007,-34.9285]}]
};
const state = {mode:'flight', image:null};
const drafts = new Map();
const builtRoutes = new Map();
const keys = new Map();
let route;
let journey;
let railStations = stations;
let customRail = {name:'Custom line',stations:[...stations]};
let routeMode;
let routeRequest;
let airports = [];
let places = [];
let playing = false;
let progress = .22;
let raf;
let exporting = false;
let loadNotice = '';
let routeNotice = '';

function report(message = '') {
  $('status').textContent = message || [routeNotice,loadNotice].filter(Boolean).join(' ');
}

async function readData(file) {
  const response = await fetch(file + '.gz');
  if (!response.ok) throw new Error('Data unavailable');
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
}

const normalize = word => word.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
readData('airports.json').then(data => {
  airports = data.map(([iata,ident,icao,gps,local,name,city,country,lon,lat]) => ({
    label:city || name, point:[lon,lat], description:`${iata || icao || ident} · ${name} · ${country}`,
    codes:[iata,ident,icao,gps,local].filter(Boolean).map(code => code.toLowerCase()),
    labelKey:normalize(city || name), search:normalize(`${name} ${city} ${country}`)
  }));
  document.activeElement?.dispatchEvent(new Event('travel-lookup'));
}).catch(() => { loadNotice = 'Airport lookup is unavailable. You can enter coordinates.'; report(); });

Promise.allSettled([readData('atlas.json'),readData('places.json')]).then(([atlas,cities]) => {
  if (atlas.status === 'fulfilled') renderer.setAtlas(atlas.value);
  else loadNotice = 'The map background could not load.';
  if (cities.status === 'fulfilled') {
    renderer.setCities(cities.value);
    places = cities.value.map(([name,country,lon,lat]) => ({
      label:name, labelKey:normalize(name), point:[lon,lat], description:`${name}, ${country}`, search:normalize(`${name} ${country}`)
    }));
  }
  document.activeElement?.dispatchEvent(new Event('travel-lookup'));
  report();
  render();
});

function lookup(value, mode, limit = 7) {
  const query = normalize(value.trim());
  if (query.length < 2) return [];
  const terms = query.split(/[\s,]+/).filter(Boolean);
  const records = mode === 'flight' ? airports : places;
  const exact = [];
  const partial = [];
  for (const record of records) {
    if (record.codes?.includes(query) || record.labelKey === query) {
      exact.push(record);
      if (exact.length === limit) break;
    } else if (partial.length < limit && terms.every(term => record.search.includes(term) || record.codes?.some(code => code.startsWith(term)))) {
      partial.push(record);
    }
  }
  return [...exact,...partial].slice(0,limit);
}

function coordinateStop(value) {
  const point = parseCoordinates(value);
  return point && {label:value.trim(), point};
}

function addStop(initial = '', selected = null) {
  const container = document.createElement('div');
  container.className = 'stop';
  const label = document.createElement('label');
  const caption = document.createElement('span');
  const row = document.createElement('span');
  row.className = 'stop-row';
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = state.mode === 'flight' ? 'Airport, code or lat, lon' : 'City or lat, lon';
  input.value = initial;
  const list = document.createElement('div');
  list.className = 'results';
  list.hidden = true;
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = '×';
  remove.setAttribute('aria-label','Remove stop');
  remove.onclick = () => { container.remove(); labelStops(); };
  row.append(input,remove);
  label.append(caption,row);
  container.append(label,list);

  let matches = [];
  function choose(record) {
    selected = record;
    input.value = record.codes ? record.description : record.label;
    list.hidden = true;
  }
  function suggest() {
    matches = selected || coordinateStop(input.value) ? [] : lookup(input.value,state.mode);
    list.replaceChildren(...matches.map(record => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = record.description;
      button.onpointerdown = event => event.preventDefault();
      button.onclick = () => { choose(record); input.focus(); };
      return button;
    }));
    list.hidden = matches.length === 0;
  }
  input.addEventListener('input', () => { selected = null; suggest(); });
  input.addEventListener('focus',suggest);
  input.addEventListener('travel-lookup',suggest);
  container.addEventListener('focusout',event => { if (!container.contains(event.relatedTarget)) list.hidden = true; });
  input.addEventListener('keydown',event => {
    if (event.key === 'Escape') list.hidden = true;
    if (event.key === 'ArrowDown' && !list.hidden) {
      event.preventDefault();
      list.firstElementChild.focus();
    }
  });
  list.addEventListener('keydown',event => {
    const target = event.target;
    if (event.key === 'ArrowDown') (target.nextElementSibling || list.firstElementChild).focus();
    if (event.key === 'ArrowUp') (target.previousElementSibling || input).focus();
    if (event.key === 'Escape') { input.focus(); list.hidden = true; }
  });
  container.draft = () => [input.value,selected];
  container.resolve = () => {
    const value = input.value.trim();
    if (selected) return selected;
    const coords = coordinateStop(value);
    if (coords) return coords;
    const query = normalize(value);
    const exact = lookup(value,state.mode).filter(match => match.codes?.includes(query) || match.labelKey === query);
    if (exact.length === 1) return exact[0];
    input.focus();
    throw new Error(value ? `Choose a match for “${value}”, or enter latitude, longitude.` : 'Enter a location for each stop.');
  };
  $('stops').append(container);
  labelStops();
}

function labelStops() {
  const stops = [...$('stops').children];
  stops.forEach((stop,i) => {
    stop.querySelector('label > span').textContent = state.mode === 'pin' ? 'Location' : i === 0 ? 'From' : i === stops.length-1 ? 'To' : 'Via';
    stop.querySelector('.stop-row button').hidden = state.mode !== 'drive' || stops.length <= 2;
  });
  $('add-stop').disabled = stops.length >= 10;
}

function setMode(mode) {
  if ($('stops').children.length) drafts.set(state.mode,[...$('stops').children].map(stop => stop.draft()));
  routeRequest?.abort();
  routeRequest = null;
  state.mode = mode;
  for (const button of form.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed',String(button.dataset.mode === mode));
  $('drive-tools').hidden = mode !== 'drive';
  $('locate').hidden = mode !== 'pin' || !navigator.geolocation;
  $('generate').disabled = false;
  $('generate').firstChild.textContent = mode === 'pin' ? 'Place marker ' : 'Build route ';
  $('stops').replaceChildren();
  const rail = mode === 'rail';
  const hud = mode === 'hud';
  for (const id of ['rail-tools','rail-key-field','rail-style','rail-layout-fields']) $(id).hidden = !rail;
  for (const id of ['camera-field','zoom-field']) $(id).hidden = rail;
  $('hud-tools').hidden = !hud;
  $('generate').hidden = rail || hud;
  $('png').disabled = false;
  for (const id of ['theme-field','marker-fields','duration-field','title-field','advanced-fields','timeline','video']) $(id).hidden = hud;
  setAccentField(rail && $('rail-line').value === 'bart-red');
  $('labels-caption').textContent = rail ? 'Show station labels' : 'Show map labels and distance';
  for (const option of $('marker').options) option.hidden = rail && !['auto','image'].includes(option.value);
  if ($('marker').selectedOptions[0].hidden) $('marker').value = 'auto';
  if (hud) {
    stopPlayback();
    routeMode = 'hud';
    routeNotice = '';
    render();
    return;
  }
  if (rail) {
    startRail();
    return;
  }
  for (const args of drafts.get(mode) ?? defaults[mode].map(stop => [stop.label,stop])) addStop(...args);

  if (builtRoutes.has(mode)) {
    showRoute(...builtRoutes.get(mode));
  } else {
    const stops = defaults[mode];
    const points = mode === 'flight' ? flightPath(...stops.map(stop => stop.point)) : stops.map(stop => stop.point);
    showRoute(points,stops,'',mode === 'drive' ? 'Click Build route for road routing, or import a GPX track.' : '');
  }
}

function showRoute(points, stops, attribution = '', notice = '') {
  stopPlayback();
  builtRoutes.set(state.mode,[points,stops,attribution,notice]);
  route = makeRoute(points,stops,attribution);
  routeMode = state.mode;
  renderer.setRoute(route);
  routeNotice = notice;
  progress = route.total ? .22 : 0;
  report();
  render();
}

async function roadPath(points, signal) {
  const locations = points.map(point => point.join(',')).join(';');
  const response = await fetch(`https://routing.openstreetmap.de/routed-car/route/v1/driving/${locations}?overview=full&geometries=geojson`,{signal});
  if (!response.ok) throw new Error('Routing unavailable');
  const data = await response.json();
  const coordinates = data.routes?.[0]?.geometry?.coordinates;
  if (!coordinates?.length || data.waypoints?.length !== points.length) throw new Error('No road route');
  return {coordinates, snapped:data.waypoints.map(stop => stop.location)};
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (state.mode === 'rail' || state.mode === 'hud') return;
  routeRequest?.abort();
  const controller = new AbortController();
  routeRequest = controller;
  const mode = state.mode;
  try {
    const stops = [...$('stops').children].map(stop => stop.resolve());
    const points = stops.map(stop => stop.point);
    if (mode === 'flight') showRoute(flightPath(...points),stops);
    if (mode === 'pin') showRoute(points,stops);
    if (mode === 'drive') {
      $('generate').disabled = true;
      report('Finding a driving route…');
      const timeout = setTimeout(() => controller.abort('timeout'),12000);
      try {
        const {coordinates,snapped} = await roadPath(points,controller.signal);
        if (routeRequest !== controller) return;
        const labels = stops.map((stop,i) => ({...stop, point:snapped[i]}));
        showRoute(coordinates,labels,'© OpenStreetMap contributors');
      } catch {
        if (routeRequest === controller) showRoute(points,stops,'','Road routing unavailable. Showing a direct path between stops. Import a GPX track for exact geometry.');
      } finally {
        clearTimeout(timeout);
      }
    }
  } catch (error) {
    report(error.message);
  } finally {
    if (routeRequest === controller) {
      routeRequest = null;
      $('generate').disabled = false;
    }
  }
});

for (const button of form.querySelectorAll('[data-mode]')) button.onclick = () => {
  if (button.dataset.mode !== state.mode) setMode(button.dataset.mode);
};
$('add-stop').onclick = () => {
  if ($('stops').children.length >= 10) return;
  const destination = $('stops').lastElementChild;
  addStop();
  $('stops').append(destination);
  labelStops();
  destination.previousElementSibling.querySelector('input').focus();
};

$('locate').onclick = () => {
  const input = $('stops').querySelector('input');
  report('Looking up your location…');
  navigator.geolocation.getCurrentPosition(({coords}) => {
    if (!input.isConnected || exporting) return;
    const value = [coords.latitude,coords.longitude].map(number => number.toFixed(5)).join(', ');
    $('stops').replaceChildren();
    const stop = {label:'My location',point:[coords.longitude,coords.latitude]};
    addStop(value,stop);
    showRoute([stop.point],[stop]);
  }, () => {
    if (input.isConnected) report('Location is unavailable. Enter a city or coordinates.');
  },{timeout:10000});
};

$('gpx').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  routeRequest?.abort();
  routeRequest = null;
  $('generate').disabled = false;
  try {
    if (file.size > 20_000_000) throw new Error('Use a GPX file under 20 MB.');
    const xml = new DOMParser().parseFromString(await file.text(),'application/xml');
    const tracks = [...xml.getElementsByTagNameNS('*','trkseg')];
    const routes = [...xml.getElementsByTagNameNS('*','rte')];
    const segments = tracks.length ? tracks : routes;
    const tag = tracks.length ? 'trkpt' : 'rtept';
    const runs = segments.map(segment => [...segment.getElementsByTagNameNS('*',tag)]
      .map(point => parseCoordinates(`${point.getAttribute('lat')}, ${point.getAttribute('lon')}`)).filter(Boolean));
    const points = runs.flat();
    if (xml.querySelector('parsererror') || points.length < 2) throw new Error('Choose a GPX track or route with at least two valid points.');
    if (state.mode !== 'drive' || exporting) return;
    const stops = [{label:'Start',point:points[0]}, {label:'Finish',point:points.at(-1)}];
    showRoute(points,stops,'',runs.length > 1 ? 'GPX loaded. Gaps between track segments are joined by straight lines.' : 'GPX track loaded.');
  } catch (error) {
    report(error.message);
  }
};

$('marker-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (file.size > 20_000_000) { report('Use a marker image under 20 MB.'); return; }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (exporting) return;
    state.image = image;
    $('marker').querySelector('[value=image]').disabled = false;
    $('marker').value = 'image';
    render();
    report('Custom marker loaded.');
  } catch {
    report('Choose a supported image such as PNG, JPEG or WebP.');
  } finally {
    URL.revokeObjectURL(url);
  }
};

let speedCurve = [[0,0],[1,1]];
function displayKeys() {
  speedCurve = [[0,0],...[...keys].sort(([a],[b]) => a-b),[1,1]];
  $('keys').replaceChildren(...speedCurve.slice(1,-1).map(([time,value]) => {
    const row = document.createElement('li');
    row.textContent = `${Math.round(time*100)}% time → ${Math.round(value*100)}% route`;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Remove';
    button.onclick = () => { keys.delete(time); displayKeys(); };
    row.append(button);
    return row;
  }));
  render();
}
$('add-key').onclick = () => {
  const time = $('key-time').valueAsNumber;
  const value = $('key-progress').valueAsNumber;
  if (!(time >= 1 && time <= 99 && value >= 0 && value <= 100)) {
    report('Enter a frame time of 1–99% and route progress of 0–100%.');
    return;
  }
  keys.set(time/100,value/100);
  displayKeys();
  report();
};

function routeProgress(time) {
  const i = speedCurve.findIndex(([at],i) => i && time <= at);
  const [start,a] = speedCurve[i-1];
  const [end,b] = speedCurve[i];
  return a + (b-a) * (time-start)/(end-start);
}

const duration = () => Number($('duration').value);
function render() {
  if (state.mode !== 'rail' && state.mode !== 'hud' && !route) return;
  const [w,h] = dimensions[$('format').value];
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  $('resolution').textContent = `${w} × ${h}`;
  if (state.mode === 'hud') {
    renderFlightHud();
    return;
  }
  $('scrub').value = Math.round(progress*1000);
  $('time').value = `${(progress*duration()).toFixed(1)} / ${duration()} s`;
  const appearance = {
    ...state, theme:$('theme').value, camera:$('camera').value, marker:$('marker').value,
    zoom:Number($('zoom').value)/100, accent:$('accent').value, labels:$('labels').checked, title:$('title').value.trim()
  };
  const position = routeProgress(progress);
  if (state.mode === 'rail') {
    drawRail(canvas,journey,position,{
      ...appearance,
      lineName:$('rail-line').value === 'bart-red' ? 'BART Red Line' : $('rail-line').value === 'custom' ? customRail.name : '',
      accent:$('rail-line').value === 'bart-red' ? $('bart-accent').value : appearance.accent,
      green:$('rail-background').value === 'green',
      trackStyle:$('rail-track-style').value,
      trackWidth:Number($('rail-width').value),
      trackColour:$('rail-track-colour').value,
      stationShape:$('rail-shape').value,
      stationSize:Number($('rail-size').value),
      stationAnimation:$('rail-animation').value,
      captions:$('rail-captions').checked,
      compact:$('rail-layout').value === 'compact',
      compactReadout:$('rail-readout').checked
    });
  }
  else renderer.draw(appearance,positionAt(route,position));
}

for (const id of ['theme','format','marker','duration','accent','title','camera','zoom','labels',
  'bart-accent','rail-background','rail-track-style','rail-width','rail-track-colour','rail-shape','rail-size','rail-animation','rail-captions','rail-readout']) {
  $(id).addEventListener('input',() => { stopPlayback(); render(); });
}

function renderFlightHud() {
  const departureOffset = $('hud-departure-offset').value;
  const arrivalOffset = $('hud-arrival-offset').value;
  const clockOffsets = {departure:departureOffset,arrival:arrivalOffset,custom:$('hud-frame-offset').value};
  const frame = flightHudFrame(
    [$('hud-departure').valueAsNumber,departureOffset],
    [$('hud-arrival').valueAsNumber,arrivalOffset],
    [$('hud-frame').valueAsNumber,clockOffsets[$('hud-clock').value]]
  );
  drawFlightHud(canvas,frame,{
    accent:$('accent').value,
    from:$('hud-from').value.trim(),
    to:$('hud-to').value.trim(),
    green:$('hud-background').value === 'green'
  });
  $('png').disabled = frame.progress === undefined;
  report(frame.message);
}

$('hud-tools').addEventListener('input',() => {
  $('hud-frame-offset-field').hidden = $('hud-clock').value !== 'custom';
  render();
});

$('rail-layout').addEventListener('input',() => {
  $('rail-readout-field').hidden = $('rail-layout').value !== 'compact';
  stopPlayback();
  render();
});

function stopPlayback() {
  cancelAnimationFrame(raf);
  playing = false;
  $('play').textContent = '▸';
  $('play').setAttribute('aria-label','Play preview');
}
$('play').onclick = () => {
  if (playing) { stopPlayback(); return; }
  playing = true;
  $('play').textContent = 'Ⅱ';
  $('play').setAttribute('aria-label','Pause preview');
  const start = performance.now() - (progress === 1 ? 0 : progress*duration()*1000);
  function tick(now) {
    progress = clamp((now-start)/(duration()*1000),0,1);
    render();
    if (progress < 1) raf = requestAnimationFrame(tick);
    else stopPlayback();
  }
  raf = requestAnimationFrame(tick);
};
$('scrub').oninput = event => {
  stopPlayback();
  progress = Number(event.target.value)/1000;
  render();
};

function download(blob, extension) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `travel-${routeMode}-${Date.now()}.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),30_000);
}
$('png').onclick = () => canvas.toBlob(blob => {
  if (blob) download(blob,'png');
  else report('The PNG could not be created.');
},'image/png');

$('video').onclick = async () => {
  if (exporting || routeRequest) {
    report('Wait until the route has finished loading.');
    return;
  }
  if (!window.MediaRecorder || !canvas.captureStream) {
    report('Video export requires a browser with canvas recording support. PNG export is available.');
    return;
  }
  if (document.hidden) return;
  stopPlayback();
  const previous = progress;
  const disabled = [ ...form.querySelectorAll('button,input,select,textarea'), $('play'),$('scrub'),$('png'),$('video') ].filter(element => !element.disabled);
  disabled.forEach(element => { element.disabled = true; });
  exporting = true;
  let stream;
  let recorder;
  let onVisibility;
  try {
    const types = ['video/mp4;codecs=avc1.420034','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
    const mimeType = types.find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error('This browser has no supported video encoder.');
    progress = 0;
    render();
    stream = canvas.captureStream(30);
    recorder = new MediaRecorder(stream,{mimeType,videoBitsPerSecond:12_000_000});
    const chunks = [];
    let interrupted = false;
    const finish = new Promise((resolve,reject) => {
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => reject(new Error('The browser video encoder stopped.'));
      recorder.onstop = () => resolve(new Blob(chunks,{type:recorder.mimeType || mimeType}));
    });
    onVisibility = () => {
      if (document.hidden && recorder.state === 'recording') {
        interrupted = true;
        recorder.stop();
      }
    };
    document.addEventListener('visibilitychange',onVisibility);
    const length = duration()*1000;
    const start = performance.now();
    recorder.start();
    let lastFrame = -1;
    const tick = now => {
      if (recorder.state !== 'recording') return;
      const elapsed = clamp(now-start,0,length);
      const frame = Math.floor(elapsed*30/1000);
      if (frame !== lastFrame) {
        lastFrame = frame;
        progress = elapsed/length;
        render();
        report(`Exporting ${Math.floor(progress*100)}%. Keep this tab visible.`);
      }
      if (elapsed === length) {
        if (progress !== 1) {
          progress = 1;
          render();
        }
        setTimeout(() => { if (recorder.state === 'recording') recorder.stop(); },45);
      } else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const blob = await finish;
    if (interrupted) throw new Error('Export interrupted when the tab was hidden. Keep it visible and try again.');
    if (!blob.size) throw new Error('The browser returned an empty video.');
    const extension = blob.type.startsWith('video/mp4') ? 'mp4' : 'webm';
    download(blob,extension);
    report(extension === 'mp4' ? 'MP4 exported.' : 'WebM exported. Convert to MP4 before importing into Final Cut Pro.');
  } catch (error) {
    report(error.message);
  } finally {
    cancelAnimationFrame(raf);
    if (onVisibility) document.removeEventListener('visibilitychange',onVisibility);
    stream?.getTracks().forEach(track => track.stop());
    disabled.forEach(element => { element.disabled = false; });
    exporting = false;
    progress = previous;
    render();
  }
};

function fillStations(select, names, placeholder) {
  select.replaceChildren(...(placeholder ? [new Option(placeholder,'')] : []),
    ...names.map((name,index) => new Option(name,String(index))));
}

function startRail(changed = 'rail-from') {
  stopPlayback();
  const from = $('rail-from');
  const to = $('rail-to');
  if (from.value === to.value) {
    const other = changed === 'rail-to' ? from : to;
    other.value = from.value === '0' ? String(railStations.length-1) : '0';
  }
  journey = railJourney(railStations,Number(from.value),Number(to.value));
  routeMode = 'rail';
  routeNotice = $('rail-line').value === 'caltrain' ? 'Caltrain corridor diagram. Trains may skip stations.' : '';
  progress = 0;
  for (const id of ['rail-jump','rail-key']) fillStations($(id),journey,'Select a station');
  report();
  render();
}

function setAccentField(bart) {
  $('accent-field').hidden = bart;
  $('bart-accent-field').hidden = !bart;
}

function setRailStations(names, first = 0) {
  railStations = names;
  for (const id of ['rail-from','rail-to']) fillStations($(id),names);
  $('rail-from').value = String(first);
  $('rail-to').value = String(names.length-1);
}

for (const id of ['rail-from','rail-to']) $(id).onchange = () => startRail(id);
setRailStations(stations);
$('rail-stations').value = stations.join('\n');
function selectRailLine(line) {
  const custom = line === 'custom';
  const bart = line === 'bart-red';
  $('rail-line').value = line;
  $('rail-custom').hidden = !custom;
  setAccentField(bart);
  if (bart) setRailStations(bartRedStations,bartRedStations.indexOf('Embarcadero'));
  else setRailStations(custom ? customRail.stations : stations);
}

$('rail-line').onchange = event => {
  selectRailLine(event.target.value);
  startRail();
};
$('rail-apply').onclick = () => {
  const names = $('rail-stations').value.split(/\r?\n/).map(name => name.trim()).filter(Boolean);
  if (names.length < 2 || names.length > 30 || names.some(name => name.length > 70)) {
    report('Enter 2–30 stations, with up to 70 characters per station.');
    return;
  }
  customRail = {name:$('rail-name').value.trim() || 'Custom line',stations:names};
  setRailStations(names);
  startRail();
};

$('rail-jump').onchange = event => {
  if (!event.target.value) return;
  stopPlayback();
  const target = Number(event.target.value)/(journey.length-1);
  const i = speedCurve.findIndex(([time,value],i) => i && value >= target);
  const [start,a] = speedCurve[i-1];
  const [end,b] = speedCurve[i];
  progress = b === a ? start : start + (end-start)*(target-a)/(b-a);
  event.target.value = '';
  render();
};
$('rail-key').onchange = event => {
  if (!event.target.value) return;
  $('key-progress').value = String(Number(event.target.value)*100/(journey.length-1));
  event.target.value = '';
};

const params = new URLSearchParams(location.search);
if (params.get('mode') === 'rail') {
  if (params.get('line') === 'bart-red') selectRailLine('bart-red');
  if (params.get('layout') === 'compact') {
    $('rail-layout').value = 'compact';
    $('rail-readout-field').hidden = false;
  }
}
setMode(['rail','hud'].includes(params.get('mode')) ? params.get('mode') : 'flight');
