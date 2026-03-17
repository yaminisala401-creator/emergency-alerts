/* ════════════════════════════════════════════════════════════════
   AERCC — app.js
   Full interactivity: navigation, live data simulation, charts,
   floor map, staff dispatch, guest safety, comms, audit log
   ════════════════════════════════════════════════════════════════ */

'use strict';

// ═══ STATE ═══════════════════════════════════════════════════════
const STATE = {
    activeSection: 'dashboard',
    sidebarCollapsed: false,
    emergencyDeclared: false,
    currentFloor: 1,
    chartMode: 'hour',
    incidents: [],
    staff: [],
    guests: [],
    auditLog: [],
    radioMessages: [],
    broadcasts: [],
};

// ═══ DATA SEEDS ══════════════════════════════════════════════════
const INCIDENT_TYPES = ['Fire', 'Medical', 'Security', 'Structural', 'Utility'];
const INCIDENT_TYPE_ICONS = {
    Fire: '🔥', Medical: '🏥', Security: '🛡️', Structural: '⚙️', Utility: '💡'
};
const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const FLOORS = [1, 2, 3, 4, 5, 6, 7, 8];
const ZONES = [
    { name: 'Lobby', type: 'fire', floor: 1 },
    { name: 'Pool Deck', type: 'clear', floor: 1 },
    { name: 'Restaurant', type: 'medical', floor: 2 },
    { name: 'Ballroom', type: 'clear', floor: 2 },
    { name: 'Spa', type: 'clear', floor: 3 },
    { name: 'Conference', type: 'security', floor: 4 },
    { name: 'Penthouse', type: 'clear', floor: 8 },
    { name: 'Laundry', type: 'utility', floor: -1 },
];
const STAFF_NAMES = [
    'Marcus Thorn', 'Alexa Rivera', 'Devon Walsh', 'Priya Nair',
    'Jordan Kim', 'Sam Osei', 'Leila Costa', 'Ahmed Raza',
    'Nina Blackwell', 'Chris Park', 'Fatima Al-Amin', 'Ethan Brook',
    'Sofia Rossi', 'Kai Nakamura', 'Rachel Chen', 'Omar Diallo',
];
const ROLES = ['Security', 'Medical', 'Housekeeping', 'Management', 'Engineering'];
const ROLE_COLORS = {
    Security: '#ff3b55',
    Medical: '#3b82f6',
    Housekeeping: '#a855f7',
    Management: '#00dca8',
    Engineering: '#f5a623',
};
const STATUS_OPTS = ['available', 'deployed', 'offduty'];
const DESCRIPTIONS = {
    Fire: 'Smoke detected in service corridor.',
    Medical: 'Guest reported chest pain, EMS en route.',
    Security: 'Unauthorized access attempt flagged by CCTV.',
    Structural: 'Minor ceiling crack detected near stairwell.',
    Utility: 'Power fluctuation affecting east wing circuits.',
};
const OUTCOMES = ['Resolved', 'Escalated', 'In Progress', 'Notified', 'Dispatched', 'Logged'];
const ACTOR_NAMES = ['Marcus T.', 'System', 'Alexa R.', 'Jordan K.', 'Dispatch AI', 'Sam O.'];

const GUEST_FIRST = ['James', 'Maria', 'Wei', 'Alicia', 'Ravi', 'Laura', 'Kofi', 'Elena'];
const GUEST_LAST = ['Harper', 'Fernandez', 'Chen', 'Okonkwo', 'Gupta', 'Smith', 'Mensah', 'Novak'];
const GUEST_STATUS = ['safe', 'evacuated', 'checkedin', 'unaccounted'];
const SPECIAL_NEEDS = ['None', 'Wheelchair', 'Oxygen Tank', 'Hearing Aid', 'Visual Impairment', 'None', 'None', 'None'];

// ═══ UTILS ═══════════════════════════════════════════════════════
function rand(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function pick(arr) { return arr[rand(0, arr.length - 1)]; }
function uid() { return Math.random().toString(36).slice(2, 9); }
function nowStr() {
    return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
function timeAgo(date) {
    const secs = Math.floor((Date.now() - date) / 1000);
    if (secs < 60) return `${secs}s ago`;
    if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
    return `${Math.floor(secs / 3600)}h ago`;
}
function initials(name) {
    return name.split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2);
}
function sevColor(sev) {
    const m = { critical: '#ff3b55', high: '#ff8c42', medium: '#f5a623', low: '#22c55e' };
    return m[sev] || '#8892a4';
}

// ═══ CLOCK ═══════════════════════════════════════════════════════
function startClock() {
    const el = document.getElementById('clockDisplay');
    const lu = document.getElementById('lastUpdated');
    let counter = 0;
    const tick = () => {
        if (el) el.textContent = new Date().toLocaleTimeString('en-US', { hour12: false });
        counter++;
        if (counter % 10 === 0 && lu) {
            lu.textContent = 'just now';
        }
    };
    tick();
    setInterval(tick, 1000);
}

// ═══ NAVIGATION ══════════════════════════════════════════════════
function navigateTo(section) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

    const target = document.getElementById(`section-${section}`);
    const navItem = document.getElementById(`nav-${section}`);
    if (target) target.classList.add('active');
    if (navItem) navItem.classList.add('active');

    STATE.activeSection = section;

    // Update page title
    const titles = {
        dashboard: 'Command Dashboard',
        incidents: 'Incident Feed',
        floormap: 'Hotel Floor Map',
        staff: 'Staff & Dispatch',
        guests: 'Guest Safety',
        comms: 'Communications Hub',
        analytics: 'Analytics & Reports',
        audit: 'Audit Log',
    };
    const pageTitle = document.querySelector('#pageTitle h1');
    if (pageTitle) pageTitle.textContent = titles[section] || section;

    // Lazy renders
    if (section === 'analytics') renderCharts();
    if (section === 'floormap') renderFloorMap();
    if (section === 'audit') renderAuditTable();

    // Mobile: close sidebar
    document.getElementById('sidebar').classList.remove('mobile-open');
}

