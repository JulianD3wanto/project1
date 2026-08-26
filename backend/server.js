require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

// ── CORS ──────────────────────────────────────────────
const ORIGIN = process.env.CORS_ORIGIN || 'https://minesight.my.id';
app.use(cors({ origin: ORIGIN, credentials: true }));
app.use(express.json());

// ── Socket.IO (no auth required) ──────────────────────
const io = new Server(server, {
  cors: { origin: ORIGIN, credentials: true },
  transports: ['websocket', 'polling']
});

// ── Static files ──────────────────────────────────────
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ── Auth endpoints (dummy, no database) ───────────────
app.get('/api/auth/me', (req, res) => {
  return res.json({ user: { id: 1, username: 'admin', display_name: 'Julian Dewanto', role: 'admin' } });
});
app.post('/api/auth/login', (req, res) => {
  return res.json({ user: { id: 1, username: 'admin', display_name: 'Julian Dewanto', role: 'admin' } });
});
app.post('/api/auth/logout', (_req, res) => res.json({ ok: true }));

// ── Health ────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'smart-mining-command-center' }));

// ── Data ──────────────────────────────────────────────
const zones = [
  { id: 'pit-a', name: 'Pit Utara', type: 'active', lat: -3.112, lng: 115.482, production: 72, status: 'operational' },
  { id: 'pit-b', name: 'Pit Selatan', type: 'active', lat: -3.126, lng: 115.501, production: 55, status: 'operational' },
  { id: 'stockpile', name: 'Stockpile Utama', type: 'stockpile', lat: -3.101, lng: 115.512, production: 0, status: 'normal' },
  { id: 'workshop', name: 'Workshop Alat Berat', type: 'facility', lat: -3.092, lng: 115.496, production: 0, status: 'normal' }
];
const geofences = [
  { id: 'gf-pit-a', name: 'Geofence Pit Utara', lat: -3.112, lng: 115.482, radius: 400, status: 'active', type: 'restricted' },
  { id: 'gf-pit-b', name: 'Geofence Pit Selatan', lat: -3.126, lng: 115.501, radius: 350, status: 'active', type: 'restricted' },
  { id: 'gf-haul', name: 'Haul Road Zone', lat: -3.106, lng: 115.493, radius: 200, status: 'active', type: 'haul-road' }
];

