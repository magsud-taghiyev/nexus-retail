import React, {useState} from 'react';
import {Download, FileSpreadsheet} from 'lucide-react';
import {Choice, PageHeading, Table} from './operation-components.jsx';
import {businessDay, formatDate, formatMoney} from './operations-i18n.js';
import {downloadReport} from './export.js';

export function dateFilter(value,range) {
  const day = businessDay(value);
  return (!range?.from || day>=range.from) && (!range?.to || day<=range.to);
}
const sum = (records,key) => records.reduce((total,row)=>total+(row[key] ?? 0),0);
const byId = (list,id) => list.find(row=>row.id===id);
const fromMap = groups => [...groups.values()];
const addGroup = (map,key,name,units,amount) => {
  const row = map.get(key) ?? {id:key,name,units:0,amount:0};
  row.units+=units;
  row.amount+=amount;
  map.set(key,row);
};

export function reportData(data,key,storeId,range,t,lang) {
  const inStore = row=>!storeId || row.storeId===Number(storeId);
  const inRange = row=>inStore(row)&&dateFilter(row.date,range);
  const sales = data.sales.filter(inRange);
  const returns = (data.returns || []).filter(inRange);
  const saleIds = new Set(sales.map(row=>row.id));
  const returnIds = new Set(returns.map(row=>row.id));
  const storeName = id=>byId(data.stores,id)?.name ?? '—';
  const customerName = id=>byId(data.customers,id)?.name ?? t('guest');
  const lines = data.saleItems.filter(row=>saleIds.has(row.saleId));
  const returnLines = (data.returnItems || []).filter(row=>returnIds.has(row.returnId));
  const stock = data.inventory.filter(inStore);
  const tasks = data.tasks.filter(inStore).filter(row=>dateFilter(row.date,range));
  const moneyColumn = (key,labelKey) => ({key,label:t(labelKey)+' · AZN',money:true});
  const column = key=>({key,label:t(key)});
  const result = (columns,rows)=>({columns,rows});
  const group = new Map();
  if (key==='salesDetail') return result([
    {key:'id',label:t('receipt')},column('date'),column('store'),column('customer'),column('payment'),moneyColumn('total','total')
  ],sales.map(sale=>({...sale,date:formatDate(lang,sale.date),store:storeName(sale.storeId),customer:customerName(sale.customerId),payment:t(sale.payment)})));
  if (['daily','monthly','byStore','customerActivity'].includes(key)) {
    const label = row=>key==='byStore'?storeName(row.storeId):key==='customerActivity'?customerName(row.customerId):businessDay(row.date).slice(0,key==='monthly'?7:10);
    const saleRef = row=>key==='customerActivity'?(data.sales.find(sale=>sale.id===row.saleId)?.customerId ?? null):null;
    const groupKey = row=>key==='byStore'?row.storeId:key==='customerActivity'?(row.customerId ?? 'guest'):label(row);
    for (const row of sales) addGroup(group,groupKey(row),label(row),1,row.total);
    for (const row of returns) {
      const ref = {...row,customerId:saleRef(row)};
      addGroup(group,groupKey(ref),label(ref),0,-row.total);
    }
    const rows = fromMap(group).sort((left,right)=>['daily','monthly'].includes(key)?String(right.id).localeCompare(String(left.id)):right.amount-left.amount);
    return result([{key:'name',label:t(key==='byStore'?'store':key==='customerActivity'?'customer':'date')},{key:'units',label:t('salesCount')},moneyColumn('amount','revenue')],rows);
  }
  if (key==='byCategory' || key==='topProducts') {
    for (const [records,sign] of [[lines,1],[returnLines,-1]]) for (const row of records) {
      const product = byId(data.products,row.productId);
      const id = key==='byCategory'?product?.categoryId:row.productId;
      const name = key==='byCategory'?byId(data.categories,id)?.name:product?.name;
      addGroup(group,id ?? 'unknown',name ?? '—',sign*row.quantity,0);
    }
    return result([{key:'name',label:t(key==='byCategory'?'category':'product')},{key:'units',label:t('quantity')}],fromMap(group).sort((a,b)=>b.units-a.units));
  }
  if (key==='inventory' || key==='lowStock') {
    const rows = stock.map(row=>{
      const product = byId(data.products,row.productId);
      return {id:row.storeId+'-'+row.productId,product:product?.name,store:storeName(row.storeId),sku:product?.sku,quantity:row.quantity,threshold:product?.threshold ?? 0,amount:row.quantity*(product?.cost ?? 0)};
    }).filter(row=>key==='inventory'||row.quantity<=row.threshold);
    return result([column('sku'),column('product'),column('store'),column('quantity'),column('threshold'),moneyColumn('amount','stockValue')],rows);
  }
  if (key==='employeeTasks') {
    for (const row of tasks) {
      const id = row.employeeId ?? 'unassigned';
      addGroup(group,id,byId(data.employees,row.employeeId)?.name || t('none'),1,row.status==='done'?1:0);
    }
    return result([{key:'name',label:t('employee')},{key:'units',label:t('tasks')},{key:'amount',label:t('done')}],fromMap(group).sort((a,b)=>b.units-a.units));
  }
  const expenses = sum(data.expenses.filter(inRange),'amount');
  const revenue = sum(sales,'subtotal')-sum(sales,'discount')-sum(returns,'refundNet');
  const cogs = sum(sales,'cost')-sum(returns,'cost');
  const values = {revenue,cogs,grossProfit:revenue-cogs,expenses,netProfit:revenue-cogs-expenses};
  return result([{key:'name',label:t('report')},moneyColumn('amount','amount')],Object.entries(values).map(([id,amount])=>({id,name:t(id),amount})));
}

export function Reports({data,lang,t,storeId,range,FieldFilters,...props}) {
  const [key,setKey] = useState('salesDetail');
  const options = ['salesDetail','daily','monthly','byStore','byCategory','topProducts','inventory','lowStock','finance','customerActivity','employeeTasks'];
  const {columns,rows} = reportData(data,key,storeId,range,t,lang);
  const exportRows = [columns.map(column=>column.label), ...rows.map(row=>columns.map(column=>column.money?(row[column.key] ?? 0)/100:row[column.key] ?? ''))];
  const displayColumns = columns.map(column=>column.money?{...column,render:row=>formatMoney(lang,row[column.key])}:column);
  return <>
    <PageHeading title={t('reports')} description={t('reportsHelp')}>
      <button type="button" className="ops-button" onClick={()=>downloadReport(exportRows,key,t(key),'csv')}><Download size={16}/>{t('exportCsv')}</button>
      <button type="button" className="ops-button ops-primary" onClick={()=>downloadReport(exportRows,key,t(key),'xlsx')}><FileSpreadsheet size={17}/>{t('exportXlsx')}</button>
    </PageHeading>
    <div className="ops-report-filter">
      <Choice label={t('report')} value={key} onChange={setKey} options={options.map(value=>({value,label:t(value)}))}/>
      <FieldFilters {...props} data={data} storeId={storeId} range={range} t={t} dates={!['inventory','lowStock'].includes(key)}/>
    </div>
    <Table key={key} columns={displayColumns} rows={rows} t={t}/>
  </>;
}