// Nav click
document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', e => {
        e.preventDefault();
        navigateTo(item.dataset.section);
    });
});

// Sidebar toggle
document.getElementById('sidebarToggle').addEventListener('click', () => {
    const sidebar = document.getElementById('sidebar');
    const main = document.getElementById('mainContent');
    STATE.sidebarCollapsed = !STATE.sidebarCollapsed;
    sidebar.classList.toggle('collapsed', STATE.sidebarCollapsed);
    main.classList.toggle('expanded', STATE.sidebarCollapsed);
});

// Mobile
document.getElementById('mobileMenuBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('mobile-open');
});

// ═══ TOAST ═══════════════════════════════════════════════════════
function showToast(message, type = 'info', duration = 3500) {
    const container = document.getElementById('toastContainer');
    const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span>${icons[type]}</span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('toast-fade');
        setTimeout(() => toast.remove(), 350);
    }, duration);
}

// ═══ KPI COUNTER ANIMATION ═══════════════════════════════════════
function animateCounter(el, target, duration = 1200) {
    const start = parseInt(el.textContent) || 0;
    const diff = target - start;
    const startTime = performance.now();
    const isSuffix = el.innerHTML.includes('<small>');
    const suffix = isSuffix ? '<small>s</small>' : '';

    function update(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const value = Math.round(start + diff * eased);
        el.innerHTML = value + suffix;
        if (progress < 1) requestAnimationFrame(update);
    }
    requestAnimationFrame(update);
}

function updateKPIs() {
    const activeIncidents = STATE.incidents.filter(i => i.status !== 'resolved').length;
    const evacuated = STATE.guests.filter(g => g.status === 'evacuated').length;
    const deployed = STATE.staff.filter(s => s.status === 'deployed').length;
    const responseTime = rand(28, 72);

    animateCounter(document.getElementById('kpiIncidents'), activeIncidents, 800);
    animateCounter(document.getElementById('kpiEvacuated'), evacuated, 900);
    animateCounter(document.getElementById('kpiStaff'), deployed, 1000);
    animateCounter(document.getElementById('kpiResponse'), responseTime, 700);

    // Badge
    const badge = document.getElementById('incidentBadge');
    badge.textContent = activeIncidents;
}

// ═══ INCIDENTS ═══════════════════════════════════════════════════
function generateIncidents(count = 12) {
    STATE.incidents = [];
    for (let i = 0; i < count; i++) {
        const type = pick(INCIDENT_TYPES);
        const floor = pick(FLOORS);
        const room = `${floor}${String(rand(1, 30)).padStart(2, '0')}`;
        STATE.incidents.push({
            id: uid(),
            type,
            icon: INCIDENT_TYPE_ICONS[type],
            severity: i < 2 ? 'critical' : pick(SEVERITIES),
            floor,
            room,
            desc: DESCRIPTIONS[type] || 'Unknown situation.',
            time: Date.now() - rand(0, 7200000),
            status: i % 4 === 0 ? 'resolved' : 'active',
        });
    }
    STATE.incidents.sort((a, b) => {
        const order = { critical: 0, high: 1, medium: 2, low: 3 };
        return order[a.severity] - order[b.severity];
    });
}

function renderIncidentFeed(filter = {}) {
    const container = document.getElementById('incidentFeed');
    if (!container) return;

    let items = [...STATE.incidents];
    if (filter.severity && filter.severity !== 'all') {
        items = items.filter(i => i.severity === filter.severity);
    }
    if (filter.type && filter.type !== 'all') {
        items = items.filter(i => i.type.toLowerCase() === filter.type);
    }

    container.innerHTML = items.map(inc => `
    <div class="incident-card ${inc.severity}" data-id="${inc.id}">
      <div class="incident-icon">${inc.icon}</div>
      <div class="incident-body">
        <div class="incident-title">${inc.type} · Room ${inc.room}</div>
        <div class="incident-meta">
          <span class="badge type">Floor ${inc.floor}</span>
          <span class="badge ${inc.severity}">${inc.severity.toUpperCase()}</span>
          ${inc.status === 'resolved' ? '<span class="badge resolved">RESOLVED</span>' : ''}
          <span>${timeAgo(inc.time)}</span>
        </div>
        <div class="incident-desc">${inc.desc}</div>
        <div class="incident-actions">
          <button class="btn-sm dispatch" onclick="dispatchToIncident('${inc.id}')">👮 Dispatch</button>
          <button class="btn-sm resolve"  onclick="resolveIncident('${inc.id}')">✔ Resolve</button>
          <button class="btn-sm escalate" onclick="escalateIncident('${inc.id}')">⬆ Escalate</button>
        </div>
      </div>
      <div class="incident-side">
        <span class="badge ${inc.severity}">${inc.severity}</span>
        <span style="font-size:0.72rem;color:#8892a4;">${new Date(inc.time).toLocaleTimeString()}</span>
      </div>
    </div>
  `).join('');
}

function filterIncidents() {
    const severity = document.getElementById('incidentFilter').value;
    const type = document.getElementById('incidentTypeFilter').value;
    renderIncidentFeed({ severity, type });
}

function resolveIncident(id) {
    const inc = STATE.incidents.find(i => i.id === id);
    if (!inc) return;
    inc.status = 'resolved';
    renderIncidentFeed();
    renderIncidentMiniList();
    updateKPIs();
    addAuditEntry('incident', 'Dispatcher', `Incident ${id.slice(0, 6)} marked as resolved`, 'Resolved');
    showToast('Incident resolved ✓', 'success');
}

function escalateIncident(id) {
    const inc = STATE.incidents.find(i => i.id === id);
    if (!inc) return;
    const prevSev = inc.severity;
    if (prevSev === 'critical') { showToast('Already at critical severity', 'warning'); return; }
    const ladder = { low: 'medium', medium: 'high', high: 'critical' };
    inc.severity = ladder[prevSev] || 'high';
    renderIncidentFeed();
    addAuditEntry('incident', 'Dispatcher', `Incident ${id.slice(0, 6)} escalated to ${inc.severity}`, 'Escalated');
    showToast(`Incident escalated to ${inc.severity}`, 'warning');
}

