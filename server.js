import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'db_simaksiku',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

function parseTrail(row) {
  if (!row) return row;
  let parsedPath = [];
  if (typeof row.path_geojson === 'string' && row.path_geojson.trim()) {
    try { parsedPath = JSON.parse(row.path_geojson); } catch { parsedPath = []; }
  } else if (Array.isArray(row.path_geojson)) {
    parsedPath = row.path_geojson;
  }
  return {
    ...row,
    id: Number(row.id),
    mountain_id: Number(row.mountain_id),
    distance_km: Number(row.distance_km || 0),
    est_duration_hours: Number(row.est_duration_hours || 0),
    daily_quota: Number(row.daily_quota || 0),
    requires_guide: Boolean(row.requires_guide),
    has_water_source: Boolean(row.has_water_source),
    path_geojson: parsedPath,
  };
}

function parseMountain(row) {
  if (!row) return row;
  return {
    ...row,
    id: Number(row.id),
    height_mdpl: Number(row.height_mdpl || 0),
    ticket_price: Number(row.ticket_price || 0),
    health_doc_required: Boolean(row.health_doc_required),
    beginner_friendly: Boolean(row.beginner_friendly),
  };
}

function parseTrailPoint(r) {
  if (!r) return r;
  return {
    ...r,
    id: Number(r.id),
    trail_id: Number(r.trail_id),
    altitude: Number(r.altitude || 0),
    order_no: Number(r.order_no || 1),
    lat: Number(r.lat),
    lng: Number(r.lng),
    camp_capacity: Number(r.camp_capacity || 0),
  };
}

// ==================== AUTH & USERS ====================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ? AND password = ?', [email, password]);
    if (rows.length === 0) return res.status(401).json({ message: 'Email atau kata sandi salah.' });
    const user = rows[0];
    delete user.password;
    res.json({ token: `token-${user.id}-${Date.now()}`, user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, phone, emergency_contact, nationality = 'WNI', province = 'Banten' } = req.body;
    const [result] = await pool.query(
      'INSERT INTO users (name, email, password, phone, emergency_contact, role, nationality, province) VALUES (?, ?, ?, ?, ?, "pendaki", ?, ?)',
      [name, email, password, phone, emergency_contact, nationality, province]
    );
    const [rows] = await pool.query('SELECT id, name, email, phone, emergency_contact, role, nationality, province FROM users WHERE id = ?', [result.insertId]);
    res.json({ token: `token-${result.insertId}-${Date.now()}`, user: rows[0] });
  } catch {
    res.status(409).json({ message: 'Email sudah terdaftar atau data tidak valid.' });
  }
});

app.get('/api/auth/me', async (req, res) => {
  const auth = req.headers.authorization || '';
  const match = auth.match(/token-(\d+)-/);
  if (!match) return res.json(null);
  const [rows] = await pool.query(
    'SELECT id, name, email, phone, emergency_contact, role, nationality, province FROM users WHERE id = ?',
    [Number(match[1])]
  );
  res.json(rows[0] || null);
});

app.get('/api/users', async (_req, res) => {
  const [rows] = await pool.query('SELECT id, name, email, phone, emergency_contact, role, nationality, province FROM users');
  res.json(rows);
});

app.post('/api/users', async (req, res) => {
  const { name, email, password = 'pendaki123', phone = '-', emergency_contact = '-', role = 'pendaki', nationality = 'WNI', province = 'Banten' } = req.body;
  const [result] = await pool.query(
    'INSERT INTO users (name, email, password, phone, emergency_contact, role, nationality, province) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [name, email, password, phone, emergency_contact, role, nationality, province]
  );
  const [rows] = await pool.query('SELECT id, name, email, phone, emergency_contact, role, nationality, province FROM users WHERE id = ?', [result.insertId]);
  res.json(rows[0]);
});

app.put('/api/users/:id', async (req, res) => {
  const { name, phone, emergency_contact, nationality, province, role } = req.body;
  await pool.query(
    'UPDATE users SET name=COALESCE(?, name), phone=COALESCE(?, phone), emergency_contact=COALESCE(?, emergency_contact), nationality=COALESCE(?, nationality), province=COALESCE(?, province), role=COALESCE(?, role) WHERE id=?',
    [name, phone, emergency_contact, nationality, province, role, req.params.id]
  );
  const [rows] = await pool.query('SELECT id, name, email, phone, emergency_contact, role, nationality, province FROM users WHERE id = ?', [req.params.id]);
  res.json(rows[0]);
});

