const API_URL = `${window.location.protocol}//${window.location.host}`;
const FALLBACK_API_URL = API_URL;

const fallbackAlerts = [
  { id: 1, severity: 'warning', title: 'Fuel level rendah', detail: 'DT-042 membutuhkan pengisian bahan bakar — 12% tersisa', timestamp: Date.now() - 2 * 60 * 1000, time: '2 menit lalu', zone: 'Pit Utara', vehicleId: 'DT-042', vehicleType: 'dump-truck', lat: -3.119, lng: 115.489, unread: true },
  { id: 2, severity: 'critical', title: 'Zona restricted terdeteksi', detail: 'Unit EX-017 memasuki area terbatas tanpa izin', timestamp: Date.now() - 8 * 60 * 1000, time: '8 menit lalu', zone: 'Pit Utara', vehicleId: 'EX-017', vehicleType: 'excavator', lat: -3.110, lng: 115.479, unread: true },
  { id: 3, severity: 'info', title: 'Shift report tersedia', detail: 'Laporan shift malam telah disinkronkan', timestamp: Date.now() - 24 * 60 * 1000, time: '24 menit lalu', zone: 'System', unread: false },
  { id: 4, severity: 'success', title: 'Target hauling tercapai', detail: 'Pit Utara mencapai 100% target shift', timestamp: Date.now() - 41 * 60 * 1000, time: '41 menit lalu', zone: 'Pit Utara', unread: false }
];

const fallbackZones = [
  { id: 'pit-a', name: 'Pit Utara', type: 'active', lat: -3.112, lng: 115.482, production: 72, status: 'operational' },
  { id: 'pit-b', name: 'Pit Selatan', type: 'active', lat: -3.126, lng: 115.501, production: 55, status: 'operational' },
  { id: 'stockpile', name: 'Stockpile Utama', type: 'stockpile', lat: -3.101, lng: 115.512, production: 0, status: 'normal' },
  { id: 'workshop', name: 'Workshop Alat Berat', type: 'facility', lat: -3.092, lng: 115.496, production: 0, status: 'normal' }
];

const fallbackVehicles = [
  { id: 'EX-001', type: 'excavator', name: 'EX-001 Caterpillar 390F', lat: -3.113, lng: 115.483, heading: 45, speed: 0, status: 'hauling', zone: 'Pit Utara', operator: 'Budi Santoso', fuelLevel: 78, shift: '2', hours: 1420 },
  { id: 'EX-017', type: 'excavator', name: 'EX-017 Hitachi EX5500', lat: -3.110, lng: 115.479, heading: 200, speed: 0, status: 'idling', zone: 'Pit Utara', operator: 'Suharto', fuelLevel: 42, shift: '2', hours: 2100 },
  { id: 'DT-012', type: 'dump-truck', name: 'DT-012 Caterpillar 793F', lat: -3.107, lng: 115.488, heading: 90, speed: 28, status: 'hauling', zone: 'Haul Road', operator: 'Dedi Kurniawan', fuelLevel: 88, shift: '2', hours: 1850 },
  { id: 'DT-042', type: 'dump-truck', name: 'DT-042 Caterpillar 785C', lat: -3.119, lng: 115.489, heading: 60, speed: 0, status: 'idling', zone: 'Pit Utara', operator: 'Gunawan Wibowo', fuelLevel: 12, shift: '2', hours: 3100 },
  { id: 'BL-009', type: 'bulldozer', name: 'BL-009 Caterpillar D11', lat: -3.115, lng: 115.486, heading: 0, speed: 0, status: 'hauling', zone: 'Pit Utara', operator: 'Indra Lesmana', fuelLevel: 82, shift: '2', hours: 890 },
  { id: 'HA-023', type: 'hauler', name: 'HA-023 Caterpillar 777G', lat: -3.103, lng: 115.509, heading: 160, speed: 30, status: 'hauling', zone: 'Stockpile', operator: 'Kurniawan Adi', fuelLevel: 45, shift: '2', hours: 2800 }
];

const vehicleTypes = {
  excavator: { label: 'Excavator', icon: 'EX', color: '#2c9a84', colorLight: '#def7f3' },
  'dump-truck': { label: 'Dump Truck', icon: 'DT', color: '#e89a3c', colorLight: '#fff3df' },
  bulldozer: { label: 'Bulldozer', icon: 'BL', color: '#4b83dc', colorLight: '#e8f0ff' },
  hauler: { label: 'Hauler', icon: 'HA', color: '#9c6ade', colorLight: '#f3ecff' },
  grader: { label: 'Motor Grader', icon: 'GR', color: '#d95c57', colorLight: '#ffe8e6' },
  loader: { label: 'Wheel Loader', icon: 'WL', color: '#1a9f8d', colorLight: '#e6f7f4' }
};

const $ = (selector) => document.querySelector(selector);

function closeMobileSidebar() {
  const sidebar = document.querySelector('.sidebar');
  const hamburger = document.getElementById('hamburgerBtn');
  sidebar?.classList.remove('open');
  hamburger?.setAttribute('aria-expanded', 'false');
}

function toggleMobileSidebar() {
  const sidebar = document.querySelector('.sidebar');
  const hamburger = document.getElementById('hamburgerBtn');
  if (!sidebar || !hamburger) return;
  const open = sidebar.classList.toggle('open');
  hamburger.setAttribute('aria-expanded', String(open));
}

const formatNumber = (value) => new Intl.NumberFormat('en-US').format(Math.round(value));
let currentApiUrl = API_URL;
let map;
let expandedMap;
let mapTileLayers = new Map();
let mapLayers = { zones: [], vehicles: new Map(), alerts: new Map(), geofences: [], routes: null };
let currentVehicles = [];
let currentAlerts = [];
let currentZones = [];
let currentFilter = 'all';
let selectedVehicleId = null;
let selectedSite = window.MineSightSites?.getSelected?.() || null;
let siteDummyMode = Boolean(selectedSite && selectedSite.id !== 'kalsel');