function dispatchToIncident(id) {
    const inc = STATE.incidents.find(i => i.id === id);
    const avail = STATE.staff.find(s => s.status === 'available');
    if (!avail) { showToast('No available staff to dispatch', 'error'); return; }
    avail.status = 'deployed';
    avail.location = `Floor ${inc?.floor || '?'} · Room ${inc?.room || '?'}`;
    renderStaffGrid();
    updateKPIs();
    addAuditEntry('dispatch', avail.name, `Dispatched to incident ${id.slice(0, 6)} (Floor ${inc?.floor})`, 'Dispatched');
    showToast(`${avail.name} dispatched to Room ${inc?.room}`, 'info');
}

function renderIncidentMiniList() {
    const list = document.getElementById('incidentMiniList');
    if (!list) return;
    const recent = STATE.incidents.slice(0, 6);
    list.innerHTML = recent.map(inc => `
    <div class="incident-mini" onclick="navigateTo('incidents')">
      <span>${inc.icon}</span>
      <div style="flex:1">
        <div style="font-size:0.83rem;font-weight:600;">${inc.type} · Room ${inc.room}</div>
        <div style="font-size:0.72rem;color:#8892a4;">${timeAgo(inc.time)}</div>
      </div>
      <span class="badge ${inc.severity}">${inc.severity}</span>
    </div>
  `).join('');
}

// ═══ ZONE LIST ═══════════════════════════════════════════════════
function renderZoneList() {
    const list = document.getElementById('zoneList');
    if (!list) return;
    const zones = ZONES.filter(z => z.floor !== -1).slice(0, 6);
    list.innerHTML = zones.map(z => `
    <div class="zone-item">
      <span class="zone-dot ${z.type}"></span>
      <span class="zone-name">${z.name}</span>
      <span class="zone-count">${z.type !== 'clear' ? '1 alert' : 'Clear'}</span>
      <span class="badge type" style="font-size:0.65rem;">${z.type}</span>
    </div>
  `).join('');
}

// ═══ FLOOR MAP ═══════════════════════════════════════════════════
const ROOM_COLORS = { fire: '#ff3b55', medical: '#3b82f6', security: '#f5a623', utility: '#a855f7', clear: '#22c55e' };

function renderFloorMap() {
    renderFloorSelector();
    drawFloor(STATE.currentFloor);
}

function renderFloorSelector() {
    const sel = document.getElementById('floorSelector');
    if (!sel) return;
    sel.innerHTML = FLOORS.map(f => `
    <button class="floor-btn ${f === STATE.currentFloor ? 'active' : ''}" onclick="selectFloor(${f})">F${f}</button>
  `).join('');
}

function selectFloor(f) {
    STATE.currentFloor = f;
    renderFloorSelector();
    drawFloor(f);
}

function drawFloor(floor) {
    const svg = document.getElementById('hotelMap');
    if (!svg) return;

    // Generate rooms for this floor
    const rooms = [];
    const cols = 6, rows = 4;
    const pw = 700, ph = 420;
    const margin = 30;
    const cellW = (pw - margin * 2) / cols;
    const cellH = (ph - margin * 2 - 30) / rows;

    // Determine which rooms have incidents
    const floorIncidents = STATE.incidents.filter(i => i.floor === floor && i.status !== 'resolved');

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const room = floor * 100 + (r * cols + c + 1);
            const inc = floorIncidents.find(i => parseInt(i.room) === room);
            const status = inc ? inc.type.toLowerCase() : 'clear';
            rooms.push({
                room, status,
                x: margin + c * cellW + 4,
                y: margin + 30 + r * cellH + 4,
                w: cellW - 8,
                h: cellH - 8,
                type: inc?.type || null,
            });
        }
    }

    // Corridor rooms (special)
    const specialZones = [
        { label: 'Stairwell', x: margin, y: margin, w: 80, h: 26, status: 'clear' },
        { label: 'Elevator', x: margin + 90, y: margin, w: 80, h: 26, status: 'clear' },
        { label: 'Reception', x: margin + 180, y: margin, w: 100, h: 26, status: floor === 1 ? 'fire' : 'clear' },
    ];

    svg.innerHTML = `
    <!-- Background -->
    <rect width="700" height="420" rx="8" fill="#0a0e16"/>
    <!-- Floor label -->
    <text x="14" y="24" fill="#8892a4" font-size="13" font-family="Inter,sans-serif" font-weight="700">FLOOR ${floor}</text>

    <!-- Corridor -->
    <rect x="${margin}" y="${margin + 28}" width="${pw - margin * 2}" height="8" rx="3" fill="rgba(255,255,255,0.06)"/>

    ${specialZones.map(z => `
      <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="4"
            fill="${ROOM_COLORS[z.status]}22"
            stroke="${ROOM_COLORS[z.status]}"
            stroke-width="1" class="map-zone" onclick="showZoneDetail('${z.label}','${z.status}','${floor}')"/>
      <text x="${z.x + z.w / 2}" y="${z.y + 17}" text-anchor="middle" class="map-zone-label">${z.label}</text>
    `).join('')}

    ${rooms.map(r => {
        const isAlert = r.status !== 'clear';
        const fill = ROOM_COLORS[r.status];
        const pulse = isAlert ? `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="6" fill="${fill}" opacity="0.12">
        <animate attributeName="opacity" values="0.12;0.25;0.12" dur="1.5s" repeatCount="indefinite"/>
      </rect>` : '';
        return `
        <g class="map-zone" onclick="showZoneDetail('Room ${r.room}','${r.status}','${floor}','${r.type || ''}')">
          <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="6"
                fill="${fill}18" stroke="${fill}" stroke-width="${isAlert ? 2 : 1}" opacity="${isAlert ? 1 : 0.6}"/>
          ${pulse}
          <text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 1}" text-anchor="middle" dominant-baseline="middle"
                fill="${isAlert ? '#fff' : 'rgba(255,255,255,0.4)'}"
                font-size="9" font-family="Inter,sans-serif" font-weight="${isAlert ? 700 : 500}">${r.room}</text>
          ${isAlert ? `<text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 12}" text-anchor="middle" fill="${fill}" font-size="7" font-family="Inter,sans-serif">${r.type?.toUpperCase() || ''}</text>` : ''}
        </g>
      `;
    }).join('')}
  `;
}

