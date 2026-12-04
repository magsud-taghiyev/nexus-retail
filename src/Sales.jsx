import React, {useState} from 'react';
import {Minus, Plus, Printer, Receipt, ShoppingCart, Trash2} from 'lucide-react';
import {Choice, choices, Modal, PageHeading, SearchBox, Table, Tag} from './operation-components.jsx';
import {formatDate, formatMoney, minorUnits, operationError} from './operations-i18n.js';
import {dateFilter} from './Reports.jsx';

const find = (rows,id) => rows.find(row=>row.id===Number(id));
const active = row => row.active !== false && row.active !== 0;
const textMatch = (values,query) => values.some(value=>String(value ?? '').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));

function Checkout({t,lang,data,initialStore,close,onAction,onComplete}) {
  const stores = data.stores.filter(active);
  const [storeId,setStoreId] = useState(initialStore || stores[0]?.id || '');
  const [customerId,setCustomerId] = useState('');
  const [query,setQuery] = useState('');
  const [productId,setProductId] = useState('');
  const [cart,setCart] = useState([]);
  const [discount,setDiscount] = useState('0');
  const [taxRate,setTaxRate] = useState('0');
  const [payment,setPayment] = useState('cash');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [requestId,setRequestId] = useState(()=>crypto.randomUUID());
  const money = minor=>formatMoney(lang,minor);
  const quantity = id=>data.inventory.find(row=>row.storeId===Number(storeId)&&row.productId===id)?.quantity ?? 0;
  const available = data.products.filter(row=>active(row) && quantity(row.id)>0 && textMatch([row.name,row.sku,row.brand],query));
  const customers = data.customers.filter(row=>active(row) && (row.storeId==null || row.storeId===Number(storeId)));
  const subtotal = cart.reduce((sum,line)=>sum+line.quantity*find(data.products,line.productId).price,0);
  const discountMinor = minorUnits(discount);
  const taxable = Math.max(0,subtotal-discountMinor);
  const tax = Math.round(taxable*minorUnits(taxRate)/10000);
  function addProduct(id) {
    if (!id) return;
    const line = cart.find(item=>item.productId===id);
    if ((line?.quantity || 0) >= quantity(id)) return setError(t('insufficient'));
    setError('');
    setCart(line?cart.map(item=>item.productId===id?{...item,quantity:item.quantity+1}:item):[...cart,{productId:id,quantity:1}]);
  }
  function changeQuantity(id,value) {
    if (!Number.isInteger(value) || value<1 || value>quantity(id)) return;
    setCart(cart.map(item=>item.productId===id?{...item,quantity:value}:item));
  }
  async function submit(event) {
    event.preventDefault();
    setError('');
    if (discountMinor>subtotal) return setError(t('invalidDiscount'));
    if (!cart.length) return;
    setBusy(true);
    try {
      const sale = await onAction('sale.create',{
        storeId:Number(storeId),customerId:customerId?Number(customerId):null,items:cart,
        discount:discountMinor,taxRate:minorUnits(taxRate),payment,requestId
      });
      onComplete(sale);
    } catch (cause) {
      if (cause?.code) setRequestId(crypto.randomUUID());
      setError(operationError(t,cause));
    } finally {setBusy(false);}
  }
  return <Modal title={t('newSale')} close={close} t={t} wide>
    <form className="ops-form" onSubmit={submit}>
      <div className="ops-form-grid">
        <Choice label={t('store')} value={storeId} options={choices(stores)} onChange={value=>{setStoreId(value);setCart([]);setProductId('');setCustomerId('');}} required/>
        <Choice label={t('customer')} blank={t('guest')} value={customerId} options={choices(customers)} onChange={setCustomerId}/>
      </div>
      <div className="ops-pick-line"><SearchBox t={t} value={query} onChange={value=>{setQuery(value);setProductId('');}}/>
        <Choice label={t('product')} blank={t('none')} value={productId} options={available.map(row=>({value:row.id,label:row.name+' · '+money(row.price)}))} onChange={setProductId}/>
        <button type="button" className="ops-button" onClick={()=>addProduct(Number(productId))} disabled={!productId}><Plus size={16}/>{t('add')}</button>
      </div>
      <h3><ShoppingCart size={17} aria-hidden="true"/> {t('basket')}</h3>
      {cart.length===0 ? <p className="ops-muted">{t('emptyBasket')}</p> : <div className="ops-basket">
        {cart.map(({productId:id,quantity:count})=><div className="ops-basket-line" key={id}>
          <div><strong>{find(data.products,id).name}</strong><small className="ops-muted ops-block">{money(find(data.products,id).price)}</small></div>
          <div className="ops-quantity">
            <button type="button" className="ops-icon" aria-label={t('decrease')} disabled={count<=1} onClick={()=>changeQuantity(id,count-1)}><Minus size={14}/></button>
            <output aria-label={t('quantity')}>{count}</output>
            <button type="button" className="ops-icon" aria-label={t('increase')} disabled={count>=quantity(id)} onClick={()=>changeQuantity(id,count+1)}><Plus size={14}/></button>
          </div>
          <strong>{money(find(data.products,id).price*count)}</strong>
          <button type="button" className="ops-icon" aria-label={t('remove')} onClick={()=>setCart(cart.filter(item=>item.productId!==id))}><Trash2 size={15}/></button>
        </div>)}
      </div>}
      <div className="ops-form-grid">
        <label className="ops-field"><span>{t('discount')}</span><input type="number" min="0" max={subtotal/100} step="0.01" value={discount} onChange={event=>setDiscount(event.target.value)}/></label>
        <label className="ops-field"><span>{t('taxRate')}</span><input type="number" min="0" max="100" step="0.01" value={taxRate} onChange={event=>setTaxRate(event.target.value)}/></label>
        <Choice label={t('payment')} value={payment} options={['cash','card','transfer'].map(value=>({value,label:t(value)}))} onChange={setPayment}/>
      </div>
      <div className="ops-sale-summary"><span>{t('demoPayment')}</span><dl className="ops-detail"><dt>{t('subtotal')}</dt><dd>{money(subtotal)}</dd><dt>{t('tax')}</dt><dd>{money(tax)}</dd><dt>{t('total')}</dt><dd><strong>{money(taxable+tax)}</strong></dd></dl></div>
      {error && <p className="ops-error" role="alert">{error}</p>}
      <div className="ops-form-footer"><button type="button" className="ops-button" onClick={close}>{t('cancel')}</button><button type="submit" className="ops-button ops-primary" disabled={busy||!cart.length}>{t(busy?'saving':'completeSale')}</button></div>
    </form>
  </Modal>;
}