let vehicles = [
  { id: 'EX-001', type: 'excavator', name: 'EX-001 Caterpillar 390F', lat: -3.113, lng: 115.483, heading: 45, speed: 0, status: 'hauling', zone: 'Pit Utara', operator: 'Budi Santoso', fuelLevel: 78, shift: '2', hours: 1420 },
  { id: 'EX-005', type: 'excavator', name: 'EX-005 Komatsu PC5500', lat: -3.127, lng: 115.499, heading: 120, speed: 0, status: 'hauling', zone: 'Pit Selatan', operator: 'Ahmad Rizki', fuelLevel: 65, shift: '2', hours: 980 },
  { id: 'EX-017', type: 'excavator', name: 'EX-017 Hitachi EX5500', lat: -3.110, lng: 115.479, heading: 200, speed: 0, status: 'idling', zone: 'Pit Utara', operator: 'Suharto', fuelLevel: 42, shift: '2', hours: 2100 },
  { id: 'DT-012', type: 'dump-truck', name: 'DT-012 Caterpillar 793F', lat: -3.107, lng: 115.488, heading: 90, speed: 28, status: 'hauling', zone: 'Haul Road', operator: 'Dedi Kurniawan', fuelLevel: 88, shift: '2', hours: 1850 },
  { id: 'DT-023', type: 'dump-truck', name: 'DT-023 Komatsu HD785', lat: -3.102, lng: 115.494, heading: 135, speed: 22, status: 'hauling', zone: 'Haul Road', operator: 'Eko Prasetyo', fuelLevel: 72, shift: '2', hours: 1320 },
  { id: 'DT-031', type: 'dump-truck', name: 'DT-031 Hitachi EH4000', lat: -3.109, lng: 115.503, heading: 270, speed: 18, status: 'returning', zone: 'Haul Road', operator: 'Fajar Nugroho', fuelLevel: 55, shift: '2', hours: 2400 },
  { id: 'DT-042', type: 'dump-truck', name: 'DT-042 Caterpillar 785C', lat: -3.119, lng: 115.489, heading: 60, speed: 0, status: 'idling', zone: 'Pit Utara', operator: 'Gunawan Wibowo', fuelLevel: 12, shift: '2', hours: 3100 },
  { id: 'DT-055', type: 'dump-truck', name: 'DT-055 Komatsu HD785', lat: -3.124, lng: 115.506, heading: 180, speed: 25, status: 'hauling', zone: 'Pit Selatan', operator: 'Hendra Susanto', fuelLevel: 68, shift: '2', hours: 1650 },
  { id: 'BL-009', type: 'bulldozer', name: 'BL-009 Caterpillar D11', lat: -3.115, lng: 115.486, heading: 0, speed: 0, status: 'hauling', zone: 'Pit Utara', operator: 'Indra Lesmana', fuelLevel: 82, shift: '2', hours: 890 },
  { id: 'BL-014', type: 'bulldozer', name: 'BL-014 Komatsu D65', lat: -3.128, lng: 115.502, heading: 315, speed: 5, status: 'hauling', zone: 'Pit Selatan', operator: 'Joko Triyono', fuelLevel: 90, shift: '2', hours: 1200 },
  { id: 'HA-023', type: 'hauler', name: 'HA-023 Caterpillar 777G', lat: -3.103, lng: 115.509, heading: 160, speed: 30, status: 'hauling', zone: 'Stockpile', operator: 'Kurniawan Adi', fuelLevel: 45, shift: '2', hours: 2800 },
  { id: 'HA-028', type: 'hauler', name: 'HA-028 Komatsu HM400', lat: -3.096, lng: 115.500, heading: 220, speed: 20, status: 'returning', zone: 'Haul Road', operator: 'Lukman Hakim', fuelLevel: 60, shift: '2', hours: 1750 },
  { id: 'GR-003', type: 'grader', name: 'GR-003 Caterpillar 24M', lat: -3.105, lng: 115.491, heading: 90, speed: 12, status: 'hauling', zone: 'Haul Road', operator: 'Made Sudana', fuelLevel: 74, shift: '2', hours: 1100 },
  { id: 'WL-007', type: 'loader', name: 'WL-007 Komatsu WA600', lat: -3.099, lng: 115.510, heading: 270, speed: 0, status: 'idling', zone: 'Stockpile', operator: 'Nugroho Budi', fuelLevel: 85, shift: '2', hours: 950 },
  { id: 'EX-022', type: 'excavator', name: 'EX-022 Liebherr R9800', lat: -3.120, lng: 115.496, heading: 45, speed: 0, status: 'hauling', zone: 'Pit Utara', operator: 'Omar Dani', fuelLevel: 58, shift: '2', hours: 1560 },
  { id: 'DT-061', type: 'dump-truck', name: 'DT-061 Hitachi EH5000', lat: -3.116, lng: 115.497, heading: 100, speed: 26, status: 'hauling', zone: 'Haul Road', operator: 'Prasetyo Utomo', fuelLevel: 40, shift: '2', hours: 2200 },
  { id: 'DT-068', type: 'dump-truck', name: 'DT-068 CAT 789C', lat: -3.130, lng: 115.508, heading: 340, speed: 0, status: 'parked', zone: 'Workshop', operator: '-', fuelLevel: 30, shift: '2', hours: 3500 },
  { id: 'WL-011', type: 'loader', name: 'WL-011 CAT 992K', lat: -3.093, lng: 115.498, heading: 180, speed: 8, status: 'hauling', zone: 'Workshop', operator: 'Qori Handoko', fuelLevel: 92, shift: '2', hours: 720 },
  { id: 'HA-035', type: 'hauler', name: 'HA-035 Volvo A60H', lat: -3.108, lng: 115.478, heading: 15, speed: 32, status: 'hauling', zone: 'Pit Utara', operator: 'Rudi Hartono', fuelLevel: 53, shift: '2', hours: 1400 },
  { id: 'BL-018', type: 'bulldozer', name: 'BL-018 Cat D8T', lat: -3.122, lng: 115.510, heading: 200, speed: 0, status: 'maintenance', zone: 'Workshop', operator: '-', fuelLevel: 0, shift: '-', hours: 4200 }
];