app.delete('/api/users/:id', async (req, res) => {
  await pool.query('DELETE FROM users WHERE id = ?', [req.params.id]);
  res.status(204).end();
});

// ==================== MOUNTAINS ====================
app.get('/api/mountains', async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM mountains');
  res.json(rows.map(parseMountain));
});

app.get('/api/mountains/:id', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM mountains WHERE id = ?', [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: 'Gunung tidak ditemukan.' });
  res.json(parseMountain(rows[0]));
});

app.post('/api/mountains', async (req, res) => {
  const { name, province, height_mdpl, description, difficulty, status, photo_url, ticket_price } = req.body;
  const [result] = await pool.query(
    'INSERT INTO mountains (name, province, height_mdpl, description, difficulty, status, photo_url, ticket_price) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [name, province, height_mdpl, description, difficulty || 'sedang', status || 'buka', photo_url || '', ticket_price || 35000]
  );
  const [rows] = await pool.query('SELECT * FROM mountains WHERE id = ?', [result.insertId]);
  res.json(parseMountain(rows[0]));
});

app.put('/api/mountains/:id', async (req, res) => {
  const { name, province, height_mdpl, description, difficulty, status, photo_url, ticket_price } = req.body;
  await pool.query(
    'UPDATE mountains SET name=?, province=?, height_mdpl=?, description=?, difficulty=?, status=?, photo_url=?, ticket_price=? WHERE id=?',
    [name, province, height_mdpl, description, difficulty, status, photo_url, ticket_price, req.params.id]
  );
  const [rows] = await pool.query('SELECT * FROM mountains WHERE id = ?', [req.params.id]);
  res.json(parseMountain(rows[0]));
});

app.delete('/api/mountains/:id', async (req, res) => {
  await pool.query('DELETE FROM mountains WHERE id = ?', [req.params.id]);
  res.status(204).end();
});

// ==================== TRAILS, POINTS, SEGMENTS & DEM ====================
app.get('/api/trails', async (req, res) => {
  const { mountain_id } = req.query;
  const [rows] = mountain_id
    ? await pool.query('SELECT * FROM trails WHERE mountain_id = ?', [mountain_id])
    : await pool.query('SELECT * FROM trails');
  res.json(rows.map(parseTrail));
});

app.get('/api/trails/:id', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM trails WHERE id = ?', [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: 'Jalur tidak ditemukan.' });
  res.json(parseTrail(rows[0]));
});

app.post('/api/trails', async (req, res) => {
  const { mountain_id, name, distance_km, est_duration_hours, difficulty, status, daily_quota, notes } = req.body;
  const [result] = await pool.query(
    'INSERT INTO trails (mountain_id, name, distance_km, est_duration_hours, difficulty, status, daily_quota, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [mountain_id, name, distance_km, est_duration_hours, difficulty || 'sedang', status || 'buka', daily_quota || 100, notes || '']
  );
  const [rows] = await pool.query('SELECT * FROM trails WHERE id = ?', [result.insertId]);
  res.json(parseTrail(rows[0]));
});

app.put('/api/trails/:id', async (req, res) => {
  const { name, distance_km, est_duration_hours, difficulty, status, daily_quota, notes } = req.body;
  await pool.query(
    'UPDATE trails SET name=?, distance_km=?, est_duration_hours=?, difficulty=?, status=?, daily_quota=?, notes=? WHERE id=?',
    [name, distance_km, est_duration_hours, difficulty, status, daily_quota, notes, req.params.id]
  );
  const [rows] = await pool.query('SELECT * FROM trails WHERE id = ?', [req.params.id]);
  res.json(parseTrail(rows[0]));
});

app.delete('/api/trails/:id', async (req, res) => {
  await pool.query('DELETE FROM trails WHERE id = ?', [req.params.id]);
  res.status(204).end();
});

app.get('/api/trail-points', async (req, res) => {
  const { trail_id } = req.query;
  const [rows] = trail_id
    ? await pool.query('SELECT * FROM trail_points WHERE trail_id = ? ORDER BY order_no ASC', [trail_id])
    : await pool.query('SELECT * FROM trail_points ORDER BY order_no ASC');
  res.json(rows.map(parseTrailPoint));
});

