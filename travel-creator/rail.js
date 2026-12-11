import {clamp} from './geometry.js';

// Caltrain Peninsula Corridor, north to south. The diagram shows station order.
export const stations = [
  'San Francisco (4th & King)', '22nd Street', 'Bayshore', 'South San Francisco',
  'San Bruno', 'Millbrae', 'Broadway', 'Burlingame', 'San Mateo', 'Hayward Park',
  'Hillsdale', 'Belmont', 'San Carlos', 'Redwood City', 'Menlo Park', 'Palo Alto',
  'Stanford', 'California Avenue', 'San Antonio', 'Mountain View', 'Sunnyvale',
  'Lawrence', 'Santa Clara', 'College Park', 'San Jose Diridon'
];

export const bartRedStations = [
  'Richmond', 'El Cerrito del Norte', 'El Cerrito Plaza', 'North Berkeley',
  'Downtown Berkeley', 'Ashby', 'MacArthur', '19th St/Oakland',
  '12th St/Oakland City Center', 'West Oakland', 'Embarcadero', 'Montgomery St',
  'Powell St', 'Civic Center/UN Plaza', '16th St Mission', '24th St Mission',
  'Glen Park', 'Balboa Park', 'Daly City', 'Colma', 'South San Francisco',
  'San Bruno', 'San Francisco International Airport (SFO)', 'Millbrae'
];

export function railJourney(names, from, to) {
  const ordered = names.slice(Math.min(from,to), Math.max(from,to)+1);
  return from > to ? ordered.reverse() : ordered;
}

const palettes = {
  atlas: {bg:'#192822', text:'#f8f3e6', muted:'#a6bdb0', grid:'#263c33'},
  night: {bg:'#101827', text:'#f3f6ff', muted:'#a8b8d4', grid:'#1d2b42'},
  paper: {bg:'#f4eddf', text:'#272e29', muted:'#53645b', grid:'#e8dfcf'}
};

