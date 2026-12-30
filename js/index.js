const NASA_KEY = "DEMO_KEY"; // ضع مفتاحك من https://api.nasa.gov
const APOD_URL = "https://api.nasa.gov/planetary/apod";
const LAUNCHES_URL = "https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=10&mode=detailed";
const PLANETS_URL = "https://solar-system-opendata-proxy.vercel.app/api/planets";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const text = (id, value) => ($(id).textContent = value);
const fmtDate = (d, month = "short") =>
  new Date(d).toLocaleDateString("en-US", { year: "numeric", month, day: "numeric", timeZone: "UTC" });

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(res.status);
  return res.json();
}

/* ---------- التنقل والقائمة الجانبية ---------- */
const links = document.querySelectorAll(".nav-link");
const sidebar = $("sidebar");
let overlay;

function closeSidebar() {
  sidebar.classList.remove("sidebar-open");
  overlay?.remove();
}

links.forEach((link) =>
  link.addEventListener("click", (e) => {
    e.preventDefault();
    links.forEach((l) => {
      const on = l === link;
      l.classList.toggle("bg-blue-500/10", on);
      l.classList.toggle("text-blue-400", on);
      l.classList.toggle("text-slate-300", !on);
      l.classList.toggle("hover:bg-slate-800", !on);
    });
    document.querySelectorAll(".app-section").forEach((s) =>
      s.classList.toggle("hidden", s.dataset.section !== link.dataset.section));
    closeSidebar();
    scrollTo(0, 0);
  }));

$("sidebar-toggle").addEventListener("click", () => {
  if (sidebar.classList.contains("sidebar-open")) return closeSidebar();
  sidebar.classList.add("sidebar-open");
  overlay = document.createElement("div");
  overlay.className = "sidebar-overlay";
  overlay.addEventListener("click", closeSidebar);
  document.body.append(overlay);
});

/* ---------- Today in Space ---------- */
const dateInput = $("apod-date-input");
const dateLabel = document.querySelector(".date-input-wrapper span");
const today = new Date().toLocaleDateString("en-CA");
let fullImage = "";
let apodRequest = 0;

async function loadApod(date) {
  const request = ++apodRequest;
  const img = $("apod-image");
  const loading = $("apod-loading");
  loading.innerHTML = loadingMarkup;
  loading.classList.remove("hidden");
  img.classList.add("hidden");
  $("apod-image-container").querySelector("iframe")?.remove();
  fullImage = "";
  text("apod-date", "Astronomy Picture of the Day - Loading...");
  text("apod-title", "Loading...");
  text("apod-explanation", "Loading description...");
  text("apod-copyright", "");
  text("apod-media-type", "Image");
  ["apod-date-detail", "apod-date-info"].forEach((id) => text(id, "Loading..."));

  try {
    const query = date && date !== today ? `&date=${date}` : "";
    const data = await getJSON(`${APOD_URL}?api_key=${NASA_KEY}&thumbs=true${query}`);
    if (request !== apodRequest) return;

    dateInput.value = data.date;
    dateLabel.textContent = fmtDate(data.date);
    text("apod-date", `Astronomy Picture of the Day - ${fmtDate(data.date, "long")}`);
    text("apod-title", data.title);
    text("apod-explanation", data.explanation);
    text("apod-copyright", data.copyright ? `© ${data.copyright.trim()}` : "");
    $("apod-date-detail").innerHTML = `<i class="far fa-calendar mr-2"></i>${esc(data.date)}`;
    text("apod-date-info", data.date);
    text("apod-media-type", data.media_type === "video" ? "Video" : "Image");

    const isImage = data.media_type === "image";
    fullImage = data.hdurl || data.url || "";
    if (isImage || data.thumbnail_url) {
      img.src = isImage ? data.url : data.thumbnail_url;
      img.alt = data.title;
      img.classList.remove("hidden");
    } else {
      const frame = document.createElement("iframe");
      frame.src = data.url;
      frame.className = "w-full h-full";
      frame.allowFullscreen = true;
      $("apod-image-container").prepend(frame);
    }
  } catch {
    if (request === apodRequest) showApodError();
    return;
  }
  loading.classList.add("hidden");
}

// حالة الفشل زي الموقع: باقي النصوص بتفضل Loading...
const loadingMarkup = $("apod-loading").innerHTML;

