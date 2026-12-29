import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';

const path = fileURLToPath(new URL('../lib/client.js', import.meta.url));

test('v0.4.24 GitHub release declares shortcuts and required client modules', () => {
  const manifest = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'));
  assert.deepEqual(manifest.dsh.client.inject, ['@deepseek-ai/dsh-client-ui-sidebar', '@deepseek-ai/dsh-client-ui-session', '@deepseek-ai/dsh-client-ui-workspace', '@deepseek-ai/dsh-client-ui-plugin-manager', '@deepseek-ai/dsh-client-ui-settings', '@deepseek-ai/dsh-client-ui-primitives', '@deepseek-ai/dsh-client-shortcuts']); assert.deepEqual(manifest.dsh.client.inject, [...new Set(manifest.dsh.client.inject)], 'all required client modules are declared once');
  assert.equal(manifest.version, '0.4.24', 'publish DSH 0.4.0-rc.1 sidebar slot compatibility');
  assert.ok(manifest.files.includes('THIRD_PARTY_NOTICES.md'), 'release tarball carries the upstream MIT notice');
  const readme = fs.readFileSync(fileURLToPath(new URL('../README.md', import.meta.url)), 'utf8');
  assert.match(readme.split('\n')[0], /^# dsh-nav-fold · v0\.4\.24（正式版）$/);
  assert.match(readme, /releases\/download\/v0\.4\.24\/dsh-nav-fold-0\.4\.24\.tgz/);
  assert.match(readme, /上一公开版.*v0\.4\.23/s);
  assert.match(readme, /0\.4\.0-rc\.1.*sidebar\.workspaces\.header\.action/s);
  assert.match(readme, /独立.*Quiet.*圆角.*2px.*绿点.*工作区/s);
  const activityNotes = readme.split('### 活跃列表专属整理（v0.4.13）')[1]?.split('\n### ')[0] || '';
  assert.doesNotMatch(activityNotes, /未发布|本机试用|当前公开 v0\.4\.12 Release 不包含/);
  assert.match(activityNotes, /固定在顶部/);
  assert.match(activityNotes, /Host/);
  assert.match(activityNotes, /不会自动导入.*属于当前 profile/s);
  assert.match(activityNotes, /不再有顶部「免打扰管理」/);
  assert.match(activityNotes, /「顶部固定」分组/);
  assert.match(activityNotes, /青蓝.*钴蓝.*靛蓝.*雾紫.*银灰/s);
  assert.match(activityNotes, /本轮.*保留.*离开.*重排/s);
  assert.match(activityNotes, /preview\.3.*回滚/s);
  assert.doesNotMatch(activityNotes, /仍可从顶部「免打扰管理」展开|偏好只存本机该浏览器的 localStorage/);
});
const panel = (name) => `<button class="_3WPZCG_panelRow" aria-label="${name}"><span class="_3WPZCG_panelGlyph">★</span><span class="_3WPZCG_panelTitle">${name}</span></button>`;
const navigation = (name = 'Plugins') => `<nav class="_3WPZCG_panelList" aria-label="Global panels">${panel(name)}${panel('Tasks')}</nav><div id="workspaces">Workspace and sessions</div>`;
const workspaceSidebar = () => `<div class="kB3qhq_root">${navigation().replace('<div id="workspaces">Workspace and sessions</div>', '<div class="kB3qhq_regionArea" id="workspaces">Workspace and sessions</div>')}<div class="kB3qhq_footArea"></div></div>`;

function settingsForm(initial = false) {
  let snapshot = { status: 'ready', writable: true, revision: 0, value: { workspaceViewsEnabled: initial, hideBrandEnabled: false } };
  const listeners = new Set();
  const publish = (patch) => { snapshot = { ...snapshot, ...patch, revision: snapshot.revision + 1, value: { ...snapshot.value, ...patch.value } }; for (const listener of listeners) listener(); };
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    accept(value) { publish({ value: { workspaceViewsEnabled: value } }); },
    acceptBrand(value) { publish({ value: { hideBrandEnabled: value } }); },
    acceptNavigation(value) { publish({ value: { navigationEnabled: value } }); },
    setStatus(status) { publish({ status }); },
    async set(key, value) { assert.ok(['workspaceViewsEnabled', 'hideBrandEnabled', 'navigationEnabled'].includes(key)); publish({ value: { [key]: value } }); return true; },
  };
}

function slotFixture() {
  const entries = new Map();
  const listeners = new Map();
  const injected = [];
  const native = { options: { name: 'sidebar.workspaces' }, registrant: 'Gb', locale: 'workspace', children: {
    'sidebar.workspaces.session.menu.item': {}, 'sidebar.workspaces.session.row.action': {},
  } };
  let nativeEntries = [native];
  const notify = (name) => { for (const listener of listeners.get(name) || []) queueMicrotask(listener); };
  const slots = {
    inject: (_name, fn) => { const cleanup = fn(); if (typeof cleanup === 'function') injected.push(cleanup); return cleanup; },
    register(spec, component) {
      assert.ok(['sidebar.workspaces', 'plugins.bundle.config', 'settings.plugins.tab', 'shell.overlay'].includes(spec.name));
      entries.set(spec.name, { spec, component }); notify(spec.name);
      return () => { if (entries.get(spec.name)?.component === component) { entries.delete(spec.name); notify(spec.name); } };
    },
    entries(name) { return name === 'sidebar.workspaces' ? [...nativeEntries, ...(entries.has(name) ? [{ options: entries.get(name).spec, registrant: entries.get(name).spec.registrant }] : [])] : []; },
    entriesOfSlot(name) { return this.entries(name).sort((a, b) => (a.options.priority ?? 0) - (b.options.priority ?? 0)); },
    spec(name) { return name === 'sidebar.workspaces' ? { kind: 'single', scope: 'root' } : undefined; },
    subscribe(name, listener) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(listener); return () => listeners.get(name).delete(listener); },
  };
  return { entries, slots, dispose() { for (const cleanup of injected.reverse()) cleanup(); }, replaceNative(value) { nativeEntries = value; notify('sidebar.workspaces'); } };
}
const configForms = (form) => ({ get: (id) => id === 'nav-fold' ? form : undefined });

function start(html = navigation(), savedState, savedOrder, setup) {
  const dom = new JSDOM(`<!doctype html><html><head></head><body>${html}</body></html>`, { url: 'http://localhost/' });
  const services = setup?.(dom.window) || {};
  if (savedState) dom.window.localStorage.setItem('dsh-sidebar-nav-collapse', savedState);
  if (savedOrder) dom.window.localStorage.setItem('dsh-sidebar-nav-collapse:order', savedOrder);
  let bundle;
  const code = fs.existsSync(path) ? fs.readFileSync(path, 'utf8') : '';
  assert.match(code, /window\.__ModuleLoader__\.load/, 'client bundle must exist');
  vm.runInNewContext(code, { window: Object.assign(dom.window, { __ModuleLoader__: { load: (value) => { bundle = value; } } }), document: dom.window.document, MutationObserver: dom.window.MutationObserver });
  assert.equal(bundle.id, 'dsh-nav-fold');
  const client = bundle.factory((id) => { if (id === 'react') return React; if (id === '@deepseek-ai/dsh-client-ui-primitives') return {
    StateDot: ({ state }) => React.createElement('span', { 'data-host-state-dot': state }),
    ShortcutKeys: ({ keys }) => React.createElement('kbd', { 'data-host-shortcut-keys': '' }, JSON.stringify(keys)),
    Menu: ({ anchor, children, open }) => React.createElement('span', null, anchor, open && React.createElement('span', { role: 'menu' }, children)),
    MenuItemButton: ({ onSelect, children }) => React.createElement('button', { type: 'button', onClick: onSelect }, children),
    IconEllipsisOutlineRegular: () => React.createElement('svg', { 'aria-hidden': true }),
    IconPinOutlineRegular: () => React.createElement('svg', { 'aria-hidden': true }),
    IconPinFillRegular: () => React.createElement('svg', { 'aria-hidden': true }),
    IconArchiveOutlineRegular: () => React.createElement('svg', { 'aria-hidden': true }),
    Button: ({ children, ...props }) => React.createElement('button', { type: 'button', ...props }, children),
    Modal: ({ open, title, description, footer, onClose, children }) => open && React.createElement('div', { role: 'dialog', 'aria-label': title },
      React.createElement('p', null, description), children, footer,
      React.createElement('button', { type: 'button', 'aria-label': 'Close dialog', onClick: onClose }, '×')),
  }; throw Error(`unexpected dependency: ${id}`); });
  const disposers = [];
  client.apply({ effect: (fn) => { disposers.push(fn()); }, ...services });
  return { dom, client, dispose: () => { for (const fn of disposers.reverse()) fn(); }, doc: dom.window.document };
}
const flush = async () => { await Promise.resolve(); await new Promise(resolve => setTimeout(resolve, 0)); };

test('old localStorage opt-in is ignored; accepted setting mounts after DSH creates sidebar', async () => {
  const { slots, entries } = slotFixture();
  const form = settingsForm();
  const { doc, dom, dispose } = start('<div id="loading"></div>', undefined, undefined, (win) => {
    win.localStorage.setItem('dsh-nav-fold:workspace-tabs', 'on');
    return { slots, sessions: {}, uiWorkspace: {}, configForms: configForms(form) };
  });
  try {
    doc.body.innerHTML = workspaceSidebar();
    await flush();
    assert.equal(doc.querySelector('[data-dsh-workspace-tabs]'), null, 'obsolete localStorage setting cannot enable views');
    assert.equal(doc.querySelector('[data-dsh-workspace-tabs-toggle]'), null, 'workspace quick toggle was removed');
    assert.ok(entries.has('plugins.bundle.config'), 'settings page is registered in the official plugin config slot');
    assert.match(renderToStaticMarkup(React.createElement(entries.get('plugins.bundle.config').component, { view: 'page' })), /工作区／活动／收藏三栏/);
    form.accept(true);
    await flush();
    assert.ok(doc.querySelector('[data-dsh-workspace-tabs]'), 'accepted form opt-in appears when host sidebar mounts later');
    assert.equal(dom.window.localStorage.getItem('dsh-nav-fold:workspace-tabs'), 'on', 'obsolete setting is not rewritten');
  } finally { dispose(); }
});

