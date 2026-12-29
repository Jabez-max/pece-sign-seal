
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../models/User';

dotenv.config({ path: '.env.local' });

async function createAdmin() {
  const uri = process.env.MONGODB_URI;
  const fullName = process.env.ADMIN_NAME;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!uri || !fullName || !email || !password) {
    throw new Error(
      'Missing required admin configuration in .env.local'
    );
  }

  if (password.length < 12) {
    throw new Error(
      'Admin password must have at least 12 characters.'
    );
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });

    const databaseName =
      mongoose.connection.db?.databaseName;

    if (databaseName !== 'pece_sign_seal') {
      throw new Error(
        `Wrong database: ${databaseName}. Expected pece_sign_seal.`
      );
    }

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      throw new Error(
        'This admin email already exists.'
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const admin = await User.create({
      fullName,
      email,
      passwordHash,
      role: 'admin',
      isActive: true,
    });

    console.log('\nAdministrator created successfully!');
    console.log('-----------------------------------');
    console.log(`Admin ID: ${admin._id.toString()}`);
    console.log(`Admin Email: ${admin.email}`);
    console.log(`Role: ${admin.role}`);
    console.log(`Database: ${databaseName}`);
    console.log('-----------------------------------');
  } finally {
    await mongoose.disconnect();
  }
}

createAdmin().catch((error: unknown) => {
  console.error(
    '\nAdmin setup failed:',
    error instanceof Error ? error.message : 'Unknown error'
  );

  process.exitCode = 1;
});
