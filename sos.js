'use strict';

const API = 'http://localhost:5000/api';
const CIRCUMFERENCE = 2 * Math.PI * 88;

let selectedType = 'Fire';
let alerts = [];
let holdStart = null;
let holdRaf = null;
let pendingAlert = null;
let countdownInt = null;

const HOLD_DURATION = 2000;
const TYPE_ICONS = {
    Fire: '🔥', Medical: '🏥', Security: '🛡️', Structural: '⚙️'
};

// ── Clock ─────────────────────────────────────────────────
setInterval(() => {
    document.getElementById('clock').textContent =
        new Date().toLocaleTimeString('en-US', { hour12: false });
}, 1000);

// ── Theme ─────────────────────────────────────────────────
function toggleTheme() {
    const html = document.documentElement;
    const next = html.dataset.theme === 'dark' ? 'light' : 'dark';
    html.dataset.theme = next;
    localStorage.setItem('aercc-theme', next);
}
(function applyStoredTheme() {
    const t = localStorage.getItem('aercc-theme');
    if (t) document.documentElement.dataset.theme = t;
})();

// ── Type select ───────────────────────────────────────────
function selectType(btn) {
    document.querySelectorAll('.type-btn')
        .forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedType = btn.dataset.type;
}

// ── Hold-to-activate ──────────────────────────────────────
const sosBtn = document.getElementById('sosBtn');
const ringProg = document.getElementById('ringProg');

function setRingProgress(fraction) {
    ringProg.style.strokeDashoffset = CIRCUMFERENCE * (1 - fraction);
}

function startHold(e) {
    e.preventDefault();
    if (holdStart !== null) return;
    holdStart = performance.now();
    sosBtn.classList.add('armed');
    document.getElementById('sosSub').textContent = 'releasing…';

    (function animateRing(now) {
        const fraction = Math.min((now - holdStart) / HOLD_DURATION, 1);
        setRingProgress(fraction);
        if (fraction < 1) {
            holdRaf = requestAnimationFrame(animateRing);
        } else {
            triggerSOS();
        }
    })(performance.now());
}

function endHold() {
    if (holdStart === null) return;
    cancelAnimationFrame(holdRaf);
    holdStart = null;
    holdRaf = null;
    sosBtn.classList.remove('armed');
    document.getElementById('sosSub').textContent = 'hold 2s';
    setRingProgress(0);
}

sosBtn.addEventListener('mousedown', startHold);
sosBtn.addEventListener('touchstart', startHold, { passive: false });
sosBtn.addEventListener('mouseup', endHold);
sosBtn.addEventListener('mouseleave', endHold);
sosBtn.addEventListener('touchend', endHold);
sosBtn.addEventListener('touchcancel', endHold);

// ── Trigger ───────────────────────────────────────────────
function triggerSOS() {
    endHold();
    const floor = document.getElementById('floorSelect').value;
    const room = document.getElementById('roomInput').value.trim() || 'Unknown';
    const notes = document.getElementById('notesInput').value.trim();

    pendingAlert = {
        type: selectedType,
        floor: parseInt(floor),
        room,
        notes,
        severity: 'critical',
        status: 'active',
        triggeredAt: new Date().toISOString(),
    };

    document.getElementById('confirmMsg').textContent =
        `${TYPE_ICONS[selectedType]} ${selectedType} — Floor ${floor}, ` +
        (room === 'Unknown' ? 'location unknown' : 'Room ' + room);

    let cd = 5;
    document.getElementById('cdNum').textContent = cd;
    document.getElementById('overlay').classList.add('show');

    countdownInt = setInterval(() => {
        cd--;
        document.getElementById('cdNum').textContent = cd;
        if (cd <= 0) { clearInterval(countdownInt); confirmSOS(); }
    }, 1000);
}

function cancelSOS() {
    clearInterval(countdownInt);
    document.getElementById('overlay').classList.remove('show');
    pendingAlert = null;
}