test('saved brand setting owns the generic logo-row style independently of workspace views and restores on dispose', async () => {
  const { slots } = slotFixture();
  const form = settingsForm(false);
  const html = `${workspaceSidebar().replace('<nav', '<div class="kB3qhq_logoRow"><button class="kB3qhq_brand">Brand</button><button data-sidebar-toggle="true" class="kB3qhq_toggle">Toggle</button></div><nav')}`;
  const { doc, dom, dispose } = start(html, undefined, undefined, () => ({ slots, sessions: {}, uiWorkspace: {}, configForms: configForms(form) }));
  const ownedStyle = () => doc.querySelector('style[data-plugin="dsh-nav-fold"][data-plugin-css="dsh-nav-fold/hide-brand"]');
  const foreignStyle = doc.createElement('style'); foreignStyle.dataset.pluginCss = 'dsh-hide-brand/logo-row'; doc.head.append(foreignStyle);
  const collidingStyle = doc.createElement('style'); collidingStyle.dataset.pluginCss = 'dsh-nav-fold/hide-brand';
  collidingStyle.dataset.plugin = 'another-context'; doc.head.append(collidingStyle);
  const selector = '[class*="logoRow"]';
  try {
    assert.equal(ownedStyle(), null, 'default-off setting leaves the native brand visible');
    assert.equal(doc.querySelector('[data-dsh-workspace-tabs]'), null, 'workspace views remain independently disabled');
    await form.set('hideBrandEnabled', true);
    await form.set('hideBrandEnabled', true);
    assert.equal(doc.querySelectorAll('style[data-plugin="dsh-nav-fold"][data-plugin-css="dsh-nav-fold/hide-brand"]').length, 1, 'repeated on never duplicates Fold-owned style');
    assert.match(ownedStyle()?.textContent || '', /display:\s*none\s*!important/);
    assert.equal(ownedStyle().textContent, '[class*="logoRow"]{display:none!important}');
    assert.equal(doc.querySelectorAll(selector).length, 1, 'the logo row is the only matching target');
    assert.equal(doc.querySelectorAll('[data-sidebar-toggle]').length, 1, 'Web keeps the sidebar toggle inside the hidden row');
    form.setStatus('loading');
    assert.equal(ownedStyle(), null, 'unready configuration fails open to native branding');
    form.setStatus('ready');
    assert.ok(ownedStyle(), 'a ready saved setting restores the style');
    await form.set('hideBrandEnabled', false);
    assert.equal(ownedStyle(), null, 'saving off restores the brand');
    assert.equal(foreignStyle.isConnected, true, 'Fold never removes another plugin style');
    assert.equal(collidingStyle.isConnected, true, 'even a matching CSS key does not confer ownership');
    form.acceptBrand(true);
    assert.ok(ownedStyle());
  } finally { dispose(); dom.window.close(); }
  assert.equal(ownedStyle(), null, 'unloading Fold removes its own style');
});

test('host changing region class while Activity is open restores native slot', async () => {
  const { slots, entries } = slotFixture();
  const form = settingsForm(true);
  const { doc, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots, sessions: {}, uiWorkspace: {}, configForms: configForms(form) }));
  try {
    assert.ok(doc.querySelector('[data-dsh-workspace-tabs]'));
    doc.querySelector('[data-view="activity"]').click();
    doc.querySelector('#workspaces').className = 'different_host_region';
    await flush();
    assert.equal(entries.has('sidebar.workspaces'), false);
    assert.equal(doc.querySelector('[data-dsh-workspace-tabs]'), null);
  } finally { dispose(); }
});

test('English host tabs have accessible localized names and decorative SVG icons', () => {
  const { slots } = slotFixture();
  const form = settingsForm(true);
  const { doc, dispose } = start(workspaceSidebar(), undefined, undefined, (win) => { win.document.documentElement.lang = 'en'; return { slots, sessions: {}, uiWorkspace: {}, configForms: configForms(form) }; });
  try {
    const buttons = [...doc.querySelectorAll('[data-dsh-workspace-tabs] button')];
    assert.deepEqual(buttons.map(button => button.getAttribute('aria-label')), ['工作区 / Workspaces', '活动 / Activity', '收藏 / Favorites']);
    assert.deepEqual(buttons.map(button => button.title), ['Workspaces', 'Activity', 'Favorites']);
    assert.ok(buttons.every(button => button.querySelector('svg[aria-hidden="true"] path') && button.textContent === ''), 'icon-only tabs preserve accessible labels');
  } finally { dispose(); }
});

test('invalid rc5 sidebar structure removes alternate slot instead of hiding native tree', async () => {
  const { slots, entries } = slotFixture();
  const form = settingsForm(true);
  const { doc, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots, sessions: {}, uiWorkspace: {}, configForms: configForms(form) }));
  try {
    assert.ok(doc.querySelector('[data-dsh-workspace-tabs]'));
    doc.querySelector('[data-view="activity"]').click();
    assert.equal(entries.has('sidebar.workspaces'), true);
    const extra = doc.createElement('div');
    extra.className = 'kB3qhq_regionArea';
    doc.querySelector('.kB3qhq_root').append(extra);
    await flush();
    assert.equal(entries.has('sidebar.workspaces'), false, 'a changed host shape restores the native singleton');
    assert.equal(doc.querySelector('[data-dsh-workspace-tabs]'), null);
  } finally { dispose(); }
});

test('workspace views require a verified native occupant, root singleton, and winning override', () => {
  const invalid = [
    ['missing native child markers', fixture => fixture.replaceNative([{ options: { name: 'sidebar.workspaces' }, registrant: 'Gb', locale: 'workspace', children: {} }])],
    ['foreign occupant', fixture => fixture.replaceNative([{ options: { name: 'sidebar.workspaces' }, registrant: 'other-plugin', locale: 'other', children: {} }])],
    ['multiple native occupants', fixture => fixture.replaceNative([...fixture.slots.entries('sidebar.workspaces'), ...fixture.slots.entries('sidebar.workspaces')])],
    ['non-root slot', fixture => { fixture.slots.spec = () => ({ kind: 'single', scope: 'workspace' }); }],
    ['non-single slot', fixture => { fixture.slots.spec = () => ({ kind: 'multi', scope: 'root' }); }],
    ['override loses winner', fixture => { fixture.slots.entriesOfSlot = name => fixture.slots.entries(name); }],
  ];
  for (const [description, invalidate] of invalid) {
    const fixture = slotFixture(); invalidate(fixture);
    const form = settingsForm(true);
    const { doc, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots: fixture.slots, sessions: {}, uiWorkspace: {}, configForms: configForms(form) }));
    try {
      if (description === 'override loses winner') doc.querySelector('[data-view="activity"]').click();
      assert.equal(doc.querySelector('[data-dsh-workspace-tabs]'), null, description);
      assert.equal(fixture.entries.has('sidebar.workspaces'), false, description);
      assert.ok(fixture.entries.has('plugins.bundle.config'), 'config registration stays independent from workspace override');
      assert.equal(doc.querySelector('#workspaces')?.textContent, 'Workspace and sessions');
    } finally { dispose(); }
  }
});

test('accepted three views keep native workspace slot until alternate selected and saved disable', async () => {
  const { slots, entries } = slotFixture();
  const form = settingsForm();
  const { doc, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots, sessions: {}, uiWorkspace: {}, configForms: configForms(form) }));
  try {
    assert.equal(doc.querySelector('[data-dsh-workspace-tabs]'), null);
    assert.equal(entries.has('sidebar.workspaces'), false);
    assert.equal(doc.querySelector('[data-dsh-workspace-tabs-toggle]'), null);
    form.accept(true);
    const tabs = doc.querySelector('[data-dsh-workspace-tabs]');
    assert.ok(tabs, 'a switch appears immediately above native workspace region');
    const css = doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]').textContent;
    assert.match(css, /\[data-dsh-workspace-tabs\]::before[^}]*transition:\s*transform/, 'selected thumb slides rather than replacing a rigid highlight');
    assert.match(css, /prefers-reduced-motion: reduce[^}]*data-dsh-workspace-tabs[^}]*transition:\s*none/s, 'reduced motion removes tab travel');
    assert.match(css, /kB3qhq_root\.kB3qhq_collapsed[^}]*data-dsh-workspace-tabs-row[^}]*display:\s*none/, 'native rail hides the owned tabs row rather than squeezing the three-tab switch');
    assert.equal(tabs.parentElement.nextElementSibling.id, 'workspaces');
    assert.equal(tabs.nextElementSibling, null, 'no tab-specific hide control follows the three equal tab cells');
    assert.deepEqual([...tabs.querySelectorAll('button')].map(button => button.dataset.view), ['workspace', 'activity', 'favorites']);
    assert.equal(tabs.children.length, 3, 'no decorative child may push the third grid tab onto a second row');
    assert.equal(entries.has('sidebar.workspaces'), false, 'Workspaces remains native');
    tabs.querySelector('[data-view="activity"]').click();
    assert.equal(entries.get('sidebar.workspaces')?.spec.priority, -100);
    tabs.querySelector('[data-view="favorites"]').click();
    assert.equal(entries.get('sidebar.workspaces')?.spec.priority, -100);
    tabs.querySelector('[data-view="workspace"]').click();
    assert.equal(entries.has('sidebar.workspaces'), false);
    form.accept(false);
    await flush();
    assert.equal(doc.querySelector('[data-dsh-workspace-tabs]'), null);
    assert.equal(entries.has('sidebar.workspaces'), false);
  } finally { dispose(); }
});

test('alternate workspace occupant renders real session rows and native pinned favorites', () => {
  const { slots, entries } = slotFixture();
  const form = settingsForm(true);
  const { doc, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots, sessions: {}, uiWorkspace: { openSession: () => {} }, configForms: configForms(form) }));
  const list = { phase: 'ready', ids: ['a', 'b'], byId: { a: { id: 'a', title: 'Draft proposal', updatedAt: 42, running: true }, b: { id: 'b', title: 'Reference notes', updatedAt: 40 } } };
  const data = { useSessions: () => list, useSessionStatus: () => new Map(), useWorkspaces: () => ({ items: [{ title: 'Sample Space', sessionIds: ['a','b'] }], pinnedSessionIds: ['b'], archivedSessionIds: [] }), wide: true };
  try {
    doc.querySelector('[data-view="activity"]').click();
    const activity = renderToStaticMarkup(React.createElement(entries.get('sidebar.workspaces').component, data));
    assert.match(activity, /Draft proposal/);
    assert.match(activity, /Reference notes/);
    assert.match(activity, /Sample Space/);
    assert.match(activity, /运行中|Running/);
    assert.match(activity, /aria-label="Draft proposal · Sample Space · 运行中"/, 'screen-reader button name must announce its status');
    assert.match(activity, /data-host-state-dot="ongoing"/, 'running state uses the official host StateDot primitive');
    const css = doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]').textContent;
    assert.match(css, /\[data-dsh-workspace-view\]/);
    assert.match(css, /\.dsh-nav-fold-session-main:focus-visible/, 'focus follows the actual open button, not the row wrapper');
    assert.match(css, /\.dsh-nav-fold-session-subtitle\s*\{[^}]*color:\s*color-mix\(/, 'subtitle must adapt to both theme foregrounds rather than #888 on white');
    assert.match(css, /\.dsh-nav-fold-empty\s*\{[^}]*color:\s*color-mix\(/);
    assert.match(css, /\[data-dsh-workspace-view\][^}]*animation:\s*dshWorkspaceEnter/, 'alternate content should ease in without animating native tree');
    assert.match(css, /prefers-reduced-motion: reduce[^}]*\[data-dsh-workspace-view\][^}]*animation:\s*none/s);
    doc.querySelector('[data-view="favorites"]').click();
    const favorites = renderToStaticMarkup(React.createElement(entries.get('sidebar.workspaces').component, data));
    assert.match(favorites, /Reference notes/);
    assert.doesNotMatch(favorites, /Draft proposal/);
    const pending = renderToStaticMarkup(React.createElement(entries.get('sidebar.workspaces').component, { ...data, useSessions: () => ({ phase: 'pending', ids: [], byId: {} }) }));
    assert.match(pending, /正在加载会话|Loading/);
    assert.doesNotMatch(pending, /暂无收藏会话|No pinned sessions/, 'loading should not look like confirmed emptiness');
  } finally { dispose(); }
});

