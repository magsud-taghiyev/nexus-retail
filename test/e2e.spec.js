import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { createNexusServer } from '../src/server.mjs';

let directory;
let server;
let origin;

test.beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'nexus-browser-'));
  server = createNexusServer({ dbPath: join(directory, 'browser.sqlite') });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  if (directory) await rm(directory, { recursive: true, force: true });
});

const languageNames = /Interface language|İnterfeys dili|Язык интерфейса/;
const dashboardName = /İdarəetmə paneli|Панель управления|Executive dashboard/;
const navigationNames = /Main navigation|Əsas menyu|Основная навигация/;
const mobileMenuNames = /Open navigation|Menyunu aç|Открыть меню/;

function language(page) {
  return page.getByRole('combobox', { name: languageNames });
}

async function signIn(page, name = /^Administrator/) {
  await page.goto(origin);
  await expect(language(page)).toHaveValue('az');
  await page.getByRole('button', { name }).click();
  await expect(page.getByRole('heading', { name: dashboardName })).toBeVisible();
}

async function openMainLink(page, name) {
  const mobileMenu = page.getByRole('button', { name: mobileMenuNames });
  const isMobile = await mobileMenu.isVisible();
  if (isMobile) await mobileMenu.click();
  await page.getByRole('navigation', { name: navigationNames }).getByRole('link', { name, exact: true }).click();
  if (isMobile) await expect(page.getByRole('dialog', { name: navigationNames })).toBeHidden();
}

function mainSearch(page) {
  return page.getByRole('main').getByRole('textbox', { name: /^(Search|Поиск|Axtarış)$/ });
}

function revenue(page) {
  return page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Total revenue', exact: true }) }).locator('.metric-value');
}

function asMinorUnits(displayed) {
  return Math.round(Number(displayed.replace(/[^\d.-]/g, '')) * 100);
}

async function download(page, label) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: label, exact: true }).click();
  return pending;
}

