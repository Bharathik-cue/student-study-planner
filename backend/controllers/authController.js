const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

async function login(req, res, next) {
  try {
    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const user = await User.findOne({ username }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: 'That username and password do not match.' });
    }

    const token = jwt.sign(
      { sub: user.id },
      process.env.JWT_SECRET || 'development-secret-change-me',
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
    return res.json({
      token,
      user: { id: user.id, username: user.username, displayName: user.displayName }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { login };
