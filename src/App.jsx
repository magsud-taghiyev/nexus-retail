import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Activity, ArrowRight, Bell, Boxes, ChartNoAxesCombined, Check, ChevronDown, ChevronLeft,
  ChevronRight, ClipboardList, ContactRound, Globe2, LayoutDashboard, LogOut, Menu, Moon,
  Package, Search, Settings, Shield, ShoppingBag, ShoppingCart, Store, Sun, Tags,
  Truck, UsersRound, Wallet, X,
} from 'lucide-react';
import { Dashboard } from './Dashboard.jsx';
import { Operations } from './Operations.jsx';
import { languageNames, recentRange, shellText } from './shell-i18n.js';
import './shell.css';

const screenIcons = {
  dashboard: LayoutDashboard, stores: Store, products: Package, categories: Tags, inventory: Boxes,
  sales: ShoppingCart, customers: ContactRound, employees: UsersRound, suppliers: Truck, purchasing: ShoppingBag,
  tasks: ClipboardList, finance: Wallet, reports: ChartNoAxesCombined, notifications: Bell,
  activity: Activity, profile: ContactRound, settings: Settings, administration: Shield,
};

const groups = {
  workspace: ['dashboard', 'stores', 'products', 'categories', 'inventory', 'sales'],
  operations: ['customers', 'employees', 'suppliers', 'purchasing', 'tasks'],
  business: ['finance', 'reports'],
  system: ['activity', 'settings', 'administration'],
};

const employeeScreens = new Set([
  'dashboard', 'stores', 'products', 'categories', 'inventory', 'sales', 'customers',
  'tasks', 'notifications', 'profile', 'settings',
]);

function canAccess(screen, role) {
  if (!Object.hasOwn(screenIcons, screen)) return false;
  if (role === 'admin') return true;
  return role === 'manager' ? screen !== 'administration' : employeeScreens.has(screen);
}

function usePreference(key, fallback, allowed) {
  const storageKey = `nexus.${key}`;
  const [value, setValue] = useState(() => {
    try {
      const previous = window.localStorage.getItem(storageKey);
      return allowed.includes(previous) ? previous : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, value);
    } catch {
      // The current preference remains available until this tab closes.
    }
  }, [storageKey, value]);
  return [value, setValue];
}

async function api(path, method = 'GET', body) {
  const response = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.code ?? 'internal_error');
    error.code = result.code ?? 'internal_error';
    error.status = response.status;
    throw error;
  }
  return result;
}

function readLocation() {
  const screen = window.location.pathname.split('/').filter(Boolean)[0] ?? 'dashboard';
  const params = new URLSearchParams(window.location.search);
  return { screen, searchQuery: params.get('q') ?? '', recordId: params.get('id') ?? '' };
}

function Sign({ small = false }) {
  return (
    <div className={`nexus-brand${small ? ' nexus-brand-small' : ''}`} aria-label="Nexus Retail">
      <span className="nexus-mark" aria-hidden="true"><i /><i /><i /></span>
      <span className="nexus-brand-text">NEXUS<span>RETAIL</span></span>
    </div>
  );
}

