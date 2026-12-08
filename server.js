require('dotenv').config();

const app = require('./backend/app');
const connectDB = require('./backend/config/db');
const seedDemoUser = require('./backend/config/seedDemoUser');

const port = Number(process.env.PORT) || 3000;

async function start() {
  await connectDB();
  await seedDemoUser();
  app.listen(port, () => {
    console.log(`Student Study Planner is running at http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error('Unable to start the application:', error.message);
  process.exitCode = 1;
});
