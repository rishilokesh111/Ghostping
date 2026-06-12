/**
 * Migration Script: Encrypt all plain-text recovery mnemonics
 * Run once with: node backend/migrateMnemonics.js
 */
require('dotenv').config({ path: __dirname + '/.env' });
const mongoose = require('mongoose');
const { encrypt, sha256 } = require('./utils/cryptoMnemonic');

const MONGO_URI = process.env.MONGO_URI;

async function migrate() {
  console.log('🔄 Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('✅ Connected.\n');

  const db = mongoose.connection.db;
  const usersCollection = db.collection('users');

  // Find all users with plain-text mnemonics (no colon = not encrypted)
  const allUsers = await usersCollection.find({}).toArray();
  console.log(`📋 Total users found: ${allUsers.length}`);

  let migrated = 0;
  let alreadyEncrypted = 0;
  let skipped = 0;

  for (const user of allUsers) {
    const mnemonic = user.recoveryMnemonic;

    if (!mnemonic) {
      console.log(`  ⏭️  SKIP  PIN=${user.pin} — no mnemonic`);
      skipped++;
      continue;
    }

    const isEncrypted = mnemonic.includes(':');
    const hasHash = !!user.recoveryMnemonicHash;

    if (isEncrypted && hasHash) {
      console.log(`  ✅ OK    PIN=${user.pin} — already encrypted`);
      alreadyEncrypted++;
      continue;
    }

    if (isEncrypted && !hasHash) {
      // Encrypted but missing hash — just add the hash
      const { decrypt } = require('./utils/cryptoMnemonic');
      const plain = decrypt(mnemonic);
      const hash = sha256(plain);
      await usersCollection.updateOne(
        { _id: user._id },
        { $set: { recoveryMnemonicHash: hash } }
      );
      console.log(`  🔧 FIXED PIN=${user.pin} — added missing hash`);
      migrated++;
      continue;
    }

    // Plain-text mnemonic — encrypt it and set the hash
    const plainText = mnemonic.trim().toLowerCase().replace(/\s+/g, ' ');
    const encryptedMnemonic = encrypt(plainText);
    const hash = sha256(plainText);

    await usersCollection.updateOne(
      { _id: user._id },
      { $set: { recoveryMnemonic: encryptedMnemonic, recoveryMnemonicHash: hash } }
    );
    console.log(`  🔐 MIGRATED PIN=${user.pin} — "${plainText.split(' ').slice(0, 3).join(' ')}..."`);
    migrated++;
  }

  console.log(`\n📊 Migration Summary:`);
  console.log(`   Migrated/Fixed : ${migrated}`);
  console.log(`   Already secure : ${alreadyEncrypted}`);
  console.log(`   Skipped        : ${skipped}`);
  console.log(`\n✅ Migration complete!`);

  await mongoose.disconnect();
  process.exit(0);
}

migrate().catch((err) => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});
