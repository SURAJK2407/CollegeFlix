import 'dotenv/config';
import mongoose from 'mongoose';

async function resetDatabase() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/collegeflix';
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.db.dropDatabase();
  console.log('Reset complete: collegeflix database is empty.');
  console.log('Create accounts through the signup screen, then login with those accounts.');
  await mongoose.disconnect();
}

resetDatabase().catch((error) => {
  console.error(error);
  process.exit(1);
});
