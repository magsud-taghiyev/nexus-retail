import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, Box, CalendarDays, ChevronDown, CircleDollarSign,
  ClipboardList, Minus, ReceiptText, ShoppingBag, Store, TrendingUp, TriangleAlert, UsersRound,
} from 'lucide-react';
import { dayFromKey, localDay, recentRange, shellText, shiftDay, showDate, showMoney, showNumber } from './shell-i18n.js';

const dayMillis = 86_400_000;
const seriesColors = ['var(--series-one)', 'var(--series-two)', 'var(--series-three)', 'var(--series-four)', 'var(--series-five)'];

function daysBetween(first, last) {
  return Math.round((dayFromKey(last) - dayFromKey(first)) / dayMillis);
}

function inPeriod(value, range) {
  const date = localDay(value);
  return date >= range.from && date <= range.to;
}

function sum(items, select) {
  return items.reduce((total, item) => total + (select(item) ?? 0), 0);
}

function summarize(sales, expenses, returns) {
  const billed = sum(sales, (item) => item.total);
  const revenue = billed - sum(returns, (item) => item.total);
  const netSales = sum(sales, (item) => item.total - (item.tax ?? 0)) - sum(returns, (item) => item.refundNet);
  const cost = sum(sales, (item) => item.cost) - sum(returns, (item) => item.cost);
  const grossProfit = netSales - cost;
  const operatingExpenses = sum(expenses, (item) => item.amount);
  return {
    revenue, netSales, grossProfit, expenses: operatingExpenses, netProfit: grossProfit - operatingExpenses,
    completed: sales.length, average: sales.length ? billed / sales.length : 0,
  };
}

function RangeControl({ lang, range, onChange }) {
  const t = (key) => shellText(lang, key);
  const picker = useRef(null);
  const [draft, setDraft] = useState(range);
  const datesId = useId();
  const selection = [7, 30, 90].find((days) => {
    const preset = recentRange(days);
    return preset.from === range.from && preset.to === range.to;
  });
  const text = selection ? t(`last${selection}`) : `${showDate(range.from, lang)} – ${showDate(range.to, lang, { month: 'short', day: 'numeric', year: 'numeric' })}`;

  useEffect(() => {
    const hide = (event) => {
      if (picker.current?.open && !picker.current.contains(event.target)) picker.current.open = false;
    };
    window.addEventListener('pointerdown', hide);
    return () => window.removeEventListener('pointerdown', hide);
  }, []);

  function select(next) {
    onChange(next);
    setDraft(next);
    picker.current.open = false;
    picker.current.querySelector('summary').focus();
  }

  return (
    <details className="range-control" ref={picker} onKeyDown={(event) => {
      if (event.key === 'Escape' && picker.current.open) {
        picker.current.open = false;
        picker.current.querySelector('summary').focus();
      }
    }}>
      <summary className="button dashboard-filter" aria-label={`${t('dateRange')}: ${text}`}>
        <CalendarDays size={17} /><span>{text}</span><ChevronDown size={14} />
      </summary>
      <div className="range-popover">
        <div className="range-presets">
          {[7, 30, 90].map((days) => (
            <button type="button" aria-pressed={selection === days} key={days} onClick={() => select(recentRange(days))}>{t(`last${days}`)}</button>
          ))}
        </div>
        <form onSubmit={(event) => { event.preventDefault(); if (draft.from <= draft.to) select(draft); }}>
          <label htmlFor={`${datesId}-from`}>{t('from')}</label>
          <input className="field" id={`${datesId}-from`} type="date" value={draft.from} max={draft.to} required
            onChange={(event) => setDraft((current) => ({ ...current, from: event.target.value }))} />
          <label htmlFor={`${datesId}-to`}>{t('to')}</label>
          <input className="field" id={`${datesId}-to`} type="date" value={draft.to} min={draft.from} required
            onChange={(event) => setDraft((current) => ({ ...current, to: event.target.value }))} />
          <button type="submit" className="button button-primary">{t('apply')}</button>
        </form>
      </div>
    </details>
  );
}

