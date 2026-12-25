const { app, request } = require('./setup');

describe('Pages', () => {
  it('should ignore a payment query that is not a known string', async () => {
    for (const query of ['payment[toString]=x', 'payment=unknown', 'payment=success&payment=failed']) {
      const res = await request(app).get(`/orders/some-order?${query}`);

      expect(res.status, query).toBe(200);
      expect(res.text).toContain('data-payment-result=""');
    }
  });

  it('should pass a known payment result to the order page', async () => {
    const res = await request(app).get('/orders/some-order?payment=pending');

    expect(res.status).toBe(200);
    expect(res.text).toContain('data-payment-result="pending"');
  });

  it('should not expose template details when rendering fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failRender = (name, options, callback) => callback(new Error('/srv/app/views/secret.ejs:1'));

    // `app` from setup is the listening server; patch the Express app behind it
    const expressApp = require('../app');
    const originalRender = expressApp.render;
    expressApp.render = failRender;
    try {
      for (const path of ['/', '/admin/orders', '/no-such-page']) {
        const res = await request(app).get(path);

        expect(res.status, path).toBe(500);
        expect(res.text).not.toContain('secret.ejs');
      }
    } finally {
      expressApp.render = originalRender;
      consoleError.mockRestore();
    }
  });
});
