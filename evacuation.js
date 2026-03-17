'use strict';

const API = 'http://localhost:5000/api';

let currentFloor = 1;
let zoomScale = 1;
let incidents = [];

const FLOOR_NAMES = {
    1: 'Ground Floor', 2: 'First Floor', 3: 'Second Floor', 4: 'Third Floor',
    5: 'Fourth Floor', 6: 'Fifth Floor', 7: 'Sixth Floor', 8: 'Penthouse',
};

// Per-floor exit + assembly config
const FLOOR_CFG = {
    1: {
        exits: [
            { x: 44, y: 260, label: 'Main Exit', desc: 'Primary entrance exit' },
            { x: 836, y: 260, label: 'Side Exit', desc: 'East wing emergency exit' },
            { x: 440, y: 494, label: 'Rear Exit', desc: 'Service corridor exit' },
        ],
        assembly: { x: 440, y: 28, label: 'Assembly A', desc: 'Front car park — capacity 300' },
        specials: [
            { x: 44, y: 44, w: 170, h: 90, label: 'Lobby' },
            { x: 666, y: 44, w: 170, h: 90, label: 'Restaurant' },
        ],
    },
};
for (let f = 2; f <= 8; f++) {
    FLOOR_CFG[f] = {
        exits: [
            { x: 44, y: 260, label: 'Stair Exit', desc: 'Main stairwell — always accessible' },
            { x: 836, y: 260, label: 'Fire Exit', desc: 'East fire exit — alarmed door' },
        ],
        assembly: { x: 440, y: 28, label: `Assembly ${f}`, desc: `Muster point Floor ${f}` },
        specials: [],
    };
}
FLOOR_CFG[3].specials = [
    { x: 44, y: 44, w: 150, h: 90, label: 'Spa' },
    { x: 686, y: 44, w: 150, h: 90, label: 'Gym' },
];
FLOOR_CFG[8].specials = [
    { x: 44, y: 44, w: 260, h: 90, label: 'Penthouse Suite' },
];

// ── Theme ─────────────────────────────────────────────────
function toggleTheme() {
    const html = document.documentElement;
    const next = html.dataset.theme === 'dark' ? 'light' : 'dark';
    html.dataset.theme = next;
    localStorage.setItem('aercc-theme', next);
    redrawMap();
}
(function applyTheme() {
    const t = localStorage.getItem('aercc-theme');
    if (t) document.documentElement.dataset.theme = t;
})();

// ── Clock ─────────────────────────────────────────────────
setInterval(() => {
    document.getElementById('clock').textContent =
        new Date().toLocaleTimeString('en-US', { hour12: false });
}, 1000);

// ── Zoom ──────────────────────────────────────────────────
function changeZoom(delta) {
    zoomScale = Math.min(2.4, Math.max(0.5, zoomScale + delta));
    document.getElementById('evMap').style.transform =
        `scale(${zoomScale})`;
}
function resetZoom() {
    zoomScale = 1;
    document.getElementById('evMap').style.transform = 'scale(1)';
}

// ── Floor buttons ─────────────────────────────────────────
function buildFloorList() {
    const container = document.getElementById('floorList');
    container.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8].map(f => {
        const floorIncs = incidents.filter(
            i => Number(i.floor) === f && i.status !== 'resolved'
        );
        return `
      <div class="floor-item ${f === currentFloor ? 'active' : ''}"
        onclick="selectFloor(${f})">
        <span>Floor ${f} — ${FLOOR_NAMES[f].split(' ')[0]}</span>
        ${floorIncs.length
                ? `<span class="floor-alert-dot"></span>` : ''}
      </div>`;
    }).join('');
}

function selectFloor(f) {
    currentFloor = f;
    document.getElementById('mapHeading').textContent =
        `Floor ${f} — ${FLOOR_NAMES[f]}`;
    buildFloorList();
    updateFloorStats();
    redrawMap();
    document.getElementById('detailBody').innerHTML =
        `<p class="detail-hint">Click any room or zone on the map.</p>`;
}

// ── Floor stats ───────────────────────────────────────────
function updateFloorStats() {
    const cfg = FLOOR_CFG[currentFloor];
    const floorIncs = incidents.filter(
        i => Number(i.floor) === currentFloor && i.status !== 'resolved'
    );

    document.getElementById('fsRooms').textContent = 15;
    document.getElementById('fsOccupied').textContent = 8 + currentFloor * 3;
    document.getElementById('fsExits').textContent = cfg.exits.length;

    const alertEl = document.getElementById('fsAlerts');
    alertEl.textContent = floorIncs.length || 'None';
    alertEl.className =
        'alert-val' + (floorIncs.length ? ' has-alerts' : '');

    const chip = document.getElementById('statusChip');
    const anyAlerts = incidents.some(i => i.status !== 'resolved');
    chip.textContent = anyAlerts
        ? `⚠ ${incidents.filter(i => i.status !== 'resolved').length} ALERT(S)`
        : '● ALL CLEAR';
    chip.className = 'status-chip' + (anyAlerts ? ' danger' : '');
}