function showZoneDetail(name, status, floor, type = '') {
    const panel = document.getElementById('zoneDetailPanel');
    if (!panel) return;
    const color = ROOM_COLORS[status] || '#8892a4';
    const relIncs = STATE.incidents.filter(i => {
        return i.floor === parseInt(floor) && i.status !== 'resolved' && (!type || i.type.toLowerCase() === type.toLowerCase());
    });

    panel.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <div style="width:12px;height:12px;border-radius:50%;background:${color};box-shadow:0 0 8px ${color};"></div>
        <span style="font-weight:700;font-size:0.95rem;">${name}</span>
      </div>
      <div class="badge ${status === 'clear' ? 'low' : status === 'fire' ? 'critical' : 'high'}" style="width:fit-content;">${status.toUpperCase()}</div>
      <div style="font-size:0.8rem;color:#8892a4;">Floor: <strong style="color:#f0f4ff;">${floor}</strong></div>
      ${type ? `<div style="font-size:0.8rem;color:#8892a4;">Alert Type: <strong style="color:${color};">${type}</strong></div>` : ''}
      ${relIncs.length > 0 ? `
        <div style="font-size:0.8rem;font-weight:600;margin-top:4px;">Active Incidents (${relIncs.length})</div>
        ${relIncs.map(i => `
          <div style="padding:8px 12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:8px;font-size:0.77rem;">
            ${i.icon} ${i.type} · Room ${i.room} <span class="badge ${i.severity}" style="margin-left:6px;">${i.severity}</span>
          </div>
        `).join('')}
      ` : `<div style="font-size:0.8rem;color:#4a5568;">No active incidents in this zone.</div>`}
      <button class="btn-sm dispatch" style="margin-top:6px;" onclick="dispatchToZone('${floor}')">👮 Dispatch to Zone</button>
    </div>
  `;
}

function dispatchToZone(floor) {
    const avail = STATE.staff.find(s => s.status === 'available');
    if (!avail) { showToast('No available staff', 'error'); return; }
    avail.status = 'deployed';
    avail.location = `Floor ${floor}`;
    updateKPIs();
    addAuditEntry('dispatch', avail.name, `Dispatched to Floor ${floor}`, 'Dispatched');
    showToast(`${avail.name} dispatched to Floor ${floor}`, 'info');
}

// ═══ STAFF ═══════════════════════════════════════════════════════
function generateStaff() {
    STATE.staff = STAFF_NAMES.map((name, i) => {
        const role = ROLES[i % ROLES.length];
        const status = STATUS_OPTS[i % 3];
        return {
            id: uid(), name, role, status,
            location: status === 'deployed' ? `Floor ${rand(1, 8)}` : status === 'available' ? 'Standby' : 'Off Premises',
            avatar: initials(name),
            color: ROLE_COLORS[role],
        };
    });
}

function renderStaffGrid(filter = {}) {
    const grid = document.getElementById('staffGrid');
    if (!grid) return;

    let items = [...STATE.staff];
    if (filter.role && filter.role !== 'all') {
        items = items.filter(s => s.role.toLowerCase() === filter.role);
    }
    if (filter.status && filter.status !== 'all') {
        items = items.filter(s => s.status === filter.status);
    }

    const label = document.getElementById('staffCountLabel');
    if (label) label.textContent = `${items.length} of ${STATE.staff.length} staff shown`;

    grid.innerHTML = items.map(s => `
    <div class="staff-card" id="staff-${s.id}">
      <div class="staff-avatar-row">
        <div class="staff-avatar" style="background:linear-gradient(135deg,${s.color}88,${s.color}44);">
          ${s.avatar}
        </div>
        <div>
          <div class="staff-name">${s.name}</div>
          <div class="staff-role" style="color:${s.color};">${s.role}</div>
        </div>
      </div>
      <div class="staff-status-row">
        <div class="staff-status">
          <div class="s-dot ${s.status}"></div>
          <span style="color:${s.status === 'available' ? '#22c55e' : s.status === 'deployed' ? '#f5a623' : '#8892a4'}">
            ${s.status.charAt(0).toUpperCase() + s.status.slice(1)}
          </span>
        </div>
        <div class="staff-location">📍 ${s.location}</div>
      </div>
      <div style="display:flex;gap:6px;margin-top:4px;">
        ${s.status === 'available'
            ? `<button class="btn-sm dispatch" onclick="dispatchStaff('${s.id}')">Dispatch</button>`
            : s.status === 'deployed'
                ? `<button class="btn-sm resolve" onclick="recallStaff('${s.id}')">Recall</button>`
                : ''
        }
        <button class="btn-sm" onclick="contactStaff('${s.name}')">📡 Radio</button>
      </div>
    </div>
  `).join('');
}

function filterStaff() {
    const role = document.getElementById('staffRoleFilter').value;
    const status = document.getElementById('staffStatusFilter').value;
    renderStaffGrid({ role, status });
}

function dispatchStaff(id) {
    const s = STATE.staff.find(st => st.id === id);
    if (!s) return;
    s.status = 'deployed';
    s.location = `Floor ${rand(1, 8)}`;
    renderStaffGrid();
    updateKPIs();
    addAuditEntry('dispatch', s.name, `${s.name} dispatched to ${s.location}`, 'Dispatched');
    showToast(`${s.name} dispatched ✓`, 'info');
}

function recallStaff(id) {
    const s = STATE.staff.find(st => st.id === id);
    if (!s) return;
    s.status = 'available';
    s.location = 'Standby';
    renderStaffGrid();
    updateKPIs();
    addAuditEntry('dispatch', s.name, `${s.name} recalled from duty`, 'Recalled');
    showToast(`${s.name} recalled ✓`, 'success');
}

function contactStaff(name) {
    const msg = `Dispatch → ${name}: Please report current status.`;
    addRadioMsg(msg, 'outgoing', 'CH-3 Management');
    if (STATE.activeSection !== 'comms') navigateTo('comms');
    showToast(`Radio contact sent to ${name}`, 'info');
}

// ═══ GUESTS ══════════════════════════════════════════════════════
function generateGuests(count = 40) {
    STATE.guests = [];
    for (let i = 0; i < count; i++) {
        const floor = rand(1, 8);
        const room = `${floor}${String(rand(1, 30)).padStart(2, '0')}`;
        const checkin = new Date(Date.now() - rand(0, 7) * 86400000);
        STATE.guests.push({
            id: uid(), room, floor,
            name: `${pick(GUEST_FIRST)} ${pick(GUEST_LAST)}`,
            checkin: checkin.toLocaleDateString(),
            status: pick(GUEST_STATUS),
            needs: pick(SPECIAL_NEEDS),
        });
    }
}

function renderGuestTable(filter = {}) {
    const tbody = document.getElementById('guestTableBody');
    if (!tbody) return;

    let items = [...STATE.guests];
    if (filter.floor && filter.floor !== 'all') {
        items = items.filter(g => g.floor === parseInt(filter.floor));
    }
    if (filter.status && filter.status !== 'all') {
        items = items.filter(g => g.status === filter.status);
    }

    tbody.innerHTML = items.map(g => `
    <tr>
      <td><strong>${g.room}</strong></td>
      <td>${g.name}</td>
      <td>
        <span class="badge type">F${g.floor}</span>
      </td>
      <td style="color:#8892a4;font-size:0.78rem;">${g.checkin}</td>
      <td><span class="guest-status ${g.status}">${g.status.charAt(0).toUpperCase() + g.status.slice(1)}</span></td>
      <td style="font-size:0.75rem;color:${g.needs !== 'None' ? '#f5a623' : '#4a5568'};">${g.needs}</td>
      <td>
        <div style="display:flex;gap:6px;">
          <button class="btn-sm resolve" onclick="markGuestSafe('${g.id}')">Mark Safe</button>
          <button class="btn-sm escalate" onclick="markGuestEvacuated('${g.id}')">Evacuate</button>
        </div>
      </td>
    </tr>
  `).join('');

    renderGuestSummary();
}

function renderGuestSummary() {
    const pills = document.getElementById('guestSummaryPills');
    if (!pills) return;
    const counts = { safe: 0, evacuated: 0, checkedin: 0, unaccounted: 0 };
    STATE.guests.forEach(g => counts[g.status]++);
    pills.innerHTML = Object.entries(counts).map(([k, v]) =>
        `<span class="summary-pill" style="color:${k === 'safe' ? '#22c55e' : k === 'evacuated' ? '#f5a623' : k === 'unaccounted' ? '#ff3b55' : '#3b82f6'}">${v} ${k}</span>`
    ).join('');
}

function filterGuests() {
    const floor = document.getElementById('guestFloorFilter').value;
    const status = document.getElementById('guestStatusFilter').value;
    renderGuestTable({ floor, status });
}

function markGuestSafe(id) {
    const g = STATE.guests.find(x => x.id === id);
    if (!g) return;
    g.status = 'safe';
    renderGuestTable();
    updateKPIs();
    showToast(`${g.name} marked safe`, 'success');
}

function markGuestEvacuated(id) {
    const g = STATE.guests.find(x => x.id === id);
    if (!g) return;
    g.status = 'evacuated';
    renderGuestTable();
    updateKPIs();
    addAuditEntry('incident', 'Staff', `${g.name} in Room ${g.room} evacuated`, 'Evacuated');
    showToast(`${g.name} marked as evacuated`, 'warning');
}

// ═══ COMMUNICATIONS ═══════════════════════════════════════════════
function addRadioMsg(text, direction = 'incoming', channel = 'CH-1 Security') {
    const log = document.getElementById('radioLog');
    if (!log) return;

    const msg = document.createElement('div');
    msg.className = `radio-msg ${direction}`;
    msg.innerHTML = `
    <div class="rm-header">
      <span class="rm-channel">${channel}</span>
      <span>${direction === 'outgoing' ? '👤 You' : '📡 ' + pick(STAFF_NAMES)}</span>
      <span style="margin-left:auto;">${nowStr()}</span>
    </div>
    <div>${text}</div>
  `;
    log.appendChild(msg);
    log.scrollTop = log.scrollHeight;

    STATE.radioMessages.push({ text, direction, channel, time: Date.now() });
    addAuditEntry('comms', direction === 'outgoing' ? 'Dispatcher' : 'Staff', text, 'Transmitted');
}

function sendRadioMessage(e) {
    if (e.key !== 'Enter' && e.type !== 'click') return;
    const input = document.getElementById('radioMessage');
    const channel = document.getElementById('radioChannel').value;
    const text = input?.value?.trim();
    if (!text) return;
    addRadioMsg(text, 'outgoing', channel);
    input.value = '';
}

function sendBroadcast() {
    const msg = document.getElementById('broadcastMsg').value.trim();
    if (!msg) { showToast('Please enter a broadcast message', 'warning'); return; }

    const priority = document.getElementById('broadcastPriority').value;
    const targets = [];
    if (document.getElementById('cbAllStaff').checked) targets.push('All Staff');
    if (document.getElementById('cbGuests').checked) targets.push('Guests');
    if (document.getElementById('cbSecurity').checked) targets.push('Security');
    if (document.getElementById('cbMedical').checked) targets.push('Medical');

    const hist = document.getElementById('broadcastHistory');
    const item = document.createElement('div');
    item.className = 'broadcast-item';
    item.innerHTML = `
    <div class="bi-header">
      <span class="badge ${priority}">${priority.toUpperCase()}</span>
      <span>→ ${targets.join(', ') || 'No targets'}</span>
      <span style="margin-left:auto;">${nowStr()}</span>
    </div>
    <div style="font-size:0.8rem;">${msg}</div>
  `;
    hist.prepend(item);

    document.getElementById('broadcastMsg').value = '';
    addAuditEntry('comms', 'Dispatcher', `Broadcast sent: "${msg.slice(0, 40)}…"`, 'Broadcast');
    showToast('Broadcast sent ✓', 'success');
}

// Simulate incoming radio traffic
function simulateIncomingRadio() {
    const messages = [
        'Floor 3 clear, no casualties found.',
        'Medical team en route to lobby.',
        'Room 405 guest requires assistance.',
        'Security perimeter secured on B1.',
        'Fire door on west stairwell jammed — engineering required.',
        'Guest count complete for Floor 2: 8 persons accounted for.',
        'Paramedics arrived at main entrance.',
        'Requesting additional staff to evacuation point Alpha.',
        'CCTV camera on Floor 6 offline — investigating.',
        'Backup power restored to east wing.',
    ];
    setInterval(() => {
        if (Math.random() > 0.4) {
            addRadioMsg(pick(messages), 'incoming', pick(['CH-1 Security', 'CH-2 Medical', 'CH-4 Engineering']));
        }
    }, 6000);
}

// ═══ AUDIT LOG ═══════════════════════════════════════════════════
function addAuditEntry(type, actor, desc, outcome) {
    STATE.auditLog.unshift({
        id: uid(),
        timestamp: new Date().toLocaleString(),
        type, actor, desc, outcome,
    });
    if (STATE.auditLog.length > 200) STATE.auditLog.pop();
}

function renderAuditTable(filter = {}) {
    const tbody = document.getElementById('auditTableBody');
    if (!tbody) return;

    let items = [...STATE.auditLog];
    const q = document.getElementById('auditSearch')?.value?.toLowerCase() || '';
    const typeF = document.getElementById('auditTypeFilter')?.value || 'all';

    if (q) items = items.filter(a => a.desc.toLowerCase().includes(q) || a.actor.toLowerCase().includes(q));
    if (typeF !== 'all') items = items.filter(a => a.type === typeF);

    tbody.innerHTML = items.map(a => `
    <tr>
      <td style="font-family:'JetBrains Mono',monospace;font-size:0.74rem;color:#8892a4;white-space:nowrap;">${a.timestamp}</td>
      <td><span class="badge type">${a.type}</span></td>
      <td style="font-weight:600;font-size:0.82rem;">${a.actor}</td>
      <td style="font-size:0.8rem;color:#c8d4e0;">${a.desc}</td>
      <td><span class="badge ${a.outcome === 'Resolved' || a.outcome === 'Recalled' ? 'low' : a.outcome === 'Escalated' ? 'critical' : 'type'}">${a.outcome}</span></td>
    </tr>
  `).join('');
}

function filterAudit() { renderAuditTable(); }

function exportAuditLog() {
    const headers = ['Timestamp', 'Type', 'Actor', 'Description', 'Outcome'];
    const rows = STATE.auditLog.map(a =>
        [a.timestamp, a.type, a.actor, `"${a.desc.replace(/"/g, '""')}"`, a.outcome].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `AERCC_Audit_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Audit log exported ✓', 'success');
}