function Appearance({ lang, theme, setLang, setTheme }) {
  const t = (key) => shellText(lang, key);
  const dark = theme === 'dark';
  const themeLabel = `${t('theme')} · ${dark ? t('light') : t('dark')}`;
  return (
    <div className="appearance">
      <label className="language-control">
        <Globe2 aria-hidden="true" size={16} />
        <span>{lang.toUpperCase()}</span>
        <ChevronDown size={12} aria-hidden="true" />
        <select aria-label={t('language')} value={lang} onChange={(event) => setLang(event.target.value)}>
          {Object.entries(languageNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </label>
      <button type="button" className="icon-button theme-button" aria-label={themeLabel} title={themeLabel}
        onClick={() => setTheme(dark ? 'light' : 'dark')}>
        {dark ? <Sun size={18} /> : <Moon size={18} />}
      </button>
    </div>
  );
}

function SignIn({ lang, theme, setLang, setTheme, onSignIn, pending, error }) {
  const t = (key) => shellText(lang, key);
  const roles = [
    { id: 'admin', text: 'accessAdmin', Icon: Shield },
    { id: 'manager', text: 'accessManager', Icon: Store },
    { id: 'employee', text: 'accessEmployee', Icon: ContactRound },
  ];
  return (
    <main className="signin">
      <header className="signin-header">
        <Sign />
        <Appearance lang={lang} theme={theme} setLang={setLang} setTheme={setTheme} />
      </header>
      <section className="signin-card">
        <p className="signin-kicker">{t('demo')}</p>
        <h1>{t('signin')}</h1>
        <p>{t('chooseRole')}</p>
        {error && <p className="shell-error" role="alert">{error}</p>}
        <div className="signin-roles">
          {roles.map(({ id, text, Icon }) => (
            <button type="button" className="signin-role" key={id} disabled={Boolean(pending)} onClick={() => onSignIn(id)}>
              <span className="signin-role-icon"><Icon size={20} /></span>
              <span><strong>{t(id)}</strong><small>{t(text)}</small></span>
              <ArrowRight size={17} />
            </button>
          ))}
        </div>
      </section>
      <footer>{t('createdBy')}</footer>
    </main>
  );
}

function Sidebar({ actor, lang, screen, collapsed, mobileOpen, onToggle, onNavigate, mobileTrigger }) {
  const t = (key) => shellText(lang, key);
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    if (mobileOpen && !element.open) element.showModal();
    if (!mobileOpen && element.open) element.close();
  }, [mobileOpen]);

  const navigation = (mini) => (
    <nav className="side-nav" aria-label={t('mainNav')}>
      {Object.entries(groups).map(([id, ids]) => {
        const allowed = ids.filter((entry) => canAccess(entry, actor.role));
        return allowed.length > 0 && (
          <div className="nav-group" key={id}>
            <div className="nav-group-label" aria-hidden="true">{t(id)}</div>
            {allowed.map((entry) => {
              const Icon = screenIcons[entry];
              const active = entry === screen;
              return (
                <a key={entry} href={entry === 'dashboard' ? '/' : `/${entry}`} className={`nav-link${active ? ' nav-active' : ''}`}
                  title={mini ? t(entry) : undefined} aria-current={active ? 'page' : undefined}
                  onClick={(event) => {
                    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                    event.preventDefault();
                    onNavigate(entry);
                  }}>
                  <Icon size={17} strokeWidth={1.8} />
                  <span>{t(entry)}</span>
                </a>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  const footer = (mini) => (
    <div className="side-footer">
      <span className="side-footer-icon" aria-hidden="true"><Store size={15} /></span>
      {!mini && <div><strong>{t('demo')}</strong><small>Tagiyev Dev</small></div>}
      {!mini && <span className="status-dot" />}
    </div>
  );

  return (
    <>
      <aside className={`sidebar${collapsed ? ' sidebar-collapsed' : ''}`}>
        <div className="sidebar-brand">
          <Sign small={collapsed} />
          <button type="button" className="side-toggle icon-button" title={t(collapsed ? 'expand' : 'collapse')}
            aria-label={t(collapsed ? 'expand' : 'collapse')} onClick={onToggle}>
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>
        {navigation(collapsed)}
        {footer(collapsed)}
      </aside>
      <dialog ref={dialog} className="mobile-navigation" aria-label={t('mainNav')}
        onCancel={(event) => { event.preventDefault(); onToggle(); }}
        onClick={(event) => { if (event.target === event.currentTarget) onToggle(); }}
        onClose={() => { if (window.innerWidth <= 760) mobileTrigger.current?.focus(); }}>
        <aside className="mobile-sidebar">
          <div className="sidebar-brand">
            <Sign />
            <button type="button" className="icon-button" aria-label={t('close')} onClick={onToggle}><X size={18} /></button>
          </div>
          {navigation(false)}
          {footer(false)}
        </aside>
      </dialog>
    </>
  );
}

function SearchDialog({ lang, data, onNavigate, onClose }) {
  const t = (key) => shellText(lang, key);
  const dialog = useRef(null);
  const field = useRef(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  useEffect(() => {
    dialog.current.showModal();
    field.current.focus();
  }, []);

  const lookup = [
    ...(data?.products ?? []).map((item) => ({ screen: 'products', id: item.id, label: item.name, detail: item.sku })),
    ...(data?.stores ?? []).map((item) => ({ screen: 'stores', id: item.id, label: item.name, detail: item.code })),
    ...(data?.customers ?? []).map((item) => ({ screen: 'customers', id: item.id, label: item.name })),
    ...(data?.tasks ?? []).map((item) => ({ screen: 'tasks', id: item.id, label: item.title })),
    ...(data?.sales ?? []).map((item) => ({ screen: 'sales', id: item.id, label: `#${item.id}` })),
  ];
  const phrase = query.trim().toLocaleLowerCase(lang);
  const results = phrase ? lookup.filter((item) => (
    `${item.label} ${item.detail ?? ''} ${t(item.screen)}`.toLocaleLowerCase(lang).includes(phrase)
  )).slice(0, 10) : [];

  function choose(item) {
    onNavigate(item.screen, { q: item.label, id: item.id });
    onClose();
  }

  function onKeyDown(event) {
    if (event.key === 'ArrowDown' && results.length) {
      event.preventDefault();
      setActive((index) => (index + 1) % results.length);
    }
    if (event.key === 'ArrowUp' && results.length) {
      event.preventDefault();
      setActive((index) => (index - 1 + results.length) % results.length);
    }
    if (event.key === 'Enter' && results[active]) {
      event.preventDefault();
      choose(results[active]);
    }
  }

  return (
    <dialog className="search-dialog" ref={dialog} aria-label={t('search')}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="search-content">
        <div className="search-field">
          <Search size={20} />
          <input ref={field} value={query} role="combobox" aria-controls="nexus-search-results" aria-expanded={results.length > 0}
            aria-autocomplete="list" aria-activedescendant={results.length ? `nexus-search-option-${active}` : undefined}
            placeholder={t('searchHint')} aria-label={t('searchHint')}
            onChange={(event) => { setQuery(event.target.value); setActive(0); }} onKeyDown={onKeyDown} />
          <button type="button" className="icon-button" onClick={onClose} aria-label={t('close')}><X size={18} /></button>
        </div>
        <div className="search-result-list" id="nexus-search-results" role="listbox" aria-label={t('search')}>
          {results.map((item, index) => {
            const Icon = screenIcons[item.screen];
            return (
              <div key={`${item.screen}:${item.id}`} id={`nexus-search-option-${index}`} className={index === active ? 'search-current' : ''}
                role="option" aria-selected={index === active} onMouseEnter={() => setActive(index)} onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(item)}>
                <Icon size={17} /><span><strong>{item.label}</strong><small>{t(item.screen)}{item.detail && ` · ${item.detail}`}</small></span>
                <ChevronRight size={15} />
              </div>
            );
          })}
        </div>
        {phrase && !results.length && <p className="search-empty" role="status">{t('noResults')}</p>}
      </section>
    </dialog>
  );
}

export default function App() {
  const [lang, setLang] = usePreference('lang', 'az', ['az', 'ru', 'en']);
  const [theme, setTheme] = usePreference('theme', 'light', ['light', 'dark']);
  const [sideSize, setSideSize] = usePreference('sidebar', 'expanded', ['expanded', 'collapsed']);
  const [route, setRoute] = useState(readLocation);
  const [actor, setActor] = useState(undefined);
  const [data, setData] = useState(null);
  const [pending, setPending] = useState('');
  const [errorKey, setErrorKey] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [storeId, setStoreId] = useState('');
  const [range, setRange] = useState(() => recentRange(30));
  const mobileTrigger = useRef(null);
  const searchTrigger = useRef(null);
  const searchReturnFocus = useRef(null);
  const profile = useRef(null);
  const main = useRef(null);
  const snapshotRequest = useRef(0);
  const t = (key) => shellText(lang, key);
  const collapse = sideSize === 'collapsed';
  const { screen, searchQuery, recordId } = route;
  const unread = (data?.notifications ?? []).filter((item) => !item.read).length;
  const allowed = actor && canAccess(screen, actor.role);

  useLayoutEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dataset.theme = theme;
    document.title = screen === 'dashboard' ? 'Nexus Retail' : `${shellText(lang, screen)} · Nexus Retail`;
  }, [lang, screen, theme]);

  useEffect(() => {
    const onHistory = () => { setRoute(readLocation()); setMobileOpen(false); setProfileOpen(false); };
    window.addEventListener('popstate', onHistory);
    return () => window.removeEventListener('popstate', onHistory);
  }, []);

  function openSearch() {
    searchReturnFocus.current = document.activeElement;
    setProfileOpen(false);
    setMobileOpen(false);
    setSearchOpen(true);
  }

  function closeSearch() {
    setSearchOpen(false);
    window.requestAnimationFrame(() => (searchReturnFocus.current ?? searchTrigger.current)?.focus());
  }

  useEffect(() => {
    function onShortcut(event) {
      if (actor && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!searchOpen) openSearch();
      }
      if (event.key === 'Escape') setProfileOpen(false);
    }
    const onOutside = (event) => {
      if (!profile.current?.contains(event.target)) setProfileOpen(false);
    };
    window.addEventListener('keydown', onShortcut);
    window.addEventListener('pointerdown', onOutside);
    return () => { window.removeEventListener('keydown', onShortcut); window.removeEventListener('pointerdown', onOutside); };
  }, [actor, searchOpen]);

  async function initialize() {
    setErrorKey('');
    try {
      const session = await api('/api/session');
      setActor(session.actor);
    } catch {
      setErrorKey('loadError');
    }
  }

  async function loadData() {
    const sequence = ++snapshotRequest.current;
    try {
      const snapshot = await api('/api/data');
      if (sequence !== snapshotRequest.current) return;
      setData(snapshot);
      setErrorKey('');
    } catch (error) {
      if (sequence !== snapshotRequest.current) return;
      if (error.status === 401) { setActor(null); setData(null); }
      else setErrorKey('loadError');
    }
  }

  useEffect(() => { void initialize(); }, []);
  useEffect(() => { if (actor) void loadData(); }, [actor]);

  function onNavigate(next, options = {}) {
    const params = new URLSearchParams();
    if (options.q) params.set('q', options.q);
    if (options.id) params.set('id', String(options.id));
    const path = next === 'dashboard' ? '/' : `/${next}`;
    const location = params.size ? `${path}?${params}` : path;
    if (location !== window.location.pathname + window.location.search) window.history.pushState({}, '', location);
    setRoute(readLocation());
    setMobileOpen(false);
    setProfileOpen(false);
    window.scrollTo(0, 0);
  }

  async function onSignIn(role) {
    setPending(role);
    setErrorKey('');
    try {
      const session = await api('/api/session', 'POST', { role });
      snapshotRequest.current += 1;
      setData(null);
      setStoreId(session.actor.storeId ?? '');
      if (!canAccess(screen, session.actor.role)) onNavigate('dashboard');
      setActor(session.actor);
    } catch {
      setErrorKey('signInError');
    } finally {
      setPending('');
    }
  }

  async function onSignOut() {
    setProfileOpen(false);
    setPending('signout');
    try {
      await api('/api/session', 'DELETE');
      snapshotRequest.current += 1;
      setActor(null);
      setData(null);
      setErrorKey('');
      setStoreId('');
      onNavigate('dashboard');
    } catch {
      setErrorKey('signOutError');
    } finally {
      setPending('');
    }
  }

  async function onAction(action, payload) {
    try {
      const result = await api('/api/actions', 'POST', { action, payload });
      await loadData();
      return result;
    } catch (error) {
      if (error.status === 401) {
        snapshotRequest.current += 1;
        setActor(null);
        setData(null);
      }
      throw error;
    }
  }

  const preferences = { lang, theme, setLang, setTheme };
  if (actor === undefined) {
    return (
      <main className="initial-state"><Sign />
        <p role={errorKey ? 'alert' : 'status'}>{t(errorKey || 'loading')}</p>
        {errorKey && <button type="button" className="button button-primary" onClick={initialize}>{t('retry')}</button>}
      </main>
    );
  }
  if (!actor) {
    return <SignIn {...preferences} onSignIn={onSignIn} pending={pending} error={errorKey ? t(errorKey) : ''} />;
  }

  return (
    <div className={`app-shell${collapse ? ' app-collapsed' : ''}`}>
      <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); main.current?.focus(); }}>{t('skip')}</a>
      <Sidebar actor={actor} lang={lang} screen={screen} collapsed={collapse} mobileOpen={mobileOpen}
        mobileTrigger={mobileTrigger} onNavigate={onNavigate}
        onToggle={() => {
          if (window.innerWidth <= 760 || mobileOpen) setMobileOpen((value) => !value);
          else setSideSize(collapse ? 'expanded' : 'collapsed');
        }} />
      <div className="app-workspace">
        <header className="main-header">
          <div className="header-start">
            <button type="button" ref={mobileTrigger} className="icon-button mobile-menu-trigger" aria-label={t('menu')}
              aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
            <nav className="breadcrumbs" aria-label={t('breadcrumbs')}>
              <a href="/" onClick={(event) => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); onNavigate('dashboard'); }}>
                {t('workspace')}
              </a>
              <ChevronRight size={14} aria-hidden="true" />
              <span aria-current="page">{allowed ? t(screen) : '—'}</span>
            </nav>
          </div>
          <div className="header-actions">
            <button type="button" className="header-search" ref={searchTrigger} onClick={openSearch} aria-label={t('search')}>
              <Search size={17} /><span>{t('search')}</span><kbd>Ctrl K</kbd>
            </button>
            <Appearance {...preferences} />
            <button type="button" className="icon-button notification-control" title={t('notifications')} aria-label={t('notifications')}
              onClick={() => onNavigate('notifications')}>
              <Bell size={19} />{unread > 0 && <span className="notification-dot" aria-label={String(unread)} />}
            </button>
            <div className="profile-control" ref={profile}>
              <button type="button" className="profile-trigger" onClick={() => setProfileOpen((value) => !value)} aria-expanded={profileOpen}
                aria-label={t('profile')}>
                <span className="avatar" aria-hidden="true">{actor.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span>
                <span className="profile-text"><strong>{actor.name}</strong><small>{t(actor.role)}</small></span>
                <ChevronDown className="profile-chevron" size={13} />
              </button>
              {profileOpen && <div className="profile-popover">
                <button type="button" onClick={() => onNavigate('profile')}><ContactRound size={16} />{t('profile')}</button>
                <button type="button" onClick={() => onNavigate('settings')}><Settings size={16} />{t('settings')}</button>
                <button type="button" disabled={pending === 'signout'} onClick={onSignOut}><LogOut size={16} />{t('signout')}</button>
              </div>}
            </div>
          </div>
        </header>
        <main className="workspace-main" id="main-content" tabIndex={-1} ref={main}>
          {errorKey && <div className="shell-error shell-banner" role="alert">
            {t(errorKey)} {errorKey === 'loadError' && <button type="button" className="button" onClick={loadData}>{t('retry')}</button>}
          </div>}
          {!data && !errorKey && <p className="workspace-loading" role="status">{t('loading')}</p>}
          {data && !allowed && <div className="panel permission-state"><Shield size={23} /><h1>{t('noAccess')}</h1></div>}
          {data && allowed && (screen === 'dashboard' ? (
            <Dashboard data={data} actor={actor} lang={lang} storeId={storeId} setStoreId={setStoreId}
              range={range} setRange={setRange} onNavigate={onNavigate} />
          ) : (
            <Operations key={screen} screen={screen} data={data} actor={actor} lang={lang} storeId={storeId} setStoreId={setStoreId}
              range={range} setRange={setRange} onAction={onAction} onNavigate={onNavigate} searchQuery={searchQuery}
              recordId={recordId} theme={theme} setTheme={setTheme} setLang={setLang} onSignOut={onSignOut} />
          ))}
        </main>
      </div>
      {searchOpen && <SearchDialog lang={lang} data={data} onNavigate={onNavigate} onClose={closeSearch} />}
    </div>
  );
}