function showToast(message) {
  const toast = $('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  window.setTimeout(() => toast.classList.remove('show'), 2800);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

function getVehicleType(type) {
  return vehicleTypes[type] || { label: type || 'Vehicle', icon: 'VH', color: '#78909c', colorLight: '#eef2f3' };
}

function getStatusLabel(status) {
  return ({ hauling: 'Hauling', idling: 'Idling', returning: 'Returning', parked: 'Parked', maintenance: 'Maintenance' }[status] || status || 'Unknown');
}

function fuelClass(level) {
  if (level <= 20) return 'crit';
  if (level <= 40) return 'warn';
  return 'good';
}

// ── Alert list and actions ─────────────────────────────
function formatAlertTime(timestamp) {
  const time = Number(timestamp);
  if (!Number.isFinite(time)) return 'Waktu tidak tersedia';
  const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (seconds < 10) return 'Baru saja';
  if (seconds < 60) return `${seconds} d lalu`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} mnt lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return new Date(time).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function getAlertTimestamp(alert) {
  if (alert.timestamp) return Number(alert.timestamp);
  const match = String(alert.time || '').match(/(\d+)\s*(detik|menit|jam)/i);
  if (match) {
    const units = { detik: 1000, menit: 60000, jam: 3600000 };
    return Date.now() - Number(match[1]) * (units[match[2].toLowerCase()] || 60000);
  }
  return Date.now();
}

function ensureAlertTimestamp(alert) {
  const timestamp = getAlertTimestamp(alert);
  // Persist the fallback once; otherwise every render resets "Baru saja" to now.
  if (!Number.isFinite(Number(alert.timestamp))) alert.timestamp = timestamp;
  return Number(alert.timestamp);
}

function renderAlerts(alerts) {
  currentAlerts = alerts || [];
  const icons = { warning: '!', critical: '!', info: 'i', success: '✓' };
  const list = $('#alertList');
  if (!list) return;
  list.innerHTML = currentAlerts.slice(0, 8).map((alert) => {
    const timestamp = ensureAlertTimestamp(alert);
    return `
    <div class="alert-item ${alert.unread ? 'unread' : ''} severity-${escapeHtml(alert.severity)}" data-alert-id="${alert.id}">
      <div class="alert-icon ${alert.severity}">${icons[alert.severity] || 'i'}</div>
      <div class="alert-content"><strong>${escapeHtml(alert.title)}${alert.unread ? '<i class="alert-unread-dot" aria-label="Belum dibaca"></i>' : ''}</strong><p>${escapeHtml(alert.detail)}</p><div class="alert-meta"><span class="alert-time" data-alert-timestamp="${timestamp}">${formatAlertTime(timestamp)}</span><span>${escapeHtml(alert.zone)}${alert.vehicleId ? ` · ${escapeHtml(alert.vehicleId)}` : ''}</span></div></div>
    </div>`;
  }).join('') || '<div class="empty-alert">No active alerts</div>';

  list.querySelectorAll('.alert-item').forEach((item) => item.addEventListener('click', () => {
    const alert = currentAlerts.find((entry) => String(entry.id) === item.dataset.alertId);
    if (alert) { markAlertRead(alert.id); if (alert.lat && alert.lng) focusAlert(alert); }
  }));
  updateAlertCount();
  renderNotifDropdown(currentAlerts);
}

function updateAlertTimestamps() {
  const now = Date.now();
  document.querySelectorAll('.alert-time[data-alert-timestamp]').forEach((element) => { element.textContent = formatAlertTime(element.dataset.alertTimestamp); });
  document.querySelectorAll('.notif-time[data-alert-timestamp]').forEach((element) => { element.textContent = formatAlertTime(element.dataset.alertTimestamp); });
  // Keep the server-facing alert objects in sync for the next render.
  currentAlerts.forEach((alert) => { if (!Number.isFinite(Number(alert.timestamp))) alert.timestamp = now; });
}

function updateAlertCount() {
  const unread = currentAlerts.filter((alert) => alert.unread).length;
  const badge = $('#alertBadge');
  const count = $('#openAlerts');
  const notif = $('#notifCount');
  if (badge) badge.textContent = unread;
  if (count) count.textContent = unread;
  if (notif) notif.textContent = unread > 99 ? '99+' : String(unread);
  const notifButton = $('#notifBtn');
  if (notifButton) { notifButton.classList.toggle('has-unread', unread > 0); notifButton.setAttribute('aria-label', unread > 0 ? `${unread} unread notifications` : 'Notifications'); }
}

async function markAlertRead(id) {
  const alert = currentAlerts.find((entry) => String(entry.id) === String(id));
  if (alert) alert.unread = false;
  try {
    await fetch(`${currentApiUrl}/api/alerts/${id}/read`, { method: 'PATCH' });
  } catch (_error) { /* UI remains usable in demo mode */ }
  renderAlerts(currentAlerts);
  const marker = mapLayers.alerts.get(Number(id));
  if (marker) marker.setOpacity(.45);
  showToast('Alert ditandai sudah dibaca');
}

function focusAlert(alert) {
  const target = [Number(alert.lat), Number(alert.lng)];
  if (map) {
    map.setView(target, Math.max(map.getZoom(), 16), { animate: true });
    const marker = mapLayers.alerts.get(Number(alert.id));
    if (marker) marker.openPopup();
  }
  document.querySelectorAll('.alert-item').forEach((item) => item.classList.remove('active-alert'));
  document.querySelector(`[data-alert-id="${alert.id}"]`)?.classList.add('active-alert');
}

function handleNewAlert(alert) {
  currentAlerts = [alert, ...currentAlerts.filter((item) => item.id !== alert.id)];
  renderAlerts(currentAlerts);
  addAlertMarker(alert);
  showToast(`Alert baru: ${alert.title} — ${alert.vehicleId || alert.zone}`);
}

// ── Metric updates ─────────────────────────────────────
function updateMetrics(metrics) {
  if (!metrics) return;
  // Keep the selected site's demo metrics stable. The live socket payload is global,
  // so it must not overwrite the site-specific values after a site switch.
  if (siteDummyMode && selectedSite) {
    applySelectedSiteMetrics(selectedSite);
    return;
  }
  const production = metrics.production || {};
  const equipment = metrics.equipment || {};
  const safety = metrics.safety || {};
  const environment = metrics.environment || {};
  const total = Number(equipment.total || 48);
  const active = Number(equipment.active || 0);
  const idle = Number(equipment.idle || 0);
  const maint = Number(equipment.maintenance || 0);
  const availability = Number(equipment.availability || 0);

  if ($('#productionValue')) $('#productionValue').textContent = formatNumber(production.today || 0);
  if ($('#productionTrend')) $('#productionTrend').textContent = `↗ ${Number(production.trend || 0).toFixed(1)}%`;
  if ($('#productionProgress')) $('#productionProgress').style.width = `${Math.min(100, (production.today / production.target) * 100)}%`;
  if ($('#productionTarget')) $('#productionTarget').textContent = `${Math.round((production.today / production.target) * 100)}% of daily target`;
  if ($('#availabilityValue')) $('#availabilityValue').textContent = availability.toFixed(1);
  if ($('#availabilityBar')) $('#availabilityBar').style.width = `${availability}%`;
  if ($('#activeUnits')) $('#activeUnits').textContent = active;
  if ($('#safetyValue')) $('#safetyValue').textContent = safety.daysWithoutIncident || 0;
  if ($('#environmentValue')) $('#environmentValue').textContent = environment.compliance || 0;
  if ($('#envProgress')) $('#envProgress').style.width = `${environment.compliance || 0}%`;
  if ($('#unitsTracked')) $('#unitsTracked').textContent = total;
  if ($('#mapUnits')) $('#mapUnits').textContent = active;
  if ($('#mapIdle')) $('#mapIdle').textContent = idle;
  if ($('#fleetTotal')) $('#fleetTotal').textContent = total;
  if ($('#fleetActive')) $('#fleetActive').innerHTML = `${active} <small>${total ? ((active / total) * 100).toFixed(1) : 0}%</small>`;
  if ($('#fleetIdle')) $('#fleetIdle').innerHTML = `${idle} <small>${total ? ((idle / total) * 100).toFixed(1) : 0}%</small>`;
  if ($('#fleetMaint')) $('#fleetMaint').innerHTML = `${maint} <small>${total ? ((maint / total) * 100).toFixed(1) : 0}%</small>`;
  const donut = document.querySelector('.fleet-donut');
  if (donut && total) donut.style.background = `conic-gradient(#22c55e 0 ${(active / total) * 100}%,#3b82f6 ${(active / total) * 100}% ${((active + idle) / total) * 100}%,#2a3d50 ${((active + idle) / total) * 100}%)`;
}

function applySelectedSiteMetrics(site) {
  selectedSite = site;
  // Add subtle jitter so KPI cards feel alive (±1-3% per tick)
  const jitter = (v, range) => Math.round(v + (Math.random() - 0.5) * 2 * range);
  const production = jitter(site.production || 8420, 80);
  const availability = Math.round((site.availability || 91.6) + (Math.random() - 0.5) * 0.6);
  const safety = site.safety || 127;
  const environment = jitter(site.environment || 96, 1);
  const totalUnits = site.units || 48;
  const activeUnits = jitter(site.active || Math.round(totalUnits * availability / 100), 1);
  const idleUnits = jitter(site.idle || 4, 1);
  const maintUnits = Math.max(0, totalUnits - activeUnits - idleUnits);
  if ($('#productionValue')) $('#productionValue').textContent = formatNumber(production);
  if ($('#availabilityValue')) $('#availabilityValue').textContent = availability.toFixed(1);
  if ($('#availabilityBar')) $('#availabilityBar').style.width = `${availability}%`;
  if ($('#activeUnits')) $('#activeUnits').textContent = activeUnits;
  if ($('#safetyValue')) $('#safetyValue').textContent = safety;
  if ($('#environmentValue')) $('#environmentValue').textContent = environment;
  if ($('#envProgress')) $('#envProgress').style.width = `${environment}%`;
  if ($('#unitsTracked')) $('#unitsTracked').textContent = totalUnits;
  if ($('#mapUnits')) $('#mapUnits').textContent = activeUnits;
  if ($('#mapIdle')) $('#mapIdle').textContent = idleUnits;
  if ($('#fleetTotal')) $('#fleetTotal').textContent = totalUnits;
  if ($('#fleetActive')) $('#fleetActive').innerHTML = `${activeUnits} <small>${((activeUnits / totalUnits) * 100).toFixed(1)}%</small>`;
  if ($('#fleetIdle')) $('#fleetIdle').innerHTML = `${idleUnits} <small>${((idleUnits / totalUnits) * 100).toFixed(1)}%</small>`;
  if ($('#fleetMaint')) $('#fleetMaint').innerHTML = `${maintUnits} <small>${((maintUnits / totalUnits) * 100).toFixed(1)}%</small>`;
  const donut = document.querySelector('.fleet-donut');
  if (donut) donut.style.background = `conic-gradient(var(--green) 0 ${(activeUnits / totalUnits) * 100}%,var(--blue) ${(activeUnits / totalUnits) * 100}% ${((activeUnits + idleUnits) / totalUnits) * 100}%,var(--surface-4) ${((activeUnits + idleUnits) / totalUnits) * 100}%)`;
}

function updateTelemetry(data) {
  if (!data) return;
  const time = new Date(data.timestamp || Date.now()).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if ($('#lastSyncTime')) $('#lastSyncTime').textContent = `Last sync ${time} WIB`;
  if ($('#mapTimestamp')) $('#mapTimestamp').textContent = `Updated ${time}`;
}

// ── Chart ──────────────────────────────────────────────
let selectedChartPeriod = 'week';
const chartPeriodData = {
  today: { label: 'Today', days: ['06:00', '09:00', '12:00', '15:00', '18:00', '21:00', 'Now'], values: [42, 58, 76, 68, 84, 72, 89] },
  week: { label: 'This week', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], values: [72, 79, 68, 83, 76, 88, 84] },
  month: { label: 'This month', days: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7'], values: [58, 67, 74, 69, 82, 78, 91] },
  quarter: { label: 'This quarter', days: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'], values: [48, 61, 55, 72, 68, 81, 76] }
};

function buildChart(period = selectedChartPeriod) {
  const chart = $('#productionChart');
  if (!chart) return;
  selectedChartPeriod = period;
  const data = chartPeriodData[period] || chartPeriodData.week;
  chart.querySelectorAll('.bar-group').forEach((bar) => bar.remove());
  chart.insertAdjacentHTML('beforeend', data.values.map((value) =>
    `<div class="bar-group" title="${value * 100} Ton"><div class="bar actual" style="height:${value}%"></div><div class="bar target"></div></div>`
  ).join(''));
  document.querySelectorAll('.chart-days > span').forEach((day, index) => {
    if (!data.days[index]) return;
    day.innerHTML = `${data.days[index]}<br><b>${data.label === 'This week' ? (19 + index) + ' Aug' : data.label}</b>`;
    day.classList.toggle('today', index === data.days.length - 1);
  });
}

function closeChartPeriod() {
  const dropdown = $('#chartPeriodDropdown');
  const button = $('#chartPeriodBtn');
  dropdown?.classList.remove('open');
  button?.setAttribute('aria-expanded', 'false');
}

$('#chartPeriodBtn')?.addEventListener('click', (event) => {
  event.stopPropagation();
  const dropdown = $('#chartPeriodDropdown');
  const button = $('#chartPeriodBtn');
  if (!dropdown || !button) return;
  const isOpen = dropdown.classList.toggle('open');
  button.setAttribute('aria-expanded', String(isOpen));
});

$('#chartPeriodDropdown')?.addEventListener('click', (event) => event.stopPropagation());
document.querySelectorAll('.chart-period-option').forEach((option) => option.addEventListener('click', () => {
  const period = option.dataset.period;
  if (!chartPeriodData[period]) return;
  selectedChartPeriod = period;
  document.querySelectorAll('.chart-period-option').forEach((item) => item.classList.toggle('active', item === option));
  $('#chartPeriodBtn').firstChild.textContent = `${chartPeriodData[period].label} `;
  buildChart(period);
  closeChartPeriod();
  showToast(`Chart: ${chartPeriodData[period].label}`);
}));

document.addEventListener('click', closeChartPeriod);
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeChartPeriod(); });

// ── Map icon / popup builders ──────────────────────────
function vehicleIcon(vehicle, selected = false) {
  const type = getVehicleType(vehicle.type);
  return L.divIcon({
    className: '',
    html: `<div class="vehicle-marker ${escapeHtml(vehicle.status)} ${selected ? 'selected' : ''}" style="background:${type.color};color:${type.color}"><span class="marker-pulse"></span>${type.icon}</div>`,
    iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -15]
  });
}