test('Activity inherits running subagent status from rc5 projection catalog', () => {
  const { client, dispose } = start();
  const list = { phase: 'ready', ids: ['parent', 'recent'], byId: { parent: { id: 'parent', title: 'Delegated work', running: false, updatedAt: 1 }, recent: { id: 'recent', title: 'Just opened', running: false, updatedAt: 99 } }, projectionsBySession: { parent: { values: { subagentCatalog: [{ id: 'child-not-in-byId' }] } } } };
  const statuses = new Map([['child-not-in-byId', { running: true }]]);
  const result = client.__test__.selectWorkspaceViews(list, statuses, {}, new Set());
  assert.equal(result.activity[0].id, 'parent');
  assert.equal(result.activity[0].kind, 'running');
  dispose();
});

test('Activity caps only recent rows while Favorites retains native pins beyond that cap', () => {
  const { client, dispose } = start();
  const ids = Array.from({ length: 24 }, (_, index) => `s${index}`);
  const byId = Object.fromEntries(ids.map((id, index) => [id, { id, title: id, updatedAt: 24 - index, running: id === 's23' }]));
  const list = { ids, byId, phase: 'ready' };
  const views = client.__test__.selectWorkspaceViews(list, new Map(), { pinnedSessionIds: ['s22'] }, new Set());
  assert.equal(views.activity.length, 21, '20 recent plus the active session are visible');
  assert.ok(views.activity.some(row => row.id === 's23' && row.kind === 'running'));
  assert.deepEqual(Array.from(views.favorites, row => row.id), ['s22']);
  dispose();
});

test('Activity saved preferences reject unknown fields, unsafe colors and malformed data', () => {
  const { client, dispose } = start();
  try {
    const parse = client.__test__.parseActivityPreferences;
    assert.equal(typeof parse, 'function');
    assert.deepEqual(JSON.parse(JSON.stringify(parse('{bad'))), {});
    const result = parse(JSON.stringify({ version: 1, sessions: {
      a: { top: true, quiet: true, color: 'blue', evil: 1 },
      b: { top: 'true', quiet: 1, color: 'url(javascript:alert(1))' },
      c: { color: 'unknown' },
    } }));
    assert.deepEqual(JSON.parse(JSON.stringify(result)), { a: { top: true, quiet: true, color: 'blue' } });
    assert.deepEqual(JSON.parse(JSON.stringify(parse(JSON.stringify({ version: 999, sessions: { a: { top: true } } })))), {});
  } finally { dispose(); }
});

