const mongoose = require('mongoose');

const studySessionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  subject: { type: String, required: true, trim: true, maxlength: 80 },
  date: { type: Date, required: true },
  durationMinutes: { type: Number, required: true, min: 1, max: 1440 }
}, { timestamps: true });

module.exports = mongoose.model('StudySession', studySessionSchema);
