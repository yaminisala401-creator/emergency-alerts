require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const WebSocket = require('ws');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const PORT = process.env.PORT || 5000;

// ── DATABASE ──────────────────────────────────────────────
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('MongoDB Connected ✅'))
    .catch(err => console.error('MongoDB error:', err));

// ── EXISTING MODELS ───────────────────────────────────────
const Incident = mongoose.model('Incident', new mongoose.Schema({
    type: String,
    location: String,
    floor: Number,
    room: String,
    severity: String,
    status: { type: String, default: 'active' },
    description: String,
    createdAt: { type: Date, default: Date.now },
}));

const Staff = mongoose.model('Staff', new mongoose.Schema({
    name: String,
    role: String,
    status: String,
    location: String,
    createdAt: { type: Date, default: Date.now },
}));

const Guest = mongoose.model('Guest', new mongoose.Schema({
    room: String,
    name: String,
    floor: Number,
    status: String,
    checkinDate: Date,
    specialNeeds: String,
    lastContact: Date,
}));

const Message = mongoose.model('Message', new mongoose.Schema({
    channel: String,
    sender: String,
    content: String,
    priority: { type: String, default: 'normal' },
    timestamp: { type: Date, default: Date.now },
}));

const Resource = mongoose.model('Resource', new mongoose.Schema({
    name: String,
    quantity: Number,
    location: String,
}));

const Audit = mongoose.model('Audit', new mongoose.Schema({
    timestamp: { type: Date, default: Date.now },
    event: String,
    actor: String,
    location: String,
    severity: String,
    status: String,
}));

// ── NEW MODEL: SOS Alert ──────────────────────────────────
const SosAlert = mongoose.model('SosAlert', new mongoose.Schema({
    type: {
        type: String, required: true,
        enum: ['Fire', 'Medical', 'Security', 'Structural']
    },
    floor: { type: Number, required: true, min: 1, max: 8 },
    room: { type: String, default: 'Unknown' },
    notes: { type: String, default: '' },
    severity: { type: String, default: 'critical' },
    status: {
        type: String, default: 'active',
        enum: ['active', 'resolved', 'dispatched']
    },
    triggeredAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date },
}));

// ── EXISTING ROUTES ───────────────────────────────────────
app.get('/', (req, res) => res.send('AERCC Backend Running 🚀'));

// Incidents
app.get('/api/incidents', async (req, res) => {
    res.json(await Incident.find().sort({ createdAt: -1 }));
});
app.post('/api/incidents', async (req, res) => {
    const saved = await new Incident(req.body).save();
    broadcast({ type: 'NEW_INCIDENT', data: saved });
    res.json(saved);
});
app.patch('/api/incidents/:id', async (req, res) => {
    const updated = await Incident.findByIdAndUpdate(
        req.params.id, req.body, { new: true }
    );
    res.json(updated);
});

// Staff
app.get('/api/staff', async (req, res) =>
    res.json(await Staff.find()));
app.post('/api/staff', async (req, res) =>
    res.json(await new Staff(req.body).save()));
app.patch('/api/staff/:id', async (req, res) =>
    res.json(await Staff.findByIdAndUpdate(
        req.params.id, req.body, { new: true }
    )));

// Guests
app.get('/api/guests', async (req, res) =>
    res.json(await Guest.find()));
app.post('/api/guests', async (req, res) =>
    res.json(await new Guest(req.body).save()));
app.patch('/api/guests/:id', async (req, res) =>
    res.json(await Guest.findByIdAndUpdate(
        req.params.id, req.body, { new: true }
    )));

// Messages
app.get('/api/messages', async (req, res) =>
    res.json(await Message.find().sort({ timestamp: -1 })));
app.post('/api/messages', async (req, res) => {
    const saved = await new Message(req.body).save();
    broadcast({ type: 'NEW_MESSAGE', data: saved });
    res.json(saved);
});

// Resources
app.get('/api/resources', async (req, res) =>
    res.json(await Resource.find()));
app.post('/api/resources', async (req, res) =>
    res.json(await new Resource(req.body).save()));

// Audit
app.get('/api/audit', async (req, res) =>
    res.json(await Audit.find().sort({ timestamp: -1 })));
app.post('/api/audit', async (req, res) =>
    res.json(await new Audit(req.body).save()));

// ── NEW ROUTES: SOS ───────────────────────────────────────

// GET — all SOS alerts
app.get('/api/sos', async (req, res) => {
    try {
        res.json(await SosAlert.find().sort({ triggeredAt: -1 }).limit(100));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET — active only
app.get('/api/sos/active', async (req, res) => {
    try {
        res.json(await SosAlert.find({ status: 'active' })
            .sort({ triggeredAt: -1 }));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST — trigger new SOS
app.post('/api/sos', async (req, res) => {
    try {
        const alert = await new SosAlert(req.body).save();

        // Broadcast to WebSocket clients
        broadcast({ type: 'NEW_SOS', data: alert });

        // Mirror as an Incident so it shows on the main dashboard
        const incident = await new Incident({
            type: alert.type,
            floor: alert.floor,
            room: alert.room,
            severity: 'critical',
            status: 'active',
            description: `SOS Triggered: ${alert.notes ||
                alert.type + ' emergency'}`,
        }).save();
        broadcast({ type: 'NEW_INCIDENT', data: incident });

        // Write audit entry
        await new Audit({
            event: 'SOS_TRIGGERED',
            actor: 'Staff / Guest',
            location: `Floor ${alert.floor}, Room ${alert.room}`,
            severity: 'critical',
            status: 'Active',
        }).save();

        res.status(201).json(alert);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// PATCH — resolve or dispatch
app.patch('/api/sos/:id', async (req, res) => {
    try {
        const updates = { ...req.body };
        if (req.body.status === 'resolved' && !updates.resolvedAt) {
            updates.resolvedAt = new Date();
        }

        const updated = await SosAlert.findByIdAndUpdate(
            req.params.id, updates, { new: true, runValidators: true }
        );
        if (!updated) {
            return res.status(404).json({ error: 'SOS alert not found' });
        }

        broadcast({ type: 'SOS_UPDATED', data: updated });

        if (req.body.status === 'resolved') {
            await new Audit({
                event: 'SOS_RESOLVED',
                actor: 'Dispatcher',
                location: `Floor ${updated.floor}, Room ${updated.room}`,
                severity: updated.severity,
                status: 'Resolved',
            }).save();
        }

        res.json(updated);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// DELETE — remove record
app.delete('/api/sos/:id', async (req, res) => {
    try {
        await SosAlert.findByIdAndDelete(req.params.id);
        res.json({ deleted: true });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// ── SERVER + WEBSOCKET ────────────────────────────────────
const server = app.listen(PORT, () => {
    console.log(`AERCC server on port ${PORT} 🚀`);
});

const wss = new WebSocket.Server({ server });

function broadcast(data) {
    const msg = JSON.stringify(data);
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) client.send(msg);
    });
}

wss.on('connection', ws => {
    console.log('WS client connected 🔌');
    ws.on('close', () => console.log('WS client disconnected'));
    ws.on('error', err => console.error('WS error:', err.message));
});

