// Deterministic wind field: mid-latitude jet stream + surface westerlies
// and tropical trade easterlies. The jet speed is scaled by a Coriolis-like
// factor (geostrophic balance), so it fades towards the equator.
// Continuity at the date line follows the weather.js harmonic convention.

const JET_LAT = 42;          // core latitude (deg), both hemispheres
const JET_HALF_WIDTH = 12;   // deg, Gaussian width of the jet core
const JET_ALT_MIN = 8000, JET_ALT_MAX = 12500;  // m (about FL260-FL410)
const JET_PEAK = 110;        // km/h tailwind at the jet core

function windAt([lat, lon], alt, time) {
  const rad = Math.PI / 180, absLat = Math.abs(lat);
  const day = time / 86400000;
  const trade = -6 * Math.exp(-((absLat - 15) ** 2) / 400);        // easterly trades
  const westerly = 14 * Math.exp(-((absLat - 35) ** 2) / 500);     // surface westerlies
  const meander = 8 * Math.sin(2 * Math.PI * (lon / 360) + day / 4.7)
                + 5 * Math.sin(3 * Math.PI * (lon / 180) - day / 2.8);
  // Coriolis/geostrophic scaling: the jet weakens where f = 2*Omega*sin(lat) is small.
  const coriolis = Math.max(.15, Math.abs(Math.sin(lat * rad)));
  const latTerm = Math.exp(-((absLat - (JET_LAT + meander)) ** 2) / (2 * JET_HALF_WIDTH ** 2));
  const altTerm = Math.exp(-((alt - (JET_ALT_MIN + JET_ALT_MAX) / 2) ** 2)
                           / (2 * ((JET_ALT_MAX - JET_ALT_MIN) / 2) ** 2));
  const u = westerly + JET_PEAK * latTerm * altTerm * coriolis;   // + = towards east
  const v = trade * (lat < 0 ? -1 : 1);                            // slight meridional drift
  const surface=surfaceWind([lat,lon],time),blend=Math.exp(-Math.max(0,alt)/2800);
  return [u*(1-blend)+surface.east*blend, v*(1-blend)+surface.north*blend];   // km/h, Earth-fixed frame
}