// ═══ EMERGENCY BANNER ════════════════════════════════════════════
function declareEmergency() {
    STATE.emergencyDeclared = true;
    const banner = document.getElementById('alertBanner');
    banner.classList.remove('hidden');
    document.querySelector('.status-dot').className = 'status-dot danger';
    document.getElementById('systemStatusText').textContent = 'EMERGENCY ACTIVE';
    addAuditEntry('system', 'Dispatch Chief', 'EMERGENCY DECLARED — All staff alerted', 'Critical');
    showToast('Emergency declared! All staff alerted.', 'error', 5000);

    // Force a critical incident
    STATE.incidents.unshift({
        id: uid(), type: 'Security', icon: '🚨',
        severity: 'critical', floor: rand(1, 8), room: `${rand(1, 8)}${rand(10, 30)}`,
        desc: 'Mass emergency declared by Dispatch Chief. Full evacuation protocol initiated.',
        time: Date.now(), status: 'active',
    });
    renderIncidentFeed();
    renderIncidentMiniList();
    updateKPIs();
}

function dismissAlert() {
    document.getElementById('alertBanner').classList.add('hidden');
    STATE.emergencyDeclared = false;
    document.querySelector('.status-dot').className = 'status-dot';
    document.getElementById('systemStatusText').textContent = 'System Online';
}