function Metric({ label, valueText, current, previous, tone, Icon, lang }) {
  const t = (key) => shellText(lang, key);
  const change = previous ? (current - previous) / Math.abs(previous) : null;
  const positive = tone === 'orange' ? change < 0 : change > 0;
  const changeText = change === null ? '' : showNumber(change, lang, {
    style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero',
  });
  return (
    <article className="panel dashboard-metric">
      <div className="metric-top"><h2>{label}</h2><span className={`metric-icon metric-${tone}`}><Icon size={19} strokeWidth={1.9} /></span></div>
      <p className="metric-value">{valueText}</p>
      <p className="metric-caption">
        {change !== null ? (
          <>
            <span className={`metric-delta ${change === 0 ? 'delta-neutral' : positive ? 'delta-positive' : 'delta-negative'}`}>
              {change === 0 ? <Minus size={12} /> : change > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
              {changeText}
            </span>
            <span>{t('previous')}</span>
          </>
        ) : <span>{t('noComparison')}</span>}
      </p>
    </article>
  );
}

function makeTrend(sales, returns, range, previousRange, mode) {
  const length = daysBetween(range.from, range.to) + 1;
  const step = Math.ceil(length / 7);
  const points = Array.from({ length: Math.ceil(length / step) }, (_, index) => ({
    current: 0, previous: 0, key: shiftDay(range.from, index * step), priorKey: shiftDay(previousRange.from, index * step),
  }));
  const transactions = mode === 'revenue'
    ? [
      ...sales.map((item) => ({ date: item.date, value: item.total })),
      ...returns.map((item) => ({ date: item.date, value: -item.total })),
    ]
    : sales.map((item) => ({ date: item.date, value: 1 }));
  for (const transaction of transactions) {
    const date = localDay(transaction.date);
    if (!date) continue;
    if (date >= range.from && date <= range.to) {
      const index = Math.floor(daysBetween(range.from, date) / step);
      points[index].current += transaction.value;
    } else if (date >= previousRange.from && date <= previousRange.to) {
      const index = Math.floor(daysBetween(previousRange.from, date) / step);
      points[index].previous += transaction.value;
    }
  }
  return points;
}

function chartAxis(points, hasPrevious) {
  const samples = points.flatMap((point) => hasPrevious ? [point.current, point.previous] : [point.current]);
  const max = Math.max(0, ...samples);
  const min = Math.min(0, ...samples);
  const target = (max - min) / 4;
  const base = 10 ** Math.floor(Math.log10(Math.max(1, target)));
  const tick = [1, 2, 5, 10].map((rate) => base * rate).find((candidate) => candidate >= target);
  const top = Math.max(tick, Math.ceil(max / tick) * tick);
  const bottom = Math.floor(min / tick) * tick;
  const labels = [];
  for (let value = bottom; value <= top; value += tick) labels.push(value);
  return { labels, top, bottom };
}

function linePath(context, points) {
  context.beginPath();
  points.forEach((point, index) => {
    if (index === 0) context.moveTo(point.x, point.y);
    else {
      const last = points[index - 1];
      const middle = (point.x + last.x) / 2;
      context.bezierCurveTo(middle, last.y, middle, point.y, point.x, point.y);
    }
  });
}

function TrendCanvas({ points, lang, money, hasPrevious }) {
  const t = (key) => shellText(lang, key);
  const chartRef = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [index, setIndex] = useState(null);
  const [inside, setInside] = useState(false);
  const { width, height } = size;
  const region = { left: width > 360 ? 64 : 49, top: 14, right: width - 15, bottom: height - 31 };
  const spanX = Math.max(0, region.right - region.left);
  const spanY = Math.max(0, region.bottom - region.top);
  const axis = chartAxis(points, hasPrevious);
  const xAt = (position) => region.left + (points.length === 1 ? spanX / 2 : (spanX * position) / (points.length - 1));
  const yAt = (value) => region.bottom - (spanY * (value - axis.bottom)) / (axis.top - axis.bottom);
  const format = (value, compact = false) => (money ? showMoney : showNumber)(value, lang, compact ? {
    maximumFractionDigits: 0, minimumFractionDigits: 0, notation: width < 460 ? 'compact' : 'standard',
  } : {});

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: Math.floor(entry.contentRect.width), height: Math.floor(entry.contentRect.height) });
    });
    observer.observe(chartRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!width || !height) return;
    const canvas = chartRef.current;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const context = canvas.getContext('2d');
    if (!context) return;
    const tokens = getComputedStyle(canvas);
    const paint = (name) => tokens.getPropertyValue(name).trim();
    context.scale(ratio, ratio);
    context.font = `11px ${tokens.fontFamily}`;
    context.textBaseline = 'middle';
    context.textAlign = 'right';
    for (const value of axis.labels) {
      const y = yAt(value);
      context.beginPath();
      context.strokeStyle = paint('--border');
      context.setLineDash(value ? [3, 5] : []);
      context.moveTo(region.left, y);
      context.lineTo(region.right, y);
      context.stroke();
      context.fillStyle = paint('--muted');
      context.fillText(format(value, true), region.left - 11, y);
    }

    if (hasPrevious) {
      linePath(context, points.map((point, position) => ({ x: xAt(position), y: yAt(point.previous) })));
      context.setLineDash([5, 6]);
      context.lineWidth = 1.75;
      context.strokeStyle = paint('--series-two');
      context.stroke();
    }

    const current = points.map((point, position) => ({ x: xAt(position), y: yAt(point.current) }));
    context.setLineDash([]);
    linePath(context, current);
    context.lineTo(current.at(-1).x, yAt(0));
    context.lineTo(current[0].x, yAt(0));
    context.closePath();
    const fill = context.createLinearGradient(0, region.top, 0, region.bottom);
    fill.addColorStop(0, paint('--chart-fill'));
    fill.addColorStop(1, paint('--chart-fill-end'));
    context.fillStyle = fill;
    context.fill();
    linePath(context, current);
    context.lineWidth = 2.5;
    context.lineCap = 'round';
    context.strokeStyle = paint('--series-one');
    context.stroke();
    if (index !== null && current[index]) {
      const point = current[index];
      context.beginPath();
      context.strokeStyle = paint('--border-strong');
      context.lineWidth = 1;
      context.moveTo(point.x, region.top);
      context.lineTo(point.x, region.bottom);
      context.stroke();
      context.beginPath();
      context.arc(point.x, point.y, 4.5, 0, Math.PI * 2);
      context.fillStyle = paint('--series-one');
      context.fill();
      context.strokeStyle = paint('--surface');
      context.lineWidth = 2;
      context.stroke();
    } else if (points.length === 1) {
      context.beginPath();
      context.arc(current[0].x, current[0].y, 4, 0, Math.PI * 2);
      context.fillStyle = paint('--series-one');
      context.fill();
    }

    context.fillStyle = paint('--muted');
    context.textAlign = 'center';
    points.forEach((point, position) => {
      if (width < 425 && points.length > 4 && position % 2 && position !== points.length - 1) return;
      context.fillText(showDate(point.key, lang), Math.min(xAt(position), width - 21), height - 10);
    });
  });

  function pick(event) {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left - region.left;
    setIndex(Math.min(points.length - 1, Math.max(0, Math.round(x * (points.length - 1) / Math.max(1, spanX)))));
    setInside(true);
  }

  return (
    <>
      <div className="trend-canvas-wrap">
        <canvas ref={chartRef} className="trend-canvas" role="img" aria-label={t('trend')}
          onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => { setIndex(null); setInside(false); }} />
        {inside && index !== null && points[index] && (
          <div className="chart-tooltip" style={{ left: Math.max(5, Math.min(xAt(index) - 68, width - 142)) }}>
            <span>{showDate(points[index].key, lang)}</span>
            <strong>{format(points[index].current)}</strong>
            {hasPrevious && <span>{t('previousPeriod')}: {format(points[index].previous)}</span>}
          </div>
        )}
      </div>
      <details className="chart-data">
        <summary>{t('trendData')}</summary>
        <table>
          <thead><tr><th>{t('day')}</th><th>{t('thisPeriod')}</th>{hasPrevious && <><th>{t('day')}</th><th>{t('previousPeriod')}</th></>}</tr></thead>
          <tbody>{points.map((point) => <tr key={point.key}>
            <td>{showDate(point.key, lang)}</td><td>{format(point.current)}</td>
            {hasPrevious && <><td>{showDate(point.priorKey, lang)}</td><td>{format(point.previous)}</td></>}
          </tr>)}</tbody>
        </table>
      </details>
    </>
  );
}