// ── Main SVG draw ─────────────────────────────────────────
function redrawMap() {
    const svg = document.getElementById('evMap');
    const cfg = FLOOR_CFG[currentFloor];
    const isDark = document.documentElement.dataset.theme !== 'light';

    const showRoutes = document.getElementById('showRoutes').checked;
    const showAlerts = document.getElementById('showAlerts').checked;
    const showNumbers = document.getElementById('showNumbers').checked;

    const floorIncs = incidents.filter(
        i => Number(i.floor) === currentFloor && i.status !== 'resolved'
    );

    // Room grid: 5 cols × 3 rows
    const rooms = [];
    const rw = 68, rh = 80, gapX = 18, gapY = 16;
    const gx = 242, gy = 148;

    for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 5; c++) {
            const num = currentFloor * 100 + r * 5 + c + 1;
            const inc = floorIncs.find(
                i => parseInt(i.room) === num || i.room === String(num)
            );
            rooms.push({
                num, inc,
                type: inc ? inc.type.toLowerCase() : 'clear',
                x: gx + c * (rw + gapX),
                y: gy + r * (rh + gapY),
            });
        }
    }

    // Colors — theme-aware
    const FILL = isDark
        ? {
            clear: 'rgba(34,197,94,0.09)', fire: 'rgba(240,58,58,0.18)',
            medical: 'rgba(59,130,246,0.18)', security: 'rgba(245,166,35,0.18)'
        }
        : {
            clear: 'rgba(22,163,74,0.08)', fire: 'rgba(200,30,30,0.12)',
            medical: 'rgba(37,99,235,0.12)', security: 'rgba(180,120,0,0.12)'
        };

    const STROKE = isDark
        ? {
            clear: 'rgba(34,197,94,0.38)', fire: '#f03a3a',
            medical: '#3b82f6', security: '#f5a623'
        }
        : {
            clear: 'rgba(22,163,74,0.38)', fire: '#c41e1e',
            medical: '#2563eb', security: '#b67800'
        };

    const WALL = isDark ? 'rgba(160,190,230,0.18)' : 'rgba(40,60,110,0.25)';
    const CORR = isDark ? 'rgba(50,80,130,0.13)' : 'rgba(100,130,200,0.07)';
    const T_DIM = isDark ? 'rgba(200,220,255,0.27)' : 'rgba(40,60,100,0.3)';
    const T_ALERT = isDark ? '#ffffff' : '#1a1e2e';
    const EX_F = isDark ? 'rgba(0,203,169,0.13)' : 'rgba(13,148,136,0.09)';
    const EX_S = isDark ? '#00cba9' : '#0d9488';
    const AS_F = isDark ? 'rgba(147,51,234,0.13)' : 'rgba(126,34,206,0.09)';
    const AS_S = isDark ? '#9333ea' : '#7e22ce';
    const RTE = isDark ? 'rgba(0,203,169,0.36)' : 'rgba(13,148,136,0.4)';
    const STA_F = isDark ? 'rgba(59,130,246,0.07)' : 'rgba(37,99,235,0.05)';
    const STA_S = isDark ? 'rgba(59,130,246,0.26)' : 'rgba(37,99,235,0.2)';
    const STA_T = isDark ? 'rgba(100,160,240,0.52)' : 'rgba(37,99,235,0.45)';
    const SP_F = isDark ? 'rgba(32,160,220,0.05)' : 'rgba(40,100,200,0.04)';
    const SP_S = isDark ? 'rgba(32,160,220,0.17)' : 'rgba(40,100,200,0.15)';
    const SP_T = isDark ? 'rgba(130,180,230,0.48)' : 'rgba(40,80,160,0.45)';

    const corridorY = 138;

    svg.innerHTML = `
    <defs>
      <marker id="ra" viewBox="0 0 10 10" refX="9" refY="5"
        markerWidth="5" markerHeight="5" orient="auto">
        <path d="M1 1L9 5L1 9" fill="none" stroke="${RTE}"
          stroke-width="2.5" stroke-linecap="round"/>
      </marker>
    </defs>

    <!-- Building wall -->
    <rect x="30" y="18" width="820" height="484" rx="10"
      fill="none" stroke="${WALL}" stroke-width="2"/>

    <!-- Corridor -->
    <rect x="30" y="${corridorY}" width="820" height="12"
      fill="${CORR}"/>
    <line x1="30"  y1="${corridorY}"    x2="850" y2="${corridorY}"
      stroke="${WALL}" stroke-width="0.8" stroke-dasharray="6 4"/>
    <line x1="30"  y1="${corridorY + 12}" x2="850" y2="${corridorY + 12}"
      stroke="${WALL}" stroke-width="0.8" stroke-dasharray="6 4"/>
    <text x="50" y="${corridorY + 9}" fill="${WALL}" font-size="8"
      font-family="IBM Plex Mono">CORRIDOR — FLOOR ${currentFloor}</text>

    <!-- Stairwells -->
    <rect x="32" y="20" width="50" height="116" rx="4"
      fill="${STA_F}" stroke="${STA_S}" stroke-width="1"/>
    <text x="57" y="70" text-anchor="middle" fill="${STA_T}"
      font-size="8" font-family="IBM Plex Mono" font-weight="700">STAIR</text>
    <text x="57" y="84" text-anchor="middle" fill="${STA_T}"
      font-size="11">↑↓</text>

    <rect x="798" y="20" width="50" height="116" rx="4"
      fill="${STA_F}" stroke="${STA_S}" stroke-width="1"/>
    <text x="823" y="70" text-anchor="middle" fill="${STA_T}"
      font-size="8" font-family="IBM Plex Mono" font-weight="700">LIFT</text>
    <text x="823" y="84" text-anchor="middle" fill="${STA_T}"
      font-size="11">↑↓</text>

    <!-- Special zones -->
    ${cfg.specials.map(z => `
      <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="6"
        fill="${SP_F}" stroke="${SP_S}" stroke-width="1"
        stroke-dasharray="5 3"/>
      <text x="${z.x + z.w / 2}" y="${z.y + z.h / 2 + 4}" text-anchor="middle"
        fill="${SP_T}" font-size="10" font-family="IBM Plex Mono"
        font-weight="700">${z.label.toUpperCase()}</text>
    `).join('')}

    <!-- Rooms -->
    ${rooms.map(r => {
        const isAlert = r.type !== 'clear' && showAlerts;
        const fill = FILL[r.type] || FILL.clear;
        const stroke = STROKE[r.type] || STROKE.clear;
        const pulse = isAlert ? `
        <rect x="${r.x}" y="${r.y}" width="${rw}" height="${rh}" rx="5"
          fill="${stroke}" opacity="0.06">
          <animate attributeName="opacity"
            values="0.06;0.17;0.06" dur="1.4s" repeatCount="indefinite"/>
        </rect>` : '';
        return `
        <g style="cursor:pointer"
          onclick="showRoomDetail(${r.num},'${r.type}',
            '${r.inc ? r.inc._id || '' : ''}',
            '${r.inc ? r.inc.type : ''}')">
          <rect x="${r.x}" y="${r.y}" width="${rw}" height="${rh}" rx="5"
            fill="${fill}" stroke="${stroke}"
            stroke-width="${isAlert ? 1.5 : 0.8}"/>
          ${pulse}
          ${showNumbers ? `
            <text x="${r.x + rw / 2}" y="${r.y + rh / 2 - 4}"
              text-anchor="middle" dominant-baseline="central"
              fill="${isAlert ? T_ALERT : T_DIM}"
              font-size="10" font-family="IBM Plex Mono"
              font-weight="600">${r.num}</text>` : ''}
          ${isAlert ? `
            <text x="${r.x + rw / 2}" y="${r.y + rh / 2 + 10}"
              text-anchor="middle" dominant-baseline="central"
              fill="${stroke}" font-size="8"
              font-family="IBM Plex Mono" font-weight="700">
              ${r.inc.type.toUpperCase()}
            </text>` : ''}
        </g>`;
    }).join('')}

    <!-- Evacuation routes -->
    ${showRoutes ? cfg.exits.map(ex => `
      <path d="M440 ${corridorY + 12} L${ex.x} ${ex.y}" fill="none"
        stroke="${RTE}" stroke-width="2.5" stroke-dasharray="9 5"
        marker-end="url(#ra)"/>
    `).join('') : ''}

    <!-- Assembly point -->
    <g onclick="showAssemblyDetail('${cfg.assembly.label}',
      '${cfg.assembly.desc}')" style="cursor:pointer">
      <rect x="${cfg.assembly.x - 56}" y="${cfg.assembly.y}"
        width="112" height="34" rx="6"
        fill="${AS_F}" stroke="${AS_S}" stroke-width="1.2"/>
      <text x="${cfg.assembly.x}" y="${cfg.assembly.y + 13}"
        text-anchor="middle" fill="${AS_S}"
        font-size="8" font-family="IBM Plex Mono"
        font-weight="700">ASSEMBLY POINT</text>
      <text x="${cfg.assembly.x}" y="${cfg.assembly.y + 26}"
        text-anchor="middle" fill="${AS_S}"
        font-size="9" font-family="IBM Plex Mono"
        opacity="0.8">${cfg.assembly.label}</text>
    </g>

    <!-- Emergency exits -->
    ${cfg.exits.map(ex => `
      <g onclick="showExitDetail('${ex.label}','${ex.desc}')"
        style="cursor:pointer">
        <rect x="${ex.x - 32}" y="${ex.y - 18}" width="64" height="36" rx="5"
          fill="${EX_F}" stroke="${EX_S}" stroke-width="1.5"/>
        <text x="${ex.x}" y="${ex.y - 5}" text-anchor="middle"
          fill="${EX_S}" font-size="7.5"
          font-family="IBM Plex Mono" font-weight="700">EXIT</text>
        <text x="${ex.x}" y="${ex.y + 8}" text-anchor="middle"
          fill="${EX_S}" font-size="7"
          font-family="IBM Plex Mono" opacity="0.8">
          ${ex.label.split(' ')[0]}
        </text>
      </g>
    `).join('')}
  `;
}

