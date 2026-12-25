const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { v4: uuidv4 } = require('uuid');
const { app, request, registerUser } = require('./setup');
const db = require('../src/database');
const { parseOrderListQuery } = require('../src/utils/orderQuery');

function insertOrder(userId, { status = 'pending', createdAt = '2026-01-01 00:00:00' } = {}) {
  const id = uuidv4();
  db.prepare(
    `INSERT INTO orders (id, order_no, user_id, recipient_name, recipient_email, recipient_address,
                         subtotal, total_amount, status, created_at)
     VALUES (?, ?, ?, '收件人', 'recipient@example.com', '台北市測試路 1 號', 100, 100, ?, ?)`
  ).run(id, `TEST-${id}`, userId, status, createdAt);
  return id;
}

function listOrders(token, query = '') {
  return request(app).get(`/api/orders${query}`).set('Authorization', `Bearer ${token}`);
}

async function createMember() {
  const { token, user } = await registerUser();
  return { token, id: user.id };
}

const ids = res => res.body.data.orders.map(order => order.id);

describe('parseOrderListQuery', () => {
  it('uses defaults when nothing is given', () => {
    expect(parseOrderListQuery({})).toEqual({ status: undefined, page: 1, limit: 10 });
  });

  it.each(['pending', 'paid', 'failed'])('accepts status %s', status => {
    expect(parseOrderListQuery({ status }).status).toBe(status);
  });

  it.each([['1', 1], ['49', 49], ['50', 50], ['51', 50], ['100', 50]])(
    'turns limit %s into %i', (limit, expected) => {
      expect(parseOrderListQuery({ limit }).limit).toBe(expected);
    }
  );

  it.each([
    { status: 'unknown' }, { status: '' }, { status: 'PAID' }, { status: ['paid'] },
    { page: '0' }, { page: '-1' }, { page: '1.5' }, { page: '2abc' }, { page: '' }, { page: ['1'] },
    { page: '9'.repeat(30) },
    { limit: '0' }, { limit: '-1' }, { limit: '1.5' }, { limit: 'abc' }, { limit: '' }
  ])('rejects %j', query => {
    expect(parseOrderListQuery(query)).toHaveProperty('error', 'VALIDATION_ERROR');
  });
});

describe('GET /api/orders filter and pagination', () => {
  it('returns an empty first page for a member without orders', async () => {
    const member = await createMember();
    const res = await listOrders(member.token);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      orders: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 }
    });
  });

  it('sorts newest first and pages without gaps or repeats when timestamps are equal', async () => {
    const member = await createMember();
    const newest = insertOrder(member.id, { createdAt: '2026-03-01 00:00:00' });
    const sameTime = Array.from({ length: 11 }, () => insertOrder(member.id));

    const pages = [];
    for (const page of [1, 2, 3, 4]) {
      const res = await listOrders(member.token, `?limit=5&page=${page}`);
      expect(res.status).toBe(200);
      expect(res.body.data.pagination).toEqual({ page, limit: 5, total: 12, totalPages: 3 });
      pages.push(ids(res));
    }

    expect(pages.map(page => page.length)).toEqual([5, 5, 2, 0]);
    expect(pages.flat()).toEqual([newest, ...sameTime.reverse()]);
  });

  it('filters by status and counts only matching orders of the member', async () => {
    const member = await createMember();
    const other = await createMember();
    const byStatus = {};
    for (const status of ['pending', 'paid', 'failed']) {
      byStatus[status] = insertOrder(member.id, { status });
      insertOrder(other.id, { status });
    }

    for (const [status, id] of Object.entries(byStatus)) {
      const res = await listOrders(member.token, `?status=${status}`);
      expect(res.status).toBe(200);
      expect(ids(res)).toEqual([id]);
      expect(res.body.data.pagination.total).toBe(1);
    }

    const all = await listOrders(member.token);
    expect(ids(all).sort()).toEqual(Object.values(byStatus).sort());
  });

  it('returns at most 50 orders per page', async () => {
    const member = await createMember();
    for (let i = 0; i < 51; i++) insertOrder(member.id);

    const res = await listOrders(member.token, '?limit=100');

    expect(ids(res)).toHaveLength(50);
    expect(res.body.data.pagination).toEqual({ page: 1, limit: 50, total: 51, totalPages: 2 });
  });

  it.each(['?status=unknown', '?status=paid&status=pending', '?page=0', '?limit=-1', `?page=${'9'.repeat(30)}`])(
    'returns 400 for %s', async query => {
      const member = await createMember();
      const res = await listOrders(member.token, query);

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ data: null, error: 'VALIDATION_ERROR' });
    }
  );
});

describe('orders page script', () => {
  it('loads every page so members with many orders still see all of them', async () => {
    const member = await createMember();
    const expected = Array.from({ length: 51 }, () => insertOrder(member.id)).reverse();
    let state;
    let mounted;

    vm.runInNewContext(
      fs.readFileSync(path.join(__dirname, '../public/js/pages/orders.js'), 'utf8'),
      {
        Vue: {
          ref: value => ({ value }),
          onMounted: callback => { mounted = callback; },
          createApp: ({ setup }) => ({ mount: () => { state = setup(); } })
        },
        Auth: { requireAuth: () => true },
        formatDate: value => value,
        apiFetch: async url => (await listOrders(member.token, url.replace('/api/orders', ''))).body
      }
    );
    await mounted();

    expect(state.orders.value.map(order => order.id)).toEqual(expected);
    expect(state.loading.value).toBe(false);
  });
});
