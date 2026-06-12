const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
  conversationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    required: true,
    index: true
  },
  senderPin: {
    type: String,
    required: true
  },
  text: {
    type: String,
    required: [true, 'Message text cannot be empty'],
    // For encrypted messages this stores base64 ciphertext; for legacy it is plaintext
  },
  iv: {
    type: String,
    default: null   // AES-GCM initialization vector, base64-encoded (null = unencrypted legacy msg)
  },
  encrypted: {
    type: Boolean,
    default: false  // true when text is E2EE ciphertext
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

const { registerSyncHooks } = require('../utils/syncExport');
registerSyncHooks(MessageSchema, 'messages', 'Message');

module.exports = mongoose.model('Message', MessageSchema);