function showApodError() {
  $("apod-image").classList.add("hidden");
  $("apod-loading").classList.remove("hidden");
  $("apod-loading").innerHTML = `<div class="text-center">
    <i class="fas fa-exclamation-triangle text-4xl text-red-400 mb-4"></i>
    <p class="text-slate-400">Failed to load today's image</p>
    <p class="text-slate-500 text-sm mt-2">Please try again later</p>
  </div>`;
}

$("apod-image").addEventListener("error", showApodError);

dateInput.max = today;
dateInput.addEventListener("change", () => (dateLabel.textContent = fmtDate(dateInput.value || today)));
$("load-date-btn").addEventListener("click", () => loadApod(dateInput.value));
$("today-apod-btn").addEventListener("click", () => loadApod());
$("apod-image-container").querySelector("button").addEventListener("click", () => {
  if (fullImage) window.open(fullImage, "_blank");
});

/* ---------- Launches ---------- */
function normalizeLaunch(l) {
  const date = new Date(l.net);
  const location = l.pad?.location;
  return {
    name: l.name,
    status: l.status?.abbrev || "TBD",
    agency: l.launch_service_provider?.name || "Unknown",
    rocket: l.rocket?.configuration?.name || "Unknown",
    date: fmtDate(date),
    longDate: date.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }),
    time: date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC",
    days: Math.floor((date - Date.now()) / 864e5),
    location: location?.name || l.pad?.name || "Unknown",
    country: location?.country?.name || location?.country_code || l.pad?.country?.name || "Unknown",
    description: l.mission?.description || "No mission description available.",
    image: l.image?.image_url || (typeof l.image === "string" ? l.image : "") || "assets/images/launch-placeholder.png",
  };
}

const statusColor = (s) =>
  s === "Go" || s === "Success" ? "green" : s === "TBC" ? "yellow" : s === "TBD" ? "blue" : "red";
const picture = (l, cls) =>
  `<img src="${esc(l.image)}" alt="${esc(l.name)}" class="w-full ${cls} object-cover"
    onerror="this.onerror=null;this.src='assets/images/launch-placeholder.png'">`;
const info = (icon, label, value) =>
  `<div class="bg-slate-900/50 rounded-xl p-4"><p class="text-xs text-slate-400 mb-1 flex items-center gap-2">
  <i class="fas fa-${icon}"></i>${label}</p><p class="font-semibold text-sm">${esc(value)}</p></div>`;
const row = (icon, value) =>
  `<div class="flex items-center gap-2 text-sm"><i class="fas fa-${icon} text-slate-500 w-4"></i>
  <span class="text-slate-300 line-clamp-1">${esc(value)}</span></div>`;

function renderFeatured(l) {
  const card = $("featured-launch").firstElementChild;
  const color = statusColor(l.status);
  const badges = card.querySelectorAll("span.rounded-full");
  badges[1].textContent = l.status;
  badges[1].className = `px-4 py-1.5 bg-${color}-500/20 text-${color}-400 rounded-full text-sm font-semibold`;
  card.querySelector("h3").textContent = l.name;
  const [agency, rocket] = card.querySelectorAll("h3 + div span");
  agency.textContent = l.agency;
  rocket.textContent = l.rocket;
  card.querySelector("p.text-2xl").textContent = l.days;
  card.querySelector("p.text-2xl").closest(".inline-flex").classList.toggle("hidden", l.days <= 0);
  card.querySelector("div.grid.mb-6").innerHTML =
    info("calendar", "Launch Date", l.longDate) + info("clock", "Launch Time", l.time) +
    info("map-marker-alt", "Location", l.location) + info("globe", "Country", l.country);
  card.querySelector("p.leading-relaxed").textContent = l.description;
  card.querySelector("div.relative.h-full").innerHTML = picture(l, "h-full min-h-[400px]");
}

const launchCard = (l) => `
<div class="bg-slate-800/50 border border-slate-700 rounded-2xl overflow-hidden hover:border-blue-500/30 transition-all group cursor-pointer">
  <div class="relative h-48 bg-slate-900/50">${picture(l, "h-full")}
    <div class="absolute top-3 right-3"><span class="px-3 py-1 bg-${statusColor(l.status)}-500/90 text-white backdrop-blur-sm rounded-full text-xs font-semibold">${esc(l.status)}</span></div>
  </div>
  <div class="p-5">
    <div class="mb-3">
      <h4 class="font-bold text-lg mb-2 line-clamp-2 group-hover:text-blue-400 transition-colors">${esc(l.name)}</h4>
      <p class="text-sm text-slate-400 flex items-center gap-2"><i class="fas fa-building text-xs"></i>${esc(l.agency)}</p>
    </div>
    <div class="space-y-2 mb-4">${row("calendar", l.date)}${row("clock", l.time)}${row("rocket", l.rocket)}${row("map-marker-alt", l.location)}</div>
    <div class="flex items-center gap-2 pt-4 border-t border-slate-700">
      <button class="flex-1 px-4 py-2 bg-slate-700 rounded-lg hover:bg-slate-600 transition-colors text-sm font-semibold">Details</button>
      <button class="px-3 py-2 bg-slate-700 rounded-lg hover:bg-slate-600 transition-colors"><i class="far fa-heart"></i></button>
    </div>
  </div>
</div>`;

