const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');

/**
 * Controlled CLI script to create an Admin account.
 * Public admin registration is intentionally disabled on HTTP endpoints.
 *
 * Usage:
 *   node scripts/createAdmin.js --email admin@surplussync.com --password StrongPassword123 --name "Platform Admin"
 * Or set ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME in environment variables.
 */
function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith('--') && i + 1 < argv.length) {
      const key = argv[i].slice(2);
      args[key] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

async function createAdmin() {
  const args = parseArgs(process.argv.slice(2));

  const email = (args.email || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = args.password || process.env.ADMIN_PASSWORD || '';
  const ownerName = (args.name || process.env.ADMIN_NAME || 'System Administrator').trim();

  if (!email || !password) {
    console.error(
      'Error: Provide --email and --password (or set ADMIN_EMAIL and ADMIN_PASSWORD).'
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('Error: Admin password must be at least 8 characters.');
    process.exit(1);
  }

  await connectDB();

  const existing = await User.findOne({ email });
  if (existing) {
    console.error(`Error: A user with email "${email}" already exists (role: ${existing.role}).`);
    await disconnectDB();
    process.exit(1);
  }

  const adminUser = await User.create({
    businessName: 'SurplusSync Administration',
    ownerName,
    email,
    password,
    phone: '0000000000',
    businessCategory: 'Platform Administration',
    location: 'Headquarters',
    address: 'Platform Operations',
    role: 'admin',
    tradingRole: 'both',
    isActive: true,
  });

  console.log(`Admin account created successfully: ${adminUser.email} (id: ${adminUser._id})`);
  await disconnectDB();
}

createAdmin().catch(async (error) => {
  console.error('Failed to create admin account:', error.message);
  await disconnectDB();
  process.exit(1);
});

