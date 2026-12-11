import {clamp} from './geometry.js';
import {planePath} from './renderer.js';

function utcTime(localTime, offset) {
  if (!Number.isFinite(localTime)) return NaN;
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(offset.trim().replace('−','-'));
  if (!match) return NaN;
  const [,sign,hours,minutes] = match;
  const totalMinutes = Number(hours)*60 + Number(minutes);
  if (Number(minutes) > 59 || totalMinutes > (sign === '-' ? 720 : 840)) return NaN;
  return localTime - (sign === '-' ? -1 : 1)*totalMinutes*60_000;
}

function durationLabel(milliseconds) {
  const minutes = Math.floor(milliseconds/60_000);
  const hours = Math.floor(minutes/60);
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

export function flightHudFrame(departure, arrival, frame) {
  if (![departure,arrival,frame].every(([time]) => Number.isFinite(time))) {
    return {message:'Enter departure, arrival and the date and time shown in your footage.'};
  }
  const [start,end,now] = [departure,arrival,frame].map(([time,offset]) => utcTime(time,offset));
  if (![start,end,now].every(Number.isFinite)) {
    return {message:'Enter UTC offsets in +HH:MM or -HH:MM format, such as +09:30 or -08:00.'};
  }
  if (end <= start) return {message:'Arrival must be after departure once the UTC offsets are applied.'};
  const elapsed = clamp(now-start,0,end-start);
  const progress = elapsed/(end-start);
  const label = `${Math.floor(progress*100 + 1e-10)}%`;
  const detail = now < start ? 'Before departure.' : now > end ? 'After arrival.' : `${durationLabel(elapsed)} elapsed of ${durationLabel(end-start)}.`;
  return {progress,label,message:`${label} complete · ${detail}`};
}

export function drawFlightHud(canvas, frame, style) {
  const ctx = canvas.getContext('2d');
  const {width,height} = canvas;
  const unit = Math.min(width,height)/1080;
  ctx.clearRect(0,0,width,height);
  if (style.green) {
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(0,0,width,height);
  }

  ctx.save();
  ctx.translate(width/2,0);
  ctx.scale(unit,unit);
  const half = Math.min(455,width/unit*.45);
  ctx.fillStyle = '#101827e8';
  ctx.beginPath();
  ctx.roundRect(-half,25,half*2,104,20);
  ctx.fill();
  const margin = 24;
  const left = -half+margin;
  const right = half-margin;
  const y = 101;

  ctx.font = '700 24px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f3f6ff';
  ctx.textAlign = 'left';
  ctx.fillText(style.from || 'Departure',left,57,half*.68);
  ctx.textAlign = 'right';
  ctx.fillText(style.to || 'Arrival',right,57,half*.68);
  ctx.textAlign = 'center';
  ctx.font = '800 29px system-ui, sans-serif';
  ctx.fillText(frame.label ?? '—%',0,57);

  ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  const x = left + (right-left)*(frame.progress ?? 0);
  const track = (end,colour) => {
    ctx.strokeStyle = colour;
    ctx.beginPath();
    ctx.moveTo(left,y);
    ctx.lineTo(end,y);
    ctx.stroke();
  };
  track(right,'#637188');
  if (x > left) track(x,style.accent);
  if (frame.progress !== undefined) {
    ctx.translate(x,y);
    ctx.fillStyle = '#101827';
    ctx.strokeStyle = style.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0,0,15,0,Math.PI*2);
    ctx.fill();
    ctx.stroke();
    ctx.rotate(Math.PI/2);
    ctx.scale(.64,.64);
    ctx.fillStyle = style.accent;
    ctx.fill(planePath);
  }
  ctx.restore();
}