async function loadLaunches() {
  const grid = $("launches-grid");
  const message = (m) => `<p class="col-span-full text-center text-slate-400 py-12">${m}</p>`;
  $("featured-launch").classList.add("hidden");
  grid.innerHTML = message("Loading launches...");
  try {
    // الـ API بيسمح بعدد طلبات قليل في الساعة، فبنخزن النتيجة
    let results = JSON.parse(sessionStorage.getItem("launches"));
    if (!results) {
      results = (await getJSON(LAUNCHES_URL)).results;
      sessionStorage.setItem("launches", JSON.stringify(results));
    }
    const [first, ...rest] = results.map(normalizeLaunch);
    renderFeatured(first);
    $("featured-launch").classList.remove("hidden");
    grid.innerHTML = rest.map(launchCard).join("");
    text("launches-count", `${results.length} Launches`);
    text("launches-count-mobile", results.length);
  } catch {
    grid.innerHTML = message("Couldn't load launches. Try again later.");
  }
}

/* ---------- Planets (نفس صيغة الموقع) ---------- */
let planets = [];
const DESCRIPTIONS = {
  mercury: "Mercury is the smallest planet in the Solar System and the closest to the Sun. Its orbit around the Sun takes 87.97 Earth days, the shortest of all the planets in the Solar System.",
  venus: "Venus is the second planet from the Sun. It is named after the Roman goddess of love and beauty. As the second-brightest natural object in the night sky after the Moon, Venus can cast shadows.",
  earth: "Earth is the third planet from the Sun and the only astronomical object known to harbor life. About 29% of Earth's surface is land consisting of continents and islands. The remaining 71% is covered with water.",
  mars: 'Mars is the fourth planet from the Sun and the second-smallest planet in the Solar System. Named after the Roman god of war, it is often referred to as the "Red Planet" due to its reddish appearance.',
  jupiter: "Jupiter is the fifth planet from the Sun and the largest in the Solar System. It is a gas giant with a mass one-thousandth that of the Sun, but two-and-a-half times that of all the other planets combined.",
  saturn: "Saturn is the sixth planet from the Sun and the second-largest in the Solar System. It is a gas giant with an average radius about nine times that of Earth, and is best known for its extensive ring system.",
  uranus: "Uranus is the seventh planet from the Sun. It has the third-largest planetary radius and fourth-largest planetary mass in the Solar System. Uranus is unique in that it rotates on its side.",
  neptune: "Neptune is the eighth and farthest known planet from the Sun in the Solar System. It is the fourth-largest planet by diameter and the third-most-massive planet.",
};
const COLORS = { mercury: "#6b7280", venus: "#fb923c", earth: "#3b82f6", mars: "#ef4444", jupiter: "#fdba74", saturn: "#fde047", uranus: "#22d3ee", neptune: "#2563eb" };

const fixed = (n, digits, unit = "") => (n ? `${Number(n).toFixed(digits)}${unit}` : "N/A");
const raw = (n, unit) => (n ? `${n}${unit}` : "N/A");
const million = (km) => fixed(km / 1e6, 1, "M km");
const power = (value, exponent, unit) => (value ? `${value} × 10^${exponent} ${unit}` : "N/A");

