import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createNexusServer } from '../src/server.mjs';

async function start(options) {
  const server = createNexusServer(options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    client() {
      let cookie;
      async function request(path, method = 'GET', body) {
        const headers = { origin };
        if (cookie) headers.cookie = cookie;
        if (body !== undefined) headers['content-type'] = 'application/json';
        const response = await fetch(`${origin}${path}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        const session = response.headers.get('set-cookie');
        if (session) cookie = session.split(';')[0];
        return { status: response.status, headers: response.headers, data: await response.json() };
      }
      return {
        request,
        login: (role) => request('/api/session', 'POST', { role }),
        logout: () => request('/api/session', 'DELETE'),
        snapshot: () => request('/api/data'),
        act: (action, payload) => request('/api/actions', 'POST', { action, payload }),
      };
    },
    async close() {
      if (server.listening) {
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      }
    },
  };
}

async function fixture(t, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'nexus-retail-'));
  const dbPath = join(directory, 'data', 'test.sqlite');
  const apps = [];
  async function open() {
    const app = await start({ ...options, dbPath });
    apps.push(app);
    return app;
  }
  // Close database handles before removing the fixture on Windows.
  t.after(async () => {
    await Promise.all(apps.map((app) => app.close()));
    await rm(directory, { recursive: true, force: true });
  });
  return { open };
}

function ok(result) {
  assert.equal(result.status, 200, JSON.stringify(result.data));
  return result.data;
}

function stock(snapshot, storeId, productId) {
  return snapshot.inventory.find((row) => row.storeId === storeId && row.productId === productId)?.quantity ?? 0;
}

test('local sign-in issues a protected session and enforces expiry and sign-out', async (t) => {
  let time = Date.now();
  const { open } = await fixture(t, { now: () => time });
  const app = await open();
  const client = app.client();
  const signedOut = await client.snapshot();
  assert.equal(signedOut.status, 401);
  assert.deepEqual(signedOut.data, { code: 'unauthorized' });

  assert.equal((await client.login('invalid')).status, 400);
  const login = await client.login('manager');
  assert.equal(ok(login).actor.role, 'manager');
  assert.equal(login.data.actor.storeId, 1);
  assert.match(login.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.equal(login.headers.get('cache-control'), 'no-store');
  assert.equal(login.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(ok(await client.request('/api/session')).actor.role, 'manager');

  time += 8 * 60 * 60 * 1000;
  assert.deepEqual(ok(await client.request('/api/session')), { actor: null });
  assert.equal((await client.snapshot()).status, 401);
  ok(await client.login('employee'));
  assert.deepEqual(ok(await client.logout()), { actor: null });
  assert.equal((await client.snapshot()).status, 401);
});

test('server scopes store data and enforces role permissions on inventory and administration', async (t) => {
  const { open } = await fixture(t);
  const app = await open();
  const administrator = app.client();
  const manager = app.client();
  const employee = app.client();
  ok(await administrator.login('admin'));
  ok(await manager.login('manager'));
  ok(await employee.login('employee'));

  const all = ok(await administrator.snapshot());
  const assigned = ok(await manager.snapshot());
  const operative = ok(await employee.snapshot());
  assert.ok(all.stores.length > 1);
  assert.deepEqual(assigned.stores.map((store) => store.id), [1]);
  assert.deepEqual(operative.stores.map((store) => store.id), [1]);
  assert.ok(assigned.inventory.length > 0);
  assert.ok(assigned.inventory.every((row) => row.storeId === 1));
  assert.ok(assigned.sales.every((row) => row.storeId === 1));
  assert.ok(operative.customers.every((row) => row.storeId === 1));
  assert.deepEqual(operative.expenses, []);
  assert.equal(operative.employees[0]?.name, ok(await employee.request('/api/session')).actor.name);

  const otherStore = all.stores.find((store) => store.id !== 1);
  const product = all.products[0];
  const movement = { productId: product.id, storeId: 1, quantity: 2, reason: 'Counted stock', requestId: 'scope-move' };
  assert.equal((await employee.act('inventory.move', movement)).status, 403);
  assert.equal((await manager.act('inventory.move', { ...movement, storeId: otherStore.id })).status, 403);
  assert.equal((await manager.act('store.save', { ...otherStore, description: 'Scope test' })).status, 403);
  assert.equal((await app.client().act('inventory.move', movement)).status, 401);
  assert.equal(stock(ok(await administrator.snapshot()), 1, product.id), stock(all, 1, product.id));
});

test('seeded stock, sale totals and product costs reconcile with their underlying records', async (t) => {
  const { open } = await fixture(t);
  const app = await open();
  const client = app.client();
  ok(await client.login('admin'));
  const { inventory, movements, sales, saleItems } = ok(await client.snapshot());
  assert.equal(inventory.length, 120);
  assert.equal(sales.length, 50);
  for (const row of inventory) {
    const related = movements.filter((item) => item.storeId === row.storeId && item.productId === row.productId);
    assert.equal(row.quantity, related.reduce((sum, item) => sum + item.quantity, 0));
  }
  for (const sale of sales) {
    const items = saleItems.filter((item) => item.saleId === sale.id);
    assert.ok(items.length > 0);
    assert.equal(sale.subtotal, items.reduce((sum, item) => sum + item.price * item.quantity, 0));
    assert.equal(sale.cost, items.reduce((sum, item) => sum + item.cost * item.quantity, 0));
    assert.equal(sale.total, sale.subtotal - sale.discount + sale.tax);
  }
});

test('catalog, opening stock and checkout reconcile across retries and a database restart', async (t) => {
  const { open } = await fixture(t);
  const app = await open();
  const client = app.client();
  ok(await client.login('admin'));
  const initial = ok(await client.snapshot());
  const draft = {
    sku: 'QA-PERFUME-1', name: 'Qarabağ Ətri', categoryId: initial.categories[0].id,
    brand: 'Fictional QA', cost: 2800, price: 7500, threshold: 2,
  };
  assert.equal((await client.act('product.save', { ...draft, price: -1 })).status, 400);
  const product = ok(await client.act('product.save', draft));
  assert.equal(product.sku, draft.sku);
  const duplicate = await client.act('product.save', { ...draft, sku: draft.sku.toLowerCase() });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.code, 'duplicate');
  const missingCategory = await client.act('product.save', { ...draft, sku: 'QA-MISSING-CATEGORY', categoryId: 25_000 });
  assert.equal(missingCategory.status, 404);

  const customer = ok(await client.act('customer.save', { name: 'Sınaq Müştəri', email: 'qa@example.test', storeId: 1 }));
  const openingStock = { productId: product.id, storeId: 1, quantity: 10, reason: 'Opening balance', requestId: 'qa-stock-1' };
  const movement = ok(await client.act('inventory.move', openingStock));
  assert.equal(ok(await client.act('inventory.move', openingStock)).id, movement.id);
  assert.equal(stock(ok(await client.snapshot()), 1, product.id), 10);

  const saleDraft = {
    storeId: 1, customerId: customer.id, items: [{ productId: product.id, quantity: 3 }],
    discount: 250, taxRate: 1800, payment: 'cash', requestId: 'qa-sale-1',
  };
  const invalidDiscount = await client.act('sale.create', { ...saleDraft, discount: 30_000, requestId: 'qa-invalid-discount' });
  assert.equal(invalidDiscount.status, 400);
  const [first, retry] = await Promise.all([client.act('sale.create', saleDraft), client.act('sale.create', saleDraft)]);
  const sale = ok(first);
  assert.equal(ok(retry).id, sale.id);
  assert.equal(sale.subtotal, 22_500);
  assert.equal(sale.discount, 250);
  assert.equal(sale.tax, 4005);
  assert.equal(sale.total, 26_255);
  assert.equal(sale.cost, 8400);

  const conflict = await client.act('sale.create', { ...saleDraft, discount: 300 });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.data.code, 'conflict');

  const rejected = await client.act('sale.create', {
    ...saleDraft, items: [{ productId: product.id, quantity: 8 }], requestId: 'qa-sale-2',
  });
  assert.equal(rejected.data.code, 'insufficient_stock');
  assert.equal(stock(ok(await client.snapshot()), 1, product.id), 7);

  await app.close();
  const restarted = await open();
  const reconnected = restarted.client();
  ok(await reconnected.login('admin'));
  const saved = ok(await reconnected.snapshot());
  assert.equal(stock(saved, 1, product.id), 7);
  assert.equal(saved.products.find((row) => row.id === product.id)?.name, draft.name);
  assert.equal(saved.customers.find((row) => row.id === customer.id)?.name, customer.name);
  assert.deepEqual(saved.sales.filter((row) => row.customerId === customer.id).map((row) => row.total), [26_255]);
  assert.equal(saved.saleItems.filter((row) => row.saleId === sale.id).length, 1);
  assert.equal(saved.movements.filter((row) => row.productId === product.id).reduce((sum, row) => sum + row.quantity, 0), 7);
});

test('receiving a purchase increases quantity exactly once', async (t) => {
  const { open } = await fixture(t);
  const app = await open();
  const client = app.client();
  ok(await client.login('admin'));
  const initial = ok(await client.snapshot());
  const storeId = initial.stores[0].id;
  const productId = initial.products[0].id;
  const supplierId = initial.suppliers[0].id;
  const before = stock(initial, storeId, productId);
  const purchase = ok(await client.act('purchase.save', {
    storeId, productId, supplierId, quantity: 6, cost: 1500, expectedDate: '2027-06-01',
  }));
  assert.equal(purchase.status, 'ordered');
  assert.equal(stock(ok(await client.snapshot()), storeId, productId), before);

  const receive = ok(await client.act('purchase.receive', { id: purchase.id }));
  assert.equal(receive.status, 'received');
  const repeated = ok(await client.act('purchase.receive', { id: purchase.id }));
  assert.equal(repeated.receivedAt, receive.receivedAt);
  const saved = ok(await client.snapshot());
  assert.equal(stock(saved, storeId, productId), before + 6);
  const relevant = (snapshot) => snapshot.movements.filter((row) => row.storeId === storeId && row.productId === productId && row.type === 'purchase');
  assert.equal(relevant(saved).length - relevant(initial).length, 1);
});

test('partial returns reconcile the original refund and restore stock exactly once', async (t) => {
  const { open } = await fixture(t);
  const app = await open();
  const client = app.client();
  ok(await client.login('admin'));
  const initial = ok(await client.snapshot());
  const { storeId, productId, quantity } = initial.inventory.find((row) => row.quantity > 3);
  const sale = ok(await client.act('sale.create', {
    storeId, items: [{ productId, quantity: 3 }], discount: 279, taxRate: 1700,
    payment: 'card', requestId: 'qa-return-sale',
  }));
  const firstDraft = { saleId: sale.id, items: [{ productId, quantity: 1 }], reason: 'First return', requestId: 'qa-return-1' };
  const first = ok(await client.act('return.create', firstDraft));
  assert.equal(ok(await client.act('return.create', firstDraft)).id, first.id);
  assert.equal(stock(ok(await client.snapshot()), storeId, productId), quantity - 2);

  const second = ok(await client.act('return.create', {
    ...firstDraft, items: [{ productId, quantity: 2 }], reason: 'Second return', requestId: 'qa-return-2',
  }));
  assert.equal(first.total + second.total, sale.total);
  assert.equal(first.refundTax + second.refundTax, sale.tax);
  assert.equal(first.cost + second.cost, sale.cost);
  assert.equal(stock(ok(await client.snapshot()), storeId, productId), quantity);
  assert.equal((await client.act('return.create', { ...firstDraft, requestId: 'qa-return-3' })).status, 409);

  const damagedSale = ok(await client.act('sale.create', {
    storeId, items: [{ productId, quantity: 1 }], payment: 'card', requestId: 'qa-damaged-sale',
  }));
  const damagedReturn = ok(await client.act('return.create', {
    ...firstDraft, saleId: damagedSale.id, restoreStock: false, requestId: 'qa-damaged-return',
  }));
  assert.equal(damagedReturn.total, damagedSale.total);
  assert.equal(damagedReturn.cost, 0);
  assert.equal(stock(ok(await client.snapshot()), storeId, productId), quantity - 1);
});

test('stock transfer requests move no inventory until approved and conserve total units', async (t) => {
  const { open } = await fixture(t);
  const app = await open();
  const client = app.client();
  ok(await client.login('admin'));
  const initial = ok(await client.snapshot());
  const { storeId: fromStoreId, productId, quantity } = initial.inventory.find((row) => row.quantity > 3);
  const toStoreId = initial.stores.find((store) => store.id !== fromStoreId).id;
  const from = { fromStoreId, toStoreId, productId, quantity: 3, reason: 'Rebalance', requestId: 'qa-transfer-1' };
  const requested = ok(await client.act('transfer.request', from));
  assert.equal(requested.status, 'requested');
  assert.equal(ok(await client.act('transfer.request', from)).id, requested.id);
  assert.equal(stock(ok(await client.snapshot()), fromStoreId, productId), quantity);

  const manager = app.client();
  ok(await manager.login('manager'));
  assert.equal((await manager.act('transfer.complete', { id: requested.id })).status, 403);
  const completed = ok(await client.act('transfer.complete', { id: requested.id }));
  assert.equal(completed.status, 'completed');
  assert.equal(ok(await client.act('transfer.complete', { id: requested.id })).completedAt, completed.completedAt);
  const final = ok(await client.snapshot());
  assert.equal(stock(final, fromStoreId, productId), quantity - 3);
  assert.equal(stock(final, toStoreId, productId), stock(initial, toStoreId, productId) + 3);
});
