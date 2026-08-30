const mongoose = require('mongoose');

const StatusSchema = new mongoose.Schema({
  userPin: {
    type: String,
    required: true,
    index: true
  },
  type: {
    type: String,
    enum: ['text', 'photo'],
    default: 'text'
  },
  content: {
    type: String,
    required: true
  },
  caption: {
    type: String,
    default: ''
  },
  bgColor: {
    type: String,
    default: '#00a884'
  },
  iv: {
    type: String,
    default: null
  },
  encrypted: {
    type: Boolean,
    default: false
  },
  keyEnvelopes: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 86400 // Automatically deletes the status from MongoDB after 24 hours (86,400 seconds)
  }
});

module.exports = mongoose.model('Status', StatusSchema);
