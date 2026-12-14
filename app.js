const $ = (id) => document.getElementById(id);
const state = { lookups: 0, apiUrl: "", apiKey: "" };
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2600)}
function navigate(view){document.querySelectorAll(".view").forEach(v=>v.classList.remove("active-view"));document.querySelectorAll(".nav-item").forEach(v=>v.classList.toggle("active",v.dataset.view===view));const target=$("view-"+view);if(target)target.classList.add("active-view");$("crumb").textContent=(view||"overview").replace(/-/g," ").toUpperCase();$("sidebar").classList.remove("open");history.replaceState(null,"","#"+view)}
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.view)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.goto)));
$("menuToggle").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
$("today").textContent=new Intl.DateTimeFormat(undefined,{dateStyle:"medium"}).format(new Date()).toUpperCase();
function parseLocalNumber(raw,region){
  const input=raw.trim();if(!input)return {error:"Enter a phone number first."};
  if(!/^[+0-9().\-\s]+$/.test(input))return {error:"Use digits, spaces, parentheses or a leading + sign."};
  let digits=input.replace(/\D/g,"");let international=input.startsWith("+");
  const calling={NG:"234",US:"1",GB:"44",GH:"233",KE:"254",ZA:"27",IN:"91"};
  if(!international){if(digits.startsWith("0"))digits=digits.slice(1);digits=(calling[region]||"")+digits;}
  if(digits.length<7||digits.length>15)return {error:"The number length is outside the international numbering range."};
  const country=Object.entries(calling).find(([k,v])=>digits.startsWith(v));
  return {digits:"+"+digits,region:country?country[0]:"Unknown",countryCode:country?("+"+country[1]):"Unknown",possibleLength:digits.length>=7&&digits.length<=15};
}
function showResult(rows,status){$("numberEmpty").classList.add("hidden");$("numberResult").classList.remove("hidden");$("numberStatus").textContent=status;$("numberResult").innerHTML=rows.map(([k,v])=>'<div class="result-row"><span>'+escapeHtml(k)+'</span><b>'+escapeHtml(String(v))+'</b></div>').join("")}
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
$("analyzePhone").addEventListener("click",async()=>{
 const raw=$("phoneInput").value,region=$("regionInput").value;
 const local=parseLocalNumber(raw,region);state.lookups++;$("lookupCount").textContent=state.lookups;
 if(local.error){showResult([["Result",local.error]],"INPUT ERROR");return}
 showResult([["Normalized format",local.digits],["Possible numbering region",local.region],["Calling code",local.countryCode],["Length check","Plausible only"],["Live carrier lookup","Not configured"],["GPS location","Not available from a phone number"]],"LOCAL CHECK");
 if(state.apiUrl){try{const r=await fetch(state.apiUrl.replace(/\/$/,"")+"/api/v1/phone/analyze",{method:"POST",headers:{"Content-Type":"application/json","X-API-Key":state.apiKey},body:JSON.stringify({phone_number:raw,region})});if(!r.ok)throw new Error("API returned "+r.status);const d=await r.json();showResult([["Valid",d.is_valid?"Yes":"No"],["Possible",d.is_possible?"Yes":"No"],["International format",d.international_format||local.digits],["National format",d.national_format||"Unavailable"],["Country",d.region_name||d.region||local.region],["Number type",d.number_type||"Not available"],["Carrier","Only available through a configured lookup provider"],["GPS location","Not provided by number analysis"]],"BACKEND ANALYSIS")}catch(e){toast("Backend lookup failed; showing local result.")}}
});