function alertIcon(alert) {
  const symbol = alert.severity === 'critical' ? '!' : alert.severity === 'warning' ? '⚠' : alert.severity === 'success' ? '✓' : 'i';
  return L.divIcon({ className: '', html: `<div class="alert-marker ${escapeHtml(alert.severity)}">${symbol}</div>`, iconSize: [22, 22], iconAnchor: [11, 11], popupAnchor: [0, -11] });
}

function vehiclePopup(vehicle) {
  const type = getVehicleType(vehicle.type);
  const fuel = Number(vehicle.fuelLevel || 0);
  return `<div class="vp-header"><span class="vp-badge" style="background:${type.color}">${escapeHtml(type.icon)}</span><div><span class="vp-name">${escapeHtml(vehicle.id)}</span><span class="vp-type">${escapeHtml(type.label)} · ${escapeHtml(vehicle.zone)}</span></div></div><div class="vp-grid"><div class="vp-item"><span class="vp-label">Status</span><span class="vp-val ${vehicle.status === 'maintenance' ? 'red' : vehicle.status === 'idling' ? 'amber' : 'green'}">● ${escapeHtml(getStatusLabel(vehicle.status))}</span></div><div class="vp-item"><span class="vp-label">Speed</span><span class="vp-val">${Number(vehicle.speed || 0)} km/h</span></div><div class="vp-item"><span class="vp-label">Operator</span><span class="vp-val">${escapeHtml(vehicle.operator || '-')}</span></div><div class="vp-item"><span class="vp-label">Fuel</span><span class="vp-val ${fuel <= 20 ? 'red' : fuel <= 40 ? 'amber' : 'green'}">${fuel.toFixed(0)}%</span></div></div><div class="vp-actions"><button class="vp-btn primary popup-detail-btn" data-vehicle-id="${escapeHtml(vehicle.id)}">View details</button><button class="vp-btn popup-center-btn" data-vehicle-id="${escapeHtml(vehicle.id)}">Center map</button></div>`;
}