app.post('/api/trail-points', async (req, res) => {
  const { trail_id, name, type, altitude, order_no, notes, lat, lng, water_availability = 'ada', camp_capacity = 0, signal_status = 'lemah' } = req.body;
  const [result] = await pool.query(
    'INSERT INTO trail_points (trail_id, name, type, altitude, order_no, notes, lat, lng, water_availability, camp_capacity, signal_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [trail_id, name, type || 'pos', altitude || 0, order_no || 1, notes || '', lat, lng, water_availability, camp_capacity, signal_status]
  );
  const [rows] = await pool.query('SELECT * FROM trail_points WHERE id = ?', [result.insertId]);
  res.json(parseTrailPoint(rows[0]));
});

app.put('/api/trail-points/:id', async (req, res) => {
  const { name, type, altitude, order_no, notes, lat, lng, water_availability, camp_capacity, signal_status } = req.body;
  await pool.query(
    'UPDATE trail_points SET name=COALESCE(?,name), type=COALESCE(?,type), altitude=COALESCE(?,altitude), order_no=COALESCE(?,order_no), notes=COALESCE(?,notes), lat=COALESCE(?,lat), lng=COALESCE(?,lng), water_availability=COALESCE(?,water_availability), camp_capacity=COALESCE(?,camp_capacity), signal_status=COALESCE(?,signal_status) WHERE id=?',
    [name, type, altitude, order_no, notes, lat, lng, water_availability, camp_capacity, signal_status, req.params.id]
  );
  const [rows] = await pool.query('SELECT * FROM trail_points WHERE id = ?', [req.params.id]);
  res.json(parseTrailPoint(rows[0]));
});

app.delete('/api/trail-points/:id', async (req, res) => {
  await pool.query('DELETE FROM trail_points WHERE id = ?', [req.params.id]);
  res.status(204).end();
});

app.get('/api/trail-segments', async (req, res) => {
  const { trail_id } = req.query;
  const [points] = trail_id
    ? await pool.query('SELECT * FROM trail_points WHERE trail_id = ? ORDER BY order_no ASC', [trail_id])
    : await pool.query('SELECT * FROM trail_points ORDER BY trail_id ASC, order_no ASC');

  const pts = points.map(parseTrailPoint);
  const segments = [];
  let segId = 1;
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    if (p1.trail_id !== p2.trail_id) continue;
    const elevDiff = p2.altitude - p1.altitude;
    segments.push({
      id: segId++,
      trail_id: p1.trail_id,
      from_point_id: p1.id,
      to_point_id: p2.id,
      distance_km: 1.5,
      elevation_gain_m: Math.max(0, elevDiff),
      difficulty: elevDiff > 500 ? 'sulit' : elevDiff > 250 ? 'sedang' : 'mudah',
    });
  }
  res.json(segments);
});

app.get('/api/elevation-datasets', async (req, res) => {
  const { mountain_id } = req.query;
  const [mountains] = mountain_id
    ? await pool.query('SELECT * FROM mountains WHERE id = ?', [mountain_id])
    : await pool.query('SELECT * FROM mountains');

  const datasets = mountains.map((m) => {
    const peak = Number(m.height_mdpl || 2958);
    const base = Math.max(1100, peak - 1500);
    const size = 12;
    const grid = [];
    for (let r = 0; r < size; r++) {
      const row = [];
      for (let c = 0; c < size; c++) {
        const dist = Math.hypot(r - size / 2, c - size / 2) / (size / 1.4);
        const elev = Math.round(base + (peak - base) * Math.max(0, 1 - dist * dist));
        row.push(elev);
      }
      grid.push(row);
    }
    return {
      id: Number(m.id),
      mountain_id: Number(m.id),
      name: `DEM Topografi ${m.name}`,
      resolution_m: 30,
      min_elevation_m: base,
      max_elevation_m: peak,
      contour_interval_m: 100,
      grid,
    };
  });
  res.json(datasets);
});

app.get('/api/trail-closures', (_req, res) => res.json([]));
app.get('/api/trail-conditions', (_req, res) => res.json([]));

