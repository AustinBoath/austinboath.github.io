const rad = Math.PI / 180;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const wrap = delta => ((delta + 180) % 360 + 360) % 360 - 180;

function vector([lon, lat]) {
  const cosine = Math.cos(lat * rad);
  return [cosine * Math.cos(lon * rad), cosine * Math.sin(lon * rad), Math.sin(lat * rad)];
}

export function distance(a, b) {
  const sinLat = Math.sin((b[1] - a[1]) * rad / 2);
  const sinLon = Math.sin(wrap(b[0] - a[0]) * rad / 2);
  const square = sinLat ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * sinLon ** 2;
  return 12742 * Math.asin(Math.sqrt(clamp(square, 0, 1)));
}

export function flightPath(a, b) {
  const start = vector(a);
  const end = vector(b);
  const dot = clamp(start.reduce((sum, component, i) => sum + component * end[i], 0), -1, 1);
  const angle = Math.acos(dot);
  if (angle < 1e-7) return [a, b];
  let tangent = end.map((component, i) => component - dot * start[i]);
  if (Math.hypot(...tangent) < 1e-8) {
    const axis = Math.abs(start[2]) < .9 ? [0, 0, 1] : [1, 0, 0];
    const projection = axis.reduce((sum, component, i) => sum + component * start[i], 0);
    tangent = axis.map((component, i) => component - projection * start[i]);
  }
  const norm = Math.hypot(...tangent);
  const count = Math.max(2, Math.ceil(angle / rad));
  return Array.from({length:count + 1}, (_, i) => {
    if (i === 0) return a;
    if (i === count) return b;
    const fraction = angle * i / count;
    const [x, y, z] = start.map((component, j) => component * Math.cos(fraction) + tangent[j] * Math.sin(fraction) / norm);
    return [Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad];
  });
}

export function makeRoute(points, stops, attribution = '') {
  const track = [points[0]];
  const lengths = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const length = distance(points[i - 1], points[i]);
    if (length < 1e-7) continue;
    total += length;
    lengths.push(total);
    const [lon, lat] = points[i];
    const previous = track.at(-1)[0];
    track.push([previous + wrap(lon - previous), lat]);
  }
  return {track, lengths, total, stops, attribution};
}

export function positionAt(route, progress) {
  const {track, lengths, total} = route;
  if (track.length === 1) return {point:track[0], index:0};
  const target = progress * total;
  let lo = 1;
  let hi = track.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (lengths[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  const [a, b] = [track[lo-1], track[lo]];
  const t = (target - lengths[lo-1]) / (lengths[lo] - lengths[lo-1]);
  return {point:a.map((value, i) => value + (b[i] - value) * t), index:lo};
}

export function parseCoordinates(value) {
  const match = value.match(/^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*,\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*$/);
  if (!match) return null;
  const [lat, lon] = match.slice(1).map(Number);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lon, lat] : null;
}