export function drawRail(canvas, journey, progress, state) {
  const ctx = canvas.getContext('2d');
  const {width:w,height:h} = canvas;
  const palette = state.green ? palettes.night : palettes[state.theme];
  const unit = Math.min(w,h)/1080;
  const portrait = h >= w && !state.compact;
  const diagramScale = state.compact ? .62 : 1;
  const railUnit = unit*diagramScale;
  const span = journey.length - 1;
  const spread = state.compact ? w-96*unit : Math.min(portrait ? h*.72 : w*.83, span*135*unit);
  const centreX = portrait ? w*.26 : w*.5;
  const centreY = state.compact ? 39*unit : h*.53;
  const point = index => {
    const offset = (index/span-.5)*spread;
    return portrait ? [centreX,centreY+offset] : [centreX+offset,centreY];
  };
  const text = (value,x,y,size,colour,weight=600,maxWidth) => {
    ctx.fillStyle = colour;
    ctx.font = `${weight} ${size*unit}px system-ui, sans-serif`;
    ctx.fillText(value,x,y,maxWidth);
  };
  const line = (a,b,colour,width) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width*unit;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  };

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = state.green ? '#00ff00' : palette.bg;
  ctx.fillRect(0,0,w,h);
  if (!state.green && !state.compact) {
    for (let x = 0; x < w; x += 68*unit) line([x,0],[x,h],palette.grid,1);
    for (let y = 0; y < h; y += 68*unit) line([0,y],[w,y],palette.grid,1);
  }

  const margin = 58*unit;
  if (state.captions && !state.compact) {
    const header = state.title || state.lineName || (portrait ? 'Caltrain' : 'Caltrain · Peninsula Corridor');
    if (!state.lineName) text('SAN FRANCISCO BAY AREA',margin,55*unit,19,palette.muted,750,w-2*margin);
    text(header,margin,106*unit,50,palette.text,750,w-2*margin);
    if (portrait && !state.lineName) text('Peninsula Corridor',margin,151*unit,25,palette.muted,650,w-2*margin);
  }

  const index = progress*span;
  const position = point(index);
  if (state.trackStyle === 'dashed') {
    const dash = Math.max(state.trackWidth*1.6,18)*railUnit;
    ctx.setLineDash([dash,dash]);
  }
  line(point(0),point(span),state.trackColour,state.trackWidth*diagramScale);
  if (index > 0) line(point(0),position,state.accent,state.trackWidth*diagramScale);
  ctx.setLineDash([]);
  const labelSize = portrait ? Math.min(29, spread/span/unit*.62) : Math.min(25,spread/span/unit*.34);
  const compactLabels = new Map();
  if (state.compact && state.labels) {
    const size = 17;
    const maxWidth = Math.min(190*unit,w*.24);
    const labelWidth = (name,weight) => {
      ctx.font = `${weight} ${size*unit}px system-ui, sans-serif`;
      return Math.min(ctx.measureText(name).width,maxWidth);
    };
    const [left] = point(0);
    const [right] = point(span);
    const rightLimit = right-labelWidth(journey[span],770)-12*unit;
    let occupied = left+labelWidth(journey[0],770)+12*unit;
    compactLabels.set(0,{x:left,align:'left'});
    compactLabels.set(span,{x:right,align:'right'});
    for (let i = 1; i < span; i++) {
      const [x] = point(i);
      const width = labelWidth(journey[i],600);
      if (x-width/2 >= occupied && x+width/2 <= rightLimit) {
        compactLabels.set(i,{x,align:'center'});
        occupied = x+width/2+12*unit;
      }
    }
  }
  journey.forEach((name,i) => {
    const [x,y] = point(i);
    const terminal = i === 0 || i === span;
    const visited = i <= index + 1e-6;
    if (state.stationAnimation === 'reveal' && !visited && !terminal) return;
    const lit = visited && state.stationAnimation !== 'static';
    const pulse = state.stationAnimation === 'pulse' ? Math.max(0,1-Math.abs(i-index)/.65) : 0;
    const radius = (state.stationSize + (terminal ? 3 : 0))*railUnit;
    if (pulse > 0) {
      ctx.globalAlpha = .8*pulse;
      ctx.strokeStyle = state.accent;
      ctx.lineWidth = 3*unit;
      ctx.beginPath();
      ctx.arc(x,y,Math.max(31*railUnit,radius+10*railUnit)+10*railUnit*pulse,0,Math.PI*2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = lit ? state.accent : palette.bg;
    ctx.strokeStyle = lit ? state.accent : palette.muted;
    ctx.lineWidth = 3.5*unit;
    ctx.beginPath();
    if (state.stationShape === 'square') {
      ctx.rect(x-radius,y-radius,2*radius,2*radius);
    } else if (state.stationShape === 'diamond') {
      ctx.moveTo(x,y-radius);
      ctx.lineTo(x+radius,y);
      ctx.lineTo(x,y+radius);
      ctx.lineTo(x-radius,y);
      ctx.closePath();
    } else {
      ctx.arc(x,y,radius,0,Math.PI*2);
    }
    ctx.fill();
    ctx.stroke();
    if (state.compact) {
      const label = compactLabels.get(i);
      if (label) {
        ctx.textAlign = label.align;
        text(name,label.x,72*unit,17,palette.text,terminal ? 770 : 600,Math.min(190*unit,w*.24));
      }
      return;
    }
    if (!state.labels && !terminal) return;
    if (portrait) {
      text(name,x+34*unit,y,labelSize,palette.text,terminal ? 770 : 600,w-x-65*unit);
      return;
    }
    const direction = i % 2 ? 1 : -1;
    ctx.save();
    ctx.translate(x,y+direction*24*unit);
    ctx.rotate(-Math.PI/3.6);
    ctx.textAlign = direction < 0 ? 'left' : 'right';
    text(name,0,0,labelSize,palette.text,terminal ? 770 : 600,Math.min(265*unit,w*.22));
    ctx.restore();
  });

  const [x,y] = position;
  ctx.translate(x,y);
  ctx.scale(railUnit,railUnit);
  ctx.fillStyle = palette.bg;
  ctx.strokeStyle = state.accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0,0,28,0,Math.PI*2);
  ctx.fill();
  ctx.stroke();
  if (state.marker === 'image' && state.image) {
    const size = Math.min(state.image.width,state.image.height);
    ctx.clip();
    ctx.drawImage(state.image,(state.image.width-size)/2,(state.image.height-size)/2,size,size,-25,-25,50,50);
  } else {
    ctx.fillStyle = state.accent;
    ctx.beginPath();
    ctx.roundRect(-12,-17,24,29,5);
    ctx.fill();
    ctx.fillStyle = palette.bg;
    ctx.fillRect(-8,-12,16,10);
    ctx.fillRect(-8,4,4,4);
    ctx.fillRect(4,4,4,4);
    ctx.strokeStyle = state.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10,17);
    ctx.lineTo(-5,11);
    ctx.moveTo(10,17);
    ctx.lineTo(5,11);
    ctx.stroke();
  }
  ctx.restore();

  if (!(state.compact ? state.compactReadout : state.captions && state.labels)) return;
  const previous = Math.floor(index);
  const atStation = Math.abs(index-Math.round(index)) < .025;
  const status = atStation ? 'AT STATION' : 'NEXT STATION';
  const name = journey[clamp(atStation ? Math.round(index) : previous+1,0,span)];
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  if (state.compact) {
    text(`${atStation ? 'At' : 'Next'} · ${name}`,48*unit,99*unit,17,palette.text,700,w-96*unit);
  } else {
    text(status,margin,h-92*unit,17,palette.muted,750,w-2*margin);
    text(name,margin,h-54*unit,37,palette.text,750,w-2*margin);
  }
  ctx.restore();
}
