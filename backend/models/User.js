const mongoose = require('mongoose');
const { encrypt, sha256, decrypt } = require('../utils/cryptoMnemonic');

const UserSchema = new mongoose.Schema({
  displayName: {
    type: String,
    required: [true, 'Display Name is required'],
    trim: true,
    minlength: [2, 'Display Name must be at least 2 characters long'],
    maxlength: [30, 'Display Name cannot exceed 30 characters']
  },
  pin: {
    type: String,
    required: true,
    unique: true,
    index: true,
    trim: true
  },
  recoveryMnemonic: {
    type: String,
    required: true
  },
  recoveryMnemonicHash: {
    type: String,
    required: true,
    index: true
  },
  socketId: {
    type: String,
    default: null
  },
  lastSeen: {
    type: Date,
    default: null   // null = currently online; Date = last disconnect time
  },
  publicKey: {
    type: String,
    default: null   // ECDH P-256 public key stored as JWK JSON string
  },
  encryptedPrivateKey: {
    type: String,
    default: null   // Client-encrypted ECDH private key backup
  },
  isPrivate: {
    type: Boolean,
    default: false
  },
  profilePhoto: {
    type: String,
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Pre-validation hook to hash and encrypt recovery mnemonic
UserSchema.pre('validate', function (next) {
  if (this.recoveryMnemonic) {
    const isEncrypted = this.recoveryMnemonic.includes(':');
    if (!isEncrypted) {
      const plainText = this.recoveryMnemonic.trim();
      this.recoveryMnemonicHash = sha256(plainText);
      this.recoveryMnemonic = encrypt(plainText);
    } else if (!this.recoveryMnemonicHash) {
      const plainText = decrypt(this.recoveryMnemonic);
      this.recoveryMnemonicHash = sha256(plainText);
    }
  }
  next();
});

module.exports = mongoose.model('User', UserSchema);