// ═══ CHARTS (Canvas-based) ═══════════════════════════════════════
function drawBarChart(canvasId, labels, data, colors) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width = canvas.offsetWidth;
    const H = canvas.height = canvas.offsetHeight;
    ctx.clearRect(0, 0, W, H);

    const pd = 40, pd2 = 20;
    const cW = W - pd - pd2;
    const cH = H - pd - pd2;
    const max = Math.max(...data, 1);
    const bW = (cW / data.length) * 0.65;
    const gap = (cW / data.length) * 0.35;

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const y = pd + (cH / 4) * i;
        ctx.beginPath(); ctx.moveTo(pd, y); ctx.lineTo(W - pd2, y); ctx.stroke();
    }

    data.forEach((val, i) => {
        const bH = (val / max) * cH;
        const x = pd + i * (cW / data.length) + gap / 2;
        const y = pd + cH - bH;
        const color = colors[i % colors.length];

        // Glow
        ctx.shadowColor = color; ctx.shadowBlur = 10;
        const grad = ctx.createLinearGradient(x, y, x, pd + cH);
        grad.addColorStop(0, color + 'DD');
        grad.addColorStop(1, color + '33');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, bW, bH, 4);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Label
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.font = '10px Inter';
        ctx.textAlign = 'center';
        ctx.fillText(labels[i], x + bW / 2, pd + cH + 14);

        // Value
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.font = 'bold 10px Inter';
        ctx.fillText(val, x + bW / 2, y - 4);
    });
}

