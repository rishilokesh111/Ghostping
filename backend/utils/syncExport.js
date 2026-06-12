const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { decrypt } = require('./cryptoMnemonic');

const EXPORT_DIR = path.join(__dirname, '..', '..', 'db_export');
const USER_DATA_DIR = path.join(EXPORT_DIR, 'users_data');

async function syncCollection(collectionName, model) {
  try {
    if (!fs.existsSync(EXPORT_DIR)) {
      fs.mkdirSync(EXPORT_DIR, { recursive: true });
    }
    const data = await model.find({}).lean();
    const filePath = path.join(EXPORT_DIR, `${collectionName}.json`);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    console.log(`[Auto-Sync] Synced "${collectionName}.json" (${data.length} records).`);
  } catch (error) {
    console.error(`[Auto-Sync] Error exporting ${collectionName}:`, error);
  }
}

async function syncUserCentric() {
  try {
    const User = mongoose.model('User');
    const Message = mongoose.model('Message');
    const Conversation = mongoose.model('Conversation');

    if (!fs.existsSync(USER_DATA_DIR)) {
      fs.mkdirSync(USER_DATA_DIR, { recursive: true });
    }

    const users = await User.find({}).lean();
    const activePins = new Set(users.map(u => u.pin));

    // Clean up deleted user files
    if (fs.existsSync(USER_DATA_DIR)) {
      const files = fs.readdirSync(USER_DATA_DIR);
      for (const file of files) {
        const pin = path.basename(file, '.json');
        if (file.endsWith('.json') && !activePins.has(pin)) {
          try {
            fs.unlinkSync(path.join(USER_DATA_DIR, file));
            console.log(`[Auto-Sync] Cleaned up file for deleted user PIN: ${pin}`);
          } catch {}
        }
      }
    }

    for (const u of users) {
      const conversations = await Conversation.find({ participants: u.pin }).lean();
      const userConversations = [];

      for (const conn of conversations) {
        const messages = await Message.find({ conversationId: conn._id }).lean();
        const peerPins = conn.participants.filter(p => p !== u.pin);
        const peers = await User.find({ pin: { $in: peerPins } }).select('displayName pin').lean();

        userConversations.push({
          conversationId: conn._id,
          type: conn.type,
          name: conn.name,
          groupPin: conn.pin,
          participants: conn.participants,
          peers: peers,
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
    }
    console.log(`[Auto-Sync] Synced user-centric data profiles inside "db_export/users_data/".`);
  } catch (error) {
    if (error.name !== 'MissingSchemaError') {
      console.error('[Auto-Sync] Error generating user-centric files:', error);
    }
  }
}

function registerSyncHooks(schema, collectionName, modelName) {
  const sync = () => {
    // Small timeout to ensure database write is completed
    setTimeout(() => {
      try {
        const model = mongoose.model(modelName);
        syncCollection(collectionName, model);
        syncUserCentric();
      } catch (e) {
        console.error(`[Auto-Sync] Model resolution error for ${modelName}:`, e);
      }
    }, 150);
  };

  schema.post('save', sync);
  schema.post('remove', sync);
  schema.post('updateOne', sync);
  schema.post('updateMany', sync);
  schema.post('findOneAndUpdate', sync);
  schema.post('findOneAndDelete', sync);
  schema.post('deleteMany', sync);
  schema.post('deleteOne', sync);
}

module.exports = { registerSyncHooks, syncCollection, syncUserCentric };