let alerts = [
  { id: 1, severity: 'warning', title: 'Fuel level rendah', detail: 'DT-042 membutuhkan pengisian bahan bakar — 12% tersisa', timestamp: Date.now() - 2 * 60 * 1000, time: '2 menit lalu', zone: 'Pit Utara', vehicleId: 'DT-042', vehicleType: 'dump-truck', lat: -3.119, lng: 115.489, unread: true },
  { id: 2, severity: 'critical', title: 'Zona restricted terdeteksi', detail: 'Unit EX-017 memasuki area terbatas tanpa izin', timestamp: Date.now() - 8 * 60 * 1000, time: '8 menit lalu', zone: 'Pit Utara', vehicleId: 'EX-017', vehicleType: 'excavator', lat: -3.110, lng: 115.479, unread: true },
  { id: 3, severity: 'info', title: 'Shift report tersedia', detail: 'Laporan shift malam telah disinkronkan', timestamp: Date.now() - 24 * 60 * 1000, time: '24 menit lalu', zone: 'System', vehicleId: null, vehicleType: null, lat: null, lng: null, unread: false },
  { id: 4, severity: 'success', title: 'Target hauling tercapai', detail: 'Pit Utara mencapai 100% target shift', timestamp: Date.now() - 41 * 60 * 1000, time: '41 menit lalu', zone: 'Pit Utara', vehicleId: null, vehicleType: null, lat: null, lng: null, unread: false }
];
let alertIdCounter = 5;

let metrics = {
  production: { today: 8420, target: 10000, yesterday: 7980, unit: 'Ton', trend: 5.5 },
  equipment: { total: vehicles.length, active: 0, idle: 0, maintenance: 0, availability: 0 },
  safety: { daysWithoutIncident: 127, incidents: 0, nearMiss: 3, score: 98 },
  environment: { dust: 32, water: 86, carbon: 68, compliance: 96 }
};

// ── Helpers ───────────────────────────────────────────
function jitter(value, range, decimals = 0) {
  return Number((value + (Math.random() * range * 2 - range)).toFixed(decimals));
}
function moveVehicle(v) {
  if (v.status === 'parked' || v.status === 'maintenance' || v.speed === 0) return;
  const dist = (v.speed / 3600) * 4 * 0.00001;
  v.lat += dist * Math.cos(v.heading * Math.PI / 180) * (Math.random() * 0.4 + 0.8);
  v.lng += dist * Math.sin(v.heading * Math.PI / 180) * (Math.random() * 0.4 + 0.8);
  v.heading = (v.heading + jitter(0, 8)) % 360;
  v.fuelLevel = Math.max(0, Number((v.fuelLevel - 0.05).toFixed(1)));
}
function recalcEquipment() {
  metrics.equipment.active = vehicles.filter((v) => v.status === 'hauling' || v.status === 'returning').length;
  metrics.equipment.idle = vehicles.filter((v) => v.status === 'idling' || v.status === 'parked').length;
  metrics.equipment.maintenance = vehicles.filter((v) => v.status === 'maintenance').length;
  metrics.equipment.availability = Number(((metrics.equipment.active / vehicles.length) * 100).toFixed(1));
}
function generateAlert() {
  const pool = [
    { severity: 'warning', title: 'Vibration tinggi terdeteksi', detail: 'Unit {vid} menunjukkan vibration abnormal pada engine', zone: 'Pit Utara' },
    { severity: 'critical', title: 'Geofence breach terdeteksi', detail: 'Unit {vid} melanggar batas geofence haul road', zone: 'Haul Road' },
    { severity: 'info', title: 'Maintenance reminder', detail: 'Unit {vid} membutuhkan scheduled maintenance dalam 50 jam', zone: 'Workshop' },
    { severity: 'success', title: 'Hauling route optimal', detail: 'Unit {vid} menyelesaikan cycle time 24 menit — di bawah target', zone: 'Pit Utara' },
    { severity: 'warning', title: 'Temperature engine tinggi', detail: 'Unit {vid} — coolant temperature mencapai 98°C', zone: 'Pit Selatan' },
    { severity: 'critical', title: 'Proximity alert', detail: 'Unit {vid} terlalu dekat dengan unit lain — jarak < 15m', zone: 'Haul Road' }
  ];
  const v = vehicles[Math.floor(Math.random() * vehicles.length)];
  const t = pool[Math.floor(Math.random() * pool.length)];
  alertIdCounter++;
  return { id: alertIdCounter, severity: t.severity, title: t.title, detail: t.detail.replace('{vid}', v.id), timestamp: Date.now(), time: 'Baru saja', zone: t.zone, vehicleId: v.id, vehicleType: v.type, lat: v.lat, lng: v.lng, unread: true };
}