test('Activity reorder uses one replace write and visible drag feedback', () => {
  const source = fs.readFileSync(path, 'utf8');
  assert.match(source, /const replaceActivityPreferences = \(next, resolve\)/);
  assert.match(source, /pendingRef\.current\.push\(\{ replace: next, reorder: true/);
  assert.match(source, /replaceActivityPreferences\(replacement\)/);
  assert.match(source, /data-activity-dragging/);
  assert.match(source, /data-activity-drop-position/);
  assert.match(source, /data-activity-drop-position/);
  assert.match(source, /data-activity-drop-position="after"/);
  assert.match(source, /data-activity-dragging=\"true\"\] \{ opacity: 1; background:/);
  assert.match(source, /data-activity-dragging=\"true\"\] > \* \{ visibility: hidden; \}/);
  assert.match(source, /const animateActivityReorder/);
  assert.match(source, /transition = 'transform 220ms/);
  assert.match(source, /data-activity-kind/);
  assert.match(source, /rows\.filter\(\(row\) => Boolean\(row\.top\) === top\)/);
  assert.doesNotMatch(source, /activityKind !== target\.dataset\.activityKind/);
});

test('Activity row background transitions are CSS-only and low-cost', () => {
  const source = fs.readFileSync(path, 'utf8');
  assert.match(source, /transition: background-color 220ms cubic-bezier/);
  assert.doesNotMatch(source, /requestAnimationFrame.*background/);
});

test('Activity supports modifier multi-select and grouped drag reorder', () => {
  const source = fs.readFileSync(path, 'utf8');
  assert.match(source, /event\.metaKey \|\| event\.ctrlKey \|\| event\.shiftKey/);
  assert.match(source, /selectedActivityIds/);
  assert.match(source, /next\.splice\(at, 0, \.\.\.moving\)/);
  assert.match(source, /onActivitySelect: selected === 'activity'/);
});

test('Activity exposes relative timestamps that hand off smoothly to row actions', () => {
  const source = fs.readFileSync(path, 'utf8');
  assert.match(source, /formatActivityTime\(row\.updatedAt, english\)/);
  assert.match(source, /dsh-nav-fold-session-time/);
  assert.match(source, /session:hover \.dsh-nav-fold-session-time/);
  assert.match(source, /position: absolute; right: 8px; bottom: 7px/);
  assert.match(source, /\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session-main \{ position: static;/);
  assert.match(source, /transition: opacity 150ms ease, transform 220ms cubic-bezier/);
  assert.match(source, /prefers-reduced-motion: reduce[^}]*dsh-nav-fold-session-time/s);
});

test('Activity rows expose drag/drop wiring and an empty top drop zone', () => {
  const source = fs.readFileSync(path, 'utf8');
  assert.match(source, /onActivityReorder: selected === 'activity' \? reorderActivity : undefined/);
  assert.match(source, /data-activity-top-dropzone/);
  assert.match(source, /event\.clientY > event\.currentTarget\.getBoundingClientRect\(\)\.top/);
  assert.match(source, /onDrop: selected === 'activity'/);
});

test('Activity order preferences parse safely while live status outranks manual order', () => {
  const { client, dispose } = start();
  try {
    const parse = client.__test__.parseActivityPreferences;
    const parsed = parse(JSON.stringify({ version: 1, sessions: {
      first: { order: 2 }, second: { order: 0 }, urgent: { order: 9 }, top: { top: true, order: 1 },
    } }));
    assert.deepEqual(JSON.parse(JSON.stringify(parsed)), { first: { order: 2 }, second: { order: 0 }, urgent: { order: 9 }, top: { top: true, order: 1 } });
    const ids = ['first', 'second', 'urgent', 'top'];
    const byId = Object.fromEntries(ids.map((id, index) => [id, { id, updatedAt: 10 - index }]));
    const result = client.__test__.selectWorkspaceViews({ ids, byId }, new Map([['urgent', { pendingInteraction: { kind: 'approval' } }]]), {}, new Set(), 20, parsed);
    assert.deepEqual(result.activity.map(row => row.id), ['top', 'urgent', 'second', 'first']);
  } finally { dispose(); }
});

test('Activity completion sort orders sessions by last update and missing times last', () => {
  const { client, dispose } = start();
  try {
    const ids = ['missing', 'old', 'new'];
    const byId = {
      missing: { id: 'missing' },
      old: { id: 'old', updatedAt: 100 },
      new: { id: 'new', updatedAt: 200 },
    };
    const result = client.__test__.selectWorkspaceViews({ ids, byId }, new Map(), {}, new Set(), 20, {}, null, new Set(), 'completion');
    assert.deepEqual(result.activity.map(row => row.id), ['new', 'old', 'missing']);
    assert.equal(result.activity.length, 3, 'completion sort bypasses the recent-session cap');
  } finally { dispose(); }
});

test('Activity completion sort exposes triple-click trigger and transient notice', () => {
  const source = fs.readFileSync(path, 'utf8');
  assert.match(source, /activityTabClickCount === 3/);
  assert.match(source, /dsh-nav-fold:activity-completion-sort/);
  assert.match(source, /Sorted by last update/);
  assert.match(source, /dsh-nav-fold-activity-sort-note/);
  assert.match(source, /Manual dragging exits the transient triple-click sort/);
  assert.match(source, /Promote the entire displayed snapshot/);
  assert.match(source, /for \(const item of rows\) consumedOrderRef\.current\.delete/);
  assert.match(source, /setActivitySortMode\('default'\)/);
});

test('Activity consumes manual order after a session becomes active and then recent', () => {
  const { client, dispose } = start();
  try {
    const ids = ['manual', 'newer', 'active'];
    const byId = {
      manual: { id: 'manual', updatedAt: 10 },
      newer: { id: 'newer', updatedAt: 30 },
      active: { id: 'active', updatedAt: 20 },
    };
    const prefs = client.__test__.parseActivityPreferences(JSON.stringify({ version: 1, sessions: {
      manual: { order: 0 }, active: { order: 1 }, newer: { order: 2 },
    } }));
    const consumed = new Set(['active']);
    const running = client.__test__.selectWorkspaceViews({ ids, byId }, new Map([['active', { running: true }]]), {}, new Set(), 20, prefs, null, consumed);
    assert.equal(running.activity[0].id, 'active', 'running status outranks old manual position');
    const recent = client.__test__.selectWorkspaceViews({ ids, byId }, new Map(), {}, new Set(), 20, prefs, null, consumed);
    assert.deepEqual(recent.activity.map(row => row.id), ['newer', 'active', 'manual'], 'consumed order falls back to natural recent order');
  } finally { dispose(); }
});

test('new Activity sessions keep default status order after manual sorting', () => {
  const { client, dispose } = start();
  try {
    const ids = ['manual', 'newer'];
    const byId = { manual: { id: 'manual', updatedAt: 1 }, newer: { id: 'newer', updatedAt: 9 } };
    const prefs = { version: 1, sessions: { manual: { order: 0 } } };
    const result = client.__test__.selectWorkspaceViews({ ids, byId }, new Map(), {}, new Set(), 20, client.__test__.parseActivityPreferences(JSON.stringify(prefs)));
    assert.deepEqual(result.activity.map(row => row.id), ['newer', 'manual']);
  } finally { dispose(); }
});

test('Activity HEX parser accepts strict six-digit values and rejects unsafe custom data', () => {
  const { client, dispose } = start();
  try {
    const { normalizeActivityHex, parseActivityCustomColor, parseActivityPreferences } = client.__test__;
    assert.equal(normalizeActivityHex('#c68ae2'), '#C68AE2');
    for (const unsafe of ['#FFF', '#11223344', ' #112233', '#112233 ', 'url(x)', 'var(--color)', 123, null]) {
      assert.equal(normalizeActivityHex(unsafe), null, `reject ${String(unsafe)}`);
    }
    const raw = JSON.stringify({ version: 1, customColor: '#c68ae2', sessions: {
      a: { color: '#c68ae2', quiet: true }, b: { color: 'url(x)', top: true }, c: { color: '#11223344' }, d: { color: 'green' },
    } });
    assert.equal(parseActivityCustomColor(raw), '#C68AE2');
    assert.deepEqual(JSON.parse(JSON.stringify(parseActivityPreferences(raw))), {
      a: { quiet: true, color: '#C68AE2' }, b: { top: true }, d: { color: 'green' },
    });
    assert.equal(parseActivityCustomColor(JSON.stringify({ version: 1, customColor: 'url(x)', sessions: {} })), null);
    assert.equal(parseActivityCustomColor(JSON.stringify({ version: 2, customColor: '#112233', sessions: {} })), null);
    assert.equal(parseActivityCustomColor('{invalid'), null);
  } finally { dispose(); }
});

test('Activity top pin is separate from Favorites and bypasses the recent cap', () => {
  const { client, dispose } = start();
  try {
    const ids = Array.from({ length: 24 }, (_, i) => `s${i}`);
    const byId = Object.fromEntries(ids.map((id, i) => [id, { id, title: id, updatedAt: 24 - i }]));
    const result = client.__test__.selectWorkspaceViews({ ids, byId }, new Map(), { pinnedSessionIds: ['s22'] }, new Set(), 20, { s23: { top: true } });
    assert.equal(result.activity[0].id, 's23');
    assert.equal(result.activity.length, 21, '20 ordinary recent rows plus top-pinned item');
    assert.equal(result.activity[0].top, true);
    assert.deepEqual(result.favorites.map(row => row.id), ['s22']);
  } finally { dispose(); }
});

test('Activity Quiet icon uses a rounded filled crescent geometry', () => {
  const source = fs.readFileSync(path, 'utf8');
  assert.match(source, /M12\.8 11\.2C10\.5 13\.3/);
  assert.match(source, /fill: currentColor; stroke: currentColor/);
  assert.match(source, /stroke-linecap: round/);
});

test('Activity Quiet keeps real running rank and unchanged recent cap without falsifying Host status', () => {
  const { client, dispose } = start();
  try {
    const ids = ['busy', 'a', 'b'];
    const byId = { busy: { id: 'busy', running: true, updatedAt: 1 }, a: { id: 'a', updatedAt: 3 }, b: { id: 'b', updatedAt: 2 } };
    const list = { ids, byId };
    const statuses = new Map([['busy', { running: true }]]);
    const quiet = client.__test__.selectWorkspaceViews(list, statuses, {}, new Set(), 2, { busy: { quiet: true } });
    assert.deepEqual(quiet.activity.map(row => row.id), ['busy', 'a', 'b'], 'Quiet dims in place instead of dropping a running conversation');
    const capped = client.__test__.selectWorkspaceViews(list, statuses, {}, new Set(), 1, { busy: { quiet: true } });
    assert.deepEqual(capped.activity.map(row => row.id), ['busy', 'a'], 'ordinary recent cap is unchanged');
    assert.equal(statuses.get('busy').running, true);
    const top = client.__test__.selectWorkspaceViews(list, statuses, {}, new Set(), 2, { busy: { quiet: true, top: true } });
    assert.deepEqual(top.activity.map(row => row.id), ['busy', 'a', 'b']);
    assert.equal(top.activity[0].kind, 'running', 'real status remains available');
    assert.equal(top.activity[0].quiet, true);
  } finally { dispose(); }
});

test('Activity uses host completionUnread without inventing unread for idle sessions', () => {
  const { client, dispose } = start();
  const list = { ids: ['done', 'idle'], byId: { done: { id: 'done', title: 'Done', running: false }, idle: { id: 'idle', title: 'Idle', completionUnread: true, running: false } } };
  const statuses = new Map([['done', { running: false, completionUnread: true }], ['idle', { running: false, completionUnread: false }]]);
  const result = client.__test__.selectWorkspaceViews(list, statuses, {}, new Set());
  assert.equal(result.activity.find(row => row.id === 'done').kind, 'unread');
  assert.equal(result.activity.find(row => row.id === 'idle').kind, 'recent');
  dispose();
});

test('Activity browse holds opened unread rows in place without changing true kinds or urgent ranks', () => {
  const { client, dispose } = start();
  try {
    const ids = ['a', 'b', 'c', ...Array.from({ length: 22 }, (_, i) => `recent${i}`)];
    const list = { ids, byId: Object.fromEntries(ids.map((id, i) => [id, { id, title: id, updatedAt: i < 3 ? 30 - i : 1000 - i }])) };
    const statuses = new Map(['a', 'b', 'c'].map(id => [id, { completionUnread: true }]));
    const workspaces = { pinnedSessionIds: ['b'] };
    const select = (hold, prefs = {}) => client.__test__.selectWorkspaceViews(list, statuses, workspaces, new Set(), 2, prefs, hold);
    const initial = select();
    assert.deepEqual(Array.from(initial.activity, row => row.id), ['a', 'b', 'c', 'recent0', 'recent1']);
    const order = initial.activity.map(row => row.id);
    statuses.set('a', { completionUnread: false });
    let held = select({ ids: new Set(['a']), order });
    assert.deepEqual(Array.from(held.activity, row => row.id), ['a', 'b', 'c', 'recent0', 'recent1']);
    assert.equal(held.activity[0].kind, 'recent', 'Host read state updates immediately even while position holds');
    statuses.set('b', { completionUnread: false });
    held = select({ ids: new Set(['a', 'b']), order });
    assert.deepEqual(Array.from(held.activity, row => row.id), ['a', 'b', 'c', 'recent0', 'recent1']);
    assert.deepEqual(Array.from(held.activity.slice(0, 3), row => row.kind), ['recent', 'recent', 'unread']);
    assert.deepEqual(Array.from(select().activity, row => row.id), ['c', 'recent0', 'recent1'], 'new browse recomputes true rank and recent cap');
    statuses.set('b', { pendingInteraction: { kind: 'approval' } });
    assert.deepEqual(Array.from(select({ ids: new Set(['a', 'b']), order }).activity.slice(0, 3), row => row.id), ['b', 'a', 'c'], 'new approval outranks held rows');
    statuses.set('a', { running: true });
    assert.deepEqual(Array.from(select({ ids: new Set(['a', 'b']), order }).activity.slice(0, 3), row => row.id), ['b', 'a', 'c'], 'new work uses real running rank');
    assert.equal(select({ ids: new Set(['a', 'b']), order }, { recent21: { top: true } }).activity[0].id, 'recent21', 'explicit top placement always wins');
    assert.deepEqual(Array.from(select().favorites, row => row.id), ['b'], 'native Favorites never gets a browse hold');
  } finally { dispose(); }
});

test('workspace activity keeps real states while favorites follows native pins', () => {
  const { client, dispose } = start();
  const ids = ['waiting', 'running', 'unread', 'recent', 'favorite', 'archived', 'blank', 'child'];
  const byId = Object.fromEntries(ids.map((id, index) => [id, { id, title: id, updatedAt: id === 'recent' ? 999 : ids.length - index, running: id === 'running', origin: id === 'child' ? 'subagent' : 'user', blank: id === 'blank' }]));
  const list = { ids, byId, phase: 'ready' };
  const statuses = new Map([['waiting', { pendingInteraction: { kind: 'approval' }, running: true }], ['running', { running: true }], ['recent', { pendingInteraction: { kind: 'tool' }, running: false }]]);
  const workspaces = { items: [{ path: '/tmp/Project', sessionIds: ids }], pinnedSessionIds: ['favorite'], archivedSessionIds: ['archived'] };
  const result = client.__test__.selectWorkspaceViews(list, statuses, workspaces, new Set(['unread']));
  assert.deepEqual(Array.from(result.activity, row => row.id), ['waiting', 'running', 'unread', 'recent', 'favorite']);
  assert.deepEqual(Array.from(result.activity.slice(0, 3), row => row.kind), ['waiting', 'running', 'unread']);
  assert.equal(result.activity.find(row => row.id === 'recent').kind, 'recent', 'non-visible host pending kinds are not waiting');
  assert.deepEqual(Array.from(result.favorites, row => row.id), ['favorite']);
  assert.equal(result.activity[0].workspace, 'Project');
  dispose();
});

test('accepted workspace views are independent of global folding and have no quick toggle', () => {
  const { slots } = slotFixture();
  const form = settingsForm();
  const { doc, dom, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots, sessions: {}, uiWorkspace: {}, configForms: configForms(form) }));
  const nav = doc.querySelector('nav');
  const fold = nav.querySelector('[data-sidebar-nav-toggle]');
  assert.equal(doc.querySelector('[data-dsh-workspace-tabs-toggle]'), null);
  assert.equal(dom.window.localStorage.getItem('dsh-nav-fold:workspace-tabs'), null);
  assert.equal(nav.dataset.sidebarNavCollapsed, 'true');
  form.accept(true);
  assert.ok(doc.querySelector('[data-dsh-workspace-tabs]'));
  assert.equal(nav.dataset.sidebarNavCollapsed, 'true', 'workspace setting never changes fold state');
  fold.click();
  assert.equal(nav.dataset.sidebarNavCollapsed, 'false');
  assert.ok(doc.querySelector('[data-dsh-workspace-tabs]'), 'fold state does not disable workspace views');
  form.accept(false);
  assert.equal(doc.querySelector('[data-dsh-workspace-tabs]'), null);
  assert.equal(nav.dataset.sidebarNavCollapsed, 'false', 'disabling views never changes fold state');
  assert.equal(dom.window.localStorage.getItem('dsh-nav-fold:workspace-tabs'), null);
  assert.equal(nav.nextElementSibling?.id, 'workspaces', 'workspace region remains in the native root');
  assert.equal(doc.querySelector('#workspaces')?.textContent, 'Workspace and sessions');
  dispose();
});

test('collapse is a keyboard-accessible icon strip scoped to global nav; workspace remains intact', () => {
  const { doc, dom, dispose } = start();
  const nav = doc.querySelector('nav');
  const toggle = nav.querySelector('button[data-sidebar-nav-toggle]');
  assert.ok(toggle);
  assert.equal(toggle.type, 'button');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.ok(toggle.getAttribute('aria-label'));
  assert.equal(nav.dataset.sidebarNavCollapsed, 'true');
  assert.equal(nav.nextElementSibling.id, 'workspaces');
  assert.equal(nav.querySelectorAll('button[class*="panelRow"]').length, 2);
  assert.equal(nav.querySelector('button[class*="panelRow"]').getAttribute('aria-label'), 'Plugins');
  const css = doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]').textContent;
  assert.match(css, /data-sidebar-nav-collapsed="true"\][^{]*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(auto-fit,\s*36px\)/, 'wrapped rows must share column origins instead of centering each flex line');
  assert.doesNotMatch(css, /overflow-x:\s*auto/);
  assert.match(css, /panelTitle/);
  assert.match(css, /panelGlyph/);
  assert.match(css, /data-sidebar-nav-collapsed="true"\][^{]*\[class\*="panelUnpin"\]\s*\{[^}]*display:\s*none/, 'folded rows must hide the host unpin control that covers the 36px icon');
  assert.match(css, /data-sidebar-nav-collapsed/);
  toggle.click();
  assert.equal(nav.dataset.sidebarNavCollapsed, 'false');
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(dom.window.localStorage.getItem('dsh-sidebar-nav-collapse'), 'expanded');
  dispose();
});

test('both states share a full-width slim bottom line with a legible SVG icon', () => {
  const { doc, dispose } = start();
  const nav = doc.querySelector('nav');
  const toggle = nav.querySelector('[data-sidebar-nav-toggle]');
  const css = doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]').textContent;
  assert.match(css, /nav\[class\*="panelList"\]\[data-sidebar-nav-collapsed\][^{]*\{[^}]*position:\s*relative;[^}]*padding-bottom:\s*24px/);
  assert.match(css, /align-content:\s*start/, 'wrapped rows must not stretch while nav height animates');
  assert.match(css, /\[data-sidebar-nav-toggle\][^{]*\{[^}]*position:\s*absolute;[^}]*bottom:\s*0;[^}]*left:\s*0;[^}]*width:\s*100%;[^}]*height:\s*24px/);
  assert.match(css, /\[data-sidebar-nav-toggle\][^{]*\{[^}]*border:\s*0;[^}]*background:\s*transparent/);
  assert.match(css, /\[data-sidebar-nav-toggle\]::before[^}]*\{/);
  assert.match(css, /\[data-sidebar-nav-toggle\]::after[^}]*\{/);
  assert.match(css, /\[data-sidebar-nav-toggle\]\s+svg[^{]*\{[^}]*width:\s*14px;[^}]*height:\s*14px/);
  assert.match(css, /mask-image:\s*linear-gradient/, 'line ends fade instead of cutting off');
  assert.match(css, /height:\s*0\.5px;[^}]*opacity:\s*\.16/, 'separator should be thinner and more subdued');
  assert.match(css, /\[data-sidebar-nav-toggle\]:hover::after\s*\{\s*opacity:\s*\.3/, 'hover must not make the divider heavy');
  assert.match(css, /@keyframes\s+sidebarBreathe/, 'arrow breathes in both states');
  assert.match(css, /prefers-reduced-motion:\s*reduce[^}]*animation:\s*none/, 'reduced motion stops breathing');
  assert.equal(nav.lastElementChild, toggle, 'visual bottom toggle should also be last in keyboard focus order');
  assert.equal(toggle.querySelector('svg')?.getAttribute('aria-hidden'), 'true');
  const closedPath = toggle.querySelector('path')?.getAttribute('d');
  toggle.click();
  assert.equal(nav.querySelectorAll('[data-sidebar-nav-toggle]').length, 1);
  assert.notEqual(toggle.querySelector('path')?.getAttribute('d'), closedPath);
  assert.equal(nav.nextElementSibling.id, 'workspaces');
  dispose();
});