function Trend({ sales, returns, currentSales, previousSales, currentReturns, previousReturns, previousRange, range, lang }) {
  const t = (key) => shellText(lang, key);
  const [mode, setMode] = useState('revenue');
  const points = makeTrend(sales, returns, range, previousRange, mode);
  const hasCurrent = Boolean(currentSales.length || (mode === 'revenue' && currentReturns.length));
  const hasPrevious = Boolean(previousSales.length || (mode === 'revenue' && previousReturns.length));
  return (
    <section className="panel trend-panel">
      <div className="dashboard-panel-header">
        <div><h2>{t('trend')}</h2>
          <div className="chart-legend">
            <span><i />{t('thisPeriod')}</span>
            {hasPrevious && <span><i className="legend-prior" />{t('previousPeriod')}</span>}
          </div>
        </div>
        <div className="trend-switch" aria-label={t('trend')} role="group">
          <button type="button" aria-pressed={mode === 'revenue'} onClick={() => setMode('revenue')}>{t('revenue')}</button>
          <button type="button" aria-pressed={mode === 'count'} onClick={() => setMode('count')}>{t('count')}</button>
        </div>
      </div>
      {hasCurrent || hasPrevious ? (
        <TrendCanvas points={points} lang={lang} money={mode === 'revenue'} hasPrevious={hasPrevious} />
      ) : <div className="dashboard-empty"><TrendingUp size={26} />{t('recordsEmpty')}</div>}
    </section>
  );
}

