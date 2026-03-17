'use strict';

const API = 'http://localhost:5000/api';
let tasks = [];

const TEMPLATES = {
    fire: [
        {
            desc: 'Activate fire suppression system on affected floor',
            role: 'Engineering', priority: 'critical'
        },
        {
            desc: 'Guide all guests to nearest emergency exit',
            role: 'Security', priority: 'critical'
        },
        {
            desc: 'Account for all guests in assigned rooms',
            role: 'Housekeeping', priority: 'high'
        },
        {
            desc: 'Set up first-aid station at assembly point',
            role: 'Medical', priority: 'high'
        },
        {
            desc: 'Notify fire brigade and coordinate with responders',
            role: 'Management', priority: 'critical'
        },
    ],
    medical: [
        {
            desc: 'Respond immediately to reported medical emergency',
            role: 'Medical', priority: 'critical'
        },
        {
            desc: 'Clear area around patient and manage crowd',
            role: 'Security', priority: 'high'
        },
        {
            desc: 'Retrieve emergency medical kit from nearest station',
            role: 'Housekeeping', priority: 'high'
        },
        {
            desc: 'Contact emergency services and provide location',
            role: 'Management', priority: 'critical'
        },
    ],
    evacuation: [
        {
            desc: 'Systematic floor-by-floor sweep for remaining guests',
            role: 'Security', priority: 'critical'
        },
        {
            desc: 'Check all rooms and mark cleared on floor map',
            role: 'Housekeeping', priority: 'critical'
        },
        {
            desc: 'Staff all emergency exits and direct to assembly point',
            role: 'Security', priority: 'high'
        },
        {
            desc: 'Assist guests with special needs directly',
            role: 'Medical', priority: 'critical'
        },
        {
            desc: 'Coordinate with external services at main entrance',
            role: 'Management', priority: 'high'
        },
    ],
    security: [
        {
            desc: 'Lock down all access points to the building',
            role: 'Security', priority: 'critical'
        },
        {
            desc: 'Shelter guests in place — no lobby movement',
            role: 'Security', priority: 'critical'
        },
        {
            desc: 'Monitor all CCTV feeds and report activity',
            role: 'Security', priority: 'high'
        },
        {
            desc: 'Notify law enforcement and provide floor schematic',
            role: 'Management', priority: 'critical'
        },
    ],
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
(function applyTheme() {
    const t = localStorage.getItem('aercc-theme');
    if (t) document.documentElement.dataset.theme = t;
})();

// ── Create task ───────────────────────────────────────────
async function createTask(overrides = {}) {
    const desc = overrides.desc ||
        document.getElementById('taskDesc').value.trim();
    const role = overrides.role ||
        document.getElementById('taskRole').value;
    const priority = overrides.priority ||
        document.getElementById('taskPriority').value;
    const floor = overrides.floor ||
        document.getElementById('taskFloor').value;
    const due = overrides.due ||
        document.getElementById('taskDue').value;

    if (!desc) {
        alert('Please enter a task description.');
        return;
    }

    const task = {
        desc, role, priority, floor, due,
        status: 'pending',
        createdAt: new Date().toISOString(),
    };

    try {
        const res = await fetch(`${API}/tasks`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(task),
        });
        const saved = await res.json();
        tasks.unshift(saved);
    } catch (_) {
        task._id = `local_${Date.now()}_${Math.random()}`;
        tasks.unshift(task);
    }

    if (!overrides.desc) {
        document.getElementById('taskDesc').value = '';
        document.getElementById('taskDue').value = '';
    }

    renderBoard();
}

// ── Load template ─────────────────────────────────────────
function loadTemplate(type) {
    const list = TEMPLATES[type];
    if (!list) return;
    list.forEach(t =>
        createTask({
            desc: t.desc, role: t.role,
            priority: t.priority, floor: 'All', due: ''
        })
    );
}

// ── Status changes ─────────────────────────────────────────
async function startTask(id) {
    await patchTask(id, { status: 'inprogress' });
}
async function completeTask(id) {
    await patchTask(id, {
        status: 'completed',
        completedAt: new Date().toISOString(),
    });
}
async function removeTask(id) {
    tasks = tasks.filter(t => String(t._id) !== String(id));
    try {
        await fetch(`${API}/tasks/${id}`, { method: 'DELETE' });
    } catch (_) { }
    renderBoard();
}