test('divider optics lift only collapsed visual contents while preserving the toggle hit region', () => {
  const { doc, dispose } = start();
  try {
    const nav = doc.querySelector('nav');
    const toggle = nav.querySelector('[data-sidebar-nav-toggle]');
    const css = doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]').textContent;
    const opticalRule = css.match(/nav\[class\*="panelList"\]\[data-sidebar-nav-collapsed="true"\]\s*>\s*\[data-sidebar-nav-toggle\]::before,\s*nav\[class\*="panelList"\]\[data-sidebar-nav-collapsed="true"\]\s*>\s*\[data-sidebar-nav-toggle\]::after,\s*nav\[class\*="panelList"\]\[data-sidebar-nav-collapsed="true"\]\s+\[data-sidebar-toggle-center\]\s*\{([^}]*)\}/)?.[1];
    // Screenshot pixels are 2× CSS pixels: -4px CSS shifts the visible mark about 8 screenshot pixels.
    assert.match(opticalRule, /transform:\s*translateY\(-4px\)\s*;/);
    assert.match(css, /nav\[class\*="panelList"\]\[data-sidebar-nav-collapsed\][^{]*\{[^}]*padding-bottom:\s*24px/);
    assert.match(css, /\[data-sidebar-nav-toggle\][^{]*\{[^}]*bottom:\s*0;[^}]*height:\s*24px/);
    assert.doesNotMatch(css, /nav\[class\*="panelList"\]\[data-sidebar-nav-collapsed="false"\][^{]*\{[^}]*translateY\(-4px\)/);
    assert.equal(nav.dataset.sidebarNavCollapsed, 'true');
    toggle.click();
    assert.equal(nav.dataset.sidebarNavCollapsed, 'false');
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  } finally { dispose(); }
});

test('compact Fold nav removes native spacing without shrinking its icon rows or arrow', () => {
  const { doc, dispose } = start();
  try {
    const nav = doc.querySelector('nav');
    const css = doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]').textContent;
    const collapsed = css.match(/nav\[class\*="panelList"\]\[data-sidebar-nav-collapsed="true"\]\s*\{([^}]*)\}/)?.[1];
    assert.equal(nav.dataset.sidebarNavCollapsed, 'true');
    assert.match(collapsed, /margin-bottom:\s*0(?:px)?\s*;/, 'override the 8px native margin shared by rc1 and rc5');
    assert.match(collapsed, /grid-template-columns:\s*repeat\(auto-fit,\s*36px\)/, 'icons wrap without shifting column origins');
    assert.match(css, /nav\[class\*="panelList"\]\[data-sidebar-nav-collapsed\][^{]*\{[^}]*padding-bottom:\s*24px/);
    assert.match(css, /\[data-sidebar-nav-toggle\][^{]*\{[^}]*height:\s*24px/);
    assert.match(css, /button\[class\*="panelRow"\][^{]*\{[^}]*width:\s*36px;\s*min-width:\s*36px/);
    assert.equal(nav.querySelector('[data-sidebar-nav-toggle]').getAttribute('aria-expanded'), 'false');
    assert.equal(nav.nextElementSibling.id, 'workspaces');
  } finally { dispose(); }
});

test('startup never subscribes to ResizeObserver; native grid owns sidebar width', () => {
  let created = 0;
  const { doc, dispose } = start(navigation(), undefined, undefined, win => {
    win.ResizeObserver = class { constructor() { created++; } observe() {} unobserve() {} disconnect() {} };
  });
  assert.equal(created, 0, 'layout observers on plugin startup must not contribute to loading starvation');
  const css = doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]').textContent;
  assert.match(css, /grid-template-columns:\s*repeat\(auto-fit,\s*36px\)/);
  assert.match(css, /justify-content:\s*space-evenly/);
  dispose();
});

test('hover label uses CSS max-width to follow sidebar changes without JavaScript observation', () => {
  const { doc, dom, dispose } = start(navigation('A long panel name'));
  const nav = doc.querySelector('nav'), button = nav.querySelector('[data-sidebar-nav-toggle]');
  for (const label of button.querySelectorAll('[data-sidebar-label]')) label.getBoundingClientRect = () => ({ width: 180 });
  nav.querySelector('[aria-label="A long panel name"]').dispatchEvent(new dom.window.MouseEvent('pointerover', { bubbles: true }));
  assert.equal(button.querySelector('[data-sidebar-toggle-center]').style.width, '196px');
  const css = doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]').textContent;
  assert.match(css, /max-width:\s*calc\(100% - 32px\)/);
  dispose();
});

test('toggle animates icon placement and bar travel, cancels fast reversals, respects reduced motion', () => {
  const { doc, dom, dispose } = start();
  const nav = doc.querySelector('nav');
  const rows = [...nav.querySelectorAll('[class*="panelRow"]')];
  const currentHeight = () => nav.dataset.sidebarNavCollapsed === 'true' ? 80 : 160;
  const getStyle = dom.window.getComputedStyle.bind(dom.window);
  dom.window.getComputedStyle = el => el === nav ? { height: `${currentHeight()}px` } : getStyle(el);
  nav.getBoundingClientRect = () => ({ left: 0, top: 0, width: 180, height: currentHeight() });
  rows.forEach((row, index) => { row.getBoundingClientRect = () => nav.dataset.sidebarNavCollapsed === 'true' ? { left: index * 40, top: 0 } : { left: 0, top: index * 40 }; });
  dom.window.matchMedia = () => ({ matches: false });
  const played = [];
  let canceled = 0;
  dom.window.Element.prototype.animate = function (frames, options) {
    played.push({ element: this, frames, options });
    return { cancel() { canceled++; } };
  };
  const toggle = nav.querySelector('[data-sidebar-nav-toggle]');
  toggle.click();
  assert.equal(nav.dataset.sidebarNavCollapsed, 'false');
  assert.deepEqual(Array.from(played.find(item => item.element === nav).frames, frame => frame.height), ['80px', '160px']);
  assert.equal(played.find(item => item.element === rows[1]).frames[0].transform, 'translate(40px, -40px)');
  const firstCount = played.length;
  toggle.click();
  assert.equal(nav.dataset.sidebarNavCollapsed, 'true');
  assert.equal(canceled, firstCount);
  dom.window.matchMedia = () => ({ matches: true });
  toggle.click();
  assert.equal(nav.dataset.sidebarNavCollapsed, 'false');
  assert.equal(played.length, firstCount * 2);
  dispose();
});

test('host title restoration cannot create an observer feedback loop', async () => {
  let Native, deliveries = 0, capped = false;
  const { doc, dom, dispose } = start(navigation(), undefined, undefined, win => {
    Native = win.MutationObserver;
    win.MutationObserver = class extends Native { constructor(callback) { super(records => { if (++deliveries > 24) { capped = true; this.disconnect(); return; } callback(records); }); } };
  });
  const nav = doc.querySelector('nav'), row = nav.querySelector('[class*="panelRow"]');
  const peer = new Native(() => { if (!row.hasAttribute('title')) row.title = 'Host hint'; });
  peer.observe(row, { attributes: true, attributeFilter: ['title'] });
  try {
    row.title = 'Host hint';
    nav.insertAdjacentHTML('beforeend', panel('Future'));
    await flush();
    assert.equal(capped, false, 'title ownership must not starve the event loop');
    assert.ok(deliveries < 5);
    peer.disconnect();
    row.title = 'Updated host hint';
    row.dispatchEvent(new dom.window.MouseEvent('pointerover', { bubbles: true }));
    assert.equal(row.hasAttribute('title'), false, 'suppress native hint on actual hover without continuously policing title');
    nav.querySelector('[data-sidebar-nav-toggle]').click();
    assert.equal(row.title, 'Updated host hint');
  } finally { peer.disconnect(); dispose(); }
});

test('host rejecting the injected toggle falls back to native nav instead of reinjecting forever', async () => {
  let Native, deliveries = 0, capped = false;
  const { doc, dispose } = start(navigation(), undefined, undefined, win => {
    Native = win.MutationObserver;
    win.MutationObserver = class extends Native { constructor(callback) { super(records => { if (++deliveries > 24) { capped = true; this.disconnect(); return; } callback(records); }); } };
  });
  const nav = doc.querySelector('nav');
  const peer = new Native(() => nav.querySelector('[data-sidebar-nav-toggle]')?.remove());
  peer.observe(nav, { childList: true });
  try {
    nav.querySelector('[data-sidebar-nav-toggle]').remove();
    await flush();
    assert.equal(capped, false, 'a rejected control must not be reinserted in an endless microtask loop');
    assert.equal(nav.querySelector('[data-sidebar-nav-toggle]'), null);
    assert.equal(nav.hasAttribute('data-sidebar-nav-collapsed'), false);
    assert.equal(nav.querySelector('[class*="panelRow"]').draggable, false);
  } finally { peer.disconnect(); dispose(); }
});