// ── Detail panel ──────────────────────────────────────────
function showRoomDetail(num, type, incId, incType) {
    const color = {
        clear: 'var(--s-clear)', fire: 'var(--s-fire)',
        medical: 'var(--s-medical)', security: 'var(--s-security)',
    }[type] || 'var(--teal)';

    document.getElementById('detailBody').innerHTML = `
    <div class="detail-card">
      <div class="detail-card-title" style="color:${color}">
        Room ${num}
      </div>
      <div class="detail-row">
        <span>Floor</span>
        <span>${Math.floor(num / 100)}</span>
      </div>
      <div class="detail-row">
        <span>Status</span>
        <span style="color:${color}">${type.toUpperCase()}</span>
      </div>
      <div class="detail-row">
        <span>Est. occupancy</span>
        <span>${Math.floor(Math.random() * 3) + 1} guests</span>
      </div>
      ${type !== 'clear' ? `
        <div class="detail-row">
          <span>Alert type</span>
          <span>${incType}</span>
        </div>
        <button class="dispatch-btn"
          onclick="alert('Dispatching to Room ${num}')">
          👮 Dispatch Staff
        </button>` : `
        <div class="detail-row">
          <span>Condition</span>
          <span style="color:#22c55e">Clear</span>
        </div>`}
    </div>`;
}