function showPlanet(id) {
  // الاسم والوصف يظهروا حتى لو الـ API لسه ما ردش
  text("planet-detail-name", id[0].toUpperCase() + id.slice(1));
  text("planet-detail-description", DESCRIPTIONS[id]);
  $("planet-detail-image").src = `assets/images/${id}.png`;
  const p = planets.find((x) => x.englishName?.toLowerCase() === id);
  if (!p) return;
  const image = $("planet-detail-image");
  image.src = `assets/images/${id}.png`;
  image.alt = p.englishName;

  const values = {
    name: p.englishName,
    description: DESCRIPTIONS[id],
    distance: million(p.semimajorAxis),
    radius: fixed(p.meanRadius, 0, " km"),
    mass: power(p.mass?.massValue, p.mass?.massExponent, "kg"),
    density: fixed(p.density, 2, " g/cm³"),
    "orbital-period": fixed(p.sideralOrbit, 2, " days"),
    rotation: fixed(p.sideralRotation, 2, " hours"),
    moons: p.moons?.length || 0,
    gravity: fixed(p.gravity, 2, " m/s²"),
    discoverer: p.discoveredBy || "Known since antiquity",
    "discovery-date": p.discoveryDate || "Ancient times",
    "body-type": p.bodyType || "Planet",
    volume: power(p.vol?.volValue, p.vol?.volExponent, "km³"),
    perihelion: million(p.perihelion),
    aphelion: million(p.aphelion),
    eccentricity: fixed(p.eccentricity, 5),
    inclination: fixed(p.inclination, 2, "°"),
    "axial-tilt": fixed(p.axialTilt, 2, "°"),
    temp: raw(p.avgTemp, "°C"), // الموقع بيعرض الرقم زي ما جاي من الـ API
    escape: fixed(p.escape / 1000, 2, " km/s"),
  };
  Object.entries(values).forEach(([key, value]) => text(["name", "description"].includes(key) ? `planet-detail-${key}` : `planet-${key}`, value));

  $("planet-facts").innerHTML = [
    `Mass: ${values.mass}`,
    `Surface gravity: ${raw(p.gravity, " m/s²")}`,
    `Density: ${raw(p.density, " g/cm³")}`,
    `Axial tilt: ${raw(p.axialTilt, "°")}`,
  ].map((f) =>
    `<li class="flex items-start"><i class="fas fa-check text-green-400 mt-1 mr-2"></i><span class="text-slate-300">${esc(f)}</span></li>`).join("");
}

function renderTable() {
  const cell = (v) => `<td class="px-4 md:px-6 py-3 md:py-4 text-slate-300 text-sm md:text-base whitespace-nowrap">${esc(v)}</td>`;
  const earth = planets.find((p) => p.englishName === "Earth");
  const earthMass = earth.mass.massValue * 10 ** earth.mass.massExponent;

  $("planet-comparison-tbody").innerHTML = planets.map((p) => {
    const id = p.englishName.toLowerCase();
    const [type, color] = ["jupiter", "saturn"].includes(id) ? ["Gas Giant", "purple"]
      : ["uranus", "neptune"].includes(id) ? ["Ice Giant", "blue"] : ["Terrestrial", "orange"];
    const days = p.sideralOrbit;
    return `<tr class="hover:bg-slate-800/30 transition-colors${id === "earth" ? " bg-blue-500/5" : ""}">
      <td class="px-4 md:px-6 py-3 md:py-4 sticky left-0 bg-slate-800 z-10">
        <div class="flex items-center space-x-2 md:space-x-3">
          <div class="w-6 h-6 md:w-8 md:h-8 rounded-full flex-shrink-0" style="background-color:${COLORS[id]}"></div>
          <span class="font-semibold text-sm md:text-base whitespace-nowrap">${esc(p.englishName)}</span>
        </div>
      </td>
      ${cell((p.semimajorAxis / earth.semimajorAxis).toFixed(2))}
      ${cell(Math.round(p.meanRadius * 2).toLocaleString("en-US"))}
      ${cell(((p.mass.massValue * 10 ** p.mass.massExponent) / earthMass).toFixed(3))}
      ${cell(days < 365 ? `${Math.round(days)} days` : `${(days / 365.25).toFixed(1)} years`)}
      ${cell(p.moons?.length || 0)}
      <td class="px-4 md:px-6 py-3 md:py-4 whitespace-nowrap"><span class="px-2 py-1 rounded text-xs bg-${color}-500/50 text-${color}-200">${type}</span></td>
    </tr>`;
  }).join("");
}

async function loadPlanets() {
  try {
    const data = await getJSON(PLANETS_URL);
    const list = Array.isArray(data) ? data : data.bodies || data.data || [];
    planets = list.filter((p) => COLORS[p.englishName?.toLowerCase()]);
    renderTable();
    showPlanet("earth");
  } catch {
    text("planet-detail-description", "Couldn't load planet data. Try again later.");
  }
}

document.querySelectorAll(".planet-card").forEach((card) =>
  card.addEventListener("click", () => {
    showPlanet(card.dataset.planetId);
    $("planet-detail-image").scrollIntoView({ behavior: "smooth", block: "center" });
  }));

loadApod();
loadLaunches();
loadPlanets();
