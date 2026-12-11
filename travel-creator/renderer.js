import {clamp, wrap} from './geometry.js';

const themes = {
  atlas: {water:'#193e44', land:'#62765b', border:'#839473', grid:'#b6d0b0', text:'#fff8e9', halo:'#162d2d', shade:'#101f20'},
  night: {water:'#101a2b', land:'#293951', border:'#40516a', grid:'#7184ac', text:'#f4f2ff', halo:'#121b29', shade:'#080e18'},
  paper: {water:'#b6d0d0', land:'#e4d8b6', border:'#ad9f86', grid:'#647d79', text:'#252f2b', halo:'#f1e7cf', shade:'#e9dec5'}
};

const planeShape = 'M 0 -17 Q 3 -17 3 -11 L 3 -4 L 16 5 L 16 8 L 3 5 L 3 11 L 8 15 L 8 17 L 0 15 L -8 17 L -8 15 L -3 11 L -3 5 L -16 8 L -16 5 L -3 -4 L -3 -11 Q -3 -17 0 -17 Z';
export const planePath = new Path2D(planeShape);

const symbols = {
  plane: planeShape,
  car: 'M -11 9 L -11 -4 L -7 -13 Q 0 -16 7 -13 L 11 -4 L 11 9 L 8 13 L -8 13 Z M -7 -4 L 7 -4 L 5 -9 L -5 -9 Z M -7 4 L -7 7 L 7 7 L 7 4 Z',
  pin: 'M 0 15 C -5 8 -12 2 -12 -5 A 12 12 0 1 1 12 -5 C 12 2 5 8 0 15 Z M 4 -5 A 4 4 0 1 1 -4 -5 A 4 4 0 1 1 4 -5 Z'
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const paths = Object.fromEntries(Object.entries(symbols).map(([name, data]) => [name, new Path2D(data)]));
  let land;
  let cities = [];
  let route;
  let bounds;
  let backdropKey;
  const backdrop = document.createElement('canvas');
  const base = backdrop.getContext('2d');
  const vignetteCache = new Map();
  const tiles = [];

  function setAtlas(countries) {
    land = new Path2D();
    backdropKey = null;
    for (const polygons of countries) {
      for (const polygon of polygons) {
        for (const ring of polygon) {
          ring.forEach(([lon,lat], i) => i ? land.lineTo(lon, -lat) : land.moveTo(lon, -lat));
          land.closePath();
        }
      }
    }
  }

  function setRoute(value) {
    route = value;
    backdropKey = null;
    bounds = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [lon,lat] of route.track) {
      bounds[0] = Math.min(bounds[0], lon);
      bounds[1] = Math.min(bounds[1], lat);
      bounds[2] = Math.max(bounds[2], lon);
      bounds[3] = Math.max(bounds[3], lat);
    }
  }

  function textLabel(text, x, y, size, palette, {align = 'left', weight = 600, maxWidth} = {}) {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.lineWidth = Math.max(2, size / 5);
    ctx.strokeStyle = palette.halo;
    ctx.fillStyle = palette.text;
    ctx.strokeText(text, x, y, maxWidth);
    ctx.fillText(text, x, y, maxWidth);
  }

  function draw(state, moving) {
    const {width:w, height:h} = canvas;
    const u = Math.min(w,h) / 900;
    const palette = themes[state.theme];
    const [west,south,east,north] = bounds;
    const midLon = (west+east)/2;
    const midLat = (south+north)/2;
    const flatten = Math.max(.32, Math.cos(midLat * Math.PI / 180));
    const minSpan = state.mode === 'drive' ? .09 : state.mode === 'pin' ? 8 : 5;
    const scale = Math.min(w*.73/Math.max(minSpan, (east-west)*flatten), h*.65/Math.max(minSpan,north-south), h/Math.max(minSpan, w/h*flatten*2));
    const follow = state.camera === 'follow' && route.total > 0;
    const zoom = scale * state.zoom * (follow ? 2.2 : 1);
    const [lon,lat] = follow ? moving.point : [midLon,midLat];
    const xScale = zoom * flatten;
    const project = ([x,y]) => [w/2 + (x-lon)*xScale,h/2 - (y-lat)*zoom];
    const near = ([x,y]) => [lon+wrap(x-lon),y];
    const minLon = lon-w/(2*xScale);
    const maxLon = lon+w/(2*xScale);

    const baseWidth = Math.ceil(w + (follow ? (east-west)*xScale : 0)) + 2;
    const baseHeight = Math.ceil(h + (follow ? (north-south)*zoom : 0)) + 2;
    const resolution = Math.min(1, 4096 / Math.max(baseWidth,baseHeight));
    const key = [w,h,zoom,follow,state.theme].join('/');
    if (backdropKey !== key) {
      backdrop.width = Math.ceil(baseWidth*resolution);
      backdrop.height = Math.ceil(baseHeight*resolution);
      base.fillStyle = palette.water;
      base.fillRect(0,0,backdrop.width,backdrop.height);
      if (land) {
        const mapWest = midLon-baseWidth/(2*xScale);
        const mapEast = midLon+baseWidth/(2*xScale);
        for (let copy = Math.floor((mapWest+180)/360); copy <= Math.floor((mapEast+180)/360); copy++) {
          const x = baseWidth/2 + (copy*360-midLon)*xScale;
          const y = baseHeight/2 + midLat*zoom;
          base.setTransform(xScale*resolution,0,0,zoom*resolution,x*resolution,y*resolution);
          base.fillStyle = palette.land;
          base.strokeStyle = palette.border;
          base.lineWidth = 1.1*u/zoom;
          base.lineJoin = 'round';
          base.fill(land,'evenodd');
          base.stroke(land);
        }
      }
      backdropKey = key;
    }
    const sx = ((baseWidth-w)/2 + (lon-midLon)*xScale)*resolution;
    const sy = ((baseHeight-h)/2 - (lat-midLat)*zoom)*resolution;
    ctx.drawImage(backdrop,sx,sy,w*resolution,h*resolution,0,0,w,h);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const gap = [0.01,.025,.05,.1,.25,.5,1,2,5,10,15,30,45,90].find(value => value*xScale >= 82*u) ?? 90;
    ctx.save();
    ctx.globalAlpha = .19;
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = u;
    ctx.beginPath();
    for (let x = Math.ceil(minLon/gap)*gap; x <= maxLon; x += gap) {
      const [px] = project([x,0]);
      ctx.moveTo(px,0);
      ctx.lineTo(px,h);
    }
    for (let y = Math.ceil(Math.max(-90,lat-h/(2*zoom))/gap)*gap; y <= Math.min(90,lat+h/(2*zoom)); y += gap) {
      const [,py] = project([0,y]);
      ctx.moveTo(0,py);
      ctx.lineTo(w,py);
    }
    ctx.stroke();
    ctx.restore();

    const vignetteKey = [w,h,state.theme].join('/');
    if (!vignetteCache.has(vignetteKey)) {
      const overlay = document.createElement('canvas');
      overlay.width = Math.round(w/4);
      overlay.height = Math.round(h/4);
      const shade = overlay.getContext('2d');
      shade.scale(overlay.width/w,overlay.height/h);
      const vignette = shade.createRadialGradient(w/2,h*.43,Math.min(w,h)*.25,w/2,h*.5,Math.hypot(w,h)*.54);
      vignette.addColorStop(0,palette.shade+'00');
      vignette.addColorStop(1,palette.shade+'be');
      shade.fillStyle = vignette;
      shade.fillRect(0,0,w,h);
      vignetteCache.set(vignetteKey,overlay);
    }
    ctx.drawImage(vignetteCache.get(vignetteKey),0,0,w,h);
    const endpoints = route.stops.map(stop => project(near(stop.point)));
    if (state.labels) {
      tiles.length = 0;
      const cityZoom = Math.floor(180/xScale*u);
      for (const [name,,x,y,rank] of cities) {
        if (rank > (cityZoom > 10 ? 2 : cityZoom > 3 ? 5 : 10)) continue;
        const [cx,cy] = project(near([x,y]));
        if (cx < 24*u || cx > w-120*u || cy < 110*u || cy > h-90*u) continue;
        if (endpoints.some(([ex,ey]) => Math.abs(ex-cx) < 130*u && Math.abs(ey-cy) < 62*u)) continue;
        if (tiles.some(([ex,ey]) => Math.abs(ex-cx) < 113*u && Math.abs(ey-cy) < 34*u)) continue;
        ctx.globalAlpha = .72;
        ctx.fillStyle = palette.text;
        ctx.beginPath();
        ctx.arc(cx,cy,2.1*u,0,2*Math.PI);
        ctx.fill();
        textLabel(name,cx+7*u,cy+5*u,14*u,palette,{weight:550});
        ctx.globalAlpha = 1;
        tiles.push([cx,cy]);
      }
    }

    if (route.track.length > 1) {
      const trace = (end, last) => {
        ctx.beginPath();
        ctx.moveTo(...project(route.track[0]));
        for (let i = 1; i < end; i++) ctx.lineTo(...project(route.track[i]));
        ctx.lineTo(...project(last));
      };
      trace(route.track.length,route.track.at(-1));
      ctx.setLineDash([5*u,9*u]);
      ctx.strokeStyle = palette.text+'77';
      ctx.lineWidth = 2.5*u;
      ctx.stroke();
      ctx.setLineDash([]);
      trace(moving.index,moving.point);
      ctx.strokeStyle = palette.halo;
      ctx.lineWidth = 9*u;
      ctx.stroke();
      ctx.strokeStyle = state.accent;
      ctx.lineWidth = 5*u;
      ctx.stroke();
    }

    endpoints.forEach(([x,y], i) => {
      ctx.fillStyle = palette.halo;
      ctx.strokeStyle = state.accent;
      ctx.lineWidth = 3*u;
      ctx.beginPath();
      ctx.arc(x,y,7*u,0,2*Math.PI);
      ctx.fill();
      ctx.stroke();
      if (state.labels) {
        const align = x > w*.64 ? 'right' : 'left';
        const offset = (align === 'left' ? 13 : -13)*u;
        textLabel(route.stops[i].label,x+offset,y+34*u,23*u,palette,{align,maxWidth:w*.38,weight:750});
      }
    });

    const [mx,my] = project(moving.point);
    ctx.save();
    ctx.translate(mx,my);
    ctx.scale(u,u);
    ctx.shadowColor = '#0008';
    ctx.shadowBlur = 12*u;
    ctx.fillStyle = palette.halo;
    ctx.strokeStyle = state.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0,0,23,0,2*Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (state.marker === 'image' && state.image) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0,0,20,0,2*Math.PI);
      ctx.clip();
      const size = Math.min(state.image.width,state.image.height);
      ctx.drawImage(state.image,(state.image.width-size)/2,(state.image.height-size)/2,size,size,-20,-20,40,40);
      ctx.restore();
    } else {
      const name = state.marker === 'auto' ? {flight:'plane',drive:'car',pin:'pin'}[state.mode] : state.marker;
      if (moving.index && name !== 'pin') {
        const [a,b] = route.track.slice(moving.index-1,moving.index+1).map(project);
        ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]) + Math.PI/2);
      }
      ctx.fillStyle = state.accent;
      ctx.fill(paths[name] ?? paths.pin,'evenodd');
    }
    ctx.restore();

    if (state.title) textLabel(state.title,36*u,66*u,42*u,palette,{weight:750,maxWidth:w-72*u});
    if (state.labels && route.total) {
      const distance = Math.round(route.total).toLocaleString('en-AU')+' km';
      textLabel(distance,36*u,h-37*u,22*u,palette,{weight:750});
    }
    if (route.attribution) textLabel(route.attribution,w-25*u,h-22*u,13*u,palette,{align:'right'});
  }

  return {draw,setRoute,setAtlas,setCities:value => {cities = value;}};
}
