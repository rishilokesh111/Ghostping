const mongoose = require('mongoose');
require('dotenv').config();

const User = require('./models/User');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/anonymous_chat';

async function deleteUsers() {
  try {
    console.log('Connecting to database:', MONGO_URI);
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB.');

    console.log('Deleting all users...');
    const result = await User.deleteMany({});
    console.log(`✔ Successfully deleted ${result.deletedCount} users from the database.`);
  } catch (error) {
    console.error('Failed to delete users:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from database.');
  }
}

deleteUsers();
