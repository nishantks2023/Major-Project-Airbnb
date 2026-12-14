const mapEl = document.getElementById("map");
const coordinates = JSON.parse(mapEl.dataset.coords || "[]");

mapboxgl.accessToken = mapEl.dataset.token;

if (coordinates.length === 2) {
  const map = new mapboxgl.Map({
    container: "map",
    style: "mapbox://styles/mapbox/streets-v12",
    center: coordinates, // [lng, lat]
    zoom: 9,
  });

  new mapboxgl.Marker({ color: "red" })
    .setLngLat(coordinates)
    .setPopup(
      new mapboxgl.Popup({ offset: 25 }).setText(mapEl.dataset.location),
    )
    .addTo(map);
} else {
  mapEl.innerHTML = "<p class='text-muted'>Location not available</p>";
}