// Local-only GPS permission test. Coordinates stay on this device and are never uploaded.
let selfGpsWatchId = null;
function renderSelfGps(position){
  const c=position.coords;
  $("selfGpsStatus").textContent="GPS ACTIVE · LOCAL ONLY";
  $("selfGpsOutput").textContent=[
    "Latitude: "+c.latitude.toFixed(6),
    "Longitude: "+c.longitude.toFixed(6),
    "Accuracy: ±"+Math.round(c.accuracy)+" metres",
    "Updated: "+new Date(position.timestamp).toLocaleString(),
    "",
    "These coordinates remain in this browser. They are not sent to SILENT-TRACK or any server."
  ].join("\n");
}
function stopSelfGps(){
  if(selfGpsWatchId!==null){navigator.geolocation.clearWatch(selfGpsWatchId);selfGpsWatchId=null;}
  $("stopSelfGps").disabled=true;
  $("startSelfGps").disabled=false;
  $("selfGpsStatus").textContent="GPS TEST STOPPED";
}
$("startSelfGps")?.addEventListener("click",()=>{
  if(!window.isSecureContext){$("selfGpsStatus").textContent="HTTPS REQUIRED";$("selfGpsOutput").textContent="Open the official GitHub Pages HTTPS address to use browser GPS.";return;}
  if(!("geolocation" in navigator)){$("selfGpsStatus").textContent="GPS NOT SUPPORTED";$("selfGpsOutput").textContent="This browser does not provide the Geolocation API.";return;}
  $("selfGpsStatus").textContent="WAITING FOR LOCATION PERMISSION…";
  $("selfGpsOutput").textContent="Approve the location request from Android. Keep this page open during the test.";
  $("startSelfGps").disabled=true;
  selfGpsWatchId=navigator.geolocation.watchPosition(renderSelfGps,(error)=>{
    const messages={1:"Location permission was denied. Allow location access in Android site settings and try again.",2:"Your device could not determine a location. Check that Location is enabled and try outdoors.",3:"The GPS request timed out. Try again with a clearer view of the sky."};
    $("selfGpsStatus").textContent="GPS TEST ERROR";
    $("selfGpsOutput").textContent=messages[error.code]||error.message||"Unable to read location.";
    stopSelfGps();
  },{enableHighAccuracy:true,maximumAge:0,timeout:20000});
  $("stopSelfGps").disabled=false;
});
$("stopSelfGps")?.addEventListener("click",stopSelfGps);

function loadSettings(){try{const x=JSON.parse(sessionStorage.getItem("silentTrackSettings")||"{}");state.apiUrl=x.apiUrl||"";state.apiKey=x.apiKey||"";$("apiUrl").value=state.apiUrl;$("apiKey").value=state.apiKey}catch{}}
function saveSettings(){state.apiUrl=$("apiUrl").value.trim().replace(/\/$/,"");state.apiKey=$("apiKey").value.trim();sessionStorage.setItem("silentTrackSettings",JSON.stringify({apiUrl:state.apiUrl,apiKey:state.apiKey}));toast("Connection settings saved for this session.");}
$("saveSettings").addEventListener("click",saveSettings);
$("testConnection").addEventListener("click",async()=>{saveSettings();const out=$("connectionFeedback");if(!state.apiUrl){out.textContent="Enter your backend URL first.";return}out.textContent="Testing…";try{const r=await fetch(state.apiUrl+"/health");if(!r.ok)throw new Error("HTTP "+r.status);const d=await r.json();out.textContent="Connected: "+(d.status||"healthy");$("connectionPill").textContent="BACKEND ONLINE";$("deviceStatus").textContent="Backend reachable";toast("Backend connection successful.")}catch(e){out.textContent="Connection failed: "+e.message;$("connectionPill").textContent="BACKEND OFFLINE";toast("Could not reach the backend.")}});
async function loadDevices(){if(!state.apiUrl||!state.apiKey){toast("Configure the backend and API key in Settings.");return}try{const r=await fetch(state.apiUrl+"/api/v1/devices",{headers:{"X-API-Key":state.apiKey}});if(!r.ok)throw new Error("HTTP "+r.status);const devices=await r.json();$("deviceCount").textContent=devices.length;$("deviceStatus").textContent="Loaded from Traccar";$("deviceEmptyTitle").textContent=devices.length?devices.length+" devices connected":"No enrolled devices";$("deviceEmptyText").textContent=devices.length?"Device data loaded successfully.":"Your Traccar account has no devices yet.";$("mapState").textContent="DEVICE FEED CONNECTED";$("connectionPill").textContent="BACKEND ONLINE";if(devices.length){$("deviceTable").classList.remove("hidden");$("deviceTable").innerHTML='<table><thead><tr><th>DEVICE</th><th>IDENTIFIER</th><th>STATUS</th></tr></thead><tbody>'+devices.map(d=>'<tr><td>'+escapeHtml(d.name||"Unnamed")+'</td><td>'+escapeHtml(d.uniqueId||"—")+'</td><td>'+escapeHtml(d.status||"unknown")+'</td></tr>').join("")+'</tbody></table>';$("deviceEmptyTitle").textContent="Device inventory loaded";$("deviceEmptyText").textContent="Select a device in a future release to inspect its authorized positions."}toast("Device list refreshed.")}catch(e){toast("Could not load devices: "+e.message)}}
$("refreshDevices").addEventListener("click",loadDevices);
loadSettings();
if(location.hash&&$("view-"+location.hash.slice(1)))navigate(location.hash.slice(1));
if("serviceWorker" in navigator && location.protocol!=="file:"){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))}
