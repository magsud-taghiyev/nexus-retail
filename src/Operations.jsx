import React, {useState} from 'react';
import {ArrowLeftRight, Pencil, Plus} from 'lucide-react';
import {Choice, choices, Modal, PageHeading, RecordForm, SearchBox, Table, Tag} from './operation-components.jsx';
import {formatDate, formatMoney, minorUnits, operationError, todayInBaku, translate} from './operations-i18n.js';
import {Sales} from './Sales.jsx';
import {Reports, dateFilter} from './Reports.jsx';
import './operations.css';

const aliases = {categoryId:'category',storeId:'store',productId:'product',customerId:'customer',employeeId:'employee',supplierId:'supplier',destinationStoreId:'destination'};
const byId = (list,id) => list.find(row=>row.id===Number(id));
const match = (values,query) => values.some(value=>String(value ?? '').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
const activeRows = list => list.filter(record=>record.active !== false && record.active !== 0);
const labeled = (values,t) => values.map(value=>({value,label:t(value)}));
const statusTag = (t,value) => <Tag tone={['done','active','received','read'].includes(value)?'good':['overdue','lowStock','high'].includes(value)?'warn':value==='archived'?'neutral':'blue'}>{t(value)}</Tag>;

function FieldFilters({storeId,setStoreId,range,setRange,data,t,dates=true}) {
  return <div className="ops-filters">
    <Choice label={t('store')} value={storeId} onChange={value=>setStoreId(value?Number(value):'')} options={choices(data.stores)} blank={t('allStores')} />
    {dates && <><label className="ops-field"><span>{t('from')}</span><input type="date" value={range.from} max={range.to || undefined} onChange={event=>setRange({...range,from:event.target.value})}/></label>
    <label className="ops-field"><span>{t('to')}</span><input type="date" value={range.to} min={range.from || undefined} onChange={event=>setRange({...range,to:event.target.value})}/></label></>}
  </div>;
}
const stat = (title,value,tone) => ({title,value,tone});
function Stats({items}) {
  return <div className="ops-stats">{items.map(item=><div className="ops-panel ops-stat" key={item.title}><span>{item.title}</span><strong className={item.tone || ''}>{item.value}</strong></div>)}</div>;
}
function RecordButton({label,icon:Icon=Plus,onClick}) {
  return <button className="ops-button ops-primary" type="button" onClick={onClick}><Icon size={17} aria-hidden="true"/>{label}</button>;
}
function resourceConfigs(data,t,actor) {
  const options = (key) => choices(activeRows(data[key]));
  const select = (key,optionKey,required=true) => ({key,type:'select',options:options(optionKey),required,numeric:true});
  const enumField = (key,values,defaultValue) => ({key,type:'select',options:labeled(values,t),required:true,defaultValue});
  const text = (key,required=false) => ({key,required});
  const date = (key,defaultValue,required=false) => ({key,type:'date',defaultValue,required});
  const money = (key,defaultValue=0) => ({key,type:'money',required:true,defaultValue,max:10000000});
  const number = (key,defaultValue,min=0,required=true) => ({key,type:'number',defaultValue,min,max:1000000,required});
  const check = {key:'active',type:'check'};
  const note = key=>({key,type:'textarea'});
  const email = {key:'email',type:'email'};
  const store = {...select('storeId','stores'),defaultValue:actor?.storeId ?? ''};
  return {
    products:{action:'product.save',newKey:'newProduct',columns:['name','sku','categoryId','brand','price','status'],
      fields:[text('name',true),text('sku',true),select('categoryId','categories'),text('brand'),money('price'),money('cost'),number('threshold',5),text('barcode'),text('concentration'),text('volume'),text('family'),text('topNotes'),text('middleNotes'),text('baseNotes'),note('descriptionAz'),note('descriptionRu'),note('descriptionEn'),check]},
    categories:{action:'category.save',newKey:'newCategory',columns:['name','status'],fields:[text('name',true),check]},
    stores:{action:'store.save',newKey:'newStore',columns:['name','code','location','manager','openingDate','status'],fields:[text('name',true),text('code',true),text('location',true),text('manager'),date('openingDate'),note('description'),check],admin:true},
    customers:{action:'customer.save',newKey:'newCustomer',columns:['name','email','phone','spent','status'],fields:[text('name',true),email,text('phone'),...(actor.role==='admin'?[select('storeId','stores',false)]:[]),note('notes'),...(actor.role==='employee'?[]:[check])], employee:true},
    employees:{action:'employee.save',newKey:'newEmployee',columns:['name','department','position','storeId','status'],fields:[text('name',true),text('department',true),text('position',true),store,check],admin:true},
    suppliers:{action:'supplier.save',newKey:'newSupplier',columns:['name','email','phone','status'],fields:[text('name',true),email,text('phone'),note('notes'),check],admin:true},
    purchasing:{key:'purchases',action:'purchase.save',newKey:'newPurchase',columns:['supplierId','productId','storeId','quantity','cost','expectedDate','status'],fields:[select('supplierId','suppliers'),select('productId','products'),store,number('quantity',1,1),money('cost'),date('expectedDate'),enumField('status',['ordered','cancelled'],'ordered')]},
    tasks:{action:'task.save',newKey:'newTask',columns:['title','storeId','employeeId','priority','dueDate','status'],fields:[text('title',true),store,select('employeeId','employees',false),enumField('priority',['low','medium','high'],'medium'),date('dueDate'),enumField('status',['todo','in_progress','done'],'todo'),note('description')]},
    finance:{key:'expenses',action:'expense.save',newKey:'newExpense',columns:['description','category','storeId','amount','date','reference'],fields:[text('description',true),text('category',true),store,money('amount'),date('date',todayInBaku(),true),text('reference')]}
  };
}

function ResourcePage(props) {
  const {screen,data,actor,t,lang,storeId,setStoreId,range,setRange,onAction,searchQuery='',recordId} = props;
  const meta = resourceConfigs(data,t,actor)[screen];
  const [query,setQuery] = useState(searchQuery);
  const [status,setStatus] = useState('');
  const [sort,setSort] = useState('');
  const [category,setCategory] = useState('');
  const [brand,setBrand] = useState('');
  const [minPrice,setMinPrice] = useState('');
  const [maxPrice,setMaxPrice] = useState('');
  const [availability,setAvailability] = useState('');
  const [priority,setPriority] = useState('');
  const [employee,setEmployee] = useState('');
  const [detail,setDetail] = useState(recordId?byId(data[meta.key || screen],recordId):null);
  const [editor,setEditor] = useState(null);
  const [feedback,setFeedback] = useState('');
  const [failure,setFailure] = useState('');
  const [busy,setBusy] = useState(false);
  const money = value=>formatMoney(lang,value);
  const displayDate = value=>formatDate(lang,value);
  const canWrite = actor.role==='admin' || (!meta.admin && (actor.role==='manager' || meta.employee));
  const canEdit = row=>(canWrite || (screen==='tasks' && actor.role==='employee')) && !(screen==='purchasing' && row.status==='received');
  const editorFields = screen==='tasks' && actor.role==='employee' ? meta.fields.filter(field=>field.key==='status') : meta.fields;
  const storeName = id=>byId(data.stores,id)?.name;
  const productName = id=>byId(data.products,id)?.name;
  const customerSales = id=>data.sales.filter(sale=>sale.customerId===id);
  const customerSpend = id=>{
    const sales = customerSales(id);
    const refunds = (data.returns || []).filter(row=>sales.some(sale=>sale.id===row.saleId));
    return amount(sales,'total')-amount(refunds,'total');
  };
  const amount = (list,key) => list.reduce((sum,row)=>sum+(row[key] || 0),0);
  const source = data[meta.key || screen];
  const findLabel = {
    storeId:storeName, productId:productName, categoryId:id=>byId(data.categories,id)?.name,
    employeeId:id=>byId(data.employees,id)?.name, supplierId:id=>byId(data.suppliers,id)?.name
  };
  function showCell(row,key) {
    if (key in findLabel) return findLabel[key](row[key]) || '—';
    if (key==='status') {
      const label = row.status || (row.active?'active':'archived');
      const delayed = screen==='tasks' && row.dueDate && row.dueDate < todayInBaku() && label!=='done';
      return <div className="ops-cell-actions">{statusTag(t,label)}{delayed && statusTag(t,'overdue')}</div>;
    }
    if (['date','dueDate','openingDate','expectedDate'].includes(key)) return displayDate(row[key]);
    if (['cost','price','amount'].includes(key)) return money(row[key]);
    if (key==='spent') return money(customerSpend(row.id));
    if (key==='priority') return statusTag(t,row[key]);
    if (key==='name' || key==='title') return <button type="button" className="ops-record-link" onClick={()=>setDetail(row)}>{row[key]}</button>;
    return row[key] || (row[key]===0 ? 0 : '—');
  }
  function hasAvailability(row) {
    return data.inventory.some(stock=>stock.productId===row.id && (!storeId || stock.storeId===Number(storeId)) && stock.quantity>0);
  }
  const rows = source.filter(row=>{
    if (!match([...Object.values(row),...Object.keys(findLabel).map(key=>findLabel[key](row[key]))],query)) return false;
    if (storeId && (screen==='finance' || screen==='tasks' || screen==='purchasing' || screen==='employees') && row.storeId!==Number(storeId)) return false;
    if (screen==='finance' && !dateFilter(row.date,range)) return false;
    if (screen==='tasks' && ((priority && row.priority!==priority) || (employee && row.employeeId!==Number(employee)))) return false;
    if (status && (row.status || (row.active?'active':'archived'))!==status) return false;
    if (screen!=='products') return true;
    return (!category || Number(category)===row.categoryId) && (!brand || brand===row.brand) &&
      (!minPrice || row.price>=Number(minPrice)*100) && (!maxPrice || row.price<=Number(maxPrice)*100) &&
      (!availability || hasAvailability(row)===(availability==='available'));
  }).sort((left,right)=>sort==='price'?left.price-right.price:sort==='name'?(left.name || left.title || '').localeCompare(right.name || right.title || '',lang):0);
  const columns = meta.columns.map(key=>({key,label:t(aliases[key] || key),render:row=>showCell(row,key)}));
  columns.push({key:'actions',label:t('action'),render:row=><div className="ops-cell-actions">
    <button type="button" className="ops-button ops-small" onClick={()=>setDetail(row)}>{t('details')}</button>
    {canEdit(row) && <button type="button" className="ops-icon" aria-label={t('edit') + ' ' + (row.name || row.title || row.id)} title={t('edit')} onClick={()=>setEditor(row)}><Pencil size={15}/></button>}
  </div>});
  const detailRow = detail && (byId(source,detail.id) || detail);
  const purchaseId = detailRow?.id;
  const detailActions = screen==='purchasing' && canWrite && detailRow?.status==='ordered';
  async function run(action,payload) {
    setFailure('');
    setBusy(true);
    try {await onAction(action,payload); setFeedback(t('saved')); setDetail(null);}
    catch (error) {setFailure(operationError(t,error));}
    finally {setBusy(false);}
  }
  const selectedSales = screen==='finance' ? data.sales.filter(row=>(!storeId||row.storeId===Number(storeId))&&dateFilter(row.date,range)) : [];
  const refunded = screen==='finance' ? (data.returns || []).filter(row=>(!storeId||row.storeId===Number(storeId))&&dateFilter(row.date,range)) : [];
  const revenue = selectedSales.reduce((sum,row)=>sum+row.subtotal-row.discount,0) - amount(refunded,'refundNet');
  const cogs = amount(selectedSales,'cost') - amount(refunded,'cost');
  return <>
    <PageHeading title={t(screen)} description={['products','customers'].includes(screen)?t(screen+'Help'):undefined}>
      {canWrite && <RecordButton label={t(meta.newKey)} onClick={()=>{setFeedback('');setEditor({});}}/>}
    </PageHeading>
    {feedback && <p className="ops-feedback" role="status">{feedback}</p>}
    {screen==='finance' && <>
      <FieldFilters {...props}/>
      <Stats items={[stat(t('revenue'),money(revenue)),stat(t('cogs'),money(cogs)),stat(t('grossProfit'),money(revenue-cogs)),stat(t('expenses'),money(amount(rows,'amount'))),stat(t('netProfit'),selectedSales.length||rows.length?money(revenue-cogs-amount(rows,'amount')):'—')]} />
    </>}
    <div className="ops-filters">
      <SearchBox value={query} onChange={setQuery} t={t}/>
      {screen==='products' && <>
        <Choice label={t('category')} value={category} onChange={setCategory} options={choices(data.categories)} blank={t('all')}/>
        <Choice label={t('brand')} value={brand} onChange={setBrand} options={[...new Set(source.map(row=>row.brand).filter(Boolean))].sort().map(value=>({value,label:value}))} blank={t('all')}/>
        <Choice label={t('availability')} value={availability} onChange={setAvailability} options={labeled(['available','unavailable'],t)} blank={t('all')}/>
      </>}
      {meta.columns.includes('status') && <Choice label={t('status')} value={status} onChange={setStatus} options={labeled([...new Set(source.map(row=>row.status || (row.active?'active':'archived')))],t)} blank={t('all')}/>}
      {['tasks','purchasing','employees'].includes(screen) && <Choice label={t('store')} value={storeId} onChange={value=>setStoreId(value?Number(value):'')} options={choices(data.stores)} blank={t('allStores')}/>}
      {screen==='tasks' && <><Choice label={t('priority')} value={priority} onChange={setPriority} options={labeled(['low','medium','high'],t)} blank={t('all')}/>
        <Choice label={t('employee')} value={employee} onChange={setEmployee} options={choices(data.employees)} blank={t('all')}/></>}
      {screen==='products' && <>
        <label className="ops-field ops-narrow"><span>{t('minPrice')}</span><input type="number" min="0" value={minPrice} onChange={event=>setMinPrice(event.target.value)}/></label>
        <label className="ops-field ops-narrow"><span>{t('maxPrice')}</span><input type="number" min="0" value={maxPrice} onChange={event=>setMaxPrice(event.target.value)}/></label>
        <Choice label={t('sort')} value={sort} onChange={setSort} options={labeled(['name','price'],t)} blank={t('all')}/>
      </>}
    </div>
    <Table rows={rows} columns={columns} t={t}/>
    {editor && <Modal title={editor.id?t('edit'):t(meta.newKey)} close={()=>setEditor(null)} t={t} wide={screen==='products'}>
      <RecordForm fields={editorFields} initial={editor} t={key=>t(aliases[key] || key)} close={()=>setEditor(null)} onSave={async payload=>{await onAction(meta.action,payload);setEditor(null);setDetail(null);setFeedback(t('saved'));}}/>
    </Modal>}
    {detailRow && !editor && <Modal title={detailRow.name || detailRow.title || (t(screen) + ' #' + detailRow.id)} close={()=>{setDetail(null);setFailure('');}} t={t} wide={screen==='customers'}>
      <dl className="ops-detail">{meta.fields.filter(field=>!['name','title','active'].includes(field.key)).map(field=><React.Fragment key={field.key}><dt>{t(aliases[field.key] || field.key)}</dt><dd>{showCell(detailRow,field.key)}</dd></React.Fragment>)}</dl>
      {screen==='customers' && <><h3>{t('purchaseHistory')}</h3><p>{t('spent')} · <strong>{money(customerSpend(detailRow.id))}</strong></p><Table t={t} rows={customerSales(detailRow.id)} columns={[
        {key:'id',label:t('receipt'),render:row=>'#'+row.id},{key:'store',label:t('store'),render:row=>storeName(row.storeId)},{key:'date',label:t('date'),render:row=>displayDate(row.date)},{key:'total',label:t('total'),render:row=>money(row.total)}
      ]}/></>}
      {screen==='stores' && <Stats items={[stat(t('salesCount'),data.sales.filter(sale=>sale.storeId===detailRow.id).length),stat(t('onHand'),amount(data.inventory.filter(row=>row.storeId===detailRow.id),'quantity')),stat(t('expenses'),money(amount(data.expenses.filter(row=>row.storeId===detailRow.id),'amount')))]}/>}
      {failure && <p className="ops-error" role="alert">{failure}</p>}
      <div className="ops-form-footer">
        {detailActions && <button type="button" className="ops-button ops-primary" disabled={busy} onClick={()=>run('purchase.receive',{id:purchaseId,requestId:crypto.randomUUID()})}>{t('receive')}</button>}
        {canEdit(detailRow) && <button type="button" className="ops-button" onClick={()=>setEditor(detailRow)}>{t('edit')}</button>}
        {canEdit(detailRow) && actor.role!=='employee' && 'active' in detailRow && <button type="button" disabled={busy} className="ops-button" onClick={()=>{
          if (detailRow.active && !window.confirm(t('confirmArchive'))) return;
          const payload = Object.fromEntries(meta.fields.map(field=>[field.key,detailRow[field.key]]));
          run(meta.action,{...payload,id:detailRow.id,active:!detailRow.active});
        }}>{t(detailRow.active?'archive':'restore')}</button>}
      </div>
    </Modal>}
  </>;
}

function Inventory(props) {
  const {data,t,actor,lang,storeId,setStoreId,range,onAction} = props;
  const [query,setQuery] = useState(props.searchQuery || '');
  const [kind,setKind] = useState('');
  const [mode,setMode] = useState('stock');
  const [editor,setEditor] = useState('');
  const [feedback,setFeedback] = useState('');
  const [failure,setFailure] = useState('');
  const [requestId,setRequestId] = useState('');
  const product = id=>byId(data.products,id);
  const store = id=>byId(data.stores,id)?.name;
  const rows = data.inventory.filter(row=>(!storeId||row.storeId===Number(storeId)) && match([product(row.productId)?.name,product(row.productId)?.sku,store(row.storeId)],query));
  const movements = data.movements.filter(row=>(!storeId||row.storeId===Number(storeId)) && (!kind||row.type===kind) && dateFilter(row.date,range) && match([product(row.productId)?.name,product(row.productId)?.sku,store(row.storeId),row.reason],query));
  const low = row => row.quantity <= (product(row.productId)?.threshold ?? -1);
  const open = type=>{setEditor(type);setRequestId(crypto.randomUUID());setFeedback('');};
  const canWrite = actor.role!=='employee';
  const canTransfer = actor.role==='admin' && data.stores.filter(row=>row.active).length>1;
  const baseFields = [
    {key:'storeId',type:'select',options:choices(activeRows(data.stores)),required:true,numeric:true,defaultValue:storeId || actor.storeId || data.stores[0]?.id},
    {key:'productId',type:'select',options:choices(activeRows(data.products)),required:true,numeric:true},
    {key:'quantity',type:'number',required:true,min:editor==='transfer'?1:-1000000,max:1000000},
    {key:'reason',required:true},
    {key:'reference'}
  ];
  const movementTypes = ['opening','incoming','outgoing','adjustment'];
  const fields = editor==='transfer'?[...baseFields,{...baseFields[0],key:'destinationStoreId',defaultValue:''}]:[
    ...baseFields,{key:'type',type:'select',options:labeled(movementTypes,t),required:true,defaultValue:'incoming'}
  ];
  const commonCols = [
    {key:'product',label:t('product'),render:row=><div><strong>{product(row.productId)?.name}</strong><small className="ops-muted ops-block">{product(row.productId)?.sku}</small></div>},
    {key:'store',label:t('store'),render:row=>store(row.storeId)},
    {key:'quantity',label:t(mode==='stock'?'onHand':'quantity')}
  ];
  const columns = mode==='stock' ? [...commonCols,
    ...(canWrite?[{key:'value',label:t('stockValue'),render:row=>formatMoney(lang,row.quantity*(product(row.productId)?.cost || 0))}]:[]),
    {key:'status',label:t('status'),render:row=>statusTag(t,low(row)?'lowStock':'available')}
  ] : [...commonCols,
    {key:'type',label:t('type'),render:row=>statusTag(t,row.type)},
    {key:'reason',label:t('reason')},{key:'reference',label:t('reference')},{key:'date',label:t('date'),render:row=>formatDate(lang,row.date)}
  ];
  const transferColumns = [
    {key:'product',label:t('product'),render:row=>product(row.productId)?.name},
    {key:'fromStoreId',label:t('store'),render:row=>store(row.fromStoreId)},
    {key:'toStoreId',label:t('destination'),render:row=>store(row.toStoreId)},
    {key:'quantity',label:t('quantity')},
    {key:'status',label:t('status'),render:row=>statusTag(t,row.status)},
    {key:'date',label:t('date'),render:row=>formatDate(lang,row.date)},
    {key:'action',label:t('action'),render:row=>canTransfer && row.status==='requested'?<button type="button" className="ops-button ops-small" onClick={async()=>{
      try {await onAction('transfer.complete',{id:row.id});setFeedback(t('saved'));setFailure('');}
      catch (error) {setFailure(operationError(t,error));}
    }}>{t('completeTransfer')}</button>:'—'}
  ];
  return <>
    <PageHeading title={t('inventory')} description={t('inventoryHelp')}>
      {canTransfer && <button type="button" className="ops-button" onClick={()=>open('transfer')}><ArrowLeftRight size={17}/>{t('transferStock')}</button>}
      {canWrite && <RecordButton label={t('newMovement')} onClick={()=>open('move')}/>}
    </PageHeading>
    {feedback && <p role="status" className="ops-feedback">{feedback}</p>}
    {failure && <p role="alert" className="ops-error">{failure}</p>}
    <Stats items={[stat(t('onHand'),rows.reduce((sum,row)=>sum+row.quantity,0).toLocaleString(lang)),...(canWrite?[stat(t('stockValue'),formatMoney(lang,rows.reduce((sum,row)=>sum+row.quantity*(product(row.productId)?.cost || 0),0)))]:[]),stat(t('lowStock'),rows.filter(low).length,'ops-negative')]}/>
    <div className="ops-tabs">{['stock','movements',...(canWrite?['transfers']:[])].map(value=><button className="ops-button" type="button" key={value} aria-pressed={mode===value} onClick={()=>setMode(value)}>{t(value)}</button>)}</div>
    <div className="ops-filters"><SearchBox value={query} onChange={setQuery} t={t}/>
      <Choice label={t('store')} value={storeId} onChange={value=>setStoreId(value?Number(value):'')} options={choices(data.stores)} blank={t('allStores')}/>
      {mode==='movements' && <><Choice label={t('type')} value={kind} onChange={setKind} options={labeled([...new Set(data.movements.map(row=>row.type))],t)} blank={t('all')}/>
      <label className="ops-field"><span>{t('from')}</span><input type="date" value={range.from} onChange={event=>props.setRange({...range,from:event.target.value})}/></label><label className="ops-field"><span>{t('to')}</span><input type="date" value={range.to} onChange={event=>props.setRange({...range,to:event.target.value})}/></label></>}
    </div>
    <Table key={mode} t={t} columns={mode==='transfers'?transferColumns:columns} rows={mode==='stock'?rows:mode==='movements'?movements:(data.transfers || []).filter(row=>(!storeId||[row.fromStoreId,row.toStoreId].includes(Number(storeId))) && match([product(row.productId)?.name,store(row.fromStoreId),store(row.toStoreId),row.reason],query))}/>
    {editor && <Modal title={t(editor==='transfer'?'transferStock':'newMovement')} t={t} close={()=>setEditor('')}>
      <RecordForm fields={fields} t={key=>t(aliases[key] || key)} close={()=>setEditor('')} onSave={async payload=>{
        if (payload.type==='outgoing') payload.quantity=-Math.abs(payload.quantity);
        if (editor==='transfer') {
          const {storeId:fromStoreId,destinationStoreId:toStoreId,productId,quantity,reason} = payload;
          await onAction('transfer.request',{fromStoreId,toStoreId,productId,quantity,reason,requestId});
          setMode('transfers');
        } else await onAction('inventory.move',{...payload,requestId});
        setFeedback(t('saved'));setEditor('');
      }}/>
    </Modal>}
  </>;
}

function WorkspacePage({screen,actor,data,lang,setLang,theme,setTheme,onSignOut,onAction,t}) {
  const [feedback,setFeedback] = useState('');
  const date = row=>formatDate(lang,row.date);
  if (screen==='activity') return <><PageHeading title={t('activity')}/><Table t={t} rows={data.activity} columns={[
    {key:'date',label:t('date'),render:date},{key:'action',label:t('action'),render:row=>t(row.action)},{key:'entity',label:t('entity'),render:row=>t(row.entity)+' #'+row.entityId},{key:'actorId',label:t('actor')}
  ]}/></>;
  if (screen==='notifications') return <><PageHeading title={t('notifications')}/>{feedback && <p className="ops-error" role="alert">{feedback}</p>}<Table t={t} rows={data.notifications} columns={[
    {key:'type',label:t('type'),render:row=>t(row.type)},{key:'product',label:t('details'),render:row=>byId(data.products,row.productId)?.name ?? byId(data.tasks,row.taskId)?.title ?? (row.purchaseId?'#'+row.purchaseId:'—')},
    {key:'store',label:t('store'),render:row=>byId(data.stores,row.storeId)?.name},{key:'date',label:t('date'),render:date},
    {key:'status',label:t('status'),render:row=>statusTag(t,row.read?'read':'unread')},
    {key:'action',label:t('action'),render:row=>row.read?'—':<button type="button" className="ops-button ops-small" onClick={async()=>{try {await onAction('notification.read',{id:row.id});setFeedback('');} catch (error) {setFeedback(operationError(t,error));}}}>{t('markRead')}</button>}
  ]}/></>;
  if (screen==='settings') return <><PageHeading title={t('settings')}/><div className="ops-panel ops-settings">
    <div className="ops-form-grid">
      <Choice label={t('language')} value={lang} onChange={setLang} options={[{value:'az',label:'Azərbaycanca'},{value:'ru',label:'Русский'},{value:'en',label:'English'}]}/>
      <Choice label={t('theme')} value={theme} onChange={setTheme} options={labeled(['light','dark'],t)}/>
    </div>
    <dl className="ops-detail"><dt>{t('timezone')}</dt><dd>Asia/Baku</dd><dt>{t('currency')}</dt><dd>AZN</dd></dl>
  </div></>;
  return <><PageHeading title={t(screen)}/><div className="ops-panel ops-settings">
    <div className="ops-profile"><span>{actor.name.slice(0,1)}</span><div><h2>{actor.name}</h2><p>{t('localAccess')}</p></div></div>
    <dl className="ops-detail"><dt>{t('role')}</dt><dd>{t(actor.role)}</dd><dt>{t('store')}</dt><dd>{byId(data.stores,actor.storeId)?.name || t('allStores')}</dd></dl>
    {screen==='administration' ? <><p>{t('adminHelp')}</p><div className="ops-actions">{['admin','manager','employee'].map(role=><Tag key={role}>{t(role)}</Tag>)}</div></> :
      <button type="button" className="ops-button" onClick={onSignOut}>{t('signOut')}</button>}
  </div></>;
}

export function Operations(props) {
  const keyed = {...props,t:key=>translate(props.lang,key)};
  const screenKey = props.screen + ':' + (props.searchQuery || '') + ':' + (props.recordId || '');
  const shared = {FieldFilters, Stats, RecordButton};
  if (props.screen==='inventory') return <Inventory key={screenKey} {...keyed}/>;
  if (props.screen==='sales') return <Sales key={screenKey} {...keyed} {...shared}/>;
  if (props.screen==='reports') return <Reports {...keyed} {...shared}/>;
  if (['activity','notifications','settings','profile','administration'].includes(props.screen)) return <WorkspacePage key={screenKey} {...keyed}/>;
  return <ResourcePage key={screenKey} {...keyed}/>;
}
