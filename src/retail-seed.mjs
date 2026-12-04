const dayFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Baku', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function businessDay(date = new Date()) {
  return dayFormatter.format(date);
}

export function offsetDay(day, offset) {
  const date = new Date(day.concat('T00:00:00.000Z'));
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

const names = [
  'Amber Dusk', 'Velvet Iris', 'Cedar Atlas', 'Silent Oud', 'Caspian Bloom',
  'Silver Neroli', 'Saffron Veil', 'Rose Reserve', 'Musk Horizon', 'Noir Fig',
  'Blue Santal', 'Violet Haze', 'Sahra Flame', 'Ivory Vetiver', 'Azure Tea',
  'Maison Amber Diffuser', 'Linen & Cedar Mist', 'White Fig Candle', 'Golden Oud Candle',
  'Sea Salt Reed Set', 'Neroli Room Spray', 'Santal Refill',
  'Leather Travel Case', 'Midnight Atomizer', 'Stone Vanity Tray', 'Linen Pouch',
  'Brass Candle Snuffer', 'Discovery Set', 'Caspian Gift Duo', 'Amber Ritual Box',
  'Rose Gift Edit', 'Home Fragrance Trio', 'Essential Travel Set', 'Cedar Hand Wash',
  'Fig Hand Balm', 'Linen Body Wash', 'Neroli Body Lotion', 'Salt Bath Soak',
  'Santal Incense', 'Amber Ceramic Burner',
];

const seedCategories = ['Ətriyyat', 'Ev ətirləri', 'Aksesuarlar', 'Hədiyyə dəstləri', 'Bədən baxımı', 'İnteryer'];
const locations = [
  ['Nexus Atelier', 'NX-01', 'Bakı · Nəsimi', 'Aylin Qumru'],
  ['Sahil Studio', 'NX-02', 'Bakı · Səbail', 'Kamran Sərin'],
  ['Xəzər Gallery', 'NX-03', 'Bakı · Xətai', 'Nigar Aypara'],
];
const employeeNames = [
  'Aylin Qumru', 'Kamran Sərin', 'Nigar Aypara', 'Leyla Dəniz', 'Araz Boran', 'Dəniz Dolça',
  'Lalə Yelkən', 'Emin Yosun', 'Nuray Şeh', 'Turan Qaya', 'Fidan Sədəf', 'Sona Çinar',
];
const firstNames = ['Günel', 'Əli', 'Şəbnəm', 'Rəna', 'Mahir', 'Səbinə', 'Xəzər', 'Sevinc', 'Dilşad', 'Aydın'];
const surnames = ['Aysu', 'Bulud', 'Qaranfil', 'Günəş', 'Səma', 'Səhər'];
const supplierNames = [
  'Aster Aromatics', 'Maris Fragrance Lab', 'Ravel Goods', 'Woven Oak Studio',
  'Sahra Packaging', 'Calda Essentials', 'Vesper Supply', 'Solene Home',
];

export function populateDemo(db) {
  if (db.prepare('SELECT 1 FROM seedState WHERE id = 1').get()) return;
  const today = businessDay();
  const now = new Date().toISOString();
  const stamp = (days, hour = 9) => {
    const value = offsetDay(today, days).concat('T', String(hour).padStart(2, '0'), ':00:00.000Z');
    return value > now ? now : value;
  };
  const seeded = stamp(-120);
  const store = db.prepare('INSERT INTO stores(name,code,location,manager,openingDate) VALUES (?,?,?,?,?)');
  const category = db.prepare('INSERT INTO categories(name) VALUES (?)');
  const product = db.prepare(
    'INSERT INTO products(sku,name,categoryId,brand,cost,price,threshold,createdAt,updatedAt,concentration,volume,family,topNotes,middleNotes,baseNotes,barcode) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  );
  const customer = db.prepare('INSERT INTO customers(name,email,storeId,createdAt) VALUES (?,?,?,?)');
  const employee = db.prepare('INSERT INTO employees(name,department,position,storeId,userId) VALUES (?,?,?,?,?)');
  const supplier = db.prepare('INSERT INTO suppliers(name,email) VALUES (?,?)');
  const stock = db.prepare('INSERT INTO inventory(storeId,productId,quantity,updatedAt) VALUES (?,?,?,?)');
  const movement = db.prepare(
    'INSERT INTO movements(storeId,productId,quantity,type,reason,reference,date,actorId) VALUES (?,?,?,?,?,?,?,?)',
  );
  const audit = db.prepare('INSERT INTO activity(actorId,action,entity,entityId,storeId,date) VALUES (?,?,?,?,?,?)');
  const sale = db.prepare(
    'INSERT INTO sales(storeId,customerId,date,total,subtotal,discount,tax,taxRate,cost,payment,actorId) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
  );
  const line = db.prepare('INSERT INTO saleItems(saleId,productId,quantity,price,cost) VALUES (?,?,?,?,?)');
  const decrease = db.prepare('UPDATE inventory SET quantity = quantity - ?, updatedAt = ? WHERE storeId = ? AND productId = ?');
  const expense = db.prepare('INSERT INTO expenses(storeId,description,category,amount,date,reference) VALUES (?,?,?,?,?,?)');
  const purchase = db.prepare(
    'INSERT INTO purchases(storeId,supplierId,productId,quantity,cost,status,expectedDate,date) VALUES (?,?,?,?,?,?,?,?)',
  );
  const task = db.prepare(
    'INSERT INTO tasks(title,description,employeeId,storeId,priority,dueDate,status,date,completedAt) VALUES (?,?,?,?,?,?,?,?,?)',
  );
  const alert = db.prepare('INSERT INTO notifications(eventKey,type,storeId,productId,date) VALUES (?,?,?,?,?)');
  const prices = [];
  const originalStock = new Map();

  locations.forEach((row, index) => store.run(...row, offsetDay(today, -360 + 65 * index)));
  seedCategories.forEach((name) => category.run(name));
  names.forEach((name, index) => {
    const id = index + 1;
    const group = id <= 15 ? 1 : id <= 22 ? 2 : id <= 27 ? 3 : id <= 33 ? 4 : id <= 38 ? 5 : 6;
    const brands = ['Maris', 'Solenne', 'Maison Vela', 'Aster & Co.', 'Atelier Nox'];
    const price = (group === 1 ? 8200 : group === 4 ? 6000 : 1900) + ((index * 712) % 94) * 100;
    const cost = Math.round(price * (45 + (index % 12)) / 100);
    const threshold = 5 + index % 3;
    const fragrance = group === 1 ? [
      index % 3 ? 'Eau de Parfum' : 'Extrait de Parfum',
      index % 4 ? '50' : '100',
      ['Woody', 'Amber', 'Floral', 'Citrus'][index % 4],
      ['Bergamot', 'Saffron', 'Pink pepper'][index % 3], 'Jasmine, iris', 'Cedar, amber',
    ] : ['', '', '', '', '', ''];
    product.run('NX-' + String(1001 + index), name, group, brands[index % brands.length], cost, price,
      threshold, seeded, seeded, ...fragrance, '20000000' + String(10001 + index));
    prices.push({ price, cost, threshold });

    for (let storeId = 1; storeId <= 3; storeId++) {
      const quantity = (index + storeId * 2) % 14 === 0 ? 5 : 18 + (index * 13 + storeId * 17) % 53;
      originalStock.set(storeId + ':' + id, quantity);
      stock.run(storeId, id, quantity, seeded);
      movement.run(storeId, id, quantity, 'opening', 'Açılış qalığı', 'OPEN-' + storeId, seeded, 'seed');
    }
  });

  for (let index = 0; index < 30; index++) {
    const name = firstNames[index % 10] + ' ' + surnames[Math.floor(index / 5)];
    customer.run(name, 'demo' + (index + 1) + '@example.test', index % 3 + 1, stamp(-106 + index));
  }
  employeeNames.forEach((name, index) => employee.run(name,
    index < 3 ? 'Əməliyyatlar' : index % 4 === 0 ? 'Anbar' : 'Satış',
    index < 3 ? 'Mağaza rəhbəri' : index % 4 === 0 ? 'Anbar mütəxəssisi' : 'Satış məsləhətçisi',
    index % 3 + 1, index === 0 ? '2' : index === 3 ? '3' : null));
  supplierNames.forEach((name, index) => supplier.run(name, 'sales' + (index + 1) + '@example.test'));

  for (let index = 0; index < 50; index++) {
    const storeId = index % 3 + 1;
    const age = index < 18 ? 61 - index * 2 : Math.floor((49 - index) * 0.9);
    const dated = stamp(-age, 6 + index % 10);
    const customerId = index % 7 === 0 ? null : (Math.floor(index / 3) % 10) * 3 + storeId;
    const rawItems = new Map();
    for (let item = 0; item < 1 + index % 3; item++) {
      const productId = 1 + (index * 7 + item * 13) % names.length;
      const remaining = originalStock.get(storeId + ':' + productId);
      if (remaining > 2) rawItems.set(productId, index % 9 === 0 ? 2 : 1);
    }
    if (!rawItems.size) {
      const backup = prices.findIndex((_, ix) => originalStock.get(storeId + ':' + (ix + 1)) > 2);
      rawItems.set(backup + 1, 1);
    }
    const items = [...rawItems].map(([productId, quantity]) => ({ ...prices[productId - 1], productId, quantity }));
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const cost = items.reduce((sum, item) => sum + item.cost * item.quantity, 0);
    const discount = index % 6 === 0 ? 500 : 0;
    const saleId = Number(sale.run(storeId, customerId, dated, subtotal - discount, subtotal, discount, 0, 0,
      cost, ['card', 'cash', 'card', 'transfer'][index % 4], 'seed').lastInsertRowid);
    for (const { productId, quantity, price, cost } of items) {
      line.run(saleId, productId, quantity, price, cost);
      decrease.run(quantity, dated, storeId, productId);
      const key = storeId + ':' + productId;
      originalStock.set(key, originalStock.get(key) - quantity);
      movement.run(storeId, productId, -quantity, 'sale', 'Satış', 'SALE-' + saleId, dated, 'seed');
    }
    audit.run('seed', 'sale.create', 'sale', saleId, storeId, dated);
  }

  const expenses = [
    ['Mağaza icarəsi', 'rent'], ['Sifarişlərin çatdırılması', 'logistics'],
    ['Vitrin materialları', 'supplies'], ['Məhsul təqdimatı', 'marketing'],
    ['Kommunal xidmətlər', 'utilities'],
  ];
  for (let index = 0; index < 30; index++) {
    const [description, categoryName] = expenses[index % expenses.length];
    const amount = index % 5 === 0 ? 39900 + index * 900 : 5600 + (index * 1900) % 15000;
    expense.run(index % 3 + 1, description, categoryName, amount, offsetDay(today, -58 + index * 2),
      'EXP-' + (index + 1));
  }

  const taskNames = [
    'Vitrin düzülüşünü yenilə', 'Anbar qalığını yoxla', 'Tədarük sifarişini hazırla',
    'Müştəri sorğularına cavab ver', 'Hədiyyə dəstlərini hazırla', 'Satış hesabatını nəzərdən keçir',
    'Məhsul etiketlərini yoxla', 'Açılış yoxlamasını tamamla', 'Yeni kolleksiyanı təqdim et',
    'Ay sonu inventarını hazırla',
  ];
  for (let index = 0; index < 20; index++) {
    const status = index % 5 === 0 ? 'done' : index % 3 === 0 ? 'in_progress' : 'todo';
    task.run(taskNames[index % taskNames.length], '', index % 12 + 1, index % 3 + 1,
      ['high', 'medium', 'low', 'medium'][index % 4], offsetDay(today, index % 11 - 4), status,
      stamp(-21 + index), status === 'done' ? stamp(-4 + index % 4) : null);
  }

  for (let index = 0; index < 8; index++) {
    purchase.run(index % 3 + 1, index + 1, index * 4 + 1, 24 + index * 3,
      prices[index * 4].cost, 'ordered', offsetDay(today, index % 7 + 1), stamp(-8 + index));
  }
  for (const [key, quantity] of originalStock) {
    const [storeId, productId] = key.split(':').map(Number);
    if (quantity <= prices[productId - 1].threshold) {
      alert.run('seed-stock-' + key, 'low_stock', storeId, productId, stamp(-1));
    }
  }

  db.prepare('INSERT INTO seedState(id) VALUES (1)').run();
}
