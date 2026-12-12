// Run only on the server: npm run user:create -- email name INSPECTOR|ADMIN
const { PrismaClient } = require('@prisma/client');
const { randomBytes, scryptSync } = require('crypto');
async function main() {
  const [email, name, role = 'INSPECTOR'] = process.argv.slice(2);
  if (!email || !name || !['INSPECTOR', 'ADMIN'].includes(role)) throw new Error('Usage: npm run user:create -- email name INSPECTOR|ADMIN');
  const password = process.env.NEW_USER_PASSWORD;
  if (!password || password.length < 12 || password.length > 200) throw new Error('Set NEW_USER_PASSWORD (12-200 characters) in the current shell. Do not commit it.');
  const salt = randomBytes(16).toString('hex');
  const passwordHash = `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
  const db = new PrismaClient();
  try {
    await db.user.create({ data: { email: email.toLowerCase().trim(), name, role, passwordHash } });
    console.log('Account created');
  } finally { await db.$disconnect(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
