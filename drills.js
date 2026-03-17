'use strict';

const API = 'http://localhost:5000/api';
let drills = [];
let activeTab = 'upcoming';
let selectedType = 'Fire Evacuation';
let calYear, calMonth;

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
(function applyTheme() {
    const t = localStorage.getItem('aercc-theme');
    if (t) document.documentElement.dataset.theme = t;
})();

// ── Drill type selector ───────────────────────────────────
function selectDrillType(btn) {
    document.querySelectorAll('.type-tile')
        .forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedType = btn.dataset.type;
}

// ── Schedule drill ────────────────────────────────────────
async function scheduleDrill() {
    const date = document.getElementById('drillDate').value;
    const time = document.getElementById('drillTime').value;
    const duration = parseInt(
        document.getElementById('drillDuration').value
    ) || 30;
    const scope = document.getElementById('drillScope').value;
    const notes = document.getElementById('drillNotes').value.trim();

    if (!date || !time) {
        alert('Please select a date and time for the drill.');
        return;
    }

    const roles = [];
    if (document.getElementById('cbSec').checked) roles.push('Security');
    if (document.getElementById('cbMed').checked) roles.push('Medical');
    if (document.getElementById('cbHk').checked) roles.push('Housekeeping');
    if (document.getElementById('cbEng').checked) roles.push('Engineering');
    if (document.getElementById('cbMgmt').checked) roles.push('Management');

    const drill = {
        type: selectedType,
        date, time, duration, scope, notes, roles,
        status: 'scheduled',
        scheduledAt: new Date().toISOString(),
    };

    try {
        const res = await fetch(`${API}/drills`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(drill),
        });
        const saved = await res.json();
        drills.unshift(saved);
    } catch (_) {
        drill._id = `local_${Date.now()}`;
        drills.unshift(drill);
    }

    document.getElementById('drillDate').value = '';
    document.getElementById('drillTime').value = '';
    document.getElementById('drillNotes').value = '';
    renderDrillList();
    renderCalendar();
}

// ── Actions ───────────────────────────────────────────────
async function startDrill(id) {
    await patchDrill(id, {
        status: 'inprogress',
        startedAt: new Date().toISOString(),
    });
}
async function completeDrill(id) {
    await patchDrill(id, {
        status: 'completed',
        completedAt: new Date().toISOString(),
    });
}
async function cancelDrill(id) {
    await patchDrill(id, { status: 'cancelled' });
}