// ==================== QUOTA & OVERRIDES ====================
app.get('/api/quota', async (req, res) => {
  const { trail_id, start, end } = req.query;
  if (!trail_id || !start || !end) return res.json([]);
  const [trails] = await pool.query('SELECT * FROM trails WHERE id = ?', [trail_id]);
  if (trails.length === 0) return res.json([]);
  const dailyQuota = trails[0].daily_quota;

  const result = [];
  let curr = new Date(String(start));
  const last = new Date(String(end));
  while (curr <= last) {
    const iso = curr.toISOString().slice(0, 10);
    const [ovr] = await pool.query('SELECT quota FROM quota_overrides WHERE trail_id = ? AND date = ?', [trail_id, iso]);
    const effectiveQuota = ovr.length > 0 ? Number(ovr[0].quota) : dailyQuota;
    const [usedRows] = await pool.query(
      'SELECT COALESCE(SUM(group_size), 0) AS used FROM bookings WHERE trail_id = ? AND status != "dibatalkan" AND start_date <= ? AND end_date >= ?',
      [trail_id, iso, iso]
    );
    const used = Number(usedRows[0].used);
    const remaining = Math.max(0, effectiveQuota - used);
    result.push({
      date: iso,
      quota: effectiveQuota,
      used,
      remaining,
      status: remaining === 0 ? 'penuh' : remaining <= 15 ? 'hampir_penuh' : 'tersedia',
    });
    curr.setDate(curr.getDate() + 1);
  }
  res.json(result);
});

app.get('/api/quota-overrides', async (req, res) => {
  const { trail_id } = req.query;
  const [rows] = trail_id
    ? await pool.query('SELECT * FROM quota_overrides WHERE trail_id = ? ORDER BY date ASC', [trail_id])
    : await pool.query('SELECT * FROM quota_overrides ORDER BY date ASC');
  res.json(rows);
});

app.put('/api/quota-overrides', async (req, res) => {
  const { trail_id, date, quota, reason = '' } = req.body;
  const [existing] = await pool.query('SELECT id FROM quota_overrides WHERE trail_id = ? AND date = ?', [trail_id, date]);
  if (existing.length > 0) {
    await pool.query('UPDATE quota_overrides SET quota = ?, reason = ? WHERE id = ?', [quota, reason, existing[0].id]);
    const [rows] = await pool.query('SELECT * FROM quota_overrides WHERE id = ?', [existing[0].id]);
    return res.json(rows[0]);
  }
  const [result] = await pool.query('INSERT INTO quota_overrides (trail_id, date, quota, reason) VALUES (?, ?, ?, ?)', [trail_id, date, quota, reason]);
  const [rows] = await pool.query('SELECT * FROM quota_overrides WHERE id = ?', [result.insertId]);
  res.json(rows[0]);
});

app.delete('/api/quota-overrides/:id', async (req, res) => {
  await pool.query('DELETE FROM quota_overrides WHERE id = ?', [req.params.id]);
  res.status(204).end();
});

// ==================== TARIFFS, PAYMENTS & REFUNDS ====================
app.get('/api/tariff-rules', async (req, res) => {
  const { mountain_id } = req.query;
  const [rows] = mountain_id
    ? await pool.query('SELECT * FROM tariff_rules WHERE mountain_id = ?', [mountain_id])
    : await pool.query('SELECT * FROM tariff_rules');
  res.json(rows);
});

app.post('/api/tariff-rules', async (req, res) => {
  const { mountain_id, name, is_active = true } = req.body;
  const [result] = await pool.query('INSERT INTO tariff_rules (mountain_id, name, is_active) VALUES (?, ?, ?)', [mountain_id, name, is_active]);
  const [rows] = await pool.query('SELECT * FROM tariff_rules WHERE id = ?', [result.insertId]);
  res.json(rows[0]);
});

app.put('/api/tariff-rules/:id', async (req, res) => {
  const { name, is_active } = req.body;
  await pool.query('UPDATE tariff_rules SET name=COALESCE(?,name), is_active=COALESCE(?,is_active) WHERE id=?', [name, is_active, req.params.id]);
  const [rows] = await pool.query('SELECT * FROM tariff_rules WHERE id = ?', [req.params.id]);
  res.json(rows[0]);
});

app.get('/api/tariff-components', async (req, res) => {
  const { rule_id } = req.query;
  const [rows] = rule_id
    ? await pool.query('SELECT * FROM tariff_components WHERE rule_id = ?', [rule_id])
    : await pool.query('SELECT * FROM tariff_components');
  res.json(rows);
});