function alertPopup(alert) {
  const type = alert.vehicleType ? getVehicleType(alert.vehicleType) : null;
  return `<div class="vp-header"><span class="alert-icon ${escapeHtml(alert.severity)}">${alert.severity === 'critical' || alert.severity === 'warning' ? '!' : alert.severity === 'success' ? '✓' : 'i'}</span><div><span class="vp-name">${escapeHtml(alert.title)}</span><span class="vp-type">${escapeHtml(alert.zone)} · ${escapeHtml(alert.time)}</span></div></div><p style="margin:0 0 8px;color:#71868d;font-size:10px">${escapeHtml(alert.detail)}</p>${alert.vehicleId ? `<div class="vp-item"><span class="vp-label">Vehicle</span><span class="vp-val" style="color:${type?.color || '#1c373f'}">${escapeHtml(alert.vehicleId)} · ${escapeHtml(type?.label || alert.vehicleType)}</span></div><div class="vp-actions"><button class="vp-btn primary popup-vehicle-btn" data-vehicle-id="${escapeHtml(alert.vehicleId)}">Track vehicle</button><button class="vp-btn popup-read-btn" data-alert-id="${alert.id}">Mark read</button></div>` : ''}`;
}

function bindPopupActions() {
  document.querySelectorAll('.popup-detail-btn').forEach((button) => button.addEventListener('click', () => openVehiclePanel(button.dataset.vehicleId)));
  document.querySelectorAll('.popup-center-btn').forEach((button) => button.addEventListener('click', () => centerVehicle(button.dataset.vehicleId)));
  document.querySelectorAll('.popup-vehicle-btn').forEach((button) => button.addEventListener('click', () => { centerVehicle(button.dataset.vehicleId); openVehiclePanel(button.dataset.vehicleId); }));
  document.querySelectorAll('.popup-read-btn').forEach((button) => button.addEventListener('click', () => markAlertRead(button.dataset.alertId)));
}

function centerVehicle(id) {
  const vehicle = currentVehicles.find((item) => item.id === id);
  const marker = mapLayers.vehicles.get(id);
  if (!vehicle || !map || !marker) return;
  map.setView([vehicle.lat, vehicle.lng], Math.max(map.getZoom(), 16), { animate: true });
  marker.openPopup();
  showToast(`Tracking ${vehicle.id} — ${getStatusLabel(vehicle.status)}`);
}

