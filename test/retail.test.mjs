import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createRetail } from '../src/retail.mjs';
import { businessDay, offsetDay } from '../src/retail-seed.mjs';

const admin = { id: 1, name: 'Admin', role: 'admin', storeId: null };
const manager = { id: 2, name: 'Manager', role: 'manager', storeId: 1 };
const employee = { id: 3, name: 'Employee', role: 'employee', storeId: 1 };

function fixture(t) {
  const retail = createRetail(':memory:');
  t.after(() => retail.close());
  return retail;
}

function perfume(retail) {
  return retail.mutate('product.save', { sku: 'TEST-PERFUME', name: 'Ətir · Тест', categoryId: 1,
    brand: 'Test Atelier', cost: 500, price: 1001, threshold: 2 }, admin);
}

function movement(retail, productId, quantity, requestId, storeId = 1) {
  return retail.mutate('inventory.move', { storeId, productId, quantity, requestId, reason: 'Count' }, admin);
}

const quantityAt = (snapshot, productId, storeId = 1) =>
  snapshot.inventory.find((row) => row.productId === productId && row.storeId === storeId)?.quantity ?? 0;

test('the demo seed reconciles its stock movement ledger and sale financial totals', (t) => {
  const retail = fixture(t);
  const data = retail.snapshot(admin);
  assert.deepEqual([
    data.stores.length, data.products.length, data.categories.length, data.customers.length,
    data.employees.length, data.suppliers.length, data.sales.length, data.expenses.length, data.tasks.length,
  ], [3, 40, 6, 30, 12, 8, 50, 30, 20]);

  for (const stock of data.inventory) {
    const changes = data.movements.filter(({ productId, storeId }) => productId === stock.productId && storeId === stock.storeId);
    assert.equal(stock.quantity, changes.reduce((sum, row) => sum + row.quantity, 0));
  }
  const now = new Date().toISOString();
  for (const sale of data.sales) {
    const lines = data.saleItems.filter(({ saleId }) => saleId === sale.id);
    assert.equal(sale.subtotal, lines.reduce((sum, row) => sum + row.price * row.quantity, 0));
    assert.equal(sale.cost, lines.reduce((sum, row) => sum + row.cost * row.quantity, 0));
    assert.equal(sale.total, sale.subtotal - sale.discount + sale.tax);
    assert.ok(sale.date <= now);
  }
});

test('checkout validates the complete basket, rounds tax in minor units and deduplicates retries', (t) => {
  const retail = fixture(t);
  const { id: productId } = perfume(retail);
  movement(retail, productId, 6, 'opening');
  const customer = retail.mutate('customer.save', { name: 'Fictional Customer', storeId: 1 }, admin);
  const before = retail.snapshot(admin);
  const checkout = { storeId: 1, customerId: customer.id, items: [{ productId, quantity: 2 }],
    discount: 501, taxRate: 1800, payment: 'card', requestId: 'checkout-first' };

  const failed = { ...checkout, items: [{ productId, quantity: 2 }, { productId, quantity: 5 }] };
  assert.throws(() => retail.mutate('sale.create', failed, admin), { code: 'insufficient_stock', status: 409 });
  assert.equal(retail.snapshot(admin).sales.length, before.sales.length);
  assert.equal(quantityAt(retail.snapshot(admin), productId), 6);
  assert.throws(() => retail.mutate('sale.create', { ...checkout, discount: 9999 }, admin), { code: 'validation' });

  const sale = retail.mutate('sale.create', checkout, admin);
  assert.deepEqual({ subtotal: sale.subtotal, cost: sale.cost, discount: sale.discount, tax: sale.tax, total: sale.total },
    { subtotal: 2002, cost: 1000, discount: 501, tax: 270, total: 1771 });
  const retry = retail.mutate('sale.create', { requestId: checkout.requestId, ...checkout }, admin);
  assert.deepEqual(retry, sale);
  assert.throws(() => retail.mutate('sale.create', { ...checkout, payment: 'cash' }, admin), { code: 'conflict' });
  const after = retail.snapshot(admin);
  assert.equal(quantityAt(after, productId), 4);
  assert.equal(after.sales.filter((row) => row.customerId === customer.id).length, 1);
  assert.equal(after.saleItems.filter((line) => line.saleId === sale.id).length, 1);
  assert.equal(after.movements.filter((row) => row.reference === 'SALE-' + sale.id).length, 1);
  assert.equal(after.activity.filter((event) => event.action === 'sale.create' && event.entityId === sale.id).length, 1);
});