function drawLineChart(canvasId, labels, datasets) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width = canvas.offsetWidth;
    const H = canvas.height = canvas.offsetHeight;
    ctx.clearRect(0, 0, W, H);

    const pd = 40, pd2 = 20;
    const cW = W - pd - pd2;
    const cH = H - pd - pd2;
    const all = datasets.flatMap(d => d.data);
    const max = Math.max(...all, 1);

    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const y = pd + (cH / 4) * i;
        ctx.beginPath(); ctx.moveTo(pd, y); ctx.lineTo(W - pd2, y); ctx.stroke();
    }

    // X labels
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.font = '9px Inter';
    ctx.textAlign = 'center';
    labels.forEach((lbl, i) => {
        const x = pd + (i / (labels.length - 1)) * cW;
        ctx.fillText(lbl, x, H - 8);
    });

    datasets.forEach(ds => {
        const pts = ds.data.map((v, i) => ({
            x: pd + (i / (ds.data.length - 1)) * cW,
            y: pd + cH - (v / max) * cH,
        }));

        // Line
        ctx.shadowColor = ds.color; ctx.shadowBlur = 12;
        ctx.strokeStyle = ds.color;
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.stroke();

        // Fill under
        ctx.shadowBlur = 0;
        const grad = ctx.createLinearGradient(0, pd, 0, pd + cH);
        grad.addColorStop(0, ds.color + '55');
        grad.addColorStop(1, ds.color + '00');
        ctx.fillStyle = grad;
        ctx.beginPath();
        pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.lineTo(pts[pts.length - 1].x, pd + cH);
        ctx.lineTo(pts[0].x, pd + cH);
        ctx.closePath(); ctx.fill();

        // Dots
        pts.forEach(p => {
            ctx.shadowColor = ds.color; ctx.shadowBlur = 8;
            ctx.fillStyle = ds.color;
            ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill();
            ctx.shadowBlur = 0;
        });
    });
}

function drawDonutChart(canvasId, segments) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width = canvas.offsetWidth;
    const H = canvas.height = canvas.offsetHeight;
    ctx.clearRect(0, 0, W, H);

    const cx = W / 2, cy = H / 2, r = Math.min(W, H) / 2 - 20, ir = r * 0.58;
    const total = segments.reduce((s, x) => s + x.value, 0);
    let start = -Math.PI / 2;

    segments.forEach(seg => {
        const angle = (seg.value / total) * Math.PI * 2;
        ctx.shadowColor = seg.color; ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, start, start + angle);
        ctx.closePath();
        ctx.fillStyle = seg.color + 'CC';
        ctx.fill();
        ctx.shadowBlur = 0;

        // Cutout
        ctx.beginPath();
        ctx.arc(cx, cy, ir, 0, Math.PI * 2);
        ctx.fillStyle = '#0d1117';
        ctx.fill();

        start += angle;
    });
}

function renderCharts() {
    // Bar — incidents by type
    drawBarChart('typeChart',
        INCIDENT_TYPES,
        INCIDENT_TYPES.map(() => rand(2, 18)),
        ['#ff3b55', '#3b82f6', '#f5a623', '#a855f7', '#22c55e']
    );

    // Line — response time trend
    const hours = Array.from({ length: 12 }, (_, i) => `${i + 7}:00`);
    drawLineChart('responseChart', hours, [{
        data: hours.map(() => rand(25, 90)),
        color: '#00dca8',
    }]);

    // Staff Performance bar
    drawBarChart('staffChart',
        STATE.staff.slice(0, 8).map(s => s.name.split(' ')[0]),
        Array.from({ length: 8 }, () => rand(3, 30)),
        ['#3b82f6', '#00dca8', '#f5a623', '#ff3b55', '#a855f7', '#22c55e', '#3b82f6', '#00dca8']
    );

    // Donut
    drawDonutChart('donutChart', [
        { value: 87, color: '#00dca8' },
        { value: 9, color: '#f5a623' },
        { value: 4, color: '#ff3b55' },
    ]);

    // Timeline
    renderTimelineChart();

    // Heatmap
    renderHeatmap();
}

function renderTimelineChart() {
    const canvas = document.getElementById('timelineChart');
    if (!canvas) return;
    const n = STATE.chartMode === 'hour' ? 12 : STATE.chartMode === 'day' ? 24 : 7;
    const labels = STATE.chartMode === 'hour'
        ? Array.from({ length: n }, (_, i) => `${i * 5}m`)
        : STATE.chartMode === 'day'
            ? Array.from({ length: n }, (_, i) => `${i}:00`)
            : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    drawLineChart('timelineChart', labels, [
        { data: Array.from({ length: n }, () => rand(0, 10)), color: '#ff3b55' },
        { data: Array.from({ length: n }, () => rand(0, 6)), color: '#00dca8' },
    ]);
}

function switchChart(mode) {
    STATE.chartMode = mode;
    document.querySelectorAll('.chart-controls .chip').forEach(c => c.classList.remove('active'));
    document.getElementById(`chart${mode.charAt(0).toUpperCase() + mode.slice(1)}`).classList.add('active');
    renderTimelineChart();
}

function renderHeatmap() {
    const container = document.getElementById('heatmapContainer');
    if (!container) return;
    const hours = [6, 8, 10, 12, 14, 16, 18, 20, 22];
    const floors = [1, 2, 3, 4, 5, 6, 7, 8];

    let html = `<table class="heatmap-table"><thead><tr><th>Floor</th>`;
    hours.forEach(h => { html += `<th>${h}:00</th>`; });
    html += `</tr></thead><tbody>`;

    floors.forEach(f => {
        html += `<tr><td style="font-weight:700;color:#8892a4;">F${f}</td>`;
        hours.forEach(() => {
            const val = rand(0, 5);
            const alpha = val / 5;
            const color = val === 0 ? 'rgba(34,197,94,0.15)'
                : val < 2 ? 'rgba(245,166,35,0.3)'
                    : val < 4 ? 'rgba(255,140,66,0.5)'
                        : 'rgba(255,59,85,0.7)';
            html += `<td><div class="heatmap-cell" style="background:${color};color:${val > 0 ? 'white' : 'rgba(255,255,255,0.3)'};">${val || ''}</div></td>`;
        });
        html += `</tr>`;
    });
    html += `</tbody></table>`;
    container.innerHTML = html;
}