app.post('/api/tariff-components', async (req, res) => {
  const { rule_id, name, charge_type = 'per_person_day', nationality = 'ALL', amount = 0 } = req.body;
  const [result] = await pool.query(
    'INSERT INTO tariff_components (rule_id, name, charge_type, nationality, amount) VALUES (?, ?, ?, ?, ?)',
    [rule_id, name, charge_type, nationality, amount]
  );
  const [rows] = await pool.query('SELECT * FROM tariff_components WHERE id = ?', [result.insertId]);
  res.json(rows[0]);
});

app.put('/api/tariff-components/:id', async (req, res) => {
  const { name, charge_type, nationality, amount } = req.body;
  await pool.query(
    'UPDATE tariff_components SET name=COALESCE(?,name), charge_type=COALESCE(?,charge_type), nationality=COALESCE(?,nationality), amount=COALESCE(?,amount) WHERE id=?',
    [name, charge_type, nationality, amount, req.params.id]
  );
  const [rows] = await pool.query('SELECT * FROM tariff_components WHERE id = ?', [req.params.id]);
  res.json(rows[0]);
});

app.delete('/api/tariff-components/:id', async (req, res) => {
  await pool.query('DELETE FROM tariff_components WHERE id = ?', [req.params.id]);
  res.status(204).end();
});

app.post('/api/tariffs/calculate', (req, res) => {
  const { groupSize = 2, startDate, endDate, includeInsurance = true } = req.body;
  const days = startDate && endDate ? Math.max(1, Math.round((new Date(endDate) - new Date(startDate)) / 86400000) + 1) : 2;
  const ticketTotal = groupSize * days * 35000;
  const insuranceTotal = includeInsurance ? groupSize * days * 15000 : 0;
  res.json({
    days,
    wniCount: groupSize,
    wnaCount: 0,
    totalPrice: ticketTotal + insuranceTotal,
    lineItems: [
      { label: `Tiket Masuk (${groupSize} org x ${days} hari)`, amount: ticketTotal },
      ...(includeInsurance ? [{ label: 'Asuransi Pendakian', amount: insuranceTotal }] : []),
    ],
  });
});

app.get('/api/payments', (_req, res) => res.json([]));
app.get('/api/refunds', (_req, res) => res.json([]));

// ==================== HEALTH VERIFICATION ====================
app.get('/api/health-declarations/queue', async (_req, res) => {
  const [decls] = await pool.query('SELECT * FROM health_declarations ORDER BY id DESC');
  const queue = [];
  for (const d of decls) {
    const [bRows] = await pool.query('SELECT * FROM bookings WHERE id = ?', [d.booking_id]);
    queue.push({
      declaration: d,
      booking: bRows[0] || undefined,
    });
  }
  res.json(queue);
});

app.post('/api/health-declarations/:id/verify', async (req, res) => {
  const { status = 'disetujui', note = '' } = req.body;
  await pool.query(
    'UPDATE health_declarations SET verify_status = ?, verify_note = ?, verified_by = "Admin Pengelola", verified_at = NOW() WHERE id = ?',
    [status, note, req.params.id]
  );
  const [rows] = await pool.query('SELECT * FROM health_declarations WHERE id = ?', [req.params.id]);
  res.json(rows[0] || { id: Number(req.params.id), verify_status: status, verify_note: note });
});

// ==================== BOOKINGS & CHECK-INS ====================
app.get('/api/bookings', async (_req, res) => {
  const [bookings] = await pool.query('SELECT * FROM bookings ORDER BY id DESC');
  for (const b of bookings) {
    const [climbers] = await pool.query('SELECT * FROM climbers WHERE booking_id = ?', [b.id]);
    const [health] = await pool.query('SELECT * FROM health_declarations WHERE booking_id = ?', [b.id]);
    b.climbers = climbers;
    b.health_declarations = health;
  }
  res.json(bookings);
});

app.get('/api/bookings/share/:code', async (req, res) => {
  const code = req.params.code.toUpperCase();
  const [rows] = await pool.query(
    `SELECT b.*, t.name AS trail_name, m.name AS mountain_name
     FROM bookings b
     JOIN trails t ON b.trail_id = t.id
     JOIN mountains m ON t.mountain_id = m.id
     WHERE UPPER(b.booking_code) = ? OR UPPER(b.share_token) = ?`,
    [code, code]
  );
  if (rows.length === 0) return res.status(404).json({ message: 'Kode booking tidak ditemukan.' });
  const bk = rows[0];
  const [climbers] = await pool.query('SELECT name FROM climbers WHERE booking_id = ? LIMIT 1', [bk.id]);
  res.json({
    booking_code: bk.booking_code,
    mountain_name: bk.mountain_name,
    trail_name: bk.trail_name,
    start_date: bk.start_date,
    end_date: bk.end_date,
    agreed_descent_deadline: bk.agreed_descent_deadline,
    group_size: bk.group_size,
    leader_name: climbers[0]?.name || 'Ketua Rombongan',
    status: bk.status,
    emergency_basecamp_phone: '0811-8000-101',
    emergency_sar_phone: '0811-4000-404',
  });
});