// ── Map construction ──────────────────────────────────
function isDarkMode() {
  return document.documentElement.dataset.theme === 'dark';
}

function getMapTileUrl() {
  return isDarkMode()
    ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
    : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
}

function getMapTileOptions() {
  return isDarkMode()
    ? { maxZoom: 19, maxNativeZoom: 19, detectRetina: true, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>', crossOrigin: true, subdomains: 'abcd' }
    : { maxZoom: 19, maxNativeZoom: 19, detectRetina: true, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', crossOrigin: true };
}

function updateMapTiles() {
  mapTileLayers.forEach((tileLayer, instance) => {
    instance.removeLayer(tileLayer);
    const nextLayer = L.tileLayer(getMapTileUrl(), getMapTileOptions()).addTo(instance);
    mapTileLayers.set(instance, nextLayer);
  });
}

function setTheme(theme, persist = true) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === 'dark';
  const toggle = $('#themeToggle');
  if (toggle) {
    toggle.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    toggle.querySelector('.theme-icon').textContent = dark ? '☾' : '☀';
  }
  if (persist) localStorage.setItem('minesight-theme', theme);
  updateMapTiles();
  showToast(dark ? 'Dark mode aktif' : 'Light mode aktif');
}

function initializeTheme() {
  const saved = localStorage.getItem('minesight-theme');
  setTheme(saved === 'dark' ? 'dark' : 'light', false);
}

function createBaseMap(containerId, isExpanded = false) {
  if (!window.L || !document.getElementById(containerId)) return null;
  const instance = L.map(containerId, { zoomControl: false, attributionControl: true, minZoom: 11, maxZoom: 19, preferCanvas: true }).setView([-3.111, 115.496], isExpanded ? 14 : 13);
  const tileLayer = L.tileLayer(getMapTileUrl(), getMapTileOptions()).addTo(instance);
  mapTileLayers.set(instance, tileLayer);
  L.control.zoom({ position: 'bottomright' }).addTo(instance);
  return instance;
}

function addZoneLayers(instance, zones) {
  if (!instance) return;
  const zoneLayer = L.layerGroup().addTo(instance);
  zones.forEach((zone) => {
    const color = zone.type === 'active' ? '#2c9a84' : zone.type === 'stockpile' ? '#e3a043' : '#4b83dc';
    const circle = L.circleMarker([zone.lat, zone.lng], { radius: zone.type === 'active' ? 10 : 8, color, fillColor: color, fillOpacity: .85, weight: 3 }).addTo(zoneLayer);
    circle.bindPopup(`<div class="vp-header"><span class="vp-badge" style="background:${color}">ZONE</span><div><span class="vp-name">${escapeHtml(zone.name)}</span><span class="vp-type">${escapeHtml(zone.type)} · ${escapeHtml(zone.status)}</span></div></div><div class="vp-grid"><div class="vp-item"><span class="vp-label">Production</span><span class="vp-val">${zone.production || 0}%</span></div><div class="vp-item"><span class="vp-label">Status</span><span class="vp-val green">● Operational</span></div></div>`);
  });
  mapLayers.zones.push(zoneLayer);
}

function addRouteLayer(instance) {
  if (!instance) return;
  const route = L.polyline([[-3.112, 115.482], [-3.106, 115.493], [-3.101, 115.512], [-3.126, 115.501]], { color: '#e7a343', weight: 3, dashArray: '7 8', opacity: .85 }).addTo(instance);
  mapLayers.routes = route;
}

function addGeofenceLayers(instance, geofences = []) {
  if (!instance) return;
  const layer = L.layerGroup().addTo(instance);
  geofences.forEach((fence) => {
    const circle = L.circle([fence.lat, fence.lng], { radius: fence.radius, color: '#ed6b67', weight: 2, dashArray: '6 6', fillColor: '#ed6b67', fillOpacity: .06 });
    circle.bindTooltip(`${escapeHtml(fence.name)} · ${escapeHtml(fence.type)}`);
    circle.addTo(layer);
  });
  mapLayers.geofences.push(layer);
}

function addVehicleMarker(vehicle, instance = map) {
  if (!instance || !vehicle.lat || !vehicle.lng) return;
  const marker = L.marker([vehicle.lat, vehicle.lng], { icon: vehicleIcon(vehicle), zIndexOffset: 1000, riseOnHover: true }).addTo(instance);
  marker.bindPopup(vehiclePopup(vehicle), { closeButton: true, autoPan: true });
  marker.on('click', () => { selectedVehicleId = vehicle.id; openVehiclePanel(vehicle.id); });
  marker.on('popupopen', bindPopupActions);
  mapLayers.vehicles.set(vehicle.id, marker);
}

function addAlertMarker(alert, instance = map) {
  if (!instance || !alert.lat || !alert.lng) return;
  const marker = L.marker([alert.lat, alert.lng], { icon: alertIcon(alert), zIndexOffset: 1500, riseOnHover: true }).addTo(instance);
  marker.bindPopup(alertPopup(alert), { closeButton: true, autoPan: true });
  marker.on('popupopen', bindPopupActions);
  mapLayers.alerts.set(Number(alert.id), marker);
}

function buildMap(zones = [], vehicles = [], alerts = [], geofences = []) {
  if (!window.L || !$('#mineMap')) return;
  map = createBaseMap('mineMap');
  currentZones = zones; currentVehicles = vehicles; currentAlerts = alerts;
  addZoneLayers(map, zones); addRouteLayer(map); addGeofenceLayers(map, geofences);
  vehicles.forEach((vehicle) => addVehicleMarker(vehicle));
  alerts.filter((alert) => alert.lat && alert.lng).forEach((alert) => addAlertMarker(alert));
  applyMapFilter(currentFilter);
}

function applyMapFilter(filter) {
  currentFilter = filter;
  const showVehicles = filter === 'all' || filter === 'equipment';
  const showAlerts = filter === 'all' || filter === 'alerts';
  const showZones = filter !== 'equipment' && filter !== 'alerts';
  const showGeofences = filter === 'geofence';
  mapLayers.vehicles.forEach((marker) => showVehicles ? marker.addTo(map) : marker.remove());
  mapLayers.alerts.forEach((marker) => showAlerts ? marker.addTo(map) : marker.remove());
  mapLayers.zones.forEach((layer) => showZones ? layer.addTo(map) : layer.remove());
  if (mapLayers.routes) (filter === 'all' || filter === 'equipment' ? mapLayers.routes.addTo(map) : mapLayers.routes.remove());
  mapLayers.geofences.forEach((layer) => showGeofences ? layer.addTo(map) : layer.remove());
}

function updateVehicleMarkers(updates) {
  if (!map || !Array.isArray(updates)) return;
  updates.forEach((update) => {
    const vehicle = currentVehicles.find((item) => item.id === update.id);
    if (vehicle) Object.assign(vehicle, update);
    const marker = mapLayers.vehicles.get(update.id);
    if (marker && update.lat && update.lng) {
      marker.setLatLng([update.lat, update.lng]);
      marker.setIcon(vehicleIcon(vehicle || update, selectedVehicleId === update.id));
      if (marker.isPopupOpen()) marker.setPopupContent(vehiclePopup(vehicle || update));
    }
  });
}

// ── Vehicle detail panel ───────────────────────────────
function openVehiclePanel(id) {
  const vehicle = currentVehicles.find((item) => item.id === id);
  if (!vehicle || !$('#vehiclePanel')) return;
  selectedVehicleId = id;
  const type = getVehicleType(vehicle.type);
  const fuel = Number(vehicle.fuelLevel || 0);
  $('#vehiclePanelTitle').textContent = `${vehicle.id} — ${type.label}`;
  $('#vehiclePanelBody').innerHTML = `<div class="vp-detail-card" style="border-left:4px solid ${type.color}"><h4>VEHICLE IDENTIFICATION</h4><div class="vp-detail-row"><span class="label">Unit name</span><span class="value">${escapeHtml(vehicle.name)}</span></div><div class="vp-detail-row"><span class="label">Type</span><span class="value" style="color:${type.color}">${escapeHtml(type.label)}</span></div><div class="vp-detail-row"><span class="label">Zone</span><span class="value">${escapeHtml(vehicle.zone)}</span></div></div><div class="vp-detail-card"><h4>LIVE TELEMETRY</h4><div class="vp-detail-row"><span class="label">Status</span><span class="value ${vehicle.status === 'maintenance' ? 'red' : vehicle.status === 'idling' ? 'amber' : 'green'}">● ${escapeHtml(getStatusLabel(vehicle.status))}</span></div><div class="vp-detail-row"><span class="label">Speed</span><span class="value">${Number(vehicle.speed || 0)} km/h</span></div><div class="vp-detail-row"><span class="label">Heading</span><span class="value">${Math.round(vehicle.heading || 0)}°</span></div><div class="vp-detail-row"><span class="label">GPS</span><span class="value">${Number(vehicle.lat).toFixed(5)}, ${Number(vehicle.lng).toFixed(5)}</span></div></div><div class="vp-detail-card"><h4>FUEL & UTILIZATION</h4><div class="vp-detail-row"><span class="label">Fuel level</span><span class="value ${fuel <= 20 ? 'red' : fuel <= 40 ? 'amber' : 'green'}">${fuel.toFixed(0)}%</span></div><div class="fuel-bar"><div class="fuel-bar-fill ${fuelClass(fuel)}" style="width:${fuel}%"></div></div><div class="vp-detail-row"><span class="label">Operator</span><span class="value">${escapeHtml(vehicle.operator || '-')}</span></div><div class="vp-detail-row"><span class="label">Engine hours</span><span class="value">${formatNumber(vehicle.hours || 0)} h</span></div><div class="vp-detail-row"><span class="label">Current shift</span><span class="value">${escapeHtml(vehicle.shift || '-')}</span></div></div><div class="vp-detail-grid"><button class="vp-btn primary" id="panelCenterVehicle">Center on map</button><button class="vp-btn" id="panelCloseVehicle">Close detail</button></div>`;
  $('#vehiclePanel').classList.add('open');
  $('#panelCenterVehicle').addEventListener('click', () => centerVehicle(vehicle.id));
  $('#panelCloseVehicle').addEventListener('click', closeVehiclePanel);
}

function closeVehiclePanel() { $('#vehiclePanel')?.classList.remove('open'); selectedVehicleId = null; }

// ── Expand map ─────────────────────────────────────────
function openExpandedMap() {
  const overlay = $('#mapExpanded');
  if (!overlay || !window.L) return;
  overlay.classList.add('open');
  if (!expandedMap) {
    expandedMap = createBaseMap('mineMapExpanded', true);
    addZoneLayers(expandedMap, currentZones); addRouteLayer(expandedMap);
    currentVehicles.forEach((vehicle) => addVehicleMarker(vehicle, expandedMap));
    currentAlerts.filter((alert) => alert.lat && alert.lng).forEach((alert) => addAlertMarker(alert, expandedMap));
  }
  setTimeout(() => expandedMap.invalidateSize(), 100);
}

// ── Data loading / Socket.IO ───────────────────────────
async function fetchJson(path) {
  const response = await fetch(`${currentApiUrl}${path}`, { credentials: 'include' });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

function getTimeGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return { text: 'Good morning', icon: '☀', color: '#f5a623' };
  if (hour >= 12 && hour < 18) return { text: 'Good afternoon', icon: '☁', color: '#3b82f6' };
  return { text: 'Good night', icon: '🌙', color: '#c4b5fd' };
}

function updateGreeting(name = 'Julian') {
  const greet = document.querySelector('.topbar h1');
  if (!greet) return;
  const g = getTimeGreeting();
  greet.innerHTML = `${escapeHtml(g.text)}, ${escapeHtml(name)} <span class="wave" style="color:${g.color}">${g.icon}</span>`;
}

async function loadInitialData() {
  try {
    const authRes = await fetch('/api/auth/me', { credentials: 'include' });
    if (authRes.status === 401 || authRes.status === 403) { window.location.href = 'login.html'; return; }
    const { user } = await authRes.json();
    if (user) {
      const initials = user.display_name.split(' ').map(w => w[0]).join('').slice(0, 2);
      const avatar = document.getElementById('userAvatar');
      const nameEl = document.getElementById('userName');
      const roleEl = document.getElementById('userRole');
      if (avatar) avatar.textContent = initials;
      if (nameEl) nameEl.textContent = user.display_name;
      if (roleEl) roleEl.textContent = user.role.charAt(0).toUpperCase() + user.role.slice(1);
      const greeting = getTimeGreeting();
      if (greet) greet.innerHTML = `${escapeHtml(greeting.text)}, ${escapeHtml(user.display_name.split(' ')[0])} <span class="wave" style="color:${greeting.color}">${greeting.icon}</span>`;
      const profileInitials = document.getElementById('profileInitials');
      const profileAvatar = document.getElementById('profileAvatar');
      const profileName = document.getElementById('profileName');
      const profileRole = document.getElementById('profileRole');
      if (profileInitials) profileInitials.textContent = initials;
      if (profileAvatar) profileAvatar.textContent = initials;
      if (profileName) profileName.textContent = user.display_name;
      if (profileRole) profileRole.textContent = user.role.charAt(0).toUpperCase() + user.role.slice(1);
    }
    updateNotifCount();
    const [metrics, alerts, zones, vehicles, geofences] = await Promise.all([
      fetchJson('/api/metrics'), fetchJson('/api/alerts'), fetchJson('/api/zones'), fetchJson('/api/vehicles'), fetchJson('/api/geofences')
    ]);
    updateMetrics(metrics); renderAlerts(alerts); currentVehicles = vehicles; currentAlerts = alerts; currentZones = zones; buildMap(zones, vehicles, alerts, geofences);
  } catch (_error) {
    currentApiUrl = FALLBACK_API_URL;
    renderAlerts(fallbackAlerts); currentAlerts = fallbackAlerts; currentVehicles = fallbackVehicles; currentZones = fallbackZones; buildMap(fallbackZones, fallbackVehicles, fallbackAlerts, []);
    showToast('Demo mode aktif — data live sedang disiapkan');
  }
}

function connectRealtime() {
  if (!window.io) return;
  const socket = io(currentApiUrl, { transports: ['websocket', 'polling'], reconnection: true, reconnectionAttempts: 10 });
  socket.on('metrics:update', (metrics) => {
    if (selectedDateRange !== 'today' || siteDummyMode) {
      applyDateRangeMetrics(selectedDateRange);
      if (siteDummyMode && selectedSite) applySelectedSiteMetrics(selectedSite);
      return;
    }
    updateMetrics(metrics);
  });
  socket.on('telemetry:update', updateTelemetry);
  socket.on('alerts:init', renderAlerts);
  socket.on('vehicles:init', (vehicles) => { currentVehicles = vehicles; });
  socket.on('vehicles:update', updateVehicleMarkers);
  socket.on('alert:update', (alert) => {
    const existing = currentAlerts.find((item) => item.id === alert.id);
    if (existing) Object.assign(existing, alert);
    renderAlerts(currentAlerts);
  });
  socket.on('alert:new', handleNewAlert);
  socket.on('connect', () => { document.body.classList.add('realtime-connected'); showToast('Live data connected'); });
  socket.on('disconnect', () => { document.body.classList.remove('realtime-connected'); showToast('Live data disconnected — reconnecting...'); });
}

// ── UI event handlers ──────────────────────────────────
document.getElementById('hamburgerBtn')?.addEventListener('click', toggleMobileSidebar);
document.querySelectorAll('.nav-item').forEach((item) => item.addEventListener('click', closeMobileSidebar));
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMobileSidebar(); });