// ── REST API (no auth, no database) ──────────────────
app.get('/api/metrics', (_req, res) => res.json(metrics));
app.get('/api/zones', (_req, res) => res.json(zones));
app.get('/api/geofences', (_req, res) => res.json(geofences));
app.get('/api/vehicles', (_req, res) => res.json(vehicles));
app.get('/api/alerts', (_req, res) => res.json(alerts));
app.patch('/api/alerts/:id/read', (req, res) => {
  const alert = alerts.find((a) => a.id === Number(req.params.id));
  if (!alert) return res.status(404).json({ error: 'Alert tidak ditemukan' });
  alert.unread = false;
  io.emit('alert:update', alert);
  return res.json(alert);
});

// ── Socket.IO (no auth required) ─────────────────────
io.on('connection', (socket) => {
  console.log('[socket] client connected:', socket.id);
  recalcEquipment();
  socket.emit('metrics:update', metrics);
  socket.emit('alerts:init', alerts);
  socket.emit('zones:init', zones);
  socket.emit('geofences:init', geofences);
  socket.emit('vehicles:init', vehicles);
});

// ── Tick every 3s ─────────────────────────────────────
let tickCount = 0;
setInterval(() => {
  tickCount++;
  vehicles.forEach(moveVehicle);
  recalcEquipment();
  metrics = {
    ...metrics,
    production: { ...metrics.production, today: jitter(metrics.production.today, 14), trend: jitter(metrics.production.trend, 0.2, 1) },
    safety: { ...metrics.safety, score: jitter(metrics.safety.score, 0.3, 0) },
    environment: { ...metrics.environment, dust: jitter(metrics.environment.dust, 1), water: jitter(metrics.environment.water, 0.5), carbon: jitter(metrics.environment.carbon, 1) }
  };
  io.emit('metrics:update', metrics);
  io.emit('vehicles:update', vehicles.map((v) => ({ id: v.id, lat: v.lat, lng: v.lng, heading: v.heading, speed: v.speed, status: v.status, fuelLevel: v.fuelLevel })));
  io.emit('telemetry:update', { timestamp: new Date().toISOString(), haulingRate: jitter(486, 9), avgCycle: jitter(27.4, 0.5, 1), fuelEfficiency: jitter(86, 2), activeUnits: metrics.equipment.active });
  if (tickCount % 15 === 0) {
    const newAlert = generateAlert();
    alerts.unshift(newAlert);
    if (alerts.length > 20) alerts = alerts.slice(0, 20);
    io.emit('alert:new', newAlert);
  }
}, 3000);

// ── Start ─────────────────────────────────────────────
const PORT = process.env.PORT || 4000;
server.listen(PORT, () => console.log(`Smart Mining API running on port ${PORT}`));