function showExitDetail(label, desc) {
    document.getElementById('detailBody').innerHTML = `
    <div class="detail-card">
      <div class="detail-card-title" style="color:var(--teal)">
        ${label}
      </div>
      <div class="detail-row">
        <span>Type</span><span>Emergency Exit</span>
      </div>
      <div class="detail-row">
        <span>Status</span>
        <span style="color:#22c55e">CLEAR</span>
      </div>
      <div class="detail-row">
        <span>Width</span><span>1.8 m</span>
      </div>
      <div class="detail-row">
        <span>Note</span>
        <span style="white-space:normal;text-align:right;
          max-width:110px;">${desc}</span>
      </div>
    </div>`;
}

function showAssemblyDetail(label, desc) {
    document.getElementById('detailBody').innerHTML = `
    <div class="detail-card">
      <div class="detail-card-title" style="color:#9333ea">
        ${label}
      </div>
      <div class="detail-row">
        <span>Type</span><span>Assembly Point</span>
      </div>
      <div class="detail-row">
        <span>Capacity</span><span>200 persons</span>
      </div>
      <div class="detail-row">
        <span>Location</span>
        <span style="white-space:normal;text-align:right;
          max-width:110px;">${desc}</span>
      </div>
    </div>`;
}

// ── API + WebSocket ───────────────────────────────────────
async function loadIncidents() {
    try {
        const res = await fetch(`${API}/incidents`);
        incidents = await res.json();
    } catch (_) { incidents = []; }
    buildFloorList();
    updateFloorStats();
    redrawMap();
}

function connectWS() {
    try {
        const ws = new WebSocket('ws://localhost:5000');
        ws.onmessage = ({ data }) => {
            const msg = JSON.parse(data);
            if (msg.type === 'NEW_INCIDENT') {
                incidents.unshift(msg.data);
                buildFloorList();
                updateFloorStats();
                if (Number(msg.data.floor) === currentFloor) redrawMap();
            }
        };
        ws.onclose = () => setTimeout(connectWS, 3000);
    } catch (_) { }
}

// ── Init ──────────────────────────────────────────────────
loadIncidents();
connectWS();
document.getElementById('mapHeading').textContent =
    `Floor 1 — ${FLOOR_NAMES[1]}`;