async function confirmSOS() {
    document.getElementById('overlay').classList.remove('show');
    if (!pendingAlert) return;

    try {
        const res = await fetch(`${API}/sos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(pendingAlert),
        });
        const saved = await res.json();
        alerts.unshift(saved);
    } catch (_) {
        alerts.unshift({ ...pendingAlert, _id: `local_${Date.now()}` });
    }

    document.getElementById('notesInput').value = '';
    document.getElementById('roomInput').value = '';
    pendingAlert = null;
    renderAlerts();
    updateStats();
}

// ── Resolve / Dispatch ────────────────────────────────────
async function resolveAlert(id) {
    try {
        await fetch(`${API}/sos/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                status: 'resolved',
                resolvedAt: new Date().toISOString(),
            }),
        });
    } catch (_) { }
    const a = alerts.find(x => String(x._id) === String(id));
    if (a) a.status = 'resolved';
    renderAlerts();
    updateStats();
}

function dispatchAlert(id) {
    const a = alerts.find(x => String(x._id) === String(id));
    if (!a) return;
    alert(
        `Dispatching nearest available staff to ` +
        `Floor ${a.floor}` +
        (a.room !== 'Unknown' ? `, Room ${a.room}` : '')
    );
}

// ── Render ────────────────────────────────────────────────
function renderAlerts() {
    const list = document.getElementById('alertsList');

    if (!alerts.length) {
        list.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📡</div>
        <p>No active SOS alerts</p>
        <small>System monitoring all floors</small>
      </div>`;
        return;
    }

    list.innerHTML = alerts.map(a => `
    <div class="alert-card ${a.status}">
      <div class="ac-row1">
        <span class="ac-icon">${TYPE_ICONS[a.type] || '🚨'}</span>
        <span class="ac-title">
          ${a.type} — Floor ${a.floor}, Room ${a.room}
        </span>
        <span class="ac-badge ${a.status}">
          ${a.status.toUpperCase()}
        </span>
      </div>
      <div class="ac-meta">
        <span>🕐 ${new Date(a.triggeredAt).toLocaleTimeString()}</span>
        <span>📍 Floor ${a.floor}</span>
        ${a.room !== 'Unknown' ? `<span>🚪 Rm ${a.room}</span>` : ''}
      </div>
      ${a.notes ? `<div class="ac-notes">${a.notes}</div>` : ''}
      ${a.status === 'active' ? `
        <div class="ac-actions">
          <button class="ac-btn resolve"
            onclick="resolveAlert('${a._id}')">✔ Resolve</button>
          <button class="ac-btn dispatch"
            onclick="dispatchAlert('${a._id}')">👮 Dispatch</button>
        </div>` : ''}
    </div>
  `).join('');
}

function updateStats() {
    document.getElementById('statActive').textContent =
        alerts.filter(a => a.status === 'active').length;
    document.getElementById('statResolved').textContent =
        alerts.filter(a => a.status === 'resolved').length;
    document.getElementById('statTotal').textContent = alerts.length;
}

function clearResolved() {
    alerts = alerts.filter(a => a.status !== 'resolved');
    renderAlerts();
    updateStats();
}

function exportLog() {
    const rows = [
        ['Type', 'Floor', 'Room', 'Status', 'Triggered', 'Notes'],
        ...alerts.map(a => [
            a.type, a.floor, a.room, a.status,
            new Date(a.triggeredAt).toLocaleString(),
            `"${(a.notes || '').replace(/"/g, '""')}"`,
        ]),
    ];
    const blob = new Blob([rows.map(r => r.join(',')).join('\n')],
        { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'),
        { href: url, download: `SOS_Log_${Date.now()}.csv` }).click();
    URL.revokeObjectURL(url);
}

// ── Load + WebSocket ──────────────────────────────────────
async function loadAlerts() {
    try {
        const res = await fetch(`${API}/sos`);
        alerts = await res.json();
    } catch (_) { alerts = []; }
    renderAlerts();
    updateStats();
}

function connectWS() {
    try {
        const ws = new WebSocket('ws://localhost:5000');
        ws.onmessage = ({ data }) => {
            const msg = JSON.parse(data);
            if (msg.type === 'NEW_SOS') {
                alerts.unshift(msg.data);
                renderAlerts(); updateStats();
            }
            if (msg.type === 'SOS_UPDATED') {
                const i = alerts.findIndex(
                    a => String(a._id) === String(msg.data._id)
                );
                if (i !== -1) alerts[i] = msg.data;
                renderAlerts(); updateStats();
            }
        };
        ws.onclose = () => setTimeout(connectWS, 3000);
    } catch (_) { }
}

// ── Boot ─────────────────────────────────────────────────
setRingProgress(0);
loadAlerts();
connectWS();