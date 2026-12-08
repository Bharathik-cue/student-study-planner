const mongoose = require('mongoose');

const examSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  subject: { type: String, required: true, trim: true, maxlength: 80 },
  date: { type: Date, required: true },
  time: { type: String, required: true },
  location: { type: String, trim: true, maxlength: 120, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('Exam', examSchema);
