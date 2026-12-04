CREATE TABLE IF NOT EXISTS stores (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, code TEXT COLLATE NOCASE UNIQUE NOT NULL,
  location TEXT NOT NULL, manager TEXT NOT NULL DEFAULT '', openingDate TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
) STRICT;
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY, name TEXT COLLATE NOCASE UNIQUE NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
) STRICT;
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, sku TEXT COLLATE NOCASE UNIQUE NOT NULL, name TEXT NOT NULL,
  categoryId INTEGER NOT NULL REFERENCES categories(id), brand TEXT NOT NULL DEFAULT '',
  barcode TEXT NOT NULL DEFAULT '', cost INTEGER NOT NULL CHECK(cost >= 0),
  price INTEGER NOT NULL CHECK(price >= 0), threshold INTEGER NOT NULL CHECK(threshold >= 0),
  descriptionAz TEXT NOT NULL DEFAULT '', descriptionRu TEXT NOT NULL DEFAULT '',
  descriptionEn TEXT NOT NULL DEFAULT '', concentration TEXT NOT NULL DEFAULT '',
  volume TEXT NOT NULL DEFAULT '', family TEXT NOT NULL DEFAULT '', topNotes TEXT NOT NULL DEFAULT '',
  middleNotes TEXT NOT NULL DEFAULT '', baseNotes TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', storeId INTEGER REFERENCES stores(id),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), createdAt TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, department TEXT NOT NULL, position TEXT NOT NULL,
  storeId INTEGER NOT NULL REFERENCES stores(id), userId TEXT UNIQUE,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
) STRICT;
CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
) STRICT;
CREATE TABLE IF NOT EXISTS inventory (
  storeId INTEGER NOT NULL REFERENCES stores(id), productId INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL CHECK(quantity BETWEEN 0 AND 1000000), updatedAt TEXT NOT NULL,
  PRIMARY KEY(storeId, productId)
) STRICT;
CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY, storeId INTEGER NOT NULL REFERENCES stores(id),
  customerId INTEGER REFERENCES customers(id), date TEXT NOT NULL,
  total INTEGER NOT NULL CHECK(total >= 0), subtotal INTEGER NOT NULL CHECK(subtotal >= 0),
  discount INTEGER NOT NULL CHECK(discount BETWEEN 0 AND subtotal),
  tax INTEGER NOT NULL CHECK(tax >= 0), taxRate INTEGER NOT NULL CHECK(taxRate BETWEEN 0 AND 10000),
  cost INTEGER NOT NULL CHECK(cost >= 0), payment TEXT NOT NULL CHECK(payment IN ('cash','card','transfer')),
  actorId TEXT NOT NULL, CHECK(total = subtotal - discount + tax)
) STRICT;
CREATE TABLE IF NOT EXISTS saleItems (
  id INTEGER PRIMARY KEY, saleId INTEGER NOT NULL REFERENCES sales(id),
  productId INTEGER NOT NULL REFERENCES products(id), quantity INTEGER NOT NULL CHECK(quantity > 0),
  price INTEGER NOT NULL CHECK(price >= 0), cost INTEGER NOT NULL CHECK(cost >= 0),
  UNIQUE(saleId, productId)
) STRICT;
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY, storeId INTEGER NOT NULL REFERENCES stores(id),
  description TEXT NOT NULL, category TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0),
  date TEXT NOT NULL, reference TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY, storeId INTEGER NOT NULL REFERENCES stores(id),
  supplierId INTEGER NOT NULL REFERENCES suppliers(id), productId INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL CHECK(quantity > 0), cost INTEGER NOT NULL CHECK(cost >= 0),
  status TEXT NOT NULL CHECK(status IN ('ordered','received','cancelled')), expectedDate TEXT NOT NULL,
  receivedAt TEXT, date TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  employeeId INTEGER REFERENCES employees(id), storeId INTEGER NOT NULL REFERENCES stores(id),
  priority TEXT NOT NULL CHECK(priority IN ('low','medium','high')), dueDate TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('todo','in_progress','done')), date TEXT NOT NULL,
  completedAt TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY, storeId INTEGER NOT NULL REFERENCES stores(id),
  productId INTEGER NOT NULL REFERENCES products(id), quantity INTEGER NOT NULL CHECK(quantity <> 0),
  type TEXT NOT NULL CHECK(type IN ('opening','incoming','outgoing','adjustment','sale','purchase','return','transfer')),
  reason TEXT NOT NULL, reference TEXT NOT NULL DEFAULT '', date TEXT NOT NULL, actorId TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY, actorId TEXT NOT NULL, action TEXT NOT NULL, entity TEXT NOT NULL,
  entityId INTEGER NOT NULL, storeId INTEGER REFERENCES stores(id), date TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY, eventKey TEXT NOT NULL UNIQUE, type TEXT NOT NULL
    CHECK(type IN ('low_stock','task_due','task_overdue','purchase_received','store_changed')),
  storeId INTEGER NOT NULL REFERENCES stores(id), productId INTEGER REFERENCES products(id),
  taskId INTEGER REFERENCES tasks(id), purchaseId INTEGER REFERENCES purchases(id), date TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS notificationReads (
  actorId TEXT NOT NULL, notificationId INTEGER NOT NULL REFERENCES notifications(id),
  PRIMARY KEY(actorId, notificationId)
) STRICT;
CREATE TABLE IF NOT EXISTS requests (
  actorId TEXT NOT NULL, action TEXT NOT NULL, requestId TEXT NOT NULL, fingerprint TEXT NOT NULL,
  result TEXT NOT NULL, PRIMARY KEY(actorId, action, requestId)
) STRICT;
CREATE TABLE IF NOT EXISTS returns (
  id INTEGER PRIMARY KEY, saleId INTEGER NOT NULL REFERENCES sales(id),
  storeId INTEGER NOT NULL REFERENCES stores(id), reason TEXT NOT NULL,
  total INTEGER NOT NULL CHECK(total >= 0), refundNet INTEGER NOT NULL CHECK(refundNet >= 0),
  refundTax INTEGER NOT NULL CHECK(refundTax >= 0), cost INTEGER NOT NULL CHECK(cost >= 0),
  date TEXT NOT NULL, actorId TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS returnItems (
  id INTEGER PRIMARY KEY, returnId INTEGER NOT NULL REFERENCES returns(id),
  saleItemId INTEGER NOT NULL REFERENCES saleItems(id), productId INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL CHECK(quantity > 0), amount INTEGER NOT NULL CHECK(amount >= 0)
) STRICT;
CREATE TABLE IF NOT EXISTS transfers (
  id INTEGER PRIMARY KEY, fromStoreId INTEGER NOT NULL REFERENCES stores(id),
  toStoreId INTEGER NOT NULL REFERENCES stores(id), productId INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL CHECK(quantity > 0), reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('requested','completed','cancelled')),
  date TEXT NOT NULL, completedAt TEXT, CHECK(fromStoreId <> toStoreId)
) STRICT;
CREATE TABLE IF NOT EXISTS seedState (id INTEGER PRIMARY KEY CHECK(id = 1)) STRICT;
CREATE INDEX IF NOT EXISTS products_category ON products(categoryId);
CREATE INDEX IF NOT EXISTS customers_store ON customers(storeId);
CREATE INDEX IF NOT EXISTS employees_store ON employees(storeId);
CREATE INDEX IF NOT EXISTS sales_store_date ON sales(storeId, date);
CREATE INDEX IF NOT EXISTS sales_customer ON sales(customerId);
CREATE INDEX IF NOT EXISTS expenses_store_date ON expenses(storeId, date);
CREATE INDEX IF NOT EXISTS tasks_store_employee ON tasks(storeId, employeeId);
CREATE INDEX IF NOT EXISTS movements_stock_date ON movements(storeId, productId, date);
CREATE INDEX IF NOT EXISTS activity_store_date ON activity(storeId, date);
CREATE INDEX IF NOT EXISTS notifications_store_date ON notifications(storeId, date);
CREATE INDEX IF NOT EXISTS purchases_store_status ON purchases(storeId, status);
CREATE INDEX IF NOT EXISTS returns_store_date ON returns(storeId, date);
CREATE INDEX IF NOT EXISTS returns_sale ON returns(saleId);
CREATE INDEX IF NOT EXISTS returnItems_sale_item ON returnItems(saleItemId);
