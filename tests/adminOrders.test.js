const jwt = require('jsonwebtoken');
const { app, request, getAdminToken, registerUser } = require('./setup');

describe('Admin Orders API', () => {
  let adminToken;
  let orderId;
  let paidOrderId;

  beforeAll(async () => {
    adminToken = await getAdminToken();

    // Create an order: register user -> add to cart -> place order
    const { token } = await registerUser();
    const prodRes = await request(app).get('/api/products');
    const productId = prodRes.body.data.products[0].id;

    const placeOrder = async () => {
      await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${token}`)
        .send({ productId, quantity: 1 });

      const orderRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .send({
          recipientName: '管理員測試收件人',
          recipientEmail: 'admin-test@example.com',
          recipientAddress: '台北市管理員測試路 456 號',
          shippingMethod: 'home_delivery',
          isRemoteArea: false,
          isExpress: false,
        });
      return orderRes.body.data.id;
    };

    orderId = await placeOrder();
    paidOrderId = await placeOrder();
    await request(app)
      .patch(`/api/orders/${paidOrderId}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'success' });
  });

  it('should get admin order list', async () => {
    const res = await request(app)
      .get('/api/admin/orders')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('error', null);
    expect(res.body).toHaveProperty('message');
    expect(res.body.data).toHaveProperty('orders');
    expect(res.body.data).toHaveProperty('pagination');
    expect(Array.isArray(res.body.data.orders)).toBe(true);
    expect(res.body.data.orders.length).toBeGreaterThan(0);
  });

  it('should filter orders by status', async () => {
    for (const [status, expectedId] of [['pending', orderId], ['paid', paidOrderId]]) {
      const res = await request(app)
        .get(`/api/admin/orders?status=${status}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.orders.map(order => order.id)).toEqual([expectedId]);
      expect(res.body.data.orders[0]).toHaveProperty('status', status);
      expect(res.body.data.pagination).toHaveProperty('total', 1);
    }
  });

  it('should get admin order detail', async () => {
    const res = await request(app)
      .get(`/api/admin/orders/${orderId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('error', null);
    expect(res.body.data).toHaveProperty('id', orderId);
    expect(res.body.data).toHaveProperty('order_no');
    expect(res.body.data).toHaveProperty('subtotal');
    expect(res.body.data).toHaveProperty('shipping_fee');
    expect(res.body.data).toHaveProperty('shipping_method', 'home_delivery');
    expect(res.body.data.total_amount).toBe(
      res.body.data.subtotal + res.body.data.shipping_fee
    );
    expect(res.body.data).toHaveProperty('items');
    expect(res.body.data).toHaveProperty('user');
    expect(Array.isArray(res.body.data.items)).toBe(true);
  });

  it('should deny access to regular user', async () => {
    const { token } = await registerUser();
    const res = await request(app)
      .get('/api/admin/orders')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error).not.toBeNull();
  });

  it('should use the role in the database instead of the token', async () => {
    const { user } = await registerUser();
    const token = jwt.sign(
      { userId: user.id, email: user.email, role: 'admin' },
      process.env.JWT_SECRET
    );
    const res = await request(app)
      .get('/api/admin/orders')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body).toHaveProperty('error', 'FORBIDDEN');
  });
});
