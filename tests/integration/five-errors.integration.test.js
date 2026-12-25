// 五個主要錯誤的回歸測試（docs/ai-review.md 第 1～4 項與被跳過的測試）
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const app = require('../setup/testServer');
const { ECPAY_CONFIG } = require('../../src/utils/ecpay');
const { db, resetDatabase, createProduct } = require('./helpers');

// 比對停用或只跑單一測試的寫法：方法呼叫、x 開頭的別名，以及測試選項
const DISABLED_TEST_PATTERN =
  /\.(skip|only|todo|skipIf|runIf|fixme)\b|\bx(it|test|describe)\s*\(|\b(skip|only|todo)\s*:/;

async function registerMember(email) {
  const response = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'password123', name: '回歸測試會員' });

  expect(response.status).toBe(201);
  return response.body.data;
}

async function addToCart(token, productId, quantity) {
  const response = await request(app)
    .post('/api/cart')
    .set('Authorization', `Bearer ${token}`)
    .send({ productId, quantity });

  expect(response.status).toBe(200);
  return response.body.data;
}

async function checkout(token) {
  const response = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${token}`)
    .send({
      recipientName: '回歸測試收件人',
      recipientEmail: 'recipient.regression@example.com',
      recipientAddress: '台北市信義區測試路 100 號',
      shippingMethod: 'home_delivery',
      isRemoteArea: false,
      isExpress: false
    });

  expect(response.status).toBe(201);
  return response.body.data;
}

function listTestFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listTestFiles(fullPath);
    return /\.(js|mjs|cjs|ts)$/.test(entry.name) ? [fullPath] : [];
  });
}

describe('Regression tests for the five main errors', () => {
  beforeEach(() => {
    resetDatabase();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetDatabase();
  });

  afterAll(() => {
    db.close();
  });

  it('returns 404 when a member reads another member\'s order', async () => {
    const product = createProduct();
    const owner = await registerMember('owner@example.com');
    const intruder = await registerMember('intruder@example.com');
    await addToCart(owner.token, product.id, 1);
    const order = await checkout(owner.token);

    const response = await request(app)
      .get(`/api/orders/${order.id}`)
      .set('Authorization', `Bearer ${intruder.token}`);

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ data: null, error: 'NOT_FOUND', message: expect.any(String) });
  });

  it.each([
    [1500, 0],
    [1499, 120]
  ])('charges home delivery for a subtotal of %i with a fee of %i', async (price, shippingFee) => {
    const product = createProduct({ price });
    const member = await registerMember('shipping@example.com');
    await addToCart(member.token, product.id, 1);

    const order = await checkout(member.token);

    expect(order).toMatchObject({
      subtotal: price,
      shipping_fee: shippingFee,
      total_amount: price + shippingFee
    });
  });

  it('has no disabled or focused tests under tests/', () => {
    // 樣本用字串組合，避免本檔案被自己比對到
    for (const sample of [['it', 'skip'], ['describe', 'only'], ['test', 'todo']]) {
      expect(sample.join('.')).toMatch(DISABLED_TEST_PATTERN);
    }

    const testsDirectory = path.resolve(__dirname, '..');
    const offenders = listTestFiles(testsDirectory).flatMap(file =>
      fs.readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, index) => (DISABLED_TEST_PATTERN.test(line)
          ? [`${path.relative(testsDirectory, file)}:${index + 1}`]
          : []))
    );

    expect(offenders).toEqual([]);
  });

  it('keeps the order pending when a paid response has no CheckMacValue', async () => {
    const product = createProduct();
    const member = await registerMember('unsigned-payment@example.com');
    await addToCart(member.token, product.id, 1);
    const order = await checkout(member.token);

    const body = new URLSearchParams({
      MerchantID: ECPAY_CONFIG.merchantId,
      MerchantTradeNo: order.order_no.replace(/-/g, ''),
      TradeAmt: String(order.total_amount),
      TradeStatus: '1'
    }).toString();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => body });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await request(app)
      .post(`/api/orders/${order.id}/check-payment`)
      .set('Authorization', `Bearer ${member.token}`);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({ data: null, error: 'ECPAY_QUERY_ERROR', message: expect.any(String) });
    expect(db.prepare('SELECT status FROM orders WHERE id = ?').get(order.id).status).toBe('pending');
  });

  it.each([0.5, 0, -2])('rejects cart quantity %s and changes nothing', async (quantity) => {
    const product = createProduct({ stock: 10 });
    const member = await registerMember('cart-quantity@example.com');
    const item = await addToCart(member.token, product.id, 3);

    const response = await request(app)
      .patch(`/api/cart/${item.id}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ quantity });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ data: null, error: 'VALIDATION_ERROR', message: expect.any(String) });
    expect(db.prepare('SELECT quantity FROM cart_items WHERE id = ?').get(item.id).quantity).toBe(3);
    expect(db.prepare('SELECT stock FROM products WHERE id = ?').get(product.id).stock).toBe(10);
  });
});