test('repeated host row replacement cannot continually reinject the removed control', async () => {
  let Native, deliveries = 0, capped = false;
  const { doc, dispose } = start(navigation(), undefined, undefined, win => {
    Native = win.MutationObserver;
    win.MutationObserver = class extends Native { constructor(callback) { super(records => { if (++deliveries > 24) { capped = true; this.disconnect(); return; } callback(records); }); } };
  });
  const nav = doc.querySelector('nav');
  let replacements = 0;
  const peer = new Native(() => {
    if (nav.querySelector(':scope > [data-sidebar-nav-toggle]')) {
      replacements++;
      nav.replaceChildren(...[...nav.querySelectorAll(':scope > button[class*="panelRow"]')].map(row => row.cloneNode(true)));
    }
  });
  peer.observe(nav, { childList: true });
  try {
    nav.append(doc.createElement('span'));
    const deadline = Date.now() + 500;
    while ((nav.querySelector('[data-sidebar-nav-toggle]') || nav.hasAttribute('data-sidebar-nav-collapsed')) && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    // After native ownership wins, observe another tick to catch unwanted reinjection.
    await new Promise(resolve => setTimeout(resolve, 60));
    assert.equal(capped, false);
    assert.ok(replacements <= 2, 'a host that owns the row list must not be fought indefinitely');
    assert.equal(nav.querySelector('[data-sidebar-nav-toggle]'), null);
    assert.equal(nav.hasAttribute('data-sidebar-nav-collapsed'), false);
  } finally { peer.disconnect(); dispose(); }
});

test('unrelated conversation mutations do not rescan or rewrite global navigation', async () => {
  const { doc, dispose } = start();
  const query = doc.querySelectorAll.bind(doc); let scans = 0;
  doc.querySelectorAll = selector => { if (selector === 'nav[class*="panelList"]') scans++; return query(selector); };
  const conversation = doc.createElement('div'); conversation.setAttribute('aria-label', 'Conversation');
  doc.body.append(conversation); conversation.append(doc.createElement('p')); conversation.setAttribute('aria-label', 'Reply');
  await flush();
  assert.equal(scans, 0);
  dispose();
});

test('disposing with a queued navigation sync cannot recreate controls', async () => {
  const { doc, dispose } = start();
  doc.querySelector('nav').insertAdjacentHTML('beforeend', panel('Queued'));
  await Promise.resolve();
  dispose();
  await flush();
  assert.equal(doc.querySelector('[data-sidebar-nav-toggle]'), null);
  assert.equal(doc.querySelector('nav').hasAttribute('data-sidebar-nav-collapsed'), false);
});

test('persistent choice, future panel entries and sidebar remount keep same state', async () => {
  const { doc, dom, dispose } = start();
  const nav = doc.querySelector('nav');
  nav.querySelector('[data-sidebar-nav-toggle]').click();
  nav.insertAdjacentHTML('beforeend', panel('Future plugin'));
  await flush();
  assert.equal(nav.lastElementChild, nav.querySelector('[data-sidebar-nav-toggle]'));
  assert.equal(nav.dataset.sidebarNavCollapsed, 'false');
  assert.equal(nav.querySelectorAll('[data-sidebar-nav-toggle]').length, 1);
  nav.outerHTML = navigation('New plugin').replace('<div id="workspaces">Workspace and sessions</div>', '');
  await flush();
  const next = doc.querySelector('nav');
  assert.equal(next.dataset.sidebarNavCollapsed, 'false');
  assert.equal(next.querySelectorAll('[data-sidebar-nav-toggle]').length, 1);
  assert.equal(next.nextElementSibling.id, 'workspaces');
  dispose();
  const again = start(navigation(), dom.window.localStorage.getItem('dsh-sidebar-nav-collapse'));
  assert.equal(again.doc.querySelector('nav').dataset.sidebarNavCollapsed, 'false');
  again.dispose();
});

test('host replacing panel rows inside the same nav restores the toggle', async () => {
  const { doc, dispose } = start();
  const nav = doc.querySelector('nav');
  nav.replaceChildren(...[...nav.querySelectorAll('[class*="panelRow"]')].map(row => row.cloneNode(true)));
  await flush();
  assert.equal(nav.querySelectorAll('[data-sidebar-nav-toggle]').length, 1);
  assert.equal(nav.querySelector('[data-sidebar-nav-toggle]').getAttribute('aria-expanded'), 'false');
  nav.querySelector('[data-sidebar-nav-toggle]').click();
  assert.equal(nav.dataset.sidebarNavCollapsed, 'false');
  dispose();
});

test('collapsed icon hover instantly replaces arrow with current label without native tooltip', async () => {
  const { doc, dom, dispose } = start(`<nav class="_3WPZCG_panelList" aria-label="全局面板">${panel('插件')}${panel('记忆系统')}</nav>`);
  const nav = doc.querySelector('nav');
  const [first, second] = nav.querySelectorAll('[class*="panelRow"]');
  const toggle = nav.querySelector('[data-sidebar-nav-toggle]');
  for (const label of toggle.querySelectorAll('[data-sidebar-label]')) label.getBoundingClientRect = () => ({ width: 48 });
  const pointer = (row, type, relatedTarget = null) => row.dispatchEvent(new dom.window.MouseEvent(type, { bubbles: true, relatedTarget }));
  assert.equal(first.hasAttribute('title'), false);
  pointer(first, 'pointerover');
  assert.equal(toggle.querySelector('[data-sidebar-label-active]')?.textContent, '插件');
  assert.ok(parseFloat(toggle.querySelector('[data-sidebar-toggle-center]').style.width) > 28, 'separator should stretch smoothly around label');
  pointer(first, 'pointerout', second);
  pointer(second, 'pointerover', first);
  assert.equal(toggle.querySelector('[data-sidebar-label-active]')?.textContent, '记忆系统');
  second.setAttribute('aria-label', 'Memory');
  await flush();
  assert.equal(toggle.querySelector('[data-sidebar-label-active]')?.textContent, 'Memory');
  nav.insertAdjacentHTML('beforeend', panel('新增面板'));
  await flush();
  const future = nav.querySelector('[aria-label="新增面板"]');
  pointer(future, 'pointerover');
  assert.equal(toggle.querySelector('[data-sidebar-label-active]')?.textContent, '新增面板');
  pointer(future, 'pointerout');
  assert.equal(toggle.querySelector('[data-sidebar-label-active]'), null);
  first.dispatchEvent(new dom.window.FocusEvent('focusin', { bubbles: true }));
  assert.equal(toggle.querySelector('[data-sidebar-label-active]')?.textContent, '插件');
  pointer(second, 'pointerover');
  pointer(second, 'pointerout');
  assert.equal(toggle.querySelector('[data-sidebar-label-active]')?.textContent, '插件', 'pointer leaving should restore focused icon');
  toggle.click();
  assert.equal(toggle.querySelector('[data-sidebar-label-active]'), null);
  dispose();
  assert.equal(first.hasAttribute('title'), false);
});

test('collapsed icons show current localized names and restore original titles', async () => {
  const { doc, dispose } = start(`<nav class="_3WPZCG_panelList" aria-label="全局面板">${panel('插件')}${panel('记忆系统').replace('aria-label="记忆系统"', 'aria-label="记忆系统" title="old hint"')}</nav>`);
  const nav = doc.querySelector('nav');
  const rows = [...nav.querySelectorAll('[class*="panelRow"]')];
  assert.equal(rows[0].hasAttribute('title'), false);
  assert.equal(rows[1].hasAttribute('title'), false);
  rows[0].setAttribute('aria-label', 'Plugins');
  await flush();
  assert.equal(rows[0].hasAttribute('title'), false);
  const added = doc.createElement('button');
  added.className = '_3WPZCG_panelRow';
  added.setAttribute('aria-label', '新增面板');
  nav.append(added);
  await flush();
  assert.equal(added.hasAttribute('title'), false);
  nav.querySelector('[data-sidebar-nav-toggle]').click();
  assert.equal(rows[0].hasAttribute('title'), false);
  assert.equal(rows[1].title, 'old hint');
  rows[1].title = 'updated host hint';
  nav.append(doc.createElement('span'));
  await flush();
  assert.equal(rows[1].title, 'updated host hint');
  nav.querySelector('[data-sidebar-nav-toggle]').click();
  assert.equal(rows[1].hasAttribute('title'), false);
  nav.querySelector('[data-sidebar-nav-toggle]').click();
  assert.equal(rows[1].title, 'updated host hint');
  dispose();
  assert.equal(added.hasAttribute('title'), false);
});

test('native drag shows a snap placeholder, persists order, and survives remount', async () => {
  const { doc, dom, dispose } = start();
  const nav = doc.querySelector('nav');
  const [first, second] = nav.querySelectorAll('[class*="panelRow"]');
  assert.equal(first.draggable, true);
  assert.equal(second.draggable, true);
  const transfer = { setData() {}, effectAllowed: '', dropEffect: '' };
  const event = (target, name, y = 0) => {
    const e = new dom.window.Event(name, { bubbles: true, cancelable: true });
    Object.defineProperties(e, { dataTransfer: { value: transfer }, clientY: { value: y }, clientX: { value: 2 } });
    target.dispatchEvent(e);
    return e;
  };
  first.getBoundingClientRect = () => ({ top: 0, bottom: 36, left: 0, right: 36, width: 36, height: 36 });
  event(second, 'dragstart');
  assert.equal(transfer.effectAllowed, 'move');
  assert.equal(event(first, 'dragover', 4).defaultPrevented, true);
  assert.equal(first.dataset.sidebarDrop, 'before');
  assert.equal(event(first, 'drop', 4).defaultPrevented, true);
  assert.equal(first.style.order, '2');
  assert.equal(second.style.order, '1');
  assert.equal(second.hasAttribute('data-sidebar-drop'), false);
  const saved = dom.window.localStorage.getItem('dsh-sidebar-nav-collapse:order');
  assert.deepEqual(JSON.parse(saved), ['Tasks', 'Plugins']);
  nav.querySelector('[data-sidebar-nav-toggle]').click();
  assert.equal(second.style.order, '1');
  const css = doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]').textContent;
  assert.match(css, /data-sidebar-drop="before"/);
  assert.match(css, /box-shadow/);
  assert.match(css, /prefers-reduced-motion/);
  dispose();
  assert.equal(first.draggable, false);
  assert.equal(first.style.order, '');
  const again = start(navigation(), undefined, saved);
  const [a, b] = again.doc.querySelectorAll('[class*="panelRow"]');
  assert.equal(a.style.order, '2');
  assert.equal(b.style.order, '1');
  again.dispose();
});

test('keyboard reorder, future entries, and canceled drag cleanly update order', async () => {
  const { doc, dom, dispose } = start();
  const nav = doc.querySelector('nav');
  const [first, second] = nav.querySelectorAll('[class*="panelRow"]');
  const key = new dom.window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, altKey: true, key: 'ArrowRight' });
  first.dispatchEvent(key);
  assert.equal(key.defaultPrevented, true);
  assert.equal(first.style.order, '2');
  assert.equal(second.style.order, '1');
  nav.insertAdjacentHTML('beforeend', panel('New panel'));
  await flush();
  const added = nav.querySelector('[aria-label="New panel"]');
  assert.equal(added.draggable, true);
  assert.equal(added.style.order, '3');
  nav.querySelector('[data-sidebar-nav-toggle]').click();
  first.dispatchEvent(new dom.window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, altKey: true, key: 'ArrowUp' }));
  assert.equal(first.style.order, '1');
  assert.equal(second.style.order, '2');
  const e = new dom.window.Event('dragstart', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'dataTransfer', { value: { setData() {}, effectAllowed: '' } });
  second.dispatchEvent(e);
  second.dispatchEvent(new dom.window.Event('dragend', { bubbles: true }));
  assert.equal(nav.querySelector('[data-sidebar-dragging]'), null);
  dispose();
});

test('host disable removes button, style, nav state and observer', async () => {
  const { doc, dispose } = start();
  const nav = doc.querySelector('nav');
  dispose();
  assert.equal(doc.querySelector('[data-sidebar-nav-toggle]'), null);
  assert.equal(doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]'), null);
  assert.equal(nav.hasAttribute('data-sidebar-nav-collapsed'), false);
  doc.body.insertAdjacentHTML('beforeend', navigation('Late plugin'));
  await flush();
  assert.equal(doc.querySelectorAll('[data-sidebar-nav-toggle]').length, 0);
});

test('Chinese nav label also matched without touching unrelated nav', () => {
  const { doc, dispose } = start(`<nav class="_3WPZCG_panelList" aria-label="全局面板">${panel('插件')}</nav><div id="workspaces">sessions</div><nav class="_3WPZCG_panelList" aria-label="Local">${panel('Local')}</nav>`);
  assert.equal(doc.querySelectorAll('[data-sidebar-nav-toggle]').length, 1);
  assert.equal(doc.querySelector('[aria-label="Local"]').hasAttribute('data-sidebar-nav-collapsed'), false);
  dispose();
});

