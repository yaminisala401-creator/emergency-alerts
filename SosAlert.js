const mongoose = require('mongoose');

const SosAlertSchema = new mongoose.Schema({
    type: {
        type: String,
        required: true,
        enum: ['Fire', 'Medical', 'Security', 'Structural'],
    },
    floor: {
        type: Number,
        required: true,
        min: 1,
        max: 8,
    },
    room: {
        type: String,
        default: 'Unknown',
    },
    notes: {
        type: String,
        default: '',
    },
    severity: {
        type: String,
        default: 'critical',
        enum: ['critical', 'high', 'medium', 'low'],
    },
    status: {
        type: String,
        default: 'active',
        enum: ['active', 'resolved', 'dispatched'],
    },
    triggeredAt: {
        type: Date,
        default: Date.now,
    },
    resolvedAt: {
        type: Date,
    },
});

module.exports = mongoose.model('SosAlert', SosAlertSchema);