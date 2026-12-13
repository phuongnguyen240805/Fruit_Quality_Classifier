/* End-to-end application smoke test. Uses a disposable inference stub, not a trained model.
   Set SMOKE_DATABASE_URL to a dedicated MySQL database; migrations must already be applied. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');
const database = process.env.SMOKE_DATABASE_URL;
if (!database) throw new Error('Set SMOKE_DATABASE_URL to a dedicated test database');
const db = new PrismaClient({ datasources: { db: { url: database } } });
const origin = 'http://127.0.0.1:3210';
const devAliases = process.env.SMOKE_DEV_ALIASES === '1';
const suffix = crypto.randomUUID();
const storage = path.resolve('.next', `smoke-images-${suffix}`);
const password = crypto.randomBytes(20).toString('hex');
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAY0lEQVR4nO3PQQ3AIADAQEAXbxQjcCJ4XJb0FLRz3zP+bOmAVw1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oH69kAbamCWzwAAAAAElFTkSuQmCC';
let server, inference;
let fruitScore = 80;
const users = [];
const signupEmail = `signup-${suffix}@example.test`;
const browserSignupEmail = `browser-signup-${suffix}@example.test`;
async function call(route, options = {}, cookie) {
  const response = await fetch(origin + route, { ...options, headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...options.headers } });
  return response;
}
const json = body => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
async function main() {
  const salt = crypto.randomBytes(16).toString('hex');
  for (const index of [1, 2]) users.push(await db.user.create({ data: { email: `smoke-${suffix}-${index}@example.test`, name: 'Smoke Test', passwordHash: `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}` } }));
  inference = http.createServer((req, res) => {
    req.resume();
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/health') return res.end(JSON.stringify({ status: 'ok', models_loaded: true, supported_fruits: ['apple', 'banana', 'orange'], quality_supported_fruits: ['apple', 'banana', 'orange'], review_required: true, model_versions: { fruit: 'smoke', quality: 'smoke' } }));
    return res.end(JSON.stringify({ success: true, best_fruit: 'apple', best_fruit_confidence: fruitScore, fruit_predictions: { apple: fruitScore, banana: (100 - fruitScore) / 2, orange: (100 - fruitScore) / 2 }, quality_status: 'fresh', quality_confidence: 90, quality_predictions: { fresh: 90, rotten: 10 }, original_image: png, heatmap_image: png, heatmap_target: 'fresh', supported_fruits: ['apple', 'banana', 'orange'], review_required: true, review_reasons: ['model_not_validated'], model_versions: { fruit: 'smoke', quality: 'smoke' } }));
  });
  await new Promise(resolve => inference.listen(3211, '127.0.0.1', resolve));
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', devAliases ? 'dev' : 'start', '-p', '3210'], { env: { ...process.env, DATABASE_URL: database, APP_ORIGIN: devAliases ? 'http://localhost:3210' : origin, FLASK_API_URL: 'http://127.0.0.1:3211', IMAGE_DIR: storage }, stdio: 'inherit' });
  let ready = false;
  for (let tries = 0; tries < 60; tries += 1) {
    try { if ((await call('/login')).ok) { ready = true; break; } } catch { /* server starting */ }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert(ready, 'Server did not start');
  assert.equal((await call('/api/batches')).status, 401);
  const registration = { name: 'Người đăng ký thử', email: signupEmail, password, confirmPassword: password, role: 'ADMIN' };
  const registrations = await Promise.all([1, 2].map(() => call('/api/auth/signup', { method: 'POST', ...json(registration) })));
  assert.deepEqual(registrations.map(result => result.status).sort(), [201, 409]);
  const signedUp = await db.user.findUniqueOrThrow({ where: { email: signupEmail } });
  assert.equal(signedUp.role, 'INSPECTOR');
  assert.notEqual(signedUp.passwordHash, password);
  const registrationCookie = registrations.find(result => result.status === 201).headers.get('set-cookie').split(';')[0];
  const newSession = await call('/api/auth/me', {}, registrationCookie);
  assert.equal(newSession.status, 200);
  assert.equal((await newSession.json()).user.role, 'INSPECTOR');
  assert.equal((await call('/api/auth/login', { method: 'POST', ...json({ email: signupEmail.toUpperCase(), password }) })).status, 200);
  console.log('PASS: registration, concurrent duplicate rejection, inspector role, automatic session');
  const cookies = [];
  for (const user of users) {
    const login = await call('/api/auth/login', { method: 'POST', ...json({ email: user.email, password }) });
    assert.equal(login.status, 200);
    cookies.push(login.headers.get('set-cookie').split(';')[0]);
  }
  const [owner, stranger] = cookies;
  let response = await call('/api/batches', { method: 'POST', ...json({ code: `TEST-${suffix}`, name: 'Test batch', fruitType: 'apple', quantity: 10, unit: 'quả', receivedAt: '2026-12-12', rottenThreshold: 20 }) }, owner);
  assert.equal(response.status, 201); const batch = (await response.json()).data;
  assert.equal((await call(`/api/batches/${batch.id}`, {}, stranger)).status, 404);
  assert.equal((await call(`/api/batches/${batch.id}`, {}, registrationCookie)).status, 404);
  response = await call(`/api/batches/${batch.id}`, { method: 'PATCH', ...json({ action: 'update', code: batch.code, name: 'Updated batch', fruitType: 'apple', quantity: 11, unit: 'quả', receivedAt: '2026-12-12', rottenThreshold: 20, notes: 'Updated metadata' }) }, owner);
  assert.equal(response.status, 200);

  const form = new FormData(); form.append('batch_id', String(batch.id)); form.append('file', new Blob([Buffer.from(png.split(',')[1], 'base64')], { type: 'image/png' }), 'mango.jpg');
  response = await call('/api/predict', { method: 'POST', body: form }, owner);
  assert.equal(response.status, 200); const prediction = await response.json(); assert.equal(prediction.fruitType, 'apple');
  assert.equal((await call(prediction.originalImage, {}, stranger)).status, 404);
  assert.equal((await call(prediction.originalImage, {}, owner)).status, 200);
  const complete = () => call(`/api/batches/${batch.id}`, { method: 'PATCH', ...json({ action: 'complete' }) }, owner);
  assert.equal((await complete()).status, 409);
  response = await call(`/api/scans/${prediction.scanId}`, { method: 'POST', ...json({ fruitType: 'apple', qualityStatus: 'rotten', notes: 'Review correction' }) }, owner);
  assert.equal(response.status, 201);
  response = await call(`/api/batches/${batch.id}`, {}, owner); const detail = await response.json();
  assert.equal(detail.stats.rotten, 1); assert.equal(detail.stats.corrected, 1); assert.equal(detail.stats.alert, true);
  assert.equal(detail.data.scans[0].qualityStatus, 'fresh');
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  response = await call(`/api/inspection-stats?from=${today}&to=${today}&fruit=apple`, {}, owner);
  assert.equal(response.status, 200); const stats = (await response.json()).data;
  assert.equal(stats.totals.rotten, 1); assert.equal(stats.byFruit.apple.rotten, 1);
  response = await call(`/api/inspection-stats?from=${today}&to=${today}`, {}, stranger);
  assert.equal(response.status, 200); assert.equal((await response.json()).data.rows.length, 0);

  assert.equal((await complete()).status, 200);
  assert.equal((await call(`/api/batches/${batch.id}`, { method: 'PATCH', ...json({ action: 'update', code: batch.code, name: 'Forbidden edit', fruitType: 'apple', quantity: 10, unit: 'quả', receivedAt: '2026-12-12' }) }, owner)).status, 409);
  assert.equal((await call(`/api/scans/${prediction.scanId}`, { method: 'POST', ...json({ fruitType: 'apple', qualityStatus: 'fresh' }) }, owner)).status, 409);
  assert.equal((await call(`/api/history?id=${prediction.scanId}`, { method: 'DELETE' }, owner)).status, 409);
  response = await call(`/api/batches/${batch.id}?format=csv`, {}, owner); assert.equal(response.status, 200); assert((await response.text()).includes('Review correction'));
  console.log('PASS: login, ownership, upload, protected images, review, statistics, completion, CSV');
  fruitScore = 95;
  for (const fruitType of ['apple', 'orange']) {
    response = await call('/api/batches', { method: 'POST', ...json({ code: `AUTO-${fruitType}-${suffix}`, name: 'Automatic AI batch', fruitType, quantity: 1, unit: 'quả', receivedAt: '2026-12-12', rottenThreshold: 20 }) }, owner);
    assert.equal(response.status, 201);
    const automaticBatch = (await response.json()).data;
    const upload = new FormData(); upload.append('batch_id', String(automaticBatch.id)); upload.append('file', new Blob([Buffer.from(png.split(',')[1], 'base64')], { type: 'image/png' }), 'sample.png');
    response = await call('/api/predict', { method: 'POST', body: upload }, owner);
    assert.equal(response.status, 200);
    const automatic = await response.json();
    assert.equal(automatic.reviewRequired, fruitType !== 'apple');
    assert(automatic.advice.includes('Gemini chưa cấu hình'));
    response = await call(`/api/batches/${automaticBatch.id}`, {}, owner);
    const summary = (await response.json()).stats;
    assert.equal(summary.automatic, fruitType === 'apple' ? 1 : 0);
    assert.equal(summary.pendingReview, fruitType === 'apple' ? 0 : 1);
    assert.equal((await call(`/api/batches/${automaticBatch.id}`, { method: 'PATCH', ...json({ action: 'complete' }) }, owner)).status, fruitType === 'apple' ? 200 : 409);
  }
  fruitScore = 80;
  console.log('PASS: automatic AI completion and mandatory review for wrong batch fruit');
  if (process.env.RUN_BROWSER_QA === '1') {
    const fixtureDir = path.join(storage, 'fixtures');
    await fs.mkdir(fixtureDir, { recursive: true });
    const files = [];
    for (let index = 0; index < 3; index += 1) {
      const file = path.join(fixtureDir, `sample-${index}.png`);
      await fs.writeFile(file, Buffer.from(png.split(',')[1], 'base64'));
      files.push(file);
    }
    const browser = spawn(process.execPath, ['scripts/browser-smoke.cjs'], {
      env: { ...process.env, QA_BASE_URL: origin, QA_EMAIL: users[0].email, QA_PASSWORD: password, QA_SIGNUP_EMAIL: browserSignupEmail, QA_SAMPLES: JSON.stringify([{ fruit: 'apple', files }]) },
      stdio: 'inherit',
    });
    const exitCode = await new Promise((resolve, reject) => { browser.on('error', reject); browser.on('exit', resolve); });
    assert.equal(exitCode, 0, 'Browser regression checks failed');
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (server) server.kill(); if (inference) inference.close();
  const registered = await db.user.findMany({ where: { email: { in: [signupEmail, browserSignupEmail] } } });
  const ids = [...users, ...registered].map(user => user.id);
  if (ids.length) {
    await db.scanReview.deleteMany({ where: { reviewerId: { in: ids } } });
    await db.scanHistory.deleteMany({ where: { ownerId: { in: ids } } });
    await db.batch.deleteMany({ where: { ownerId: { in: ids } } });
    await db.session.deleteMany({ where: { userId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
  await db.$disconnect();
  if (path.dirname(storage) === path.resolve('.next') && path.basename(storage) === `smoke-images-${suffix}`) await fs.rm(storage, { recursive: true, force: true });
});