test('stock and catalog validation reject negative inventory and invalid product data', (t) => {
  const retail = fixture(t);
  const newProduct = perfume(retail);
  assert.throws(() => retail.mutate('product.save', { ...newProduct, id: undefined, sku: 'test-perfume' }, admin),
    { code: 'duplicate' });
  assert.throws(() => retail.mutate('product.save', { id: newProduct.id, cost: -1 }, admin), { code: 'validation' });
  assert.throws(() => retail.mutate('product.save', { id: newProduct.id, categoryId: 9999 }, admin), { code: 'not_found' });
  assert.throws(() => movement(retail, newProduct.id, -1, 'invalid-count'), { code: 'insufficient_stock' });
  assert.equal(quantityAt(retail.snapshot(admin), newProduct.id), 0);

  const result = movement(retail, newProduct.id, 7, 'receive-7');
  assert.deepEqual(movement(retail, newProduct.id, 7, 'receive-7'), result);
  assert.equal(quantityAt(retail.snapshot(admin), newProduct.id), 7);
  assert.equal(retail.snapshot(admin).movements.filter((move) => move.productId === newProduct.id).length, 1);
});

test('purchase posting changes stock once and preserves its received status', (t) => {
  const retail = fixture(t);
  const { id: productId } = perfume(retail);
  const order = retail.mutate('purchase.save', { storeId: 1, supplierId: 1, productId, quantity: 10,
    cost: 450, expectedDate: businessDay() }, manager);
  assert.equal(order.status, 'ordered');
  assert.equal(quantityAt(retail.snapshot(admin), productId), 0);
  const posted = retail.mutate('purchase.receive', { id: order.id }, manager);
  assert.equal(posted.status, 'received');
  assert.ok(posted.receivedAt);
  assert.deepEqual(retail.mutate('purchase.receive', { id: order.id }, manager), posted);
  const data = retail.snapshot(admin);
  assert.equal(quantityAt(data, productId), 10);
  assert.equal(data.movements.filter((row) => row.reference === 'PO-' + posted.id).length, 1);
  assert.equal(data.notifications.some((row) => row.purchaseId === posted.id && row.type === 'purchase_received'), true);
  assert.throws(() => retail.mutate('purchase.save', { id: order.id, quantity: 12 }, manager), { code: 'conflict' });
});

test('partial returns preserve exact original discounts and tax and recover only restocked cost', (t) => {
  const retail = fixture(t);
  const { id: productId } = perfume(retail);
  movement(retail, productId, 8, 'stock-for-sale');
  const sale = retail.mutate('sale.create', { storeId: 1, items: [{ productId, quantity: 3 }],
    discount: 503, taxRate: 1800, payment: 'cash', requestId: 'sale-for-return' }, admin);
  const payload = { saleId: sale.id, items: [{ productId, quantity: 1 }], reason: 'Defective', requestId: 'return-first',
    restoreStock: false };
  const first = retail.mutate('return.create', payload, admin);
  assert.equal(first.cost, 0);
  assert.equal(quantityAt(retail.snapshot(admin), productId), 5);
  assert.deepEqual(retail.mutate('return.create', payload, admin), first);
  const second = retail.mutate('return.create', { ...payload, items: [{ productId, quantity: 2 }],
    reason: 'Unopened', requestId: 'return-second', restoreStock: true }, admin);
  assert.equal(second.cost, 1000);
  assert.equal(first.refundNet + second.refundNet, sale.subtotal - sale.discount);
  assert.equal(first.refundTax + second.refundTax, sale.tax);
  assert.equal(first.total + second.total, sale.total);
  const data = retail.snapshot(admin);
  assert.equal(data.returnItems.reduce((sum, row) => sum + row.amount, 0), sale.total);
  assert.equal(quantityAt(data, productId), 7);
  assert.throws(() => retail.mutate('return.create', { ...payload, requestId: 'return-excess' }, admin), { code: 'conflict' });
});

