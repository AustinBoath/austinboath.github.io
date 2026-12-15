const map=L.map('map',{minZoom:2,maxZoom:19}).setView([12,10],2);
L.tileLayer('https://tiles05.opengeofiction.net/ogf-carto/{z}/{x}/{y}.png',{maxZoom:19,
 attribution:'© <a href="https://opengeofiction.net/copyright">OpenGeofiction contributors</a>'}).addTo(map);
