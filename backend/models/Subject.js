const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  color: { type: String, default: '#7566e8', match: /^#[0-9a-fA-F]{6}$/ }
}, { timestamps: true });

subjectSchema.index({ user: 1, name: 1 }, { unique: true });
module.exports = mongoose.model('Subject', subjectSchema);