async function patchTask(id, updates) {
    const t = tasks.find(x => String(x._id) === String(id));
    if (!t) return;
    Object.assign(t, updates);
    try {
        await fetch(`${API}/tasks/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updates),
        });
    } catch (_) { }
    renderBoard();
}

// ── Render board ──────────────────────────────────────────
function applyFilters() { renderBoard(); }

function renderBoard() {
    const roleF = document.getElementById('filterRole').value;
    const priorityF = document.getElementById('filterPriority').value;

    let filtered = [...tasks];
    if (roleF !== 'all') {
        filtered = filtered.filter(t => t.role === roleF);
    }
    if (priorityF !== 'all') {
        filtered = filtered.filter(t => t.priority === priorityF);
    }

    const groups = { pending: [], inprogress: [], completed: [] };
    filtered.forEach(t => {
        if (groups[t.status]) groups[t.status].push(t);
    });

    ['pending', 'inprogress', 'completed'].forEach(col => {
        const body = document.getElementById(`body-${col}`);
        const count = document.getElementById(`cnt-${col}`);
        count.textContent = groups[col].length;

        if (!groups[col].length) {
            body.innerHTML =
                `<div class="col-empty">No tasks</div>`;
            return;
        }

        body.innerHTML = groups[col].map(t => {
            const timeStr = t.completedAt
                ? `Done ${new Date(t.completedAt)
                    .toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                : t.due
                    ? `Due ${t.due}`
                    : `Added ${new Date(t.createdAt)
                        .toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
            return `
        <div class="task-card ${t.status}">
          <div class="tc-top">
            <span class="tc-priority ${t.priority}">${t.priority}</span>
            <span class="tc-desc">${t.desc}</span>
          </div>
          <div class="tc-meta">
            <span class="role-tag ${t.role}">${t.role}</span>
            ${t.floor !== 'All' ? `<span>Floor ${t.floor}</span>` : ''}
            <span>${timeStr}</span>
          </div>
          <div class="tc-actions">
            ${t.status === 'pending' ? `
              <button class="tc-btn start"
                onclick="startTask('${t._id}')">▶ Start</button>` : ''}
            ${t.status === 'inprogress' ? `
              <button class="tc-btn complete"
                onclick="completeTask('${t._id}')">✔ Complete</button>` : ''}
            <button class="tc-btn remove"
              onclick="removeTask('${t._id}')">✕ Remove</button>
          </div>
        </div>`;
        }).join('');
    });

    // Update progress bar
    const total = tasks.length;
    const completed = tasks.filter(t => t.status === 'completed').length;
    const pct = total ? Math.round((completed / total) * 100) : 0;
    document.getElementById('progressLabel').textContent =
        `${completed} / ${total} completed`;
    document.getElementById('progressFill').style.width = `${pct}%`;
    document.getElementById('progressPct').textContent = `${pct}%`;
}

// ── Load + WebSocket ──────────────────────────────────────
async function loadTasks() {
    try {
        const res = await fetch(`${API}/tasks`);
        tasks = await res.json();
    } catch (_) { tasks = []; }
    renderBoard();
}

function connectWS() {
    try {
        const ws = new WebSocket('ws://localhost:5000');
        ws.onmessage = ({ data }) => {
            const msg = JSON.parse(data);
            if (msg.type === 'NEW_TASK') {
                // Only add if not already present
                if (!tasks.find(t => String(t._id) === String(msg.data._id))) {
                    tasks.unshift(msg.data);
                    renderBoard();
                }
            }
            if (msg.type === 'TASK_UPDATED') {
                const i = tasks.findIndex(
                    t => String(t._id) === String(msg.data._id)
                );
                if (i !== -1) tasks[i] = msg.data;
                renderBoard();
            }
        };
        ws.onclose = () => setTimeout(connectWS, 3000);
    } catch (_) { }
}

// ── Boot ──────────────────────────────────────────────────
loadTasks();
connectWS();