function shortcutFixture() {
  const commands = new Map();
  let released = false, registrations = 0, releases = 0;
  let rows = [];
  const listeners = new Set();
  return { shortcuts: {
    register(value) { commands.set(value.id, value); registrations++; return () => { commands.delete(value.id); released = true; releases++; }; },
    catalog: { getSnapshot: () => rows, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); } },
  },
    get command() { return commands.get('dsh-nav-fold.session-navigation'); },
    get organize() { return commands.get('dsh-nav-fold.activity-organize'); },
    get surface() { return commands.get('dsh-nav-fold.surface-mode'); },
    publish(next) { rows = next; for (const listener of listeners) listener(); },
    get released() { return released; }, get registrations() { return registrations; }, get releases() { return releases; },
    get listenerCount() { return listeners.size; } };
}

test('saved navigation switch releases active focus but keeps registered shortcuts for native editing', async () => {
  const fixture = slotFixture(); const form = settingsForm(true); const shortcut = shortcutFixture();
  const { doc, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots: fixture.slots, shortcuts: shortcut.shortcuts,
    sessions: {}, uiWorkspace: {}, configForms: configForms(form) }));
  try {
    doc.querySelector('#workspaces').innerHTML = '<div role="treeitem" data-row-key="session:current" aria-selected="true">Current</div>';
    assert.equal(shortcut.registrations, 3, 'native commands register without changing saved settings');
    assert.equal(shortcut.surface.label(), 'Bot / 经典 Agent 模式切换 / Switch Bot / Classic Agent mode');
    let surfaceEvents = 0;
    doc.defaultView.addEventListener('dsh-nav-fold:toggle-surface', () => { surfaceEvents++; });
    assert.equal(shortcut.surface.resolve({ region: 'page', modal: null }).status, 'handled');
    shortcut.surface.resolve({ region: 'page', modal: null }).run();
    assert.equal(surfaceEvents, 1, 'surface command bridges to DS Bot without importing private actions');
    assert.deepEqual(Object.keys(shortcut.command.defaults), [], 'no default key steals an existing binding');
    shortcut.command.resolve({ region: 'page', modal: null, target: doc.body }).run();
    assert.ok(doc.querySelector('[data-dsh-nav-fold-navigation]'));
    form.acceptNavigation(false);
    assert.equal(doc.querySelector('[data-dsh-nav-fold-navigation]'), null);
    assert.ok(shortcut.command, 'disabled navigation remains listed for native shortcut editing');
    assert.equal(shortcut.command.resolve({ region: 'page', modal: null, target: doc.body }).status, 'pass');
    assert.equal(shortcut.releases, 0);
    assert.ok(doc.querySelector('[data-dsh-workspace-tabs]'), 'three workspace views remain enabled');
    form.acceptNavigation(true);
    assert.equal(shortcut.registrations, 3, 'commands keep a stable catalog identity across setting changes');
    assert.equal(shortcut.command.resolve({ region: 'page', modal: null, target: doc.body }).status, 'handled');
    form.accept(false);
    assert.equal(shortcut.command.resolve({ region: 'page', modal: null, target: doc.body }).status, 'pass');
    assert.ok(shortcut.organize, 'organizer command remains visible while views are disabled');
  } finally { fixture.dispose(); dispose(); }
});

test('remote navigation registers one unbound shortcut and focuses without opening', async () => {
  const fixture = slotFixture(); const form = settingsForm(true); const shortcut = shortcutFixture();
  const opened = [];
  const { doc, dom, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots: fixture.slots, shortcuts: shortcut.shortcuts,
    sessions: {}, uiWorkspace: { openSession(id) { opened.push(id); } }, configForms: configForms(form) }));
  const region = doc.querySelector('#workspaces');
  region.innerHTML = '<div role="treeitem" data-row-key="workspace:w">Folder</div><div class="_sessionRow" data-row-key="session:first" role="treeitem" aria-selected="true">First</div><div class="_sessionRow" data-row-key="session:second" role="treeitem">Second</div>';
  const [first, second] = [...region.querySelectorAll('[data-row-key^="session:"]')];
  first.addEventListener('click', () => opened.push('native-first'));
  second.addEventListener('click', () => opened.push('native-second'));
  const key = (name, target = doc.activeElement) => target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  try {
    assert.equal(shortcut.command.id, 'dsh-nav-fold.session-navigation');
    assert.equal(Object.keys(shortcut.command.defaults).length, 0, 'no shortcut steals a pre-existing key by default');
    const action = shortcut.command.resolve({ region: 'page', modal: null, target: doc.body });
    assert.equal(action.status, 'handled'); action.run();
    assert.equal(doc.activeElement, first);
    assert.match(doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]').textContent,
      /data-dsh-nav-fold-navigation[^}]*data-row-key\^=[^}]*:focus[^}]*outline/, 'native focused session has visible candidate ring');
    key('ArrowDown'); assert.equal(doc.activeElement, second); assert.deepEqual(opened, []);
    second.addEventListener('keydown', (event) => event.stopPropagation());
    key('ArrowUp'); assert.equal(doc.activeElement, first, 'native row cannot block active navigation by stopping bubble');
    key('ArrowDown'); assert.equal(doc.activeElement, second);
    region.innerHTML = '<div data-row-key="session:first" role="treeitem">First</div><div data-row-key="session:second" role="treeitem">Second</div>';
    region.querySelector('[data-row-key="session:second"]').addEventListener('click', () => opened.push('native-second'));
    await flush();
    assert.equal(doc.activeElement.getAttribute('data-row-key'), 'session:second', 'rerender keeps the candidate session focused');
    key('Enter'); assert.deepEqual(opened, ['native-second']);
  } finally { fixture.dispose(); dispose(); }
  assert.equal(shortcut.released, true);
});

test('remote workspace arrows visit native folders and Enter toggles their own tree without opening sessions', async () => {
  const fixture = slotFixture(); const form = settingsForm(true); const shortcut = shortcutFixture(); const opened = [];
  const { doc, dom, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots: fixture.slots, shortcuts: shortcut.shortcuts,
    sessions: {}, uiWorkspace: { openSession(id) { opened.push(id); } }, configForms: configForms(form) }));
  const region = doc.querySelector('#workspaces');
  region.innerHTML = '<div role="treeitem" data-row-key="workspace:outer" aria-expanded="true">Outer</div><div role="group" id="outer-children"><div role="treeitem" data-row-key="workspace:inner" aria-expanded="false">Inner</div><div role="group" id="inner-children" hidden><div role="treeitem" data-row-key="session:hidden">Hidden</div></div><div role="treeitem" data-row-key="session:current" aria-selected="true">Current</div></div><div role="treeitem" data-row-key="session:other">Other</div>';
  const outer = region.querySelector('[data-row-key="workspace:outer"]');
  const inner = region.querySelector('[data-row-key="workspace:inner"]');
  const current = region.querySelector('[data-row-key="session:current"]');
  const hidden = region.querySelector('[data-row-key="session:hidden"]');
  const other = region.querySelector('[data-row-key="session:other"]');
  const toggle = (row, children) => row.addEventListener('click', () => { const expanded = row.getAttribute('aria-expanded') !== 'true'; row.setAttribute('aria-expanded', String(expanded)); children.hidden = !expanded; });
  toggle(outer, region.querySelector('#outer-children')); toggle(inner, region.querySelector('#inner-children'));
  hidden.addEventListener('click', () => opened.push('hidden-click'));
  other.addEventListener('click', () => opened.push('other-click'));
  const key = (name) => doc.activeElement.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  try {
    shortcut.command.resolve({ region: 'page', modal: null, target: doc.body }).run();
    assert.equal(doc.activeElement, current, 'start still prefers the current session');
    key('ArrowUp'); assert.equal(doc.activeElement, inner, 'nested folder is a real focus stop');
    key('ArrowDown'); assert.equal(doc.activeElement, current, 'collapsed descendants are skipped');
    key('ArrowUp'); key('ArrowUp'); assert.equal(doc.activeElement, outer);
    key('Enter'); assert.equal(outer.getAttribute('aria-expanded'), 'false');
    assert.equal(doc.activeElement, outer, 'folder retains focus after native toggle');
    assert.ok(doc.querySelector('[data-dsh-nav-fold-navigation]'), 'folder Enter keeps navigation active');
    key('ArrowDown'); assert.equal(doc.activeElement, other, 'hidden subtree is not traversed');
    key('ArrowUp'); key('Enter'); assert.equal(outer.getAttribute('aria-expanded'), 'true');
    key('ArrowDown'); assert.equal(doc.activeElement, inner);
    key('Enter'); assert.equal(inner.getAttribute('aria-expanded'), 'true');
    assert.equal(doc.activeElement, inner);
    key('ArrowDown'); assert.equal(doc.activeElement, hidden, 'expanded nested descendants are traversed');
    assert.deepEqual(opened, [], 'folder Enter does not open or create a session');
    assert.match(doc.querySelector('style[data-plugin-css="dsh-sidebar-nav-collapse"]').textContent,
      /data-dsh-nav-fold-navigation[^}]*data-row-key\^=[^}]*workspace:[^}]*:focus[^}]*outline/, 'folder receives the scoped keyboard focus outline');
    key('ArrowDown'); key('ArrowDown'); assert.equal(doc.activeElement, other);
    key('Enter'); assert.deepEqual(opened, ['other-click'], 'session Enter still opens exactly one session');
    assert.equal(doc.querySelector('[data-dsh-nav-fold-navigation]'), null, 'session Enter exits navigation');
  } finally { fixture.dispose(); dispose(); }
});

test('replaced native folder regains focus and Escape returns to entry focus', async () => {
  const fixture = slotFixture(); const form = settingsForm(true); const shortcut = shortcutFixture();
  const { doc, dom, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots: fixture.slots, shortcuts: shortcut.shortcuts,
    sessions: {}, uiWorkspace: {}, configForms: configForms(form) }));
  const region = doc.querySelector('#workspaces');
  region.innerHTML = '<div role="treeitem" data-row-key="workspace:w" aria-expanded="false">Folder</div><div role="treeitem" data-row-key="session:current" aria-selected="true">Current</div>';
  const entry = doc.createElement('button'); doc.body.append(entry); entry.focus();
  const key = (name) => doc.activeElement.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  try {
    shortcut.command.resolve({ region: 'page', modal: null, target: entry }).run();
    key('ArrowUp'); assert.equal(doc.activeElement.dataset.rowKey, 'workspace:w');
    region.querySelector('[data-row-key="workspace:w"]').outerHTML = '<div role="treeitem" data-row-key="workspace:w" aria-expanded="false">Remounted folder</div>';
    await flush();
    assert.equal(doc.activeElement, region.querySelector('[data-row-key="workspace:w"]'));
    key('Escape'); assert.equal(doc.activeElement, entry);
  } finally { fixture.dispose(); dispose(); }
});

