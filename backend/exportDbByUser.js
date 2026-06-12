const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const { decrypt } = require('./utils/cryptoMnemonic');

const User = require('./models/User');
const Message = require('./models/Message');
const Conversation = require('./models/Conversation');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/anonymous_chat';
const USER_DATA_DIR = path.join(__dirname, '..', 'db_export', 'users_data');

async function exportDatabaseByUser() {
  try {
    console.log('Connecting to database:', MONGO_URI);
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB successfully.');

    // Ensure users_data folder exists
    if (!fs.existsSync(USER_DATA_DIR)) {
      fs.mkdirSync(USER_DATA_DIR, { recursive: true });
    }
    console.log('Output folder target:', USER_DATA_DIR);

    const users = await User.find({}).lean();
    console.log(`Found ${users.length} users to process.`);

    for (const u of users) {
      // Find all conversations this user is a participant in
      const conversations = await Conversation.find({
        participants: u.pin
      }).lean();

      const userConversations = [];

      for (const conn of conversations) {
        // Find messages belonging to this conversation
        const messages = await Message.find({
          conversationId: conn._id
        }).lean();

        // Retrieve peer participants info for readability
        const peerPins = conn.participants.filter(p => p !== u.pin);
        const peers = await User.find({ pin: { $in: peerPins } }).select('displayName pin').lean();

        userConversations.push({
          conversationId: conn._id,
          type: conn.type,
          name: conn.name,
          groupPin: conn.pin,
          participants: conn.participants,
          peers: peers, // list of other users in this chat
          messages: messages.map(m => ({
            messageId: m._id,
            senderPin: m.senderPin,
            text: m.text,
            iv: m.iv,
            encrypted: m.encrypted,
            timestamp: m.timestamp
          }))
        });
      }

      const userPayload = {
        userProfile: {
          displayName: u.displayName,
          pin: u.pin,
          recoveryMnemonic: decrypt(u.recoveryMnemonic),
          publicKey: u.publicKey,
          createdAt: u.createdAt
        },
        chatsCount: userConversations.length,
        chats: userConversations
      };

      const filePath = path.join(USER_DATA_DIR, `${u.pin}.json`);
      fs.writeFileSync(filePath, JSON.stringify(userPayload, null, 2), 'utf8');
      console.log(`✔ Generated nested profile: ${u.displayName} (${u.pin}.json)`);
    }

    console.log('\n🎉 Nested user-centric export completed successfully!');
    console.log(`All files are saved in: ${USER_DATA_DIR}`);
  } catch (error) {
    console.error('Export by user failed with error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from database.');
  }
}

exportDatabaseByUser();