// ═══ MODAL ═══════════════════════════════════════════════════════
function openNewIncidentModal() {
    document.getElementById('incidentModal').classList.add('open');
}
function closeNewIncidentModal() {
    document.getElementById('incidentModal').classList.remove('open');
}
function closeModal(e) {
    if (e.target === document.getElementById('incidentModal')) closeNewIncidentModal();
}

function submitNewIncident() {
    const type = document.getElementById('newIncidentType').value;
    const floor = parseInt(document.getElementById('newIncidentFloor').value);
    const room = document.getElementById('newIncidentRoom').value || `${floor}${rand(10, 30)}`;
    const sev = document.getElementById('newIncidentSeverity').value;
    const desc = document.getElementById('newIncidentDesc').value || DESCRIPTIONS[type];

    const inc = {
        id: uid(), type, icon: INCIDENT_TYPE_ICONS[type],
        severity: sev, floor, room, desc,
        time: Date.now(), status: 'active',
    };
    STATE.incidents.unshift(inc);
    closeNewIncidentModal();
    renderIncidentFeed();
    renderIncidentMiniList();
    updateKPIs();
    addAuditEntry('incident', 'Dispatcher', `New ${type} incident reported in Room ${room}, Floor ${floor}`, 'Logged');
    showToast(`${type} incident reported in Room ${room} ✓`, 'warning');
}

// ═══ LIVE SIMULATION ══════════════════════════════════════════════
function startSimulation() {
    // Periodic new incident
    setInterval(() => {
        if (Math.random() > 0.6) {
            const type = pick(INCIDENT_TYPES);
            const floor = pick(FLOORS);
            const room = `${floor}${String(rand(1, 30)).padStart(2, '0')}`;
            const sev = Math.random() > 0.8 ? 'critical' : pick(SEVERITIES);
            const inc = {
                id: uid(), type, icon: INCIDENT_TYPE_ICONS[type],
                severity: sev, floor, room, desc: DESCRIPTIONS[type],
                time: Date.now(), status: 'active',
            };
            STATE.incidents.unshift(inc);
            if (STATE.incidents.length > 30) STATE.incidents.pop();

            if (STATE.activeSection === 'incidents') renderIncidentFeed();
            renderIncidentMiniList();
            updateKPIs();

            if (sev === 'critical') {
                showToast(`🚨 NEW ${type.toUpperCase()} INCIDENT — Room ${room}`, 'error', 5000);
                addAuditEntry('incident', 'System', `Auto-detected ${type} in Room ${room}`, 'Logged');
            }
        }
    }, 12000);

    // Auto-resolve old incidents
    setInterval(() => {
        const active = STATE.incidents.filter(i => i.status === 'active' && i.severity !== 'critical');
        if (active.length > 3 && Math.random() > 0.5) {
            const inc = pick(active);
            inc.status = 'resolved';
            if (STATE.activeSection === 'incidents') renderIncidentFeed();
            updateKPIs();
        }
    }, 18000);

    // Random guest status change
    setInterval(() => {
        const g = pick(STATE.guests.filter(g => g.status === 'checkedin'));
        if (g && Math.random() > 0.7) {
            g.status = 'safe';
            if (STATE.activeSection === 'guests') renderGuestTable();
            updateKPIs();
        }
    }, 15000);
}

// ═══ GLOBAL SEARCH ═══════════════════════════════════════════════
document.getElementById('globalSearch').addEventListener('input', function () {
    const q = this.value.toLowerCase().trim();
    if (!q) return;

    const matchedInc = STATE.incidents.find(i =>
        i.type.toLowerCase().includes(q) || i.room.includes(q)
    );
    const matchedStaff = STATE.staff.find(s => s.name.toLowerCase().includes(q));

    if (matchedInc) { navigateTo('incidents'); return; }
    if (matchedStaff) { navigateTo('staff'); return; }
});

// ═══ INIT ════════════════════════════════════════════════════════
function init() {
    generateIncidents(14);
    generateStaff();
    generateGuests(48);

    // Seed audit log
    for (let i = 0; i < 20; i++) {
        const types = ['incident', 'dispatch', 'comms', 'system'];
        const descs = [
            'Incident report auto-generated by sensor array',
            'Staff member dispatched to east wing',
            'Emergency broadcast sent to all floors',
            'System health check completed — all nominal',
            'CCTV override initiated on Floor 5',
            'Manual evacuation confirmed for Room group 3xx',
            'Backup communication channel activated',
        ];
        STATE.auditLog.push({
            id: uid(),
            timestamp: new Date(Date.now() - rand(0, 3600000)).toLocaleString(),
            type: pick(types), actor: pick(ACTOR_NAMES),
            desc: pick(descs), outcome: pick(OUTCOMES),
        });
    }

    // Render initial
    updateKPIs();
    renderIncidentMiniList();
    renderZoneList();
    renderStaffGrid();
    renderGuestTable();
    renderIncidentFeed();

    // Seed radio messages
    const seedMsgs = [
        'All units please confirm floor status.',
        'Medical bay is fully operational.',
        'Security sweep complete on B1 level.',
        'Fire suppression system tested — OK.',
        'Guest transport confirmed to safe assembly point.',
    ];
    seedMsgs.forEach((m, i) => {
        setTimeout(() => addRadioMsg(m, i % 2 === 0 ? 'incoming' : 'outgoing', pick(['CH-1 Security', 'CH-2 Medical'])), i * 200);
    });

    // Render timeline chart immediately (small delay for layout)
    setTimeout(renderTimelineChart, 300);

    startClock();
    startSimulation();
    simulateIncomingRadio();

    showToast('AERCC System Online — All modules active ✓', 'success', 4000);
}

// Canvas resize handler
window.addEventListener('resize', () => {
    if (STATE.activeSection === 'analytics') renderCharts();
    if (STATE.activeSection === 'dashboard') renderTimelineChart();
});

// Boot
document.addEventListener('DOMContentLoaded', init);