async function noPageOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content, `page width at ${dimensions.viewport}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
}

test('retail acceptance workflow persists inventory, revenue, customer history and preferences', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await signIn(page);
  await expect(page.getByRole('heading', { name: 'İdarəetmə paneli', exact: true })).toBeVisible();
  await language(page).selectOption('en');
  await expect(page.getByRole('heading', { name: 'Executive dashboard', exact: true })).toBeVisible();
  const originalRevenue = asMinorUnits(await revenue(page).innerText());
  expect(originalRevenue).toBeGreaterThan(0);

  const product = 'Qarabağ Ətri · Browser QA';
  const sku = 'NEXUS-BROWSER-QA';
  const customer = 'Şəhla Sınaq · QA';
  await openMainLink(page, 'Products');
  await page.getByRole('button', { name: 'New product', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'New product' });
  await editor.getByLabel('Name', { exact: true }).fill(product);
  await editor.getByLabel('SKU', { exact: true }).fill(sku);
  await editor.getByRole('combobox', { name: 'Category', exact: true }).selectOption({ label: 'Ətriyyat' });
  await editor.getByLabel('Selling price (AZN)', { exact: true }).fill('75.00');
  await editor.getByLabel('Purchase price (AZN)', { exact: true }).fill('28.00');
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toBeHidden();
  await mainSearch(page).fill(sku);
  await expect(page.getByRole('row', { name: new RegExp(sku) })).toContainText(product);

  await openMainLink(page, 'Inventory');
  await page.getByRole('button', { name: 'New movement', exact: true }).click();
  const movement = page.getByRole('dialog', { name: 'New movement' });
  const store = 'Nexus Atelier';
  await movement.getByRole('combobox', { name: 'Store', exact: true }).selectOption({ label: store });
  await movement.getByRole('combobox', { name: 'Product', exact: true }).selectOption({ label: product });
  await movement.getByLabel('Quantity', { exact: true }).fill('8');
  await movement.getByLabel('Reason', { exact: true }).fill('Acceptance opening count');
  await movement.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(movement).toBeHidden();
  await mainSearch(page).fill(sku);
  let stockRow = page.getByRole('row', { name: new RegExp(sku) });
  await expect(stockRow.getByRole('cell', { name: '8', exact: true })).toBeVisible();

  await openMainLink(page, 'Customers');
  await page.getByRole('button', { name: 'New customer', exact: true }).click();
  const newCustomer = page.getByRole('dialog', { name: 'New customer' });
  await newCustomer.getByLabel('Name', { exact: true }).fill(customer);
  await newCustomer.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(newCustomer).toBeHidden();

  await openMainLink(page, 'Sales');
  await page.getByRole('button', { name: 'New sale', exact: true }).click();
  const checkout = page.getByRole('dialog', { name: 'New sale' });
  await checkout.getByRole('combobox', { name: 'Store', exact: true }).selectOption({ label: store });
  await checkout.getByRole('textbox', { name: 'Search', exact: true }).fill(sku);
  const productChoice = checkout.getByRole('option', { name: /Qarabağ Ətri/ });
  await checkout.getByRole('combobox', { name: 'Product', exact: true }).selectOption(await productChoice.getAttribute('value'));
  await checkout.getByRole('button', { name: 'Add', exact: true }).click();
  await checkout.getByRole('button', { name: /Increase/ }).click();
  await checkout.getByRole('combobox', { name: 'Customer', exact: true }).selectOption({ label: customer });
  await checkout.getByLabel('Discount (AZN)', { exact: true }).fill('10.50');
  await checkout.getByRole('button', { name: 'Complete sale', exact: true }).click();
  const receipt = page.getByRole('dialog', { name: /Receipt #\d+/ });
  await expect(receipt).toContainText(customer);
  await expect(receipt).toContainText('139.50');
  const receiptId = (await receipt.getAttribute('aria-label')).match(/#\d+/)[0];
  await receipt.getByRole('button', { name: 'Close', exact: true }).click();

  await openMainLink(page, 'Inventory');
  await mainSearch(page).fill(sku);
  stockRow = page.getByRole('row', { name: new RegExp(sku) });
  await expect(stockRow.getByRole('cell', { name: '6', exact: true })).toBeVisible();
  await openMainLink(page, 'Overview');
  await expect.poll(async () => asMinorUnits(await revenue(page).innerText())).toBe(originalRevenue + 13_950);

  await openMainLink(page, 'Customers');
  await mainSearch(page).fill(customer);
  await page.getByRole('button', { name: customer, exact: true }).click();
  const history = page.getByRole('dialog', { name: customer });
  await expect(history.getByRole('heading', { name: 'Purchase history', exact: true })).toBeVisible();
  await expect(history.getByRole('row', { name: new RegExp(receiptId) })).toContainText('139.50');
  await history.getByRole('button', { name: 'Close', exact: true }).click();

  await openMainLink(page, 'Reports');
  const csv = await download(page, 'Export CSV');
  expect(csv.suggestedFilename()).toMatch(/\.csv$/);
  const csvText = await readFile(await csv.path(), 'utf8');
  expect(csvText.charCodeAt(0)).toBe(0xfeff);
  expect(csvText).toContain('Receipt');
  expect(csvText).toContain(customer);
  expect(csvText).toContain('139.5');

  await language(page).selectOption('ru');
  await page.getByRole('button', { name: 'Цветовая тема · Тёмная', exact: true }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('heading', { name: 'Отчёты', exact: true })).toBeVisible();
  const xlsx = await download(page, 'Экспорт XLSX');
  expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/);
  const file = unzipSync(await readFile(await xlsx.path()));
  const sheet = strFromU8(file['xl/worksheets/sheet1.xml']);
  expect(sheet).toContain('Чек');
  expect(sheet).toContain(customer);
  expect(sheet).toContain('<v>139.5</v>');

  await openMainLink(page, 'Товары');
  await mainSearch(page).fill(sku);
  await expect(page.getByRole('row', { name: new RegExp(sku) })).toContainText(product);
  expect(errors).toEqual([]);
});

const viewports = [390, 768, 1024, 1440, 1920];

for (const width of viewports) {
  test(`dashboard, catalog and checkout fit at ${width}px in three languages`, async ({ page }) => {
    await page.setViewportSize({ width, height: 950 });
    await signIn(page);
    for (const [locale, names] of Object.entries({
      az: { open: 'İcmal', catalog: 'Məhsullar', sale: 'Satışlar', checkout: 'Yeni satış' },
      ru: { open: 'Обзор', catalog: 'Товары', sale: 'Продажи', checkout: 'Новая продажа' },
      en: { open: 'Overview', catalog: 'Products', sale: 'Sales', checkout: 'New sale' },
    })) {
      await language(page).selectOption(locale);
      await openMainLink(page, names.open);
      await expect(page.getByRole('heading', { name: dashboardName })).toBeVisible();
      await noPageOverflow(page);
      await openMainLink(page, names.catalog);
      await expect(page.getByRole('main').getByRole('table')).toBeVisible();
      await noPageOverflow(page);
      await openMainLink(page, names.sale);
      await page.getByRole('button', { name: names.checkout, exact: true }).click();
      const checkout = page.getByRole('dialog', { name: names.checkout });
      await expect(checkout).toBeVisible();
      const box = await checkout.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      await noPageOverflow(page);
      await page.keyboard.press('Escape');
      await expect(checkout).toBeHidden();
    }
  });
}

test('employee navigation protects finance and retains checkout access', async ({ page }) => {
  await signIn(page, /^Əməkdaş/);
  await language(page).selectOption('en');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link', { name: 'Finance', exact: true })).toHaveCount(0);
  await page.goto(`${origin}/finance`);
  await expect(page.getByRole('heading', { name: /Access denied|You do not have access/i })).toBeVisible();
  await openMainLink(page, 'Sales');
  await expect(page.getByRole('button', { name: 'New sale', exact: true })).toBeVisible();
});
