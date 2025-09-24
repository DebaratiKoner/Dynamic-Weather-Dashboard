// script.js
const API_KEY = 'a06de17a0c852e3bd2c280a005b6f20b'; // <-- replace with your OpenWeatherMap key
const unitsKey = 'weather_units';
let units = localStorage.getItem(unitsKey) || 'metric'; // 'metric' or 'imperial'
const messageEl = document.getElementById('message');
const currentEl = document.getElementById('current-weather');
const forecastEl = document.getElementById('forecast');
const unitToggle = document.getElementById('unit-toggle');
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');

unitToggle.textContent = units === 'metric' ? '°C' : '°F';
unitToggle.setAttribute('aria-pressed', units === 'imperial');

function setMessage(msg, isError = false) {
  messageEl.textContent = msg;
  messageEl.style.color = isError ? 'crimson' : '';
}

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json().catch(()=>({message:res.statusText}));
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  return res.json();
}

async function getWeatherByCoords(lat, lon) {
  setMessage('Loading weather…');
  try {
    const currentUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=${units}&appid=${API_KEY}`;
    const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=${units}&appid=${API_KEY}`;

    const [current, forecast] = await Promise.all([
      fetchJSON(currentUrl),
      fetchJSON(forecastUrl)
    ]);

    // Cache combined result
    localStorage.setItem('lastWeather', JSON.stringify({timestamp: Date.now(), current, forecast, units}));

    displayCurrentWeather(current);
    displayForecast(forecast);
    setMessage('');
  } catch (err) {
    console.error(err);
    setMessage('Could not fetch weather. Try again or search a city.', true);
  }
}

function displayCurrentWeather(data) {
  const {name, sys, weather, main, wind} = data;
  const icon = weather[0].icon;
  const description = weather[0].description;
  const temp = Math.round(main.temp);
  const feels = Math.round(main.feels_like);
  const unitSymbol = units === 'metric' ? '°C' : '°F';

  currentEl.innerHTML = `
    <div class="current-left">
      <img src="https://openweathermap.org/img/wn/${icon}@2x.png" alt="${description}" width="96" height="96" />
    </div>
    <div class="current-info">
      <div class="location"><strong>${name}${sys && sys.country ? ', ' + sys.country : ''}</strong></div>
      <div class="current-temp">${temp}${unitSymbol}</div>
      <div class="current-desc">${description} • Feels like ${feels}${unitSymbol}</div>
      <div class="details">Humidity: ${main.humidity}% • Wind: ${Math.round(wind.speed)} ${units === 'metric' ? 'm/s' : 'mph'}</div>
    </div>
  `;
}

function displayForecast(forecastData) {
  // Group forecast.list by date, then pick an item around 12:00:00 for each day
  const list = forecastData.list;
  const days = {};

  list.forEach(item => {
    const date = new Date(item.dt * 1000);
    const dayKey = date.toISOString().slice(0,10);
    if (!days[dayKey]) days[dayKey] = [];
    days[dayKey].push(item);
  });

  // Build up to next 5 days (excluding today optionally)
  const dayKeys = Object.keys(days).slice(0, 5);

  forecastEl.innerHTML = dayKeys.map(key => {
    const items = days[key];
    // prefer the one at 12:00 or nearest to it
    let chosen = items.find(it => it.dt_txt && it.dt_txt.includes('12:00:00')) || items[Math.floor(items.length/2)];
    const date = new Date(chosen.dt * 1000);
    const weekday = date.toLocaleDateString(undefined, {weekday: 'short', month:'short', day:'numeric'});
    const icon = chosen.weather[0].icon;
    const desc = chosen.weather[0].description;
    const temp = Math.round(chosen.main.temp);
    const unitSymbol = units === 'metric' ? '°C' : '°F';
    return `
      <article class="forecast-card" role="article" aria-label="Forecast for ${weekday}">
        <div class="fw-day">${weekday}</div>
        <img src="https://openweathermap.org/img/wn/${icon}.png" alt="${desc}" />
        <div class="fw-temp">${temp}${unitSymbol}</div>
        <div class="fw-desc">${desc}</div>
      </article>
    `;
  }).join('');
}

// Search by city name
async function searchCity(city) {
  setMessage('Searching…');
  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&units=${units}&appid=${API_KEY}`;
    const data = await fetchJSON(url);
    // get coords and delegate to getWeatherByCoords to fetch forecast too
    await getWeatherByCoords(data.coord.lat, data.coord.lon);
    setMessage('');
  } catch (err) {
    console.error(err);
    setMessage('City not found or API error.', true);
  }
}

// Geolocation
function handleGeoSuccess(pos) {
  const {latitude, longitude} = pos.coords;
  getWeatherByCoords(latitude, longitude);
}
function handleGeoError(err) {
  console.warn('Geolocation failed:', err.message);
  setMessage('Location not available — use search.', true);

  // Try to load cached weather if present
  const cached = localStorage.getItem('lastWeather');
  if (cached) {
    const obj = JSON.parse(cached);
    if (obj && obj.current && obj.forecast) {
      units = obj.units || units;
      displayCurrentWeather(obj.current);
      displayForecast(obj.forecast);
      setMessage('Showing cached data (may be stale).');
      return;
    }
  }
  // optional: fallback to default city
  // searchCity('New Delhi');
}

// Events
searchForm.addEventListener('submit', e => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (q) searchCity(q);
});

unitToggle.addEventListener('click', () => {
  units = units === 'metric' ? 'imperial' : 'metric';
  localStorage.setItem(unitsKey, units);
  unitToggle.textContent = units === 'metric' ? '°C' : '°F';
  unitToggle.setAttribute('aria-pressed', units === 'imperial');

  // Re-fetch using last position or cached coords
  const cached = JSON.parse(localStorage.getItem('lastWeather') || '{}');
  if (cached && cached.current && cached.current.coord) {
    getWeatherByCoords(cached.current.coord.lat, cached.current.coord.lon);
  } else {
    // try geolocation again
    if (navigator.geolocation) navigator.geolocation.getCurrentPosition(handleGeoSuccess, handleGeoError);
  }
});

// On load: try geolocation
window.addEventListener('load', () => {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(handleGeoSuccess, handleGeoError, {timeout:10000});
  } else {
    setMessage('Geolocation not supported. Use search.');
  }
});