function ReceiptDialog({sale,data,t,lang,actor,close,onAction}) {
  const [returning,setReturning] = useState(false);
  const [counts,setCounts] = useState({});
  const [reason,setReason] = useState('');
  const [requestId,setRequestId] = useState(()=>crypto.randomUUID());
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const money = value=>formatMoney(lang,value);
  const lines = data.saleItems.filter(item=>item.saleId===sale.id);
  const returns = (data.returns || []).filter(entry=>entry.saleId===sale.id);
  const returned = line=>(data.returnItems || []).filter(item=>item.saleItemId===line.id).reduce((sum,item)=>sum+item.quantity,0);
  const store = find(data.stores,sale.storeId)?.name;
  const customer = find(data.customers,sale.customerId)?.name || t('guest');
  async function submitReturn(event) {
    event.preventDefault();
    const items = Object.entries(counts).filter(([,quantity])=>quantity>0).map(([productId,quantity])=>({productId:Number(productId),quantity}));
    if (!items.length) return setError(t('emptyBasket'));
    setBusy(true);
    try {
      await onAction('return.create',{saleId:sale.id,items,reason,requestId,restoreStock:true});
      setReturning(false);
      setCounts({});
      setReason('');
      setRequestId(crypto.randomUUID());
    } catch (cause) {setError(operationError(t,cause));}
    finally {setBusy(false);}
  }
  return <Modal title={t('receipt')+' #'+sale.id} close={close} t={t} print>
    <div className="ops-receipt">
      <div className="ops-receipt-brand"><Receipt size={20}/><strong>Nexus Retail</strong><small>{t('operationalNote')}</small></div>
      <dl className="ops-detail"><dt>{t('store')}</dt><dd>{store}</dd><dt>{t('customer')}</dt><dd>{customer}</dd><dt>{t('date')}</dt><dd>{formatDate(lang,sale.date)}</dd><dt>{t('payment')}</dt><dd>{t(sale.payment)}</dd></dl>
      <div className="ops-basket">{lines.map(line=><div key={line.id ?? line.productId} className="ops-receipt-line">
        <span>{find(data.products,line.productId)?.name || '—'} × {line.quantity}</span><strong>{money(line.price*line.quantity)}</strong>
      </div>)}</div>
      <dl className="ops-detail"><dt>{t('subtotal')}</dt><dd>{money(sale.subtotal)}</dd><dt>{t('discount')}</dt><dd>{money(sale.discount)}</dd><dt>{t('tax')}</dt><dd>{money(sale.tax)}</dd><dt>{t('total')}</dt><dd><strong>{money(sale.total)}</strong></dd>
        {returns.length>0 && <><dt>{t('returned')}</dt><dd>{money(returns.reduce((sum,row)=>sum+row.total,0))}</dd></>}
      </dl>
    </div>
    {returning && <form className="ops-form ops-no-print" onSubmit={submitReturn}>
      <h3>{t('return')}</h3>
      <div className="ops-form-grid">{lines.filter(line=>line.quantity>returned(line)).map(line=><label className="ops-field" key={line.id}><span>{find(data.products,line.productId)?.name}</span>
        <input type="number" min="0" max={line.quantity-returned(line)} value={counts[line.productId] ?? 0} onChange={event=>setCounts({...counts,[line.productId]:Number(event.target.value)})}/>
      </label>)}</div>
      <label className="ops-field"><span>{t('reason')}</span><input required value={reason} onChange={event=>setReason(event.target.value)}/></label>
      {error && <p className="ops-error" role="alert">{error}</p>}
      <div className="ops-form-footer"><button className="ops-button" type="button" onClick={()=>setReturning(false)}>{t('cancel')}</button><button type="submit" className="ops-button ops-primary" disabled={busy}>{t('save')}</button></div>
    </form>}
    {!returning && <div className="ops-form-footer ops-no-print">
      {actor.role!=='employee' && lines.some(line=>line.quantity>returned(line)) && <button type="button" className="ops-button" onClick={()=>{setReturning(true);setError('');}}>{t('return')}</button>}
      <button type="button" className="ops-button ops-primary" onClick={()=>window.print()}><Printer size={16}/>{t('print')}</button>
    </div>}
  </Modal>;
}