async function patchDrill(id, updates) {
    const d = drills.find(x => String(x._id) === String(id));
    if (!d) return;
    Object.assign(d, updates);
    try {
        await fetch(`${API}/drills/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updates),
        });
    } catch (_) { }
    renderDrillList();
    renderCalendar();
}

// ── Tab switch ────────────────────────────────────────────
function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.tab')
        .forEach(t => t.classList.remove('active'));
    document.getElementById(`tab-${tab}`).classList.add('active');
    renderDrillList();
}

// ── Countdown helper ──────────────────────────────────────
function getCountdown(drill) {
    const dt = new Date(`${drill.date}T${drill.time}`);
    const ms = dt - Date.now();
    if (ms <= 0) return null;
    const days = Math.floor(ms / 86400000);
    const hours = Math.floor((ms % 86400000) / 3600000);
    const mins = Math.floor((ms % 3600000) / 60000);
    if (days > 0) return `in ${days}d ${hours}h`;
    if (hours > 0) return `in ${hours}h ${mins}m`;
    return `in ${mins}m`;
}

// ── Badge class from type ─────────────────────────────────
function typeBadgeClass(type) {
    if (type.includes('Fire')) return 'fire';
    if (type.includes('Medical')) return 'medical';
    if (type.includes('Security')) return 'security';
    if (type.includes('Earthquake')) return 'earthquake';
    if (type.includes('Flood')) return 'flood';
    return 'full';
}

// ── Render drill list ─────────────────────────────────────
function renderDrillList() {
    const list = document.getElementById('drillList');
    const isUpcoming = activeTab === 'upcoming';

    const filtered = drills.filter(d =>
        isUpcoming
            ? d.status === 'scheduled' || d.status === 'inprogress'
            : d.status === 'completed' || d.status === 'cancelled'
    );

    if (!filtered.length) {
        list.innerHTML = `
      <div class="empty-state">
        <p>No ${activeTab} drills</p>
        <small>${isUpcoming
                ? 'Schedule a drill using the form on the left'
                : 'Completed drills will appear here'}</small>
      </div>`;
        return;
    }

    list.innerHTML = filtered.map(d => {
        const bc = typeBadgeClass(d.type);
        const cd = getCountdown(d);
        return `
      <div class="drill-card">
        <div class="dc-top">
          <span class="dc-type-badge ${bc}">${d.type}</span>
          ${cd ? `<span class="dc-countdown">⏰ ${cd}</span>` : ''}
        </div>
        <div class="dc-meta">
          <span>📅 ${d.date}</span>
          <span>🕐 ${d.time}</span>
          <span>⏱ ${d.duration} min</span>
          <span>🏨 ${d.scope}</span>
        </div>
        ${d.notes
                ? `<div class="dc-notes">${d.notes}</div>` : ''}
        ${d.roles && d.roles.length ? `
          <div class="dc-roles">
            ${d.roles.map(r =>
                    `<span class="role-pill">${r}</span>`
                ).join('')}
          </div>` : ''}
        ${d.status === 'scheduled' || d.status === 'inprogress' ? `
          <div class="dc-actions">
            ${d.status === 'scheduled' ? `
              <button class="dc-btn start"
                onclick="startDrill('${d._id}')">
                ▶ Start Now
              </button>` : ''}
            ${d.status === 'inprogress' ? `
              <button class="dc-btn complete"
                onclick="completeDrill('${d._id}')">
                ✔ Mark Complete
              </button>` : ''}
            <button class="dc-btn cancel"
              onclick="cancelDrill('${d._id}')">
              ✕ Cancel
            </button>
          </div>` : `
          ${d.status === 'completed'
                ? `<div class="dc-status-done">✔ Completed ${d.completedAt
                    ? new Date(d.completedAt).toLocaleString() : ''
                }</div>`
                : `<div class="dc-status-cancelled">✕ Cancelled</div>`}
        `}
      </div>`;
    }).join('');
}

// ── Mini calendar ─────────────────────────────────────────
function buildCalendar(year, month) {
    calYear = year;
    calMonth = month;
    const MONTHS = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December',
    ];
    document.getElementById('calLabel').textContent =
        `${MONTHS[month]} ${year}`;

    const drillDates = new Set(
        drills
            .filter(d => d.status === 'scheduled')
            .map(d => d.date)
    );
    const today = new Date();
    const todayStr =
        `${today.getFullYear()}-` +
        `${String(today.getMonth() + 1).padStart(2, '0')}-` +
        `${String(today.getDate()).padStart(2, '0')}`;

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrev = new Date(year, month, 0).getDate();

    const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
    let html = DAYS.map(d =>
        `<div class="cal-day-label">${d}</div>`
    ).join('');

    for (let i = 0; i < firstDay; i++) {
        const d = daysInPrev - firstDay + 1 + i;
        html += `<div class="cal-day other-month">${d}</div>`;
    }

    for (let d = 1; d <= daysInMonth; d++) {
        const ds =
            `${year}-${String(month + 1).padStart(2, '0')}-` +
            `${String(d).padStart(2, '0')}`;
        html += `
      <div class="cal-day
        ${ds === todayStr ? 'today' : ''}
        ${drillDates.has(ds) ? 'has-drill' : ''}">${d}</div>`;
    }

    document.getElementById('calGrid').innerHTML = html;
}

function renderCalendar() { buildCalendar(calYear, calMonth); }
function prevMonth() {
    if (calMonth === 0) { calYear--; calMonth = 11; }
    else calMonth--;
    buildCalendar(calYear, calMonth);
}
function nextMonth() {
    if (calMonth === 11) { calYear++; calMonth = 0; }
    else calMonth++;
    buildCalendar(calYear, calMonth);
}

// ── Load + WebSocket ──────────────────────────────────────
async function loadDrills() {
    try {
        const res = await fetch(`${API}/drills`);
        drills = await res.json();
    } catch (_) { drills = []; }
    renderDrillList();
    renderCalendar();
}

function connectWS() {
    try {
        const ws = new WebSocket('ws://localhost:5000');
        ws.onmessage = ({ data }) => {
            const msg = JSON.parse(data);
            if (msg.type === 'NEW_DRILL') {
                if (!drills.find(
                    d => String(d._id) === String(msg.data._id)
                )) {
                    drills.unshift(msg.data);
                    renderDrillList();
                    renderCalendar();
                }
            }
            if (msg.type === 'DRILL_UPDATED') {
                const i = drills.findIndex(
                    d => String(d._id) === String(msg.data._id)
                );
                if (i !== -1) drills[i] = msg.data;
                renderDrillList();
                renderCalendar();
            }
        };
        ws.onclose = () => setTimeout(connectWS, 3000);
    } catch (_) { }
}

// ── Boot ──────────────────────────────────────────────────
const now = new Date();
calYear = now.getFullYear();
calMonth = now.getMonth();
document.getElementById('drillDate').min =
    now.toISOString().split('T')[0];
loadDrills();
connectWS();