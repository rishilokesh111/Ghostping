const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Load Mongoose models
const User = require('./models/User');
const Message = require('./models/Message');
const Conversation = require('./models/Conversation');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/anonymous_chat';
const EXPORT_DIR = path.join(__dirname, '..', 'db_export');

async function exportDatabase() {
  try {
    console.log('Connecting to database:', MONGO_URI);
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB successfully.');

    // Ensure output directory exists
    if (!fs.existsSync(EXPORT_DIR)) {
      fs.mkdirSync(EXPORT_DIR, { recursive: true });
      console.log('Created export directory.');
    }
    console.log('Export folder target:', EXPORT_DIR);

    // List of collections to export
    const collections = [
      { name: 'users', model: User },
      { name: 'messages', model: Message },
      { name: 'conversations', model: Conversation }
    ];

    for (const col of collections) {
      console.log(`Fetching data from "${col.name}" collection...`);
      const data = await col.model.find({}).lean();
      const filePath = path.join(EXPORT_DIR, `${col.name}.json`);
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
      console.log(`✔ Exported ${data.length} records to ${col.name}.json`);
    }

    console.log('\n🎉 Database export completed successfully!');
    console.log(`All files are saved in: ${EXPORT_DIR}`);
  } catch (error) {
    console.error('Export failed with error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from database.');
  }
}

exportDatabase();
