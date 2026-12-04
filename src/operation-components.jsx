import React, {useEffect, useId, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, ClipboardList, Search, X} from 'lucide-react';
import {operationError, minorUnits} from './operations-i18n.js';

export function PageHeading({title,description,children}) {
  return <div className="ops-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children && <div className="ops-actions">{children}</div>}</div>;
}
export function Tag({children, tone = 'neutral'}) {
  return <span className={'ops-tag ops-tag-' + tone}>{children}</span>;
}
export function Choice({label,value,onChange,options,blank,required=false}) {
  const id = useId();
  return <div className="ops-field"><label htmlFor={id}>{label}</label><select id={id} value={value ?? ''} required={required} onChange={event=>onChange(event.target.value)}>{blank && <option value="">{blank}</option>}{options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></div>;
}
export const choices = (records, key='name') => records.map(record=>({value:record.id,label:record[key]}));
export function SearchBox({value,onChange,t}) {
  return <label className="ops-search"><Search size={16} aria-hidden="true"/><input aria-label={t('search')} placeholder={t('search') + '…'} value={value} onChange={event=>onChange(event.target.value)} /></label>;
}
export function Table({columns,rows,t}) {
  const [page,setPage] = useState(0);
  const maxPage = Math.max(0,Math.ceil(rows.length / 12) - 1);
  const currentPage = Math.min(page,maxPage);
  return <div className="ops-panel ops-table-panel">
    {rows.length ? <div className="ops-table-scroll"><table><thead><tr>{columns.map(column=><th key={column.key} scope="col">{column.label}</th>)}</tr></thead>
      <tbody>{rows.slice(currentPage*12,currentPage*12+12).map((row,index)=><tr key={row.id ?? index}>{columns.map(column=><td key={column.key}>{column.render ? column.render(row) : row[column.key] || (row[column.key] === 0 ? 0 : '—')}</td>)}</tr>)}</tbody>
    </table></div> : <div className="ops-empty"><ClipboardList size={24} aria-hidden="true" /><p>{t('empty')}</p></div>}
    <div className="ops-table-footer"><span>{t('records')} · {rows.length}</span>{maxPage > 0 && <div className="ops-actions">
      <button className="ops-icon" aria-label={t('prev')} disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}><ChevronLeft size={16}/></button>
      <span>{t('page')} {currentPage+1} / {maxPage+1}</span>
      <button className="ops-icon" aria-label={t('next')} disabled={currentPage===maxPage} onClick={()=>setPage(currentPage+1)}><ChevronRight size={16}/></button>
    </div>}</div>
  </div>;
}

export function Modal({title,close,t,children,wide=false,print=false}) {
  const ref = useRef(null);
  useEffect(()=> {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  },[]);
  return <dialog ref={ref} className={'ops-dialog' + (wide?' ops-dialog-wide':'') + (print?' ops-print':'')} aria-label={title} onCancel={event=>{event.preventDefault(); close();}}>
    <div className="ops-dialog-head"><h2>{title}</h2><button type="button" className="ops-icon" aria-label={t('close')} onClick={close}><X size={19}/></button></div>
    <div className="ops-dialog-body">{children}</div>
  </dialog>;
}

export function fieldValue(field, initial) {
  const value = initial?.[field.key] ?? field.defaultValue;
  if (field.type==='money' && value !== undefined) return (value/100).toFixed(2);
  return value ?? (field.type === 'check' ? true : '');
}

export function RecordForm({fields,initial,t,onSave,close}) {
  const [values, setValues] = useState(()=>Object.fromEntries(fields.map(field=>[field.key,fieldValue(field,initial)])));
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const set = (key,value) => setValues(previous=>({...previous,[key]:value}));
  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const payload = {};
    if (initial?.id) payload.id = initial.id;
    for (const field of fields) {
      const value = values[field.key];
      if (value === '' && !field.required && ['select','date','number'].includes(field.type)) payload[field.key] = null;
      else if (field.type === 'money') payload[field.key] = minorUnits(value);
      else if (field.type === 'number' || (field.type === 'select' && field.numeric)) payload[field.key] = Number(value);
      else payload[field.key] = value;
    }
    try { await onSave(payload); }
    catch (reason) {setError(operationError(t,reason));}
    finally {setBusy(false);}
  }
  return <form onSubmit={submit} className="ops-form">
    <div className="ops-form-grid">{fields.map(field=>{
      const label = t(field.key);
      const value = values[field.key];
      if (field.type==='select') return <Choice key={field.key} label={label} options={field.options} blank={t('none')} value={value} required={field.required} onChange={next=>set(field.key,next)}/>;
      if (field.type==='check') return <label className="ops-check" key={field.key}><input type="checkbox" checked={Boolean(value)} onChange={event=>set(field.key,event.target.checked)}/>{label}</label>;
      return <label className={'ops-field'+(field.type==='textarea'?' ops-span':'')} key={field.key}><span>{label}</span>
        {field.type==='textarea' ? <textarea value={value} maxLength={1000} rows={3} onChange={event=>set(field.key,event.target.value)} /> :
          <input value={value} required={field.required} type={field.type==='money'?'number':field.type || 'text'} min={field.min ?? (field.type==='money'?0:undefined)} step={field.type==='money'?'0.01':field.step} max={field.max} maxLength={200} onChange={event=>set(field.key,event.target.value)} />}
      </label>;
    })}</div>
    {error && <p className="ops-error" role="alert">{error}</p>}
    <div className="ops-form-footer"><button className="ops-button" type="button" onClick={close}>{t('cancel')}</button><button className="ops-button ops-primary" disabled={busy} type="submit">{t(busy?'saving':'save')}</button></div>
  </form>;
}

export function Matches({records,query,render}) {
  const search = query.toLocaleLowerCase().trim();
  return records.filter(row=>render(row).some(value=>String(value ?? '').toLocaleLowerCase().includes(search)));
}