document.querySelectorAll('.nav-item[data-section]').forEach((item) => item.addEventListener('click', (event) => {
  event.preventDefault();
  document.querySelectorAll('.nav-item').forEach((nav) => nav.classList.remove('active'));
  item.classList.add('active');
  document.getElementById(item.dataset.section)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}));

document.querySelectorAll('.map-filter').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('.map-filter').forEach((filter) => filter.classList.remove('active'));
  button.classList.add('active'); currentFilter = button.dataset.filter; applyMapFilter(currentFilter);
  showToast(`Filter peta: ${button.textContent}`);
}));

$('#vehiclePanelClose')?.addEventListener('click', closeVehiclePanel);
$('#expandMapBtn')?.addEventListener('click', openExpandedMap);
$('#mapExpandedClose')?.addEventListener('click', () => $('#mapExpanded')?.classList.remove('open'));
$('#resetMapBtn')?.addEventListener('click', () => { if (map) map.setView([-3.111, 115.496], 13, { animate: true }); showToast('Map view direset'); });
$('#viewAllAlerts')?.addEventListener('click', () => { document.querySelector('.alerts-panel')?.scrollIntoView({ behavior: 'smooth' }); document.querySelector('.alert-list')?.classList.toggle('expanded'); });
$('#notifBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const dd = $('#notifDropdown');
  dd.classList.toggle('open');
  $('#profileDropdown')?.classList.remove('open');
  renderNotifDropdown(currentAlerts);
});