export function Sales({data,actor,t,lang,storeId,range,onAction,searchQuery='',recordId,FieldFilters,Stats,RecordButton,...props}) {
  const [query,setQuery] = useState(searchQuery);
  const [checkout,setCheckout] = useState(false);
  const [receiptId,setReceiptId] = useState(recordId || null);
  const [lastSale,setLastSale] = useState(null);
  const money = value=>formatMoney(lang,value);
  const showReceipt = find(data.sales,receiptId) || (lastSale?.id===receiptId?lastSale:null);
  const rows = data.sales.filter(row=>(!storeId||row.storeId===Number(storeId)) && dateFilter(row.date,range) &&
    textMatch(['#'+row.id,find(data.customers,row.customerId)?.name,find(data.stores,row.storeId)?.name],query));
  const total = rows.reduce((sum,row)=>sum+row.total,0);
  const columns = [
    {key:'id',label:t('receipt'),render:row=><button type="button" className="ops-record-link" onClick={()=>setReceiptId(row.id)}>#{row.id}</button>},
    {key:'date',label:t('date'),render:row=>formatDate(lang,row.date)},
    {key:'store',label:t('store'),render:row=>find(data.stores,row.storeId)?.name},
    {key:'customer',label:t('customer'),render:row=>find(data.customers,row.customerId)?.name || t('guest')},
    {key:'payment',label:t('payment'),render:row=><Tag tone="blue">{t(row.payment)}</Tag>},
    {key:'total',label:t('total'),render:row=><strong>{money(row.total)}</strong>},
    {key:'action',label:t('action'),render:row=><button type="button" className="ops-button ops-small" onClick={()=>setReceiptId(row.id)}>{t('receipt')}</button>}
  ];
  return <>
    <PageHeading title={t('sales')} description={t('salesHelp')}><RecordButton label={t('newSale')} onClick={()=>setCheckout(true)}/></PageHeading>
    <FieldFilters {...props} data={data} t={t} storeId={storeId} range={range}/>
    <Stats items={[{title:t('salesCount'),value:rows.length},{title:t('total'),value:money(total)},{title:t('transactionAverage'),value:rows.length?money(Math.round(total/rows.length)):'—'}]}/>
    <div className="ops-filters"><SearchBox t={t} value={query} onChange={setQuery}/></div>
    <Table rows={rows} columns={columns} t={t}/>
    {checkout && <Checkout t={t} lang={lang} data={data} initialStore={storeId || actor.storeId} close={()=>setCheckout(false)} onAction={onAction} onComplete={sale=>{setLastSale(sale);setReceiptId(sale.id);setCheckout(false);}}/>}
    {showReceipt && !checkout && <ReceiptDialog key={showReceipt.id} sale={showReceipt} data={data} t={t} lang={lang} actor={actor} close={()=>setReceiptId(null)} onAction={onAction}/>}
  </>;
}