test('transfers update both stores together when posted and preserve balances on refusal', (t) => {
  const retail = fixture(t);
  const { id: productId } = perfume(retail);
  movement(retail, productId, 9, 'opening-for-transfer');
  const payload = { fromStoreId: 1, toStoreId: 2, productId, quantity: 8,
    reason: 'Rebalance', requestId: 'transfer-first' };
  const transfer = retail.mutate('transfer.request', payload, manager);
  assert.equal(transfer.status, 'requested');
  assert.deepEqual(retail.mutate('transfer.request', payload, manager), transfer);
  movement(retail, productId, -2, 'count-before-transfer');
  assert.throws(() => retail.mutate('transfer.complete', { id: transfer.id }, admin), { code: 'insufficient_stock' });
  assert.equal(quantityAt(retail.snapshot(admin), productId, 2), 0);
  movement(retail, productId, 3, 'new-stock-before-transfer');
  const completed = retail.mutate('transfer.complete', { id: transfer.id }, admin);
  assert.equal(completed.status, 'completed');
  assert.deepEqual(retail.mutate('transfer.complete', { id: transfer.id }, admin), completed);
  const data = retail.snapshot(admin);
  assert.equal(quantityAt(data, productId, 1), 2);
  assert.equal(quantityAt(data, productId, 2), 8);
});

test('trusted operations scope manager and employee records and omit employee private cost values', (t) => {
  const retail = fixture(t);
  const data = retail.snapshot(admin);
  const foreignCustomer = data.customers.find((customer) => customer.storeId === 2);
  const staff = retail.snapshot(employee);
  const managed = retail.snapshot(manager);
  assert.deepEqual(managed.stores.map(({ id }) => id), [1]);
  assert.equal(managed.sales.every(({ storeId }) => storeId === 1), true);
  assert.equal(managed.saleItems.every(({ saleId }) => managed.sales.some(({ id }) => id === saleId)), true);
  assert.equal(staff.customers.every(({ storeId }) => storeId === 1), true);
  assert.equal(staff.products.every(({ cost }) => cost === 0), true);
  assert.equal(staff.sales.every(({ cost }) => cost === 0), true);
  assert.equal(staff.saleItems.every(({ cost }) => cost === 0), true);
  assert.equal(staff.tasks.every(({ employeeId }) => staff.employees.some(({ id }) => id === employeeId)), true);
  assert.deepEqual([staff.expenses.length, staff.suppliers.length, staff.purchases.length, staff.activity.length], [0, 0, 0, 0]);
  assert.throws(() => retail.mutate('customer.save', { id: foreignCustomer.id, name: 'Attempted Edit' }, employee),
    { code: 'forbidden', status: 403 });
  assert.throws(() => retail.mutate('expense.save', { id: data.expenses[0].id, amount: 1 }, employee), { code: 'forbidden' });
  const sale = retail.mutate('sale.create', { storeId: 1, items: [{ productId: 1, quantity: 1 }],
    payment: 'cash', requestId: 'employee-sale' }, employee);
  assert.equal(sale.cost, 0);
  assert.ok(retail.snapshot(admin).sales.find(({ id }) => id === sale.id).cost > 0);
});

test('notification reads are actor-specific and resolved alerts leave the active feed', (t) => {
  const retail = fixture(t);
  const { id: productId } = perfume(retail);
  movement(retail, productId, 1, 'stock-below-threshold');
  const created = retail.snapshot(admin).notifications.find((row) => row.productId === productId);
  assert.equal(created.type, 'low_stock');
  assert.equal(created.read, false);
  retail.mutate('notification.read', { id: created.id }, manager);
  assert.equal(retail.snapshot(admin).notifications.find(({ id }) => id === created.id).read, false);
  assert.equal(retail.snapshot(manager).notifications.find(({ id }) => id === created.id).read, true);
  movement(retail, productId, 10, 'stock-above-threshold');
  assert.equal(retail.snapshot(manager).notifications.some(({ id }) => id === created.id), false);

  const due = retail.mutate('task.save', { storeId: 1, title: 'Control',
    dueDate: offsetDay(businessDay(), 2), employeeId: 4, status: 'todo' }, manager);
  assert.equal(retail.snapshot(employee).notifications.some((row) => row.taskId === due.id && row.type === 'task_due'), true);
  retail.mutate('task.save', { id: due.id, status: 'done' }, employee);
  assert.equal(retail.snapshot(employee).notifications.some((row) => row.taskId === due.id), false);
});

test('file-backed SQLite reopens committed data without reseeding', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'nexus-retail-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, 'nexus-test.sqlite');
  const original = createRetail(path);
  let productId;
  try {
    productId = perfume(original).id;
    movement(original, productId, 5, 'persistent-stock');
  } finally {
    original.close();
  }

  const reopened = createRetail(path);
  let data;
  try {
    data = reopened.snapshot(admin);
  } finally {
    reopened.close();
  }
  assert.equal(data.products.length, 41);
  assert.equal(data.products.find(({ id }) => id === productId).name, 'Ətir · Тест');
  assert.equal(quantityAt(data, productId), 5);
  assert.equal(data.sales.length, 50);
});