function StorePerformance({ stores, sales, returns, lang }) {
  const t = (key) => shellText(lang, key);
  const rows = stores.map((store) => ({
    ...store,
    total: sum(sales.filter((item) => item.storeId === store.id), (item) => item.total)
      - sum(returns.filter((item) => item.storeId === store.id), (item) => item.total),
  })).sort((a, b) => b.total - a.total);
  const visible = rows.filter((item) => item.total !== 0);
  const total = sum(visible, (item) => item.total);
  const canShare = total > 0 && visible.every((item) => item.total > 0);
  let end = 0;
  const segments = visible.map((row, index) => {
    const start = end;
    end = start + (100 * row.total) / total;
    return `${seriesColors[index % seriesColors.length]} ${start}% ${end}%`;
  });
  return (
    <section className="panel performance-panel">
      <div className="dashboard-panel-header"><div><h2>{t('performance')}</h2><p>{t('storeShare')}</p></div><span className="metric-icon metric-blue"><Store size={18} /></span></div>
      {visible.length ? (
        <>
          {canShare && <div className="performance-chart">
            <div className="performance-ring" aria-hidden="true" style={{ background: `conic-gradient(${segments.join(',')})` }}>
              <div><strong>{showMoney(total, lang, { maximumFractionDigits: 0 })}</strong><span>{t('revenue')}</span></div>
            </div>
          </div>}
          <ul className="performance-list">
            {visible.map((row, index) => (
              <li key={row.id}><span className="store-series" style={{ backgroundColor: seriesColors[index % seriesColors.length] }} />
                <span className="store-legend-name">{row.name}</span>
                <strong>{canShare ? showNumber(row.total / total, lang, { style: 'percent', maximumFractionDigits: 1 }) : showMoney(row.total, lang)}</strong>
              </li>
            ))}
          </ul>
        </>
      ) : <div className="dashboard-empty"><Store size={26} />{t('recordsEmpty')}</div>}
    </section>
  );
}