$('#clearAllNotifs')?.addEventListener('click', () => {
  currentAlerts.forEach(a => a.unread = false);
  renderNotifDropdown(currentAlerts);
  updateNotifCount();
  showToast('Semua notifikasi dibersihkan');
});

function renderNotifDropdown(alerts) {
  const list = $('#notifList');
  if (!list) return;
  const recent = alerts.slice(0, 10);
  if (!recent.length) { list.innerHTML = '<div class="notif-empty">Tidak ada notifikasi baru</div>'; return; }
  list.innerHTML = recent.map(a => {
    const icon = a.severity === 'critical' ? '🔴' : a.severity === 'warning' ? '⚠️' : a.severity === 'success' ? '✅' : 'ℹ️';
    const timestamp = ensureAlertTimestamp(a);
    return `<div class="notif-item ${a.unread ? 'unread' : ''}"><div class="notif-dot ${a.severity}"></div><div class="notif-body"><strong>${icon} ${a.title}</strong><small>${a.detail}</small><br><small class="notif-time" data-alert-timestamp="${timestamp}">${formatAlertTime(timestamp)} · ${a.zone}</small></div></div>`;
  }).join('');
}

function updateNotifCount() {
  const count = currentAlerts.filter(a => a.unread).length;
  const badge = $('#notifCount');
  const button = $('#notifBtn');
  if (badge) { badge.textContent = count > 99 ? '99+' : String(count); badge.style.display = count > 0 ? 'block' : 'none'; }
  if (button) { button.classList.toggle('has-unread', count > 0); button.setAttribute('aria-label', count > 0 ? `${count} unread notifications` : 'Notifications'); }
}

