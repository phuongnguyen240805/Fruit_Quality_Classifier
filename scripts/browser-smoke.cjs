/* Browser regression test against an isolated QA database. Never use production credentials. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');

async function main() {
  let credentials = process.env.QA_CREDENTIALS
    ? JSON.parse(await fs.readFile(process.env.QA_CREDENTIALS, 'utf8'))
    : { email: process.env.QA_EMAIL, password: process.env.QA_PASSWORD };
  assert(credentials.email && credentials.password, 'Dedicated QA credentials required');
  const origin = process.env.QA_BASE_URL || 'http://127.0.0.1:3210';
  const output = path.resolve(process.env.QA_OUTPUT || 'output/qa');
  await fs.mkdir(output, { recursive: true });
  const samples = JSON.parse(process.env.QA_SAMPLES || '[]');
  assert(samples.length, 'QA_SAMPLES must contain fruit and file paths');
  let proxy;
  if (process.env.QA_PROXY_TARGET) {
    proxy = http.createServer((req, res) => {
      const upstream = http.request(new URL(req.url, process.env.QA_PROXY_TARGET), { method: req.method, headers: req.headers }, response => {
        res.writeHead(response.statusCode, response.headers); response.pipe(res);
      });
      upstream.on('error', () => { res.writeHead(502); res.end(); });
      req.pipe(upstream);
    });
    await new Promise(resolve => proxy.listen(new URL(origin).port, '127.0.0.1', resolve));
  }
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'vi-VN' });
  const page = await context.newPage();
  const errors = [];
  const evidence = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  page.setDefaultTimeout(30000);
  await page.addInitScript(() => { window.print = () => { window.__prints = (window.__prints || 0) + 1; }; });
  const fit = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Horizontal overflow: ${page.url()}`);
  const images = async () => {
    await page.evaluate(async () => { await document.fonts.ready; await Promise.all(Array.from(document.images, image => image.decode())); });
    assert(await page.locator('article img').count() > 0, 'Report images missing');
  };
  try {
    await page.goto(origin + '/batches');
    await page.waitForURL('**/login');
    if (process.env.QA_SIGNUP_EMAIL) {
      await page.getByRole('link', { name: 'Tạo tài khoản', exact: true }).click();
      await page.getByRole('heading', { name: 'Tạo tài khoản AgriScan', exact: true }).waitFor();
      await page.getByLabel('Họ và tên', { exact: true }).fill('Người kiểm tra mới');
      await page.getByLabel('Email', { exact: true }).fill(process.env.QA_SIGNUP_EMAIL);
      await page.getByLabel('Mật khẩu', { exact: true }).fill(credentials.password);
      await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill('mismatched-password');
      await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Mật khẩu xác nhận không khớp' }).waitFor();
      await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill(credentials.password);
      await page.getByLabel('Hiện mật khẩu', { exact: true }).check();
      assert.equal(await page.getByLabel('Mật khẩu', { exact: true }).getAttribute('type'), 'text');
      await page.getByLabel('Hiện mật khẩu', { exact: true }).uncheck();
      await page.screenshot({ path: path.join(output, 'signup-desktop.png'), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 }); await fit();
      await page.screenshot({ path: path.join(output, 'signup-mobile.png'), fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
      const initialBatches = page.waitForResponse(response => response.url() === origin + '/api/batches' && response.request().method() === 'GET');
      await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
      await page.waitForURL('**/batches');
      const ownBatches = await initialBatches;
      assert(ownBatches.ok());
      assert.equal((await ownBatches.json()).data.length, 0, 'New account data must be isolated');
      const actor = await page.evaluate(async () => (await (await fetch('/api/auth/me')).json()).user);
      assert.equal(actor.role, 'INSPECTOR');
      assert.equal(actor.email, process.env.QA_SIGNUP_EMAIL);
      assert.equal(await page.locator('main a[href^="/batches/"]').count(), 0, 'New accounts must not see other users batches');
      await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
      await page.waitForURL('**/login');
      await page.getByLabel('Email', { exact: true }).fill(process.env.QA_SIGNUP_EMAIL);
      await page.getByLabel('Mật khẩu', { exact: true }).fill('wrong-password-value');
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Email hoặc mật khẩu không đúng' }).waitFor();
      await page.getByRole('link', { name: 'Tạo tài khoản', exact: true }).click();
      await page.getByLabel('Họ và tên', { exact: true }).fill('Tài khoản trùng');
      await page.getByLabel('Email', { exact: true }).fill(process.env.QA_SIGNUP_EMAIL.toUpperCase());
      await page.getByLabel('Mật khẩu', { exact: true }).fill(credentials.password);
      await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill(credentials.password);
      await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Email này đã được đăng ký' }).waitFor();
      await page.getByRole('link', { name: 'Đăng nhập', exact: true }).click();
      credentials = { ...credentials, email: process.env.QA_SIGNUP_EMAIL.toUpperCase() };
      console.log('PASS: signup UI, confirmation, password visibility, automatic login, isolation, logout, invalid login');
    }
    await page.screenshot({ path: path.join(output, 'login-desktop.png'), fullPage: true });
    await page.getByLabel('Email', { exact: true }).fill(credentials.email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(credentials.password);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL('**/batches');
    console.log('PASS: browser login');
    await page.goto(origin + '/');
    await page.getByRole('heading', { name: 'Quét mẫu trái cây', exact: true }).waitFor();
    await page.getByText('Loại mô hình đang hỗ trợ:', { exact: false }).waitFor();
    await fit();
    await page.screenshot({ path: path.join(output, 'scanner-empty-desktop.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 }); await fit();
    await page.screenshot({ path: path.join(output, 'scanner-empty-mobile.png'), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.route('**/api/predict', async route => {
      await new Promise(resolve => setTimeout(resolve, 1200));
      await route.continue();
    });
    for (const sample of samples) {
      console.log(`Checking ${sample.fruit}`);
      const code = `QA-${sample.fruit}-${Date.now()}`;
      await page.goto(origin + '/batches');
      await page.locator('summary').filter({ hasText: 'Tạo lô hàng' }).click();
      await page.getByLabel('Mã lô', { exact: true }).fill(code);
      await page.getByLabel('Tên lô', { exact: true }).fill('Kiểm thử chất lượng trái cây và phiếu xác nhận bằng hình ảnh');
      await page.locator('select[name=fruitType]').selectOption(sample.fruit);
      await page.getByLabel('Nguồn hàng', { exact: true }).fill('Nhà vườn kiểm thử – Tiếng Việt có dấu');
      await page.getByLabel('Số lượng', { exact: true }).fill('10');
      await page.getByLabel('Ngày nhập', { exact: true }).fill('2026-12-12');
      await page.getByLabel('Ghi chú', { exact: true }).fill('Dữ liệu chạy thử. Kết quả chỉ áp dụng cho mẫu được kiểm tra.');
      await page.getByRole('button', { name: 'Tạo lô', exact: true }).click();
      await page.getByRole('link').filter({ hasText: code }).click();
      await page.getByRole('heading', { name: /Phiếu kiểm tra/ }).waitFor();
      const batchUrl = page.url();
      assert(await page.getByRole('button', { name: 'Chốt lô', exact: true }).isDisabled());
      await page.getByRole('link', { name: 'Thêm ảnh vào lô', exact: true }).click();
      await page.locator('input[type=file]').setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
      await page.getByRole('alert').filter({ hasText: 'Có ảnh không đúng định dạng' }).waitFor();
      assert.equal(await page.locator('.lab-queue article').count(), 0);
      await page.locator('input[type=file]').setInputFiles(sample.files);
      await page.waitForFunction(count => document.querySelectorAll('.lab-queue article').length === count, sample.files.length);
      // Exercise a recoverable API failure without altering the real inference service.
      await page.route('**/api/predict', route => route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ success: false, error: 'QA: AI tạm thời không sẵn sàng' }) }), { times: sample.files.length });
      await page.getByRole('button', { name: 'Phân tích / thử lại ảnh lỗi', exact: true }).click();
      await page.waitForFunction(count => document.querySelectorAll('.lab-queue-status.failed').length === count, sample.files.length);
      assert(await page.getByLabel('Lô đang kiểm tra').isDisabled(), 'Failed attempts must stay associated with the selected batch');
      await page.screenshot({ path: path.join(output, `${sample.fruit}-retry.png`), fullPage: true });
      await page.getByRole('button', { name: 'Phân tích / thử lại ảnh lỗi', exact: true }).click();
      await page.locator('.lab-optical-view .lab-scan-line').waitFor();
      assert.equal(await page.locator('.lab-optical-view .lab-scan-line').evaluate(el => getComputedStyle(el).animationName), 'scan-line');
      await page.screenshot({ path: path.join(output, `${sample.fruit}-processing.png`), fullPage: true });
      await page.waitForFunction(count => Array.from(document.querySelectorAll('article p')).filter(el => el.textContent === 'Hoàn thành').length === count, sample.files.length, { timeout: 180000 });
      await images();
      console.log(`PASS: ${sample.fruit} inference and images`);
      await fit();
      await page.screenshot({ path: path.join(output, `${sample.fruit}-scanner.png`), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 }); await fit();
      await page.screenshot({ path: path.join(output, `${sample.fruit}-scanner-mobile.png`), fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(batchUrl);
      await page.locator('article').first().waitFor();
      assert.equal(await page.locator('article').count(), sample.files.length);
      for (let n = 0; n < sample.files.length; n += 1) {
        const article = page.locator('article').nth(n);
        await article.locator('details').evaluate(el => { el.open = true; });
        if (n === 2) await article.getByLabel('Ảnh không phù hợp', { exact: true }).check();
        else {
          await article.locator('select[name=fruitType]').selectOption(sample.fruit);
          await article.locator('select[name=qualityStatus]').selectOption(n === 0 ? 'rotten' : 'fresh');
        }
        await article.getByLabel('Ghi chú', { exact: n !== 2 }).fill(n === 2 ? 'Ảnh thử nghiệm không phù hợp để kết luận.' : `Người kiểm tra xác nhận mẫu ${n + 1}; giữ nguyên dự đoán AI để đối chiếu.`);
        const saved = page.waitForResponse(response => /\/api\/scans\/\d+$/.test(response.url()) && response.request().method() === 'POST');
        await article.getByRole('button', { name: 'Xác nhận mẫu', exact: true }).click();
        assert.equal((await saved).status(), 201);
        await article.getByRole('button', { name: 'Lưu điều chỉnh mới', exact: true }).waitFor();
      }
      const downloading = page.waitForEvent('download');
      await page.getByRole('link', { name: 'Tải CSV', exact: true }).click();
      const csv = await downloading;
      const csvPath = path.join(output, `${sample.fruit}-report.csv`);
      await csv.saveAs(csvPath);
      assert((await fs.readFile(csvPath, 'utf8')).includes('Người kiểm tra'));
      await page.getByRole('button', { name: 'Chốt lô', exact: true }).click();
      await page.getByText(/Trạng thái: Đã hoàn tất/).waitFor();
      assert.equal(await page.locator('article form').count(), 0);
      const scanIds = await page.locator('article h3').allTextContents();
      await images(); await fit();
      await page.screenshot({ path: path.join(output, `${sample.fruit}-desktop.png`), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await fit();
      await page.screenshot({ path: path.join(output, `${sample.fruit}-mobile.png`), fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.getByLabel('Lọc mẫu').selectOption('rotten');
      assert.equal(await page.locator('article').count(), 1);
      await page.getByRole('button', { name: 'In / Lưu PDF', exact: true }).click();
      await page.waitForFunction(() => window.__prints > 0);
      assert.equal(await page.locator('article').count(), sample.files.length, 'Print must include all samples');
      await images();
      await page.emulateMedia({ media: 'print' });
      assert(await page.locator('.no-print').evaluateAll(elements => elements.every(el => getComputedStyle(el).display === 'none')));
      await page.pdf({ path: path.join(output, `${sample.fruit}-report.pdf`), format: 'A4', printBackground: true, preferCSSPageSize: true });
      await page.emulateMedia({ media: 'screen' });
      evidence.push({ fruit: sample.fruit, batchUrl, samples: sample.files.length, scanIds, pdf: `${sample.fruit}-report.pdf`, passed: true });
      console.log(`PASS: ${sample.fruit} review, completion, CSV, mobile, PDF`);
      await page.route('**/api/images/**', route => route.abort());
      await page.reload();
      await page.getByRole('button', { name: 'In / Lưu PDF', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Chưa tải được đầy đủ ảnh' }).waitFor();
      assert.equal(await page.evaluate(() => window.__prints || 0), 0, 'Broken images must block printing');
      await page.unroute('**/api/images/**');
      await page.goto(origin + '/dashboard');
      await page.getByRole('heading', { level: 1 }).waitFor();
      await page.getByRole('heading', { name: 'So sánh các lô', exact: true }).waitFor();
      await page.screenshot({ path: path.join(output, `${sample.fruit}-dashboard.png`), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 }); await fit();
      await page.screenshot({ path: path.join(output, `${sample.fruit}-dashboard-mobile.png`), fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
    }
    await page.goto(origin + '/history');
    await page.getByRole('heading', { name: 'Nhật Ký Kiểm Định', exact: true }).waitFor();
    await page.getByTitle('Xoá', { exact: true }).first().waitFor();
    await page.getByTitle('Xoá', { exact: true }).first().click();
    await page.getByRole('alert').filter({ hasText: /hoàn tất|xác nhận/i }).waitFor();
    await page.screenshot({ path: path.join(output, 'history-desktop.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 }); await fit();
    await page.screenshot({ path: path.join(output, 'history-mobile.png'), fullPage: true });
    assert.deepEqual(errors, [], 'Browser runtime errors');
    await fs.writeFile(path.join(output, 'results.json'), JSON.stringify({ passed: true, evidence, errors }, null, 2));
    console.log('PASS: browser login, batches, inference, review, CSV, completion, desktop/mobile, print/PDF');
  } catch (error) {
    console.error('Browser runtime errors:', errors);
    await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {});
    throw error;
  } finally {
    await context.close(); await browser.close(); if (proxy) proxy.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
