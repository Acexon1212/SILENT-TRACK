(() => {
  const start = document.getElementById("startSelfGps");
  const stop = document.getElementById("stopSelfGps");
  const output = document.getElementById("selfGpsOutput");
  const status = document.getElementById("selfGpsStatus");
  if (!start || !stop || !output || !status) return;
  let watchId = null;
  const show = (message) => { output.textContent = message; };
  start.addEventListener("click", () => {
    if (!("geolocation" in navigator)) {
      status.textContent = "GPS NOT SUPPORTED";
      show("This browser does not provide location access.");
      return;
    }
    if (location.protocol !== "https:" && location.hostname !== "localhost") {
      status.textContent = "SECURE CONNECTION REQUIRED";
      show("Open SILENT-TRACK through its HTTPS GitHub Pages address.");
      return;
    }
    if (watchId !== null) return;
    status.textContent = "REQUESTING PERMISSION";
    show("Waiting for your phone's location permission…");
    watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        const time = new Date(position.timestamp).toLocaleString();
        status.textContent = "YOUR PHONE GPS ACTIVE";
        show("Latitude: " + latitude.toFixed(6) +
          "\nLongitude: " + longitude.toFixed(6) +
          "\nAccuracy: approximately " + Math.round(accuracy) + " m" +
          "\nUpdated: " + time +
          "\n\nLocal test only: these coordinates stay in this browser and are not uploaded.");
        start.disabled = true;
        stop.disabled = false;
      },
      (error) => {
        status.textContent = "LOCATION UNAVAILABLE";
        const messages = {
          1: "Permission was denied. Allow location access in your browser settings, then try again.",
          2: "Your phone could not determine a location. Check that Location is enabled.",
          3: "The location request timed out. Try again outdoors or near a window."
        };
        show(messages[error.code] || "Could not obtain your location.");
        if (watchId !== null) navigator.geolocation.clearWatch(watchId);
        watchId = null;
        start.disabled = false;
        stop.disabled = true;
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
    stop.disabled = false;
  });
  stop.addEventListener("click", () => {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    status.textContent = "GPS TEST STOPPED";
    show("Location updates have stopped. No coordinates were uploaded.");
    start.disabled = false;
    stop.disabled = true;
  });
})();