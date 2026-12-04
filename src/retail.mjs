import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { businessDay, offsetDay, populateDemo } from './retail-seed.mjs';

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
const maxStock = 1_000_000;
const maxMoney = 99_999_999;
const productDetails = ['descriptionAz', 'descriptionRu', 'descriptionEn', 'concentration', 'volume',
  'family', 'topNotes', 'middleNotes', 'baseNotes'];
const stockTypes = ['opening', 'incoming', 'outgoing', 'adjustment'];
const priorities = ['low', 'medium', 'high'];
const taskStates = ['todo', 'in_progress', 'done'];

class RetailError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

function check(condition, code = 'validation', status = 400) {
  if (!condition) throw new RetailError(code, status);
}

function record(value) {
  check(value && typeof value === 'object' && !Array.isArray(value));
  return value;
}

function integer(value, min, max) {
  check(Number.isSafeInteger(value) && value >= min && value <= max);
  return value;
}

const idField = (value) => integer(value, 1, Number.MAX_SAFE_INTEGER);
const optionalId = (value) => value == null || value === '' ? null : idField(value);
const money = (value, min = 0) => integer(value, min, maxMoney);

function text(value, max = 160, required = false) {
  check(typeof value === 'string');
  const result = value.trim();
  check(result.length <= max && (!required || result.length > 0) && !result.includes('\u0000'));
  return result;
}

function email(value) {
  const result = text(value, 254);
  check(!result || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result));
  return result;
}

function codeField(value) {
  const result = text(value, 64, true);
  check(/^[a-z0-9][a-z0-9._-]*$/i.test(result));
  return result;
}

function bool(value) {
  check(typeof value === 'boolean' || value === 0 || value === 1);
  return Number(value);
}

function oneOf(value, values) {
  check(values.includes(value));
  return value;
}

function dateField(value) {
  check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));
  const date = new Date(value + 'T00:00:00.000Z');
  check(Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value);
  return value;
}

function normalizeRow(row) {
  if (!row) return row;
  return 'active' in row ? { ...row, active: Boolean(row.active) } : { ...row };
}

function digest(payload) {
  const stable = JSON.stringify(payload, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])) : value);
  return createHash('sha256').update(stable).digest('hex');
}

function roundRatio(amount, numerator, denominator) {
  const divisor = BigInt(denominator);
  return Number((BigInt(amount) * BigInt(numerator) + divisor / 2n) / divisor);
}

function groupItems(items, maximum) {
  check(Array.isArray(items) && items.length > 0 && items.length <= 100);
  const grouped = new Map();
  for (const raw of items) {
    const item = record(raw);
    const productId = idField(item.productId);
    const quantity = integer(item.quantity, 1, maximum);
    grouped.set(productId, integer((grouped.get(productId) ?? 0) + quantity, 1, maximum));
  }
  return [...grouped.entries()];
}

function actorOf(actor) {
  check(actor && ['admin', 'manager', 'employee'].includes(actor.role) &&
    (typeof actor.id === 'string' || Number.isSafeInteger(actor.id)), 'unauthenticated', 401);
  return { ...actor, id: String(actor.id), storeId: actor.role === 'admin' ? null : idField(actor.storeId) };
}

function allow(actor, ...roles) {
  check(roles.includes(actor.role), 'forbidden', 403);
}

function scope(actor, storeId) {
  check(actor.role === 'admin' || actor.storeId === storeId, 'forbidden', 403);
}

export function createRetail(dbPath) {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  function transaction(operation) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  try {
    transaction(() => {
      const version = db.prepare('PRAGMA user_version').get().user_version;
      if (version > 1) throw new Error('Unsupported database schema version');
      if (version === 0) db.exec(schema + '\nPRAGMA user_version = 1;');
      populateDemo(db);
    });
  } catch (error) {
    db.close();
    throw error;
  }

  const query = (sql, ...params) => db.prepare(sql).all(...params).map(normalizeRow);
  const find = (sql, ...params) => normalizeRow(db.prepare(sql).get(...params));
  const run = (sql, ...params) => db.prepare(sql).run(...params);

  // The table and column names in these helpers come exclusively from this module.
  function get(table, id) {
    const row = find('SELECT * FROM ' + table + ' WHERE id = ?', idField(id));
    check(row, 'not_found', 404);
    return row;
  }

  function save(table, data, id = null) {
    const fields = Object.keys(data);
    const values = Object.values(data);
    if (id) {
      const assignments = fields.map((field) => field + ' = ?').join(',');
      run('UPDATE ' + table + ' SET ' + assignments + ' WHERE id = ?', ...values, id);
      return get(table, id);
    }
    const parameters = fields.map(() => '?').join(',');
    const result = run('INSERT INTO ' + table + '(' + fields.join(',') + ') VALUES (' + parameters + ')', ...values);
    return get(table, Number(result.lastInsertRowid));
  }

  function ready(table, id) {
    const row = get(table, id);
    check(row.active, 'inactive', 409);
    return row;
  }

  function storeFor(actor, storeId, operating = true) {
    const id = idField(storeId ?? actor.storeId);
    scope(actor, id);
    return operating ? ready('stores', id) : get('stores', id);
  }

  function audit(actor, action, entity, result, date, storeId = null) {
    run('INSERT INTO activity(actorId,action,entity,entityId,storeId,date) VALUES (?,?,?,?,?,?)',
      actor.id, action, entity, result.id, storeId, date);
    return result;
  }

  function notify(eventKey, type, storeId, date, { productId = null, taskId = null, purchaseId = null } = {}) {
    run('INSERT OR IGNORE INTO notifications(eventKey,type,storeId,productId,taskId,purchaseId,date) VALUES (?,?,?,?,?,?,?)',
      eventKey, type, storeId, productId, taskId, purchaseId, date);
  }

  function getStock(storeId, productId) {
    return find('SELECT * FROM inventory WHERE storeId = ? AND productId = ?', storeId, productId);
  }

  function addStock(actor, product, storeId, quantity, type, reason, reference, date) {
    const previous = getStock(storeId, product.id)?.quantity ?? null;
    const next = (previous ?? 0) + quantity;
    check(next >= 0, 'insufficient_stock', 409);
    check(next <= maxStock, 'stock_limit', 409);
    run('INSERT INTO inventory(storeId,productId,quantity,updatedAt) VALUES (?,?,?,?) ON CONFLICT(storeId,productId) DO UPDATE SET quantity=excluded.quantity,updatedAt=excluded.updatedAt',
      storeId, product.id, next, date);
    const entry = save('movements', { storeId, productId: product.id, quantity, type, reason, reference, date, actorId: actor.id });
    if ((previous === null || previous > product.threshold) && next <= product.threshold && product.active) {
      notify('stock-' + entry.id, 'low_stock', storeId, date, { productId: product.id });
    }
    return entry;
  }

  function prepareChanges(table, payload) {
    const id = optionalId(payload.id);
    return { id, current: id ? get(table, id) : null };
  }

  function saveStore(payload, actor, date) {
    allow(actor, 'admin');
    const { id, current } = prepareChanges('stores', payload);
    const row = save('stores', {
      name: text(payload.name ?? current?.name, 120, true),
      code: codeField(payload.code ?? current?.code),
      location: text(payload.location ?? current?.location, 160, true),
      manager: text(payload.manager ?? current?.manager ?? '', 120),
      openingDate: dateField(payload.openingDate ?? current?.openingDate ?? businessDay()),
      description: text(payload.description ?? current?.description ?? '', 2000),
      active: bool(payload.active ?? current?.active ?? true),
    }, id);
    if (current && current.active !== row.active) {
      notify('store-' + row.id + '-' + date, 'store_changed', row.id, date);
    }
    return audit(actor, 'store.save', 'store', row, date, row.id);
  }

  function saveCategory(payload, actor, date) {
    allow(actor, 'admin', 'manager');
    const { id, current } = prepareChanges('categories', payload);
    const active = bool(payload.active ?? current?.active ?? true);
    if (!active && id) {
      check(!find('SELECT 1 FROM products WHERE categoryId = ? AND active = 1', id), 'conflict', 409);
    }
    const row = save('categories', { name: text(payload.name ?? current?.name, 120, true), active }, id);
    return audit(actor, 'category.save', 'category', row, date);
  }

  function saveProduct(payload, actor, date) {
    allow(actor, 'admin', 'manager');
    const { id, current } = prepareChanges('products', payload);
    const categoryId = idField(payload.categoryId ?? current?.categoryId);
    const active = bool(payload.active ?? current?.active ?? true);
    if (active) ready('categories', categoryId);
    else get('categories', categoryId);
    const extras = Object.fromEntries(productDetails.map((field) => {
      const value = payload[field] ?? current?.[field] ?? '';
      const normalized = field === 'volume' && typeof value === 'number' ? String(integer(value, 1, maxStock)) : value;
      return [field, text(normalized, field.startsWith('description') ? 2000 : 180)];
    }));
    const row = save('products', {
      sku: codeField(payload.sku ?? current?.sku), name: text(payload.name ?? current?.name, 160, true),
      categoryId, brand: text(payload.brand ?? current?.brand ?? '', 100),
      barcode: text(payload.barcode ?? current?.barcode ?? '', 64),
      cost: money(payload.cost ?? current?.cost), price: money(payload.price ?? current?.price),
      threshold: integer(payload.threshold ?? current?.threshold ?? 5, 0, maxStock),
      active, createdAt: current?.createdAt ?? date, updatedAt: date, ...extras,
    }, id);
    if (current && row.threshold > current.threshold && row.active) {
      for (const { storeId } of query('SELECT storeId FROM inventory WHERE productId = ? AND quantity > ? AND quantity <= ?',
        id, current.threshold, row.threshold)) {
        notify('threshold-' + id + '-' + storeId + '-' + date, 'low_stock', storeId, date, { productId: id });
      }
    }
    return audit(actor, 'product.save', 'product', row, date);
  }

  function saveCustomer(payload, actor, date) {
    const { id, current } = prepareChanges('customers', payload);
    if (current && actor.role !== 'admin') scope(actor, current.storeId);
    const storeId = optionalId(payload.storeId ?? current?.storeId ?? actor.storeId);
    if (storeId !== null) storeFor(actor, storeId, false);
    if (actor.role === 'employee' && 'active' in payload) {
      check((current?.active ?? true) === Boolean(payload.active), 'forbidden', 403);
    }
    const row = save('customers', {
      name: text(payload.name ?? current?.name, 160, true),
      email: email(payload.email ?? current?.email ?? ''), phone: text(payload.phone ?? current?.phone ?? '', 48),
      notes: text(payload.notes ?? current?.notes ?? '', 2000), storeId,
      active: bool(payload.active ?? current?.active ?? true), createdAt: current?.createdAt ?? date,
    }, id);
    return audit(actor, 'customer.save', 'customer', row, date, storeId);
  }

  function moveInventory(payload, actor, date) {
    allow(actor, 'admin', 'manager');
    const { id: storeId } = storeFor(actor, payload.storeId);
    const product = ready('products', payload.productId);
    const quantity = integer(payload.quantity, -maxStock, maxStock);
    check(quantity !== 0);
    const type = oneOf(payload.type ?? (quantity > 0 ? 'incoming' : 'outgoing'), stockTypes);
    if (type === 'incoming' || type === 'opening') check(quantity > 0);
    if (type === 'outgoing') check(quantity < 0);
    if (type === 'opening') check(!getStock(storeId, product.id), 'conflict', 409);
    const entry = addStock(actor, product, storeId, quantity, type, text(payload.reason, 500, true),
      text(payload.reference ?? '', 120), date);
    return audit(actor, 'inventory.move', 'movement', entry, date, storeId);
  }

  function createSale(payload, actor, date) {
    const { id: storeId } = storeFor(actor, payload.storeId);
    const customerId = optionalId(payload.customerId);
    if (customerId) {
      const customer = ready('customers', customerId);
      scope(actor, customer.storeId);
    }
    const items = groupItems(payload.items, 10_000).map(([productId, quantity]) => {
      const product = ready('products', productId);
      check((getStock(storeId, productId)?.quantity ?? 0) >= quantity, 'insufficient_stock', 409);
      return { product, quantity };
    });
    const subtotal = items.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);
    const cost = items.reduce((sum, { product, quantity }) => sum + product.cost * quantity, 0);
    const discount = integer(payload.discount ?? 0, 0, subtotal);
    const taxRate = integer(payload.taxRate ?? 0, 0, 10_000);
    const tax = roundRatio(subtotal - discount, taxRate, 10_000);
    const sale = save('sales', {
      storeId, customerId, date, total: subtotal - discount + tax, subtotal, discount, tax, taxRate, cost,
      payment: oneOf(payload.payment, ['cash', 'card', 'transfer']), actorId: actor.id,
    });
    for (const { product, quantity } of items) {
      save('saleItems', { saleId: sale.id, productId: product.id, quantity, price: product.price, cost: product.cost });
      addStock(actor, product, storeId, -quantity, 'sale', 'sale.create', 'SALE-' + sale.id, date);
    }
    audit(actor, 'sale.create', 'sale', sale, date, storeId);
    return actor.role === 'employee' ? { ...sale, cost: 0 } : sale;
  }

  function saveExpense(payload, actor, date) {
    allow(actor, 'admin', 'manager');
    const { id, current } = prepareChanges('expenses', payload);
    if (current) scope(actor, current.storeId);
    const { id: storeId } = storeFor(actor, payload.storeId ?? current?.storeId);
    const row = save('expenses', {
      storeId, description: text(payload.description ?? current?.description, 300, true),
      category: text(payload.category ?? current?.category ?? 'other', 100, true),
      amount: money(payload.amount ?? current?.amount, 1),
      date: dateField(payload.date ?? current?.date ?? businessDay()),
      reference: text(payload.reference ?? current?.reference ?? '', 120),
    }, id);
    return audit(actor, 'expense.save', 'expense', row, date, storeId);
  }

  function saveEmployee(payload, actor, date) {
    allow(actor, 'admin');
    const { id, current } = prepareChanges('employees', payload);
    const { id: storeId } = storeFor(actor, payload.storeId ?? current?.storeId, false);
    if (current && current.storeId !== storeId) {
      check(!find("SELECT 1 FROM tasks WHERE employeeId = ? AND status <> 'done'", id), 'conflict', 409);
    }
    const row = save('employees', {
      name: text(payload.name ?? current?.name, 120, true),
      department: text(payload.department ?? current?.department, 100, true),
      position: text(payload.position ?? current?.position, 100, true),
      storeId, active: bool(payload.active ?? current?.active ?? true),
    }, id);
    return audit(actor, 'employee.save', 'employee', row, date, storeId);
  }

  function saveSupplier(payload, actor, date) {
    allow(actor, 'admin');
    const { id, current } = prepareChanges('suppliers', payload);
    const row = save('suppliers', {
      name: text(payload.name ?? current?.name, 120, true),
      email: email(payload.email ?? current?.email ?? ''),
      phone: text(payload.phone ?? current?.phone ?? '', 48),
      notes: text(payload.notes ?? current?.notes ?? '', 2000),
      active: bool(payload.active ?? current?.active ?? true),
    }, id);
    return audit(actor, 'supplier.save', 'supplier', row, date);
  }

  function savePurchase(payload, actor, date) {
    allow(actor, 'admin', 'manager');
    const { id, current } = prepareChanges('purchases', payload);
    if (current) {
      scope(actor, current.storeId);
      check(current.status !== 'received', 'conflict', 409);
    }
    const { id: storeId } = storeFor(actor, payload.storeId ?? current?.storeId);
    const supplier = ready('suppliers', payload.supplierId ?? current?.supplierId);
    const product = ready('products', payload.productId ?? current?.productId);
    const row = save('purchases', {
      storeId, supplierId: supplier.id, productId: product.id, quantity: integer(payload.quantity ?? current?.quantity, 1, maxStock),
      cost: money(payload.cost ?? current?.cost), status: oneOf(payload.status ?? current?.status ?? 'ordered', ['ordered', 'cancelled']),
      expectedDate: dateField(payload.expectedDate ?? current?.expectedDate ?? businessDay()),
      receivedAt: null, date: current?.date ?? date,
    }, id);
    return audit(actor, 'purchase.save', 'purchase', row, date, storeId);
  }

  function receivePurchase(payload, actor, date) {
    allow(actor, 'admin', 'manager');
    const current = get('purchases', payload.id ?? payload.purchaseId);
    scope(actor, current.storeId);
    if (current.status === 'received') return current;
    check(current.status === 'ordered', 'conflict', 409);
    storeFor(actor, current.storeId);
    const product = ready('products', current.productId);
    const row = save('purchases', { status: 'received', receivedAt: date }, current.id);
    addStock(actor, product, row.storeId, row.quantity, 'purchase', 'purchase.receive', 'PO-' + row.id, date);
    notify('purchase-' + row.id, 'purchase_received', row.storeId, date, { purchaseId: row.id });
    return audit(actor, 'purchase.receive', 'purchase', row, date, row.storeId);
  }

  function saveTask(payload, actor, date) {
    const { id, current } = prepareChanges('tasks', payload);
    if (current) scope(actor, current.storeId);
    if (actor.role === 'employee') {
      const employee = current?.employeeId ? get('employees', current.employeeId) : null;
      check(employee?.active && employee.userId === actor.id && employee.storeId === actor.storeId, 'forbidden', 403);
      check(Object.keys(payload).every((key) => ['id', 'status', 'requestId'].includes(key)), 'forbidden', 403);
      const status = oneOf(payload.status, taskStates);
      const row = save('tasks', { status, completedAt: status === 'done' ? current.completedAt ?? date : null }, id);
      return audit(actor, 'task.save', 'task', row, date, row.storeId);
    }
    const { id: storeId } = storeFor(actor, payload.storeId ?? current?.storeId);
    const employeeId = optionalId('employeeId' in payload ? payload.employeeId : current?.employeeId);
    if (employeeId) {
      const employee = current?.employeeId === employeeId ? get('employees', employeeId) : ready('employees', employeeId);
      check(employee.storeId === storeId);
    }
    const status = oneOf(payload.status ?? current?.status ?? 'todo', taskStates);
    const row = save('tasks', {
      storeId, employeeId, title: text(payload.title ?? current?.title, 160, true),
      description: text(payload.description ?? current?.description ?? '', 2000),
      priority: oneOf(payload.priority ?? current?.priority ?? 'medium', priorities),
      dueDate: dateField(payload.dueDate ?? current?.dueDate ?? businessDay()),
      status, date: current?.date ?? date, completedAt: status === 'done' ? current?.completedAt ?? date : null,
    }, id);
    return audit(actor, 'task.save', 'task', row, date, storeId);
  }

  function createReturn(payload, actor, date) {
    allow(actor, 'admin', 'manager');
    const sale = get('sales', payload.saleId);
    scope(actor, sale.storeId);
    const saleLines = query('SELECT * FROM saleItems WHERE saleId = ? ORDER BY id', sale.id);
    const prior = query('SELECT ri.saleItemId, SUM(ri.quantity) AS quantity FROM returnItems ri JOIN returns r ON r.id = ri.returnId WHERE r.saleId = ? GROUP BY ri.saleItemId',
      sale.id);
    const returned = Object.fromEntries(prior.map((row) => [row.saleItemId, row.quantity]));
    const priorTotals = find('SELECT COALESCE(SUM(refundNet),0) AS net, COALESCE(SUM(refundTax),0) AS tax FROM returns WHERE saleId = ?', sale.id);
    const items = groupItems(payload.items, 10_000).map(([productId, quantity]) => {
      const saleItem = saleLines.find((row) => row.productId === productId);
      check(saleItem && (returned[saleItem.id] ?? 0) + quantity <= saleItem.quantity, 'conflict', 409);
      return { saleItem, quantity };
    });
    const raw = items.reduce((sum, { saleItem, quantity }) => sum + saleItem.price * quantity, 0);
    const restoreStock = payload.restoreStock === undefined ? true : Boolean(bool(payload.restoreStock));
    const cost = restoreStock ? items.reduce((sum, { saleItem, quantity }) => sum + saleItem.cost * quantity, 0) : 0;
    const previousGross = saleLines.reduce((sum, item) => sum + item.price * (returned[item.id] ?? 0), 0);
    const refundNet = sale.subtotal ? roundRatio(previousGross + raw, sale.subtotal - sale.discount, sale.subtotal) - priorTotals.net : 0;
    const refundTax = sale.subtotal ? roundRatio(previousGross + raw, sale.tax, sale.subtotal) - priorTotals.tax : 0;
    const row = save('returns', {
      saleId: sale.id, storeId: sale.storeId, reason: text(payload.reason, 500, true),
      total: refundNet + refundTax, refundNet, refundTax, cost, date, actorId: actor.id,
    });
    let grossDisbursed = 0;
    let distributed = 0;
    for (const { saleItem, quantity } of items) {
      grossDisbursed += saleItem.price * quantity;
      const cumulative = raw ? roundRatio(grossDisbursed, row.total, raw) : 0;
      save('returnItems', { returnId: row.id, saleItemId: saleItem.id, productId: saleItem.productId,
        quantity, amount: cumulative - distributed });
      distributed = cumulative;
      if (restoreStock) {
        addStock(actor, get('products', saleItem.productId), sale.storeId, quantity, 'return',
          'return.create', 'RETURN-' + row.id, date);
      }
    }
    return audit(actor, 'return.create', 'return', row, date, sale.storeId);
  }

  function requestTransfer(payload, actor, date) {
    allow(actor, 'admin', 'manager');
    const from = storeFor(actor, payload.fromStoreId);
    const to = ready('stores', payload.toStoreId);
    check(from.id !== to.id);
    const product = ready('products', payload.productId);
    const quantity = integer(payload.quantity, 1, maxStock);
    check((getStock(from.id, product.id)?.quantity ?? 0) >= quantity, 'insufficient_stock', 409);
    const row = save('transfers', { fromStoreId: from.id, toStoreId: to.id, productId: product.id, quantity,
      reason: text(payload.reason, 500, true), status: 'requested', date, completedAt: null });
    return audit(actor, 'transfer.request', 'transfer', row, date, from.id);
  }

  function completeTransfer(payload, actor, date) {
    allow(actor, 'admin');
    const current = get('transfers', payload.id);
    if (current.status === 'completed') return current;
    check(current.status === 'requested', 'conflict', 409);
    storeFor(actor, current.fromStoreId);
    storeFor(actor, current.toStoreId);
    const product = ready('products', current.productId);
    const reference = 'TRANSFER-' + current.id;
    addStock(actor, product, current.fromStoreId, -current.quantity, 'transfer', current.reason, reference, date);
    addStock(actor, product, current.toStoreId, current.quantity, 'transfer', current.reason, reference, date);
    const row = save('transfers', { status: 'completed', completedAt: date }, current.id);
    return audit(actor, 'transfer.complete', 'transfer', row, date, current.fromStoreId);
  }

  function markNotification(payload, actor) {
    const notification = get('notifications', payload.id ?? payload.notificationId);
    scope(actor, notification.storeId);
    if (actor.role === 'employee' && notification.taskId) {
      const task = get('tasks', notification.taskId);
      const employee = task.employeeId ? get('employees', task.employeeId) : null;
      check(employee?.active && employee.userId === actor.id && employee.storeId === actor.storeId, 'forbidden', 403);
    }
    run('INSERT OR IGNORE INTO notificationReads(actorId,notificationId) VALUES (?,?)', actor.id, notification.id);
    return { id: notification.id, read: true };
  }

  const actions = new Map([
    ['store.save', saveStore], ['category.save', saveCategory], ['product.save', saveProduct],
    ['customer.save', saveCustomer], ['inventory.move', moveInventory], ['sale.create', createSale],
    ['expense.save', saveExpense], ['employee.save', saveEmployee], ['supplier.save', saveSupplier],
    ['purchase.save', savePurchase], ['purchase.receive', receivePurchase], ['task.save', saveTask],
    ['return.create', createReturn], ['transfer.request', requestTransfer], ['transfer.complete', completeTransfer],
    ['notification.read', markNotification],
  ]);
  const requireRequestId = new Set(['inventory.move', 'sale.create', 'return.create', 'transfer.request']);

  function mutate(action, input, identity) {
    const actor = actorOf(identity);
    const operation = actions.get(action);
    check(operation, 'unknown_action', 404);
    const payload = record(input);
    const requestId = payload.requestId == null ? null : text(payload.requestId, 100, true);
    const requestActor = [actor.id, actor.role, actor.storeId].join(':');
    if (requireRequestId.has(action)) check(requestId);
    const date = new Date().toISOString();
    try {
      return transaction(() => {
        const fingerprint = requestId ? digest(payload) : null;
        if (requestId) {
          const existing = find('SELECT fingerprint,result FROM requests WHERE actorId = ? AND action = ? AND requestId = ?',
            requestActor, action, requestId);
          if (existing) {
            check(existing.fingerprint === fingerprint, 'conflict', 409);
            return JSON.parse(existing.result);
          }
        }
        const result = operation(payload, actor, date);
        if (requestId) run('INSERT INTO requests(actorId,action,requestId,fingerprint,result) VALUES (?,?,?,?,?)',
          requestActor, action, requestId, fingerprint, JSON.stringify(result));
        return result;
      });
    } catch (error) {
      if (error?.errcode === 2067 || error?.errcode === 1555) throw new RetailError('duplicate', 409);
      throw error;
    }
  }

  function refreshTaskNotifications() {
    const today = businessDay();
    const date = new Date().toISOString();
    const eligible = query("SELECT id,storeId,dueDate FROM tasks WHERE status <> 'done' AND dueDate <= ?", offsetDay(today, 3));
    for (const task of eligible) {
      const type = task.dueDate < today ? 'task_overdue' : 'task_due';
      notify(type + '-' + task.id + '-' + task.storeId + '-' + task.dueDate, type, task.storeId, date, { taskId: task.id });
    }
    return today;
  }

  function snapshot(identity) {
    const actor = actorOf(identity);
    const storeId = actor.storeId;
    const admin = actor.role === 'admin';
    const employee = actor.role === 'employee';
    const protectCosts = (rows) => employee ? rows.map((row) => ({ ...row, cost: 0 })) : rows;
    const allStoreRows = (table, order = 'id') => admin
      ? query('SELECT * FROM ' + table + ' ORDER BY ' + order)
      : query('SELECT * FROM ' + table + ' WHERE storeId = ? ORDER BY ' + order, storeId);
    return transaction(() => {
      const employeeId = employee ? find('SELECT id FROM employees WHERE userId = ? AND storeId = ? AND active = 1',
        actor.id, storeId)?.id ?? 0 : 0;
      const today = refreshTaskNotifications();
      const notifications = query(
        'SELECT n.id,n.type,n.storeId,n.productId,n.taskId,n.purchaseId,n.date,r.actorId IS NOT NULL AS read ' +
        'FROM notifications n LEFT JOIN notificationReads r ON r.notificationId = n.id AND r.actorId = ? ' +
        'LEFT JOIN tasks t ON t.id = n.taskId ' +
        'LEFT JOIN products p ON p.id = n.productId ' +
        'LEFT JOIN inventory i ON i.storeId = n.storeId AND i.productId = n.productId ' +
        'WHERE (? IS NULL OR n.storeId = ?) AND (? = 0 OR n.taskId IS NULL OR t.employeeId = ?) ' +
        "AND (n.taskId IS NULL OR (t.status <> 'done' AND n.storeId = t.storeId AND n.eventKey = n.type || '-' || t.id || '-' || t.storeId || '-' || t.dueDate AND ((n.type = 'task_due' AND t.dueDate >= ?) OR (n.type = 'task_overdue' AND t.dueDate < ?)))) " +
        "AND (n.type <> 'low_stock' OR (p.active = 1 AND i.quantity <= p.threshold)) ORDER BY n.date DESC,n.id DESC LIMIT 100",
        actor.id, storeId, storeId, Number(employee), employeeId, today, today,
      ).map((row) => ({ ...row, read: Boolean(row.read) }));

      return {
        stores: admin ? query('SELECT * FROM stores ORDER BY id') : query('SELECT * FROM stores WHERE id = ?', storeId),
        products: protectCosts(query('SELECT * FROM products ORDER BY id')),
        categories: query('SELECT * FROM categories ORDER BY id'),
        inventory: allStoreRows('inventory', 'storeId, productId'),
        movements: allStoreRows('movements', 'date DESC,id DESC'),
        customers: allStoreRows('customers'),
        sales: protectCosts(allStoreRows('sales', 'date DESC,id DESC')),
        saleItems: protectCosts(admin ? query('SELECT * FROM saleItems ORDER BY id')
          : query('SELECT i.* FROM saleItems i JOIN sales s ON s.id = i.saleId WHERE s.storeId = ? ORDER BY i.id', storeId)),
        expenses: employee ? [] : allStoreRows('expenses', 'date DESC,id DESC'),
        employees: employee ? query('SELECT * FROM employees WHERE id = ?', employeeId) : allStoreRows('employees'),
        suppliers: employee ? [] : query('SELECT * FROM suppliers ORDER BY id'),
        purchases: employee ? [] : allStoreRows('purchases', 'date DESC,id DESC'),
        tasks: employee ? query('SELECT * FROM tasks WHERE storeId = ? AND employeeId = ? ORDER BY id', storeId, employeeId)
          : allStoreRows('tasks'),
        activity: employee ? [] : allStoreRows('activity', 'date DESC,id DESC'),
        notifications,
        returns: protectCosts(allStoreRows('returns', 'date DESC,id DESC')),
        returnItems: admin ? query('SELECT * FROM returnItems ORDER BY id')
          : query('SELECT i.* FROM returnItems i JOIN returns r ON r.id = i.returnId WHERE r.storeId = ? ORDER BY i.id', storeId),
        transfers: employee ? [] : admin ? query('SELECT * FROM transfers ORDER BY id DESC')
          : query('SELECT * FROM transfers WHERE fromStoreId = ? OR toStoreId = ? ORDER BY id DESC', storeId, storeId),
      };
    });
  }

  return { snapshot, mutate, close: () => db.close() };
}