export function Dashboard({ data, actor, lang, storeId, setStoreId, range, setRange, onNavigate }) {
  const t = (key) => shellText(lang, key);
  const financial = actor.role !== 'employee';
  const currentStore = actor.storeId ?? storeId;
  const stores = data.stores.filter((item) => !currentStore || item.id === Number(currentStore));
  const byStore = (item) => !currentStore || item.storeId === Number(currentStore);
  const sales = data.sales.filter((item) => byStore(item) && (!item.status || item.status === 'completed'));
  const expenses = data.expenses.filter(byStore);
  const returns = (data.returns ?? []).filter(byStore);
  const previousRange = { from: shiftDay(range.from, -(daysBetween(range.from, range.to) + 1)), to: shiftDay(range.from, -1) };
  const currentSales = sales.filter((item) => inPeriod(item.date, range));
  const previousSales = sales.filter((item) => inPeriod(item.date, previousRange));
  const currentExpenses = expenses.filter((item) => inPeriod(item.date, range));
  const previousExpenses = expenses.filter((item) => inPeriod(item.date, previousRange));
  const currentReturns = returns.filter((item) => inPeriod(item.date, range));
  const previousReturns = returns.filter((item) => inPeriod(item.date, previousRange));
  const current = summarize(currentSales, currentExpenses, currentReturns);
  const previous = summarize(previousSales, previousExpenses, previousReturns);
  const products = new Map(data.products.map((item) => [item.id, item]));
  const customers = new Map(data.customers.map((item) => [item.id, item]));
  const storeIndex = new Map(data.stores.map((item) => [item.id, item]));
  const stock = data.inventory.filter(byStore).filter((item) => products.get(item.productId)?.active);
  const low = stock.filter((item) => item.quantity <= products.get(item.productId)?.threshold)
    .sort((a, b) => a.quantity - b.quantity);
  const recent = [...currentSales].sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id).slice(0, 4);
  const activeProducts = data.products.filter((item) => item.active && (!currentStore || stock.some((row) => row.productId === item.id)));
  const activeCustomers = data.customers.filter((item) => item.active && (!currentStore || sales.some((row) => row.customerId === item.id)));

  const cards = [
    { key: 'revenue', Icon: CircleDollarSign, tone: 'blue' },
    financial ? { key: 'grossProfit', Icon: TrendingUp, tone: 'green' } : { key: 'average', Icon: ReceiptText, tone: 'green' },
    financial ? { key: 'expenses', Icon: ReceiptText, tone: 'orange' } : { key: 'netSales', Icon: CircleDollarSign, tone: 'blue' },
    { key: 'completed', Icon: ShoppingBag, tone: 'purple', quantity: true },
  ];
  const extras = [
    ...(financial ? [
      { key: 'netSales', value: showMoney(current.netSales, lang), Icon: CircleDollarSign },
      { key: 'netProfit', value: (currentSales.length || currentReturns.length) && currentExpenses.length ? showMoney(current.netProfit, lang) : '—', Icon: TrendingUp },
      { key: 'average', value: showMoney(current.average, lang), Icon: ReceiptText },
      { key: 'stockValue', value: showMoney(sum(stock, (item) => item.quantity * (products.get(item.productId)?.cost ?? 0)), lang), Icon: Box },
    ] : []),
    { key: 'activeCustomers', value: showNumber(activeCustomers.length, lang), Icon: UsersRound },
    { key: 'productCount', value: showNumber(activeProducts.length, lang), Icon: Box },
    { key: 'stockQuantity', value: showNumber(sum(stock, (item) => item.quantity), lang), Icon: Box },
    { key: 'lowStock', value: showNumber(new Set(low.map((item) => item.productId)).size, lang), Icon: TriangleAlert },
    { key: 'outstandingTasks', value: showNumber(data.tasks.filter((item) => byStore(item) && item.status !== 'done').length, lang), Icon: ClipboardList },
  ];

  return (
    <div className="dashboard">
      <div className="screen-heading dashboard-heading">
        <div><h1>{t('overview')}</h1><p>{t('overviewDescription')}</p></div>
        <div className="dashboard-filters">
          <label className="button dashboard-filter store-filter">
            <Store size={17} />
            <select aria-label={t('store')} value={currentStore || ''} disabled={actor.storeId != null}
              onChange={(event) => setStoreId(event.target.value ? Number(event.target.value) : '')}>
              {!actor.storeId && <option value="">{t('allStores')}</option>}
              {data.stores.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <ChevronDown size={14} />
          </label>
          <RangeControl lang={lang} range={range} onChange={setRange} />
        </div>
      </div>
      <div className="dashboard-metrics">
        {cards.map(({ key, Icon, tone, quantity }) => (
          <Metric key={key} label={t(key)} valueText={(quantity ? showNumber : showMoney)(current[key], lang)} current={current[key]}
            previous={(key === 'expenses' ? previousExpenses.length : previousSales.length || previousReturns.length) ? previous[key] : null}
            tone={tone} Icon={Icon} lang={lang} />
        ))}
      </div>
      <div className="dashboard-grid">
        <Trend sales={sales} returns={returns} currentSales={currentSales} previousSales={previousSales} currentReturns={currentReturns}
          previousReturns={previousReturns} previousRange={previousRange} range={range} lang={lang} />
        <StorePerformance stores={stores} sales={currentSales} returns={currentReturns} lang={lang} />
        <section className="panel recent-panel">
          <div className="dashboard-panel-header">
            <div><h2>{t('recentSales')}</h2></div>
            <button type="button" className="panel-action" onClick={() => onNavigate('sales')}>{t('viewSales')}<ArrowRight size={15} /></button>
          </div>
          {recent.length ? (
            <div className="recent-scroll">
              <table className="recent-table">
                <thead><tr><th>{t('saleNumber')}</th><th>{t('customer')}</th><th>{t('store')}</th><th>{t('day')}</th><th>{t('total')}</th></tr></thead>
                <tbody>{recent.map((item) => (
                  <tr key={item.id}>
                    <td><button className="recent-id" type="button" onClick={() => onNavigate('sales', { id: item.id })}>#{item.id}</button></td>
                    <td>{customers.get(item.customerId)?.name ?? t('walkIn')}</td>
                    <td>{storeIndex.get(item.storeId)?.name ?? '—'}</td>
                    <td>{showDate(item.date, lang)}</td><td className="recent-total">{showMoney(item.total, lang)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <div className="dashboard-empty"><ShoppingBag size={24} />{t('recordsEmpty')}</div>}
        </section>
        <section className="panel low-stock-panel">
          <div className="dashboard-panel-header">
            <div><h2>{t('lowStock')}</h2></div><span className="metric-icon metric-orange"><TriangleAlert size={18} /></span>
          </div>
          {low.length ? (
            <ul className="low-stock-list">
              {low.slice(0, 3).map((item) => (
                <li key={`${item.storeId}:${item.productId}`}>
                  <span className="low-stock-icon"><Box size={16} /></span>
                  <div><strong>{products.get(item.productId)?.name}</strong><span>{storeIndex.get(item.storeId)?.name}</span></div>
                  <span className="low-stock-count" aria-label={`${showNumber(item.quantity, lang)} ${t('ofStock')}`}>{showNumber(item.quantity, lang)}</span>
                </li>
              ))}
            </ul>
          ) : <div className="dashboard-empty"><Box size={24} />{t('allHealthy')}</div>}
          <button type="button" className="panel-action stock-action" onClick={() => onNavigate('inventory')}>{t('viewInventory')}<ArrowRight size={15} /></button>
        </section>
      </div>
      <section className="panel dashboard-extras">
        <div className="dashboard-panel-header"><h2>{t('otherMetrics')}</h2></div>
        <dl>{extras.map(({ key, value, Icon }) => (
          <div key={key}><dt><Icon size={17} />{t(key)}</dt><dd>{value}</dd></div>
        ))}</dl>
      </section>
    </div>
  );
}
