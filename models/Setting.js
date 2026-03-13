const mongoose = require('mongoose');

// Used to store single-row settings like the whatsapp URL and analytics
const SettingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: mongoose.Schema.Types.Mixed, required: true }
});

module.exports = mongoose.model('Setting', SettingSchema);