test('remote arrows change tabs, focus custom rows, and exit without grabbing other inputs', async () => {
  const fixture = slotFixture(); const form = settingsForm(true); const shortcut = shortcutFixture(); const opened = [];
  const { doc, dom, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots: fixture.slots, shortcuts: shortcut.shortcuts,
    sessions: {}, uiWorkspace: { openSession(id) { opened.push(id); } }, configForms: configForms(form) }));
  const region = doc.querySelector('#workspaces');
  region.innerHTML = '<div class="_sessionRow" data-row-key="session:native" role="treeitem">Native</div>';
  const origin = doc.createElement('input'); doc.body.append(origin); origin.focus();
  const key = (name, target = doc.activeElement) => target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  try {
    shortcut.command.resolve({ region: 'editable', modal: null, target: origin }).run();
    key('ArrowRight'); assert.equal(doc.querySelector('[data-view="activity"]').getAttribute('aria-pressed'), 'true');
    region.innerHTML = '<section data-dsh-workspace-view="activity"><button data-dsh-nav-fold-session-id="a">A</button><button data-dsh-nav-fold-session-id="b">B</button></section>';
    await flush();
    assert.equal(doc.activeElement.textContent, 'A');
    key('ArrowDown'); assert.equal(doc.activeElement.textContent, 'B'); assert.deepEqual(opened, []);
    key('Escape'); assert.equal(doc.activeElement, origin, 'Escape restores focus to the previous input');
    shortcut.command.resolve({ region: 'editable', modal: null, target: origin }).run();
    key('ArrowRight'); assert.equal(doc.querySelector('[data-view="favorites"]').getAttribute('aria-pressed'), 'true');
    await flush();
    assert.equal(doc.activeElement.dataset.view, 'favorites', 'old Activity row cannot receive focus as Favorites');
    region.innerHTML = '<section data-dsh-workspace-view="favorites"><button data-dsh-nav-fold-session-id="fav">Pinned</button><input aria-label="Inline rename"></section>';
    await flush(); assert.equal(doc.activeElement.textContent, 'Pinned');
    const inlineEditor = region.querySelector('input'); inlineEditor.focus();
    const inlineArrow = new dom.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    inlineEditor.dispatchEvent(inlineArrow); assert.equal(inlineArrow.defaultPrevented, false, 'editing inside the sidebar keeps native arrow behavior');
    shortcut.command.resolve({ region: 'page', modal: null, target: doc.body }).run();
    key('Enter'); assert.deepEqual(opened, ['fav']);
    const input = doc.createElement('input'); doc.body.append(input); input.focus();
    const event = new dom.window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true });
    input.dispatchEvent(event); assert.equal(event.defaultPrevented, false);
    assert.equal(shortcut.command.resolve({ region: 'editable', modal: 'other', target: input }).status, 'pass');
  } finally { fixture.dispose(); dispose(); }
});

test('entry expands the narrow sidebar before focusing a session row', () => {
  const fixture = slotFixture(); const form = settingsForm(true); const shortcut = shortcutFixture();
  const { doc, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots: fixture.slots, shortcuts: shortcut.shortcuts,
    layout: { toggleSidebar() { doc.querySelector('.kB3qhq_root').classList.remove('kB3qhq_collapsed'); } },
    sessions: {}, uiWorkspace: {}, configForms: configForms(form) }));
  try {
    const root = doc.querySelector('.kB3qhq_root'); root.classList.add('kB3qhq_collapsed');
    doc.querySelector('#workspaces').innerHTML = '<div class="_sessionRow" data-row-key="session:native" role="treeitem">Native</div>';
    shortcut.command.resolve({ region: 'page', modal: null, target: doc.body }).run();
    assert.equal(root.classList.contains('kB3qhq_collapsed'), false);
    assert.equal(doc.activeElement.textContent, 'Native');
  } finally { fixture.dispose(); dispose(); }
});

test('Activity organizer shortcut uses only the focused Activity session and its own menu button', async () => {
  const fixture = slotFixture(); const form = settingsForm(true); const shortcut = shortcutFixture();
  const { doc, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots: fixture.slots, shortcuts: shortcut.shortcuts,
    sessions: {}, uiWorkspace: { openSession() { assert.fail('organizing cannot open a session'); } }, configForms: configForms(form) }));
  const region = doc.querySelector('#workspaces');
  const clicks = [];
  const resolve = (target = doc.activeElement, modal = null) => shortcut.organize.resolve({ region: 'page', modal, target });
  try {
    assert.equal(shortcut.organize.id, 'dsh-nav-fold.activity-organize');
    assert.deepEqual(Object.keys(shortcut.organize.defaults), [], 'organizer has no preemptive key binding');
    doc.querySelector('[data-view="activity"]').click();
    region.innerHTML = '<section data-dsh-workspace-view="activity"><div class="dsh-nav-fold-session"><button data-dsh-nav-fold-session-id="a">A</button><button data-activity-organize>Organize A</button><button data-session-menu>Native A</button></div><div class="dsh-nav-fold-session"><button data-dsh-nav-fold-session-id="b" aria-current="page">B</button><button data-activity-organize>Organize B</button></div></section>';
    const [first, second] = [...region.querySelectorAll('[data-dsh-nav-fold-session-id]')];
    region.querySelectorAll('[data-activity-organize], [data-session-menu]').forEach(button => button.addEventListener('click', () => clicks.push(button.textContent)));
    first.focus();
    assert.equal(resolve().status, 'handled'); resolve().run();
    assert.deepEqual(clicks, ['Organize A']);
    const outside = doc.createElement('button'); doc.body.append(outside); outside.focus();
    assert.equal(resolve().status, 'pass', 'selected or current session is not implicit keyboard focus');
    assert.equal(resolve(first, 'settings').status, 'pass', 'modal prevents organizer action');
    assert.equal(shortcut.organize.resolve({ region: 'terminal', modal: null, target: first }).status, 'pass', 'desktop priority mode must not activate in terminal');
    second.focus(); resolve().run(); assert.deepEqual(clicks, ['Organize A', 'Organize B']);
    second.closest('.dsh-nav-fold-session').querySelector('[data-activity-organize]').remove();
    assert.equal(resolve().status, 'pass', 'missing organizer never falls back to native ellipsis');
    first.focus(); doc.querySelector('[data-view="favorites"]').click();
    assert.equal(resolve(first).status, 'pass', 'a stale Activity focus cannot organize outside Activity view');
    assert.deepEqual(clicks, ['Organize A', 'Organize B']);
  } finally { fixture.dispose(); dispose(); }
  assert.equal(shortcut.releases, 3, 'all registered commands are disposed with the plugin');
});

test('rc5 Activity shortcut opens the focused row own legacy menu with Activity actions', async () => {
  const fixture = slotFixture(); const form = settingsForm(true); const shortcut = shortcutFixture();
  const opened = [];
  const { doc, dom, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots: fixture.slots, shortcuts: shortcut.shortcuts,
    sessions: {}, uiWorkspace: { openSession(id) { opened.push(id); } }, configForms: configForms(form) }));
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = dom.window; globalThis.document = doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    doc.querySelector('[data-view="activity"]').click();
    const View = fixture.entries.get('sidebar.workspaces').component;
    const host = doc.createElement('div'); doc.querySelector('#workspaces').append(host);
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(View, {
      useSessions: () => ({ ids: ['a'], byId: { a: { id: 'a', title: 'Session A' } } }),
      useSessionStatus: () => new Map(),
      useWorkspaces: () => ({ items: [{ title: 'Demo', sessionIds: ['a'] }], pinnedSessionIds: [] }),
    })); });
    const row = host.querySelector('.dsh-nav-fold-session');
    const focused = row.querySelector('[data-dsh-nav-fold-session-id="a"]');
    focused.focus();
    const result = shortcut.organize.resolve({ region: 'page', modal: null, target: focused });
    assert.equal(result.status, 'handled', 'rc5 should use its own Activity menu, not a nonexistent rc1-only organizer');
    await React.act(async () => { result.run(); });
    assert.ok(host.querySelector('[role="menu"]')?.textContent.includes('固定在顶部'), 'legacy menu contains Activity organization actions');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.ok(host.querySelector('[role="menu"]')?.contains(doc.activeElement), 'organize shortcut places focus inside the opened menu');
    assert.deepEqual(opened, [], 'opening organization does not open the session');
    assert.equal(row.querySelector('[data-session-menu]').hasAttribute('data-activity-organize'), true, 'only Activity legacy anchor is eligible');
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    fixture.dispose(); dispose();
  }
});

test('plugin settings reflect live native shortcut catalog keys for both commands', async () => {
  const fixture = slotFixture(); const form = settingsForm(true); const shortcut = shortcutFixture();
  const { doc, dom, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots: fixture.slots, shortcuts: shortcut.shortcuts,
    sessions: {}, uiWorkspace: {}, configForms: configForms(form) }));
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = dom.window; globalThis.document = doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const host = doc.createElement('div'); doc.body.append(host);
  let root;
  try {
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(fixture.entries.get('plugins.bundle.config').component, { view: 'page' })); });
    const nav = host.querySelector('[data-dsh-nav-fold-binding="session-navigation"]');
    const organize = host.querySelector('[data-dsh-nav-fold-binding="activity-organize"]');
    assert.ok(nav && organize, 'both registered commands have settings status');
    assert.match(nav.textContent, /会话导航.*未绑定/s);
    assert.match(organize.textContent, /活跃整理.*未绑定/s);
    assert.match(host.textContent, /DSH 设置.*快捷键/s);
    assert.equal(shortcut.listenerCount, 1, 'settings subscribes once to the host catalog');
    await React.act(async () => shortcut.publish([
      { id: 'dsh-nav-fold.session-navigation', keys: ['Ctrl+J'] },
      { id: 'dsh-nav-fold.activity-organize', keys: ['Ctrl+O'] },
    ]));
    assert.match(nav.textContent, /已绑定/); assert.match(organize.textContent, /已绑定/);
    assert.equal(nav.querySelector('[data-host-shortcut-keys]').textContent, '["Ctrl+J"]');
    assert.equal(organize.querySelector('[data-host-shortcut-keys]').textContent, '["Ctrl+O"]');
    await React.act(async () => shortcut.publish([{ id: 'dsh-nav-fold.activity-organize', keys: [] }]));
    assert.match(nav.textContent, /未绑定/); assert.match(organize.textContent, /未绑定/);
  } finally {
    if (root) await React.act(async () => root.unmount());
    assert.equal(shortcut.listenerCount, 0, 'unmount removes native catalog subscription');
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    fixture.dispose(); dispose();
  }
});

test('DS-Bot peer suspension releases navigation without changing saved opt-in', async () => {
  const fixture = slotFixture(); const form = settingsForm(true); const shortcut = shortcutFixture();
  const { doc, dom, dispose } = start(workspaceSidebar(), undefined, undefined, () => ({ slots: fixture.slots, shortcuts: shortcut.shortcuts,
    sessions: {}, uiWorkspace: { openSession() { assert.fail('should not open session'); } }, configForms: configForms(form) }));
  try {
    doc.querySelector('#workspaces').innerHTML = '<div class="_sessionRow" data-row-key="session:native" role="treeitem">Native</div>';
    shortcut.command.resolve({ region: 'page', modal: null, target: doc.body }).run();
    fixture.replaceNative([...fixture.slots.entries('sidebar.workspaces'), { registrant: 'Gb', locale: 'bot', options: { name: 'sidebar.workspaces' } }]);
    await flush();
    const event = new dom.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    doc.activeElement.dispatchEvent(event);
    assert.equal(event.defaultPrevented, false);
    assert.equal(shortcut.command.resolve({ region: 'page', modal: null, target: doc.body }).status, 'pass');
    assert.equal(form.getSnapshot().value.workspaceViewsEnabled, true);
  } finally { fixture.dispose(); dispose(); }
});