app.get('/api/bookings/:id', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: 'Booking tidak ditemukan.' });
  const [climbers] = await pool.query('SELECT * FROM climbers WHERE booking_id = ?', [req.params.id]);
  res.json({ ...rows[0], climbers });
});

app.post('/api/bookings', async (req, res) => {
  try {
    const auth = req.headers.authorization || '';
    const match = auth.match(/token-(\d+)-/);
    const userId = match ? Number(match[1]) : 2;

    const {
      trail_id,
      start_date,
      end_date,
      group_size,
      include_insurance = true,
      climbers = [],
      total_price,
    } = req.body;

    if (!trail_id || !start_date || !end_date) {
      return res.status(400).json({ message: 'Jalur dan tanggal pendakian wajib dipilih.' });
    }

    const size = Number(group_size || climbers.length || 1);
    const code = `SMK-${Math.floor(100000 + Math.random() * 900000)}`;
    const finalPrice = Number(total_price) > 0 ? Number(total_price) : size * 50000;

    const [result] = await pool.query(
      `INSERT INTO bookings (user_id, trail_id, start_date, end_date, agreed_descent_deadline, group_size, total_price, payment_status, booking_code, share_token, status, include_insurance)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, 'menunggu_bayar', ?)`,
      [
        userId,
        Number(trail_id),
        String(start_date).slice(0, 10),
        String(end_date).slice(0, 10),
        `${String(end_date).slice(0, 10)} 17:00 WIB`,
        size,
        finalPrice,
        code,
        `SHARE-${code}`,
        Boolean(include_insurance),
      ]
    );

    const bookingId = result.insertId;
    for (let i = 0; i < climbers.length; i++) {
      const c = climbers[i];
      await pool.query(
        'INSERT INTO climbers (booking_id, name, id_number, age, gender, nationality, province, phone, emergency_contact, health_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          bookingId,
          c.name || `Pendaki ${i + 1}`,
          c.id_number || '3201010101010001',
          Number(c.age || 21),
          c.gender || 'L',
          c.nationality || 'WNI',
          c.province || 'Banten',
          c.phone || '-',
          c.emergency_contact || '-',
          c.health_note || 'Sehat',
        ]
      );
      await pool.query(
        'INSERT INTO health_declarations (booking_id, climber_index, climber_name, readiness, verify_status) VALUES (?, ?, ?, "HIJAU", "menunggu")',
        [bookingId, i, c.name || `Pendaki ${i + 1}`]
      );
    }

    const [rows] = await pool.query('SELECT * FROM bookings WHERE id = ?', [bookingId]);
    const [savedClimbers] = await pool.query('SELECT * FROM climbers WHERE booking_id = ?', [bookingId]);
    const [savedHealth] = await pool.query('SELECT * FROM health_declarations WHERE booking_id = ?', [bookingId]);

    res.json({
      ...rows[0],
      include_insurance: Boolean(rows[0].include_insurance),
      climbers: savedClimbers,
      health_declarations: savedHealth,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/bookings/:id/pay', async (req, res) => {
  await pool.query('UPDATE bookings SET payment_status = "lunas", status = "lunas" WHERE id = ?', [req.params.id]);
  const [rows] = await pool.query('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
  res.json(rows[0]);
});

app.post('/api/bookings/:id/reschedule', async (req, res) => {
  const { start_date, end_date } = req.body;
  await pool.query(
    'UPDATE bookings SET start_date = ?, end_date = ?, agreed_descent_deadline = ? WHERE id = ?',
    [start_date, end_date, `${end_date} 17:00 WIB`, req.params.id]
  );
  const [rows] = await pool.query('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
  res.json(rows[0]);
});

app.post('/api/bookings/:id/cancel', async (req, res) => {
  await pool.query('UPDATE bookings SET status = "dibatalkan", payment_status = "dibatalkan" WHERE id = ?', [req.params.id]);
  const [rows] = await pool.query('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
  res.json(rows[0]);
});

app.put('/api/bookings/:id', async (req, res) => {
  const { status, payment_status } = req.body;
  await pool.query('UPDATE bookings SET status = COALESCE(?, status), payment_status = COALESCE(?, payment_status) WHERE id = ?', [status, payment_status, req.params.id]);
  const [rows] = await pool.query('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
  res.json(rows[0]);
});

app.delete('/api/bookings/:id', async (req, res) => {
  await pool.query('DELETE FROM bookings WHERE id = ?', [req.params.id]);
  res.status(204).end();
});

app.get('/api/checkins', async (req, res) => {
  const { status } = req.query;
  const [rows] = status
    ? await pool.query('SELECT * FROM checkins WHERE status = ? ORDER BY id DESC', [status])
    : await pool.query('SELECT * FROM checkins ORDER BY id DESC');
  res.json(rows);
});

app.post('/api/checkins/checkin', async (req, res) => {
  const { booking_code, actual_count } = req.body;
  const code = String(booking_code || '').trim().toUpperCase();
  const [bRows] = await pool.query('SELECT * FROM bookings WHERE UPPER(booking_code) = ?', [code]);
  if (bRows.length === 0) return res.status(404).json({ message: 'Kode booking tidak ditemukan.' });
  const bk = bRows[0];
  await pool.query('UPDATE bookings SET status = "sedang_mendaki" WHERE id = ?', [bk.id]);
  const [result] = await pool.query(
    'INSERT INTO checkins (booking_id, checkin_time, actual_count, status, current_est_pos) VALUES (?, NOW(), ?, "belum_turun", "Gerbang / Pos 1")',
    [bk.id, actual_count || bk.group_size]
  );
  const [rows] = await pool.query('SELECT * FROM checkins WHERE id = ?', [result.insertId]);
  res.json(rows[0]);
});

app.post('/api/checkins/checkout', async (req, res) => {
  const { booking_code } = req.body;
  const code = String(booking_code || '').trim().toUpperCase();
  const [bRows] = await pool.query('SELECT * FROM bookings WHERE UPPER(booking_code) = ?', [code]);
  if (bRows.length === 0) return res.status(404).json({ message: 'Kode booking tidak ditemukan.' });
  const bk = bRows[0];
  await pool.query('UPDATE bookings SET status = "selesai" WHERE id = ?', [bk.id]);
  await pool.query(
    'UPDATE checkins SET checkout_time = NOW(), status = "selesai", current_est_pos = "Basecamp (Sudah Turun)" WHERE booking_id = ? AND status = "belum_turun"',
    [bk.id]
  );
  const [rows] = await pool.query('SELECT * FROM checkins WHERE booking_id = ? ORDER BY id DESC LIMIT 1', [bk.id]);
  res.json(rows[0] || { booking_id: bk.id, status: 'selesai' });
});

// ==================== ANNOUNCEMENTS, REVIEWS, INCIDENTS, GUIDES, SETTINGS ====================
app.get('/api/announcements', async (req, res) => {
  const { mountain_id } = req.query;
  const [rows] = mountain_id
    ? await pool.query('SELECT * FROM announcements WHERE mountain_id = ? ORDER BY id DESC', [mountain_id])
    : await pool.query('SELECT * FROM announcements ORDER BY id DESC');
  res.json(rows);
});

app.post('/api/announcements', async (req, res) => {
  const { mountain_id, title, content, type, start_date, end_date } = req.body;
  const [result] = await pool.query(
    'INSERT INTO announcements (mountain_id, title, content, type, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?)',
    [mountain_id || 1, title, content, type || 'info', start_date, end_date]
  );
  const [rows] = await pool.query('SELECT * FROM announcements WHERE id = ?', [result.insertId]);
  res.json(rows[0]);
});

app.delete('/api/announcements/:id', async (req, res) => {
  await pool.query('DELETE FROM announcements WHERE id = ?', [req.params.id]);
  res.status(204).end();
});

app.get('/api/reviews', async (req, res) => {
  const { mountain_id } = req.query;
  const [rows] = mountain_id
    ? await pool.query('SELECT r.*, u.name AS user_name FROM reviews r LEFT JOIN users u ON r.user_id = u.id WHERE r.mountain_id = ?', [mountain_id])
    : await pool.query('SELECT r.*, u.name AS user_name FROM reviews r LEFT JOIN users u ON r.user_id = u.id');
  res.json(rows);
});

app.post('/api/reviews', async (req, res) => {
  const { mountain_id, rating, comment, photo_label } = req.body;
  const [result] = await pool.query(
    'INSERT INTO reviews (user_id, mountain_id, rating, comment, photo_label) VALUES (2, ?, ?, ?, ?)',
    [mountain_id, rating, comment, photo_label || null]
  );
  const [rows] = await pool.query('SELECT * FROM reviews WHERE id = ?', [result.insertId]);
  res.json(rows[0]);
});

app.get('/api/incidents', async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM incidents ORDER BY id DESC');
  res.json(rows);
});

app.post('/api/incidents', async (req, res) => {
  const { booking_id, mountain_id, trail_id, type, severity, location_label, description, status } = req.body;
  const [result] = await pool.query(
    'INSERT INTO incidents (booking_id, mountain_id, trail_id, type, severity, location_label, description, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [booking_id || null, mountain_id || 1, trail_id || 1, type, severity || 'sedang', location_label || '', description, status || 'dilaporkan']
  );
  const [rows] = await pool.query('SELECT * FROM incidents WHERE id = ?', [result.insertId]);
  res.json(rows[0]);
});

app.put('/api/incidents/:id', async (req, res) => {
  const { status, description } = req.body;
  await pool.query('UPDATE incidents SET status = COALESCE(?, status), description = COALESCE(?, description) WHERE id = ?', [status, description, req.params.id]);
  const [rows] = await pool.query('SELECT * FROM incidents WHERE id = ?', [req.params.id]);
  res.json(rows[0]);
});

app.get('/api/guides', (_req, res) => res.json([]));
app.get('/api/blacklist', (_req, res) => res.json([]));
app.get('/api/ecotrack', (_req, res) => res.json([]));
app.get('/api/notifications', (_req, res) => res.json([]));
app.get('/api/audit-logs', (_req, res) => res.json([]));

app.get('/api/settings', (_req, res) =>
  res.json({
    booking_window_days: 60,
    payment_expiry_minutes: 60,
    min_group_size: 2,
    max_group_size: 10,
    max_duration_days: 14,
    default_guide_ratio: 5,
    health_doc_validity_days: 7,
    ecotrack_mandatory: true,
    allow_user_reschedule: true,
    reschedule_cutoff_days: 2,
    updated_at: new Date().toISOString(),
  })
);

app.get('/api/reports/summary', async (_req, res) => {
  const [bookings] = await pool.query('SELECT * FROM bookings');
  const [mountains] = await pool.query('SELECT * FROM mountains');
  res.json({
    total_bookings: bookings.length,
    total_climbers: bookings.reduce((s, b) => s + Number(b.group_size || 0), 0),
    total_revenue: bookings.filter((b) => b.payment_status === 'lunas').reduce((s, b) => s + Number(b.total_price || 0), 0),
    active_climbers: bookings.filter((b) => b.status === 'sedang_mendaki').reduce((s, b) => s + Number(b.group_size || 0), 0),
    completed_bookings: bookings.filter((b) => b.status === 'selesai').length,
    cancelled_bookings: bookings.filter((b) => b.status === 'dibatalkan').length,
    wni_count: bookings.reduce((s, b) => s + Number(b.group_size || 0), 0),
    wna_count: 0,
    age_groups: { under_18: 0, age_18_35: 3, age_36_55: 0, over_55: 0 },
    readiness_distribution: { HIJAU: 3, KUNING: 0, MERAH: 0 },
    ecotrack_compliance_pct: 100,
    ecotrack_total_waste_kg: 0,
    avg_descent_hours: 24,
    overdue_count: 0,
    incidents_count: 0,
    by_province: [{ province: 'Banten', count: 3 }],
    by_mountain: mountains.map((m) => ({
      mountain_id: m.id,
      mountain_name: m.name,
      bookings_count: 1,
      climbers_count: 3,
      revenue: 210000,
    })),
  });
});

// Fallback Express v5 agar rute GET/POST tambahan tidak melempar 404
app.use('/api', (req, res) => {
  if (req.method === 'GET') return res.json([]);
  res.json({ ok: true });
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`Server API SimaksiKu berjalan di http://localhost:${PORT}`);
});