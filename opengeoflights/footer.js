// OpenGeoFlights · shared footer. Edit the text here once: every page that includes this script is updated.
// Usage: <script src="footer.js?v=1"></script> just before </body> (nav.css must be loaded in <head>).
(function(){
'use strict';
const year=2026;
const html=`<div class="ogf-footer${document.currentScript.dataset.compact!==undefined?' compact':''}" role="contentinfo">
  <span>© ${year} OpenGeoFlights, by <a href="https://opengeofiction.net/user/AustinBoath" target="_blank" rel="noopener">AustinBoath</a> with <a href="https://opengeofiction.net/user/Izaland%20Terramorphing%20Committee" target="_blank" rel="noopener">Izaland TC</a></span>
  <span class="ogf-sep" aria-hidden="true">·</span>
  <span>Data from <a href="https://opengeofiction.net/" target="_blank" rel="noopener">OpenGeofiction</a></span>
  <span class="ogf-sep" aria-hidden="true">·</span>
  <span>Not affiliated with any real-world airline or airport</span>
</div>`;
const old=document.querySelector('.ogf-footer');
if(old)old.remove();
document.currentScript.insertAdjacentHTML('beforebegin',html);
})();
