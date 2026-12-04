export const languageNames = { az: 'Azərbaycanca', ru: 'Русский', en: 'English' };
export const locales = { az: 'az-AZ', ru: 'ru-RU', en: 'en-GB' };
export const businessTimeZone = 'Asia/Baku';
const azMonths = {
  short: ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avq', 'sen', 'okt', 'noy', 'dek'],
  long: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'],
};
const azCompact = { K: ' min', M: ' mln', B: ' mlrd', T: ' trln' };

const labels = {
  workspace: ['İş sahəsi', 'Рабочая область', 'Workspace'],
  operations: ['Əməliyyatlar', 'Операции', 'Operations'],
  business: ['Biznes', 'Бизнес', 'Business'],
  system: ['Sistem', 'Система', 'System'],
  dashboard: ['İcmal', 'Обзор', 'Overview'],
  stores: ['Mağazalar', 'Магазины', 'Stores'],
  products: ['Məhsullar', 'Товары', 'Products'],
  categories: ['Kateqoriyalar', 'Категории', 'Categories'],
  inventory: ['Mal ehtiyatı', 'Запасы', 'Inventory'],
  sales: ['Satışlar', 'Продажи', 'Sales'],
  customers: ['Müştərilər', 'Клиенты', 'Customers'],
  employees: ['Əməkdaşlar', 'Сотрудники', 'Employees'],
  suppliers: ['Təchizatçılar', 'Поставщики', 'Suppliers'],
  purchasing: ['Satınalmalar', 'Закупки', 'Purchasing'],
  tasks: ['Tapşırıqlar', 'Задачи', 'Tasks'],
  finance: ['Maliyyə', 'Финансы', 'Finance'],
  reports: ['Hesabatlar', 'Отчёты', 'Reports'],
  notifications: ['Bildirişlər', 'Уведомления', 'Notifications'],
  activity: ['Əməliyyat tarixçəsi', 'Журнал действий', 'Activity log'],
  profile: ['Profil', 'Профиль', 'Profile'],
  settings: ['Tənzimləmələr', 'Настройки', 'Settings'],
  administration: ['İdarəetmə', 'Администрирование', 'Administration'],
  admin: ['Administrator', 'Администратор', 'Administrator'],
  manager: ['Menecer', 'Менеджер', 'Manager'],
  employee: ['Əməkdaş', 'Сотрудник', 'Employee'],
  demo: ['Demo iş sahəsi', 'Демо-пространство', 'Demo workspace'],
  tagline: ['Pərakəndə satışın idarə edilməsi', 'Управление розничной торговлей', 'Retail management'],
  signin: ['İş sahəsinə daxil olun', 'Войдите в рабочую область', 'Enter your workspace'],
  signout: ['Çıxış', 'Выйти', 'Sign out'],
  chooseRole: ['Demo üçün rol seçin.', 'Выберите роль для демонстрации.', 'Choose a role for the demo.'],
  accessAdmin: ['Bütün mağazalar və modullar', 'Все магазины и модули', 'All stores and modules'],
  accessManager: ['Təyin olunmuş mağazanın idarə edilməsi', 'Управление назначенным магазином', 'Manage an assigned store'],
  accessEmployee: ['Təyin olunmuş mağazada satış və tapşırıqlar', 'Продажи и задачи назначенного магазина', 'Sales and tasks at an assigned store'],
  signInError: ['Daxil olmaq mümkün olmadı. Yenidən cəhd edin.', 'Не удалось войти. Попробуйте снова.', 'Could not sign in. Try again.'],
  signOutError: ['Çıxış etmək mümkün olmadı.', 'Не удалось выйти.', 'Could not sign out.'],
  loadError: ['Məlumatları yükləmək mümkün olmadı.', 'Не удалось загрузить данные.', 'Could not load workspace data.'],
  loading: ['Yüklənir…', 'Загрузка…', 'Loading…'],
  retry: ['Yenidən cəhd edin', 'Повторить', 'Try again'],
  close: ['Bağla', 'Закрыть', 'Close'],
  search: ['Axtarış', 'Поиск', 'Search'],
  searchHint: ['Məhsul, mağaza, müştəri və ya satış axtarın', 'Найдите товар, магазин, клиента или продажу', 'Search products, stores, customers, or sales'],
  noResults: ['Uyğun nəticə tapılmadı.', 'Совпадений не найдено.', 'No matching records.'],
  mainNav: ['Əsas menyu', 'Основная навигация', 'Main navigation'],
  breadcrumbs: ['Naviqasiya yolu', 'Путь навигации', 'Breadcrumb'],
  skip: ['Əsas məzmuna keç', 'Перейти к содержимому', 'Skip to content'],
  expand: ['Menyunu genişləndir', 'Развернуть меню', 'Expand navigation'],
  collapse: ['Menyunu yığ', 'Свернуть меню', 'Collapse navigation'],
  menu: ['Menyunu aç', 'Открыть меню', 'Open navigation'],
  language: ['İnterfeys dili', 'Язык интерфейса', 'Interface language'],
  theme: ['Görünüş', 'Цветовая тема', 'Appearance'],
  light: ['İşıqlı', 'Светлая', 'Light'],
  dark: ['Qaranlıq', 'Тёмная', 'Dark'],
  allStores: ['Bütün mağazalar', 'Все магазины', 'All stores'],
  store: ['Mağaza', 'Магазин', 'Store'],
  dateRange: ['Tarix aralığı', 'Период', 'Date range'],
  last7: ['Son 7 gün', 'Последние 7 дней', 'Last 7 days'],
  last30: ['Son 30 gün', 'Последние 30 дней', 'Last 30 days'],
  last90: ['Son 90 gün', 'Последние 90 дней', 'Last 90 days'],
  from: ['Başlanğıc', 'Начало', 'From'],
  to: ['Son', 'Конец', 'To'],
  apply: ['Tətbiq et', 'Применить', 'Apply'],
  overview: ['İdarəetmə paneli', 'Панель управления', 'Executive dashboard'],
  overviewDescription: ['Mağazalarınızın satış, mənfəət və mal ehtiyatına ümumi baxış.', 'Продажи, прибыль и запасы по вашим магазинам.', 'Sales, profit, and stock across your retail operations.'],
  revenue: ['Ümumi gəlir', 'Общая выручка', 'Total revenue'],
  netSales: ['Xalis satış', 'Чистые продажи', 'Net sales'],
  grossProfit: ['Ümumi mənfəət', 'Валовая прибыль', 'Gross profit'],
  expenses: ['Əməliyyat xərcləri', 'Операционные расходы', 'Operating expenses'],
  netProfit: ['Xalis əməliyyat mənfəəti', 'Чистая операционная прибыль', 'Net operating profit'],
  completed: ['Tamamlanan satışlar', 'Завершённые продажи', 'Completed sales'],
  average: ['Orta çek', 'Средний чек', 'Average transaction'],
  activeCustomers: ['Aktiv müştərilər', 'Активные клиенты', 'Active customers'],
  productCount: ['Aktiv məhsullar', 'Активные товары', 'Active products'],
  stockQuantity: ['Mövcud məhsul sayı', 'Единиц в наличии', 'Units in stock'],
  stockValue: ['Ehtiyatın maya dəyəri', 'Себестоимость запасов', 'Inventory at cost'],
  lowStock: ['Azalan ehtiyat', 'Низкие остатки', 'Low stock'],
  outstandingTasks: ['Açıq tapşırıqlar', 'Открытые задачи', 'Open tasks'],
  previous: ['əvvəlki dövrlə', 'к прошлому периоду', 'vs prior period'],
  noComparison: ['Müqayisə üçün məlumat yoxdur', 'Нет данных для сравнения', 'No prior-period comparison'],
  ofStock: ['ehtiyatda', 'в наличии', 'in stock'],
  trend: ['Satış dinamikası', 'Динамика продаж', 'Sales trend'],
  thisPeriod: ['Seçilmiş dövr', 'Выбранный период', 'Selected period'],
  previousPeriod: ['Əvvəlki dövr', 'Предыдущий период', 'Previous period'],
  count: ['Say', 'Количество', 'Count'],
  trendData: ['Qrafik məlumatları', 'Данные графика', 'Chart data'],
  day: ['Tarix', 'Дата', 'Date'],
  performance: ['Mağazalar üzrə gəlir', 'Выручка по магазинам', 'Revenue by store'],
  storeShare: ['Ümumi gəlirdə pay', 'Доля в общей выручке', 'Share of total revenue'],
  recentSales: ['Son satışlar', 'Последние продажи', 'Recent sales'],
  saleNumber: ['Satış №', 'Продажа №', 'Sale ID'],
  customer: ['Müştəri', 'Клиент', 'Customer'],
  total: ['Məbləğ', 'Сумма', 'Amount'],
  product: ['Məhsul', 'Товар', 'Product'],
  walkIn: ['Qeydiyyatsız müştəri', 'Гость', 'Walk-in'],
  viewSales: ['Bütün satışlar', 'Все продажи', 'View sales'],
  viewInventory: ['Mal ehtiyatına keç', 'Перейти к запасам', 'View inventory'],
  allHealthy: ['Həddən aşağı ehtiyat yoxdur.', 'Остатков ниже порога нет.', 'No stock below its threshold.'],
  recordsEmpty: ['Seçilmiş dövr üzrə qeyd yoxdur.', 'За выбранный период записей нет.', 'No records for the selected period.'],
  otherMetrics: ['Əlavə göstəricilər', 'Другие показатели', 'Additional metrics'],
  createdBy: ['Tagiyev Dev tərəfindən hazırlanıb', 'Разработано Tagiyev Dev', 'Developed by Tagiyev Dev'],
  noAccess: ['Bu bölməyə giriş icazəniz yoxdur.', 'У вас нет доступа к этому разделу.', 'You do not have access to this section.'],
};

