const bcrypt = require('bcryptjs');
const User = require('../models/User');

async function seedDemoUser() {
  const username = 'student';
  const exists = await User.exists({ username });
  if (!exists) {
    const passwordHash = await bcrypt.hash('123', 12);
    await User.create({ username, passwordHash, displayName: 'Alex Morgan' });
    console.log('Created the demo student account');
  }
}

module.exports = seedDemoUser;