$('#profileBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const dd = $('#profileDropdown');
  dd.classList.toggle('open');
  $('#profileBtn')?.closest('.profile-wrapper')?.classList.toggle('open', dd.classList.contains('open'));
  $('#notifDropdown')?.classList.remove('open');
});

document.addEventListener('click', () => {
  $('#notifDropdown')?.classList.remove('open');
  $('#profileDropdown')?.classList.remove('open');
});

// ── Date Range Picker ────────────────────────────────
let selectedDateRange = 'today';
const rangeMultipliers = { today: 1, yesterday: 0.96, week: 6.7, month: 26 };

function formatDateLabel(range, customDate) {
  const now = new Date();
  const months = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const fmt = (d) => `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  if (range === 'today') return `Today, ${fmt(now)}`;
  if (range === 'yesterday') { const d = new Date(now); d.setDate(d.getDate() - 1); return `Yesterday, ${fmt(d)}`; }
  if (range === 'week') { const d = new Date(now); d.setDate(d.getDate() - 6); return `${fmt(d)} — ${fmt(now)}`; }
  if (range === 'month') return `${months[now.getMonth()]} ${now.getFullYear()}`;
  if (range === 'custom' && customDate) { const d = new Date(customDate); return fmt(d); }
  return `Today, ${fmt(now)}`;
}

function applyDateRangeMetrics(range) {
  const site = selectedSite || window.MineSightSites?.getSelected?.();
  if (!site) return;
  const mult = rangeMultipliers[range] || 1;
  const base = site.production || 8420;
  const availability = site.availability || 91.6;
  const totalUnits = site.units || 48;
  const production = Math.round(base * mult + (Math.random() - 0.5) * 80);
  const activeUnits = Math.round(totalUnits * availability / 100 + (Math.random() - 0.5) * 2);
  if ($('#productionValue')) $('#productionValue').textContent = formatNumber(production);
  if ($('#productionTrend')) $('#productionTrend').textContent = `↗ ${(((availability - 88) / 2) + 3).toFixed(1)}%`;
  const pct = Math.min(100, Math.round(production / (base * 1.2) * 100));
  if ($('#productionProgress')) $('#productionProgress').style.width = `${pct}%`;
  if ($('#productionTarget')) $('#productionTarget').textContent = `${pct}% of daily target`;
}

function openDatePicker() {
  const popover = $('#datePickerPopover');
  const btn = $('#dateFilterBtn');
  if (!popover || !btn) return;
  popover.classList.toggle('open');
  btn.setAttribute('aria-expanded', popover.classList.contains('open'));
}
function closeDatePicker() {
  const popover = $('#datePickerPopover');
  const btn = $('#dateFilterBtn');
  if (popover) popover.classList.remove('open');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

$('#dateFilterBtn')?.addEventListener('click', (e) => { e.stopPropagation(); openDatePicker(); });
$('#datePickerPopover')?.addEventListener('click', (e) => e.stopPropagation());

document.querySelectorAll('.date-option[data-range]').forEach(opt => {
  opt.addEventListener('click', () => {
    const range = opt.dataset.range;
    selectedDateRange = range;
    document.querySelectorAll('.date-option[data-range]').forEach(o => o.classList.remove('active'));
    opt.classList.add('active');
    $('#dateFilterLabel').textContent = formatDateLabel(range);
    applyDateRangeMetrics(range);
    closeDatePicker();
    showToast(`Rentang waktu: ${opt.textContent.trim().split('\n')[0]}`);
  });
});

$('#customDate')?.addEventListener('change', (e) => {
  if (!e.target.value) return;
  selectedDateRange = 'custom';
  document.querySelectorAll('.date-option[data-range]').forEach(o => o.classList.remove('active'));
  $('#dateFilterLabel').textContent = formatDateLabel('custom', e.target.value);
  applyDateRangeMetrics('custom');
  closeDatePicker();
  showToast('Rentang waktu: tanggal custom');
});

document.addEventListener('click', closeDatePicker);

$('#profileViewBtn')?.addEventListener('click', () => { showToast('Profile panel coming soon'); $('#profileDropdown')?.classList.remove('open'); });
$('#profileSettingsBtn')?.addEventListener('click', () => { showToast('Pengaturan akun coming soon'); $('#profileDropdown')?.classList.remove('open'); });
$('#profileLogoutBtn')?.addEventListener('click', async () => {
  try { await fetch(API_URL + '/api/auth/logout', { method: 'POST', credentials: 'include' }); } catch (_) {}
  window.location.href = 'login.html';
});
$('#themeToggle')?.addEventListener('click', () => {
  const next = isDarkMode() ? 'light' : 'dark';
  setTheme(next);
});

document.addEventListener('keydown', (event) => { if (event.key === 'Escape') { closeVehiclePanel(); $('#mapExpanded')?.classList.remove('open'); } });

document.getElementById('logoutBtn')?.addEventListener('click', async () => {
  try { await fetch(API_URL + '/api/auth/logout', { method: 'POST', credentials: 'include' }); } catch (_) {}
  window.location.href = 'login.html';
});

initializeTheme();
updateGreeting();
buildChart();
loadInitialData().then(connectRealtime);
setInterval(updateAlertTimestamps, 10000);

// ── Site Selector Integration ──────────────────────────
document.addEventListener('minesight:sitechange', (e) => {
  const site = e.detail.site;
  if (!site) return;
  selectedSite = site;
  siteDummyMode = site.id !== 'kalsel';

  // Update map center to new site
  if (map) map.setView(site.center, 13, { animate: true });

  // Apply all site-specific dummy metrics in one go
  applySelectedSiteMetrics(site);

  // Also update trend chart
  if ($('#productionTrend')) $('#productionTrend').textContent = `↗ ${(((site.availability - 88) / 2) + 3).toFixed(1)}%`;
  if ($('#productionProgress')) $('#productionProgress').style.width = `${Math.min(100, Math.round((site.production / (site.production * 1.2)) * 100))}%`;
  if ($('#productionTarget')) $('#productionTarget').textContent = `${Math.round((site.production / (site.production * 1.2)) * 100)}% of daily target`;

  showToast(`Site berpindah ke ${site.name}`);
});