export function shellText(lang, key) {
  const index = { az: 0, ru: 1, en: 2 }[lang] ?? 0;
  return labels[key]?.[index] ?? key;
}

export function dateKey(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: businessTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function localDay(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateKey(date);
}

export function dayFromKey(key) {
  return new Date(`${key}T12:00:00.000Z`);
}

export function shiftDay(key, days) {
  const date = dayFromKey(key);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function recentRange(days) {
  const to = dateKey();
  return { from: shiftDay(to, -(days - 1)), to };
}

export function showDate(value, lang, options = { day: 'numeric', month: 'short' }) {
  const key = localDay(value);
  if (!key) return '—';
  // Some browsers report az-AZ support while falling back to month tokens such as M12.
  if (lang === 'az' && azMonths[options.month]) {
    const [year, month, day] = key.split('-');
    return [
      options.day === '2-digit' ? day : options.day && Number(day),
      azMonths[options.month][Number(month) - 1],
      options.year === '2-digit' ? year.slice(-2) : options.year && year,
    ].filter(Boolean).join(' ');
  }
  return new Intl.DateTimeFormat(locales[lang], { ...options, timeZone: businessTimeZone }).format(dayFromKey(key));
}

export function showNumber(value, lang, options = {}) {
  if (lang === 'az') {
    const parts = new Intl.NumberFormat('en-GB', options).formatToParts(value);
    const currency = parts.find((part) => part.type === 'currency')?.value;
    const formatted = parts.filter((part) => part.type !== 'currency' && part.type !== 'literal').map((part) => {
      if (part.type === 'group') return '.';
      if (part.type === 'decimal') return ',';
      if (part.type === 'compact') return azCompact[part.value] ?? part.value;
      return part.value;
    }).join('');
    return currency ? `${formatted}\u00a0${currency}` : formatted;
  }
  return new Intl.NumberFormat(locales[lang], options).format(value);
}

export function showMoney(value, lang, options = {}) {
  return showNumber((value ?? 0) / 100, lang, {
    style: 'currency', currency: 'AZN', currencyDisplay: 'narrowSymbol', ...options,
  });
}
