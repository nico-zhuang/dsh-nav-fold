import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';

const source = fs.readFileSync(fileURLToPath(new URL('../lib/client.js', import.meta.url)), 'utf8');
const html = `<div class="kB3qhq_root"><nav class="_3WPZCG_panelList" aria-label="Global panels"><button class="_3WPZCG_panelRow" aria-label="Plugins"><span class="_3WPZCG_panelGlyph">★</span><span class="_3WPZCG_panelTitle">Plugins</span></button></nav><div class="kB3qhq_regionArea" id="workspaces">Native workspace tree</div><div class="kB3qhq_footArea"></div></div>`;
// Installed DSH 0.2.2-rc.2: nav + region share a scroll grid inside .kB3qhq_scrollRegion.
const nestedHtml = `<div class="kB3qhq_root"><div class="kB3qhq_scrollRegion"><div class="kB3qhq_scrollArea" data-sidebar-scrollport=""><nav class="_3WPZCG_panelList" aria-label="Global panels"><button class="_3WPZCG_panelRow" aria-label="Plugins"><span class="_3WPZCG_panelGlyph">★</span><span class="_3WPZCG_panelTitle">Plugins</span></button></nav><div class="kB3qhq_regionArea" id="workspaces">Native workspace tree</div></div></div><div class="kB3qhq_footArea"></div></div>`;
const native = (rawScoped = false) => ({ options: rawScoped ? {} : { name: 'sidebar.workspaces' }, registrant: 'Gb', locale: 'workspace', children: { 'sidebar.workspaces.directoryFlow': { kind: 'list' }, 'sidebar.workspaces.session.menu.item': { kind: 'list' }, 'sidebar.workspaces.session.row.action': { kind: 'list' }, 'sidebar.session.row.leading': { kind: 'list' }, 'sidebar.session.row.hover': { kind: 'list' } } });
// Installed DSH 0.2.2-rc.1: ui-workspace/lib/client.js:6050-6079; menu.item now belongs to contextMenu.content.
const nativeRc1 = (rawScoped = false) => ({ options: rawScoped ? {} : { name: 'sidebar.workspaces' }, registrant: 'tk', locale: 'workspace', children: {
  'sidebar.workspaces.directoryFlow': { kind: 'single', scope: 'root' },
  'sidebar.workspaces.session.row.action': { kind: 'list', scope: 'root' },
  'sidebar.session.row.leading': { kind: 'list', scope: 'root', inline: true },
  'sidebar.session.row.trailing': { kind: 'list', scope: 'root', inline: true },
  'sidebar.session.row.hover': { kind: 'list', scope: 'root' },
} });
// Installed DSH 0.4.0-rc.1: ui-workspace/src/client/index.ts:433-449 declares the additional
// header action child; session.menu.item now belongs to contextMenu.content.
const native040 = (rawScoped = false) => ({ options: rawScoped ? {} : { name: 'sidebar.workspaces' }, registrant: 'Av', locale: 'workspace', children: {
  'sidebar.workspaces.directoryFlow': { kind: 'single', scope: 'root' },
  'sidebar.workspaces.header.action': { kind: 'list', scope: 'root' },
  'sidebar.workspaces.session.row.action': { kind: 'list', scope: 'root' },
  'sidebar.session.row.leading': { kind: 'list', scope: 'root', inline: true },
  'sidebar.session.row.trailing': { kind: 'list', scope: 'root', inline: true },
  'sidebar.session.row.hover': { kind: 'list', scope: 'root' },
} });
const flush = async () => { await Promise.resolve(); await new Promise(resolve => setTimeout(resolve, 0)); };

function mount({ savedOn = false, active = false, peers = [], status = 'ready', syncCallbacks = false, nativePresent = true, nativeBuild = 'rc5', nativeOverride = null, folded = false, nested = false, mode = 'workspace', uiWorkspace = {}, contextMenus, rawScoped = false, url = 'http://localhost/', activityPreferences = '', legacyActivityPreferences, activityMigrationMarker } = {}) {
  const dom = new JSDOM(`<!doctype html><html><body>${nested ? nestedHtml : html}</body></html>`, { url });
  if (legacyActivityPreferences !== undefined) dom.window.localStorage.setItem('dsh-nav-fold:activity-preferences', legacyActivityPreferences);
  if (activityMigrationMarker !== undefined) dom.window.localStorage.setItem('dsh-nav-fold:activity-migration-completed', activityMigrationMarker);
  if (savedOn) dom.window.localStorage.setItem('dsh-nav-fold:workspace-tabs', 'on');
  if (folded) dom.window.localStorage.setItem('dsh-nav-fold:workspace-tabs-collapsed', 'true');
  if (mode !== 'workspace') dom.window.localStorage.setItem('dsh-nav-fold:workspace-mode', mode);
  const listeners = new Set();
  const form = {
    snapshot: { status, value: { workspaceViewsEnabled: active, hideBrandEnabled: false, activityPreferences }, writable: true, revision: 1 },
    setCalls: [],
    getSnapshot() { return this.snapshot; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    async set(field, value) { assert.ok(['workspaceViewsEnabled', 'hideBrandEnabled', 'navigationEnabled', 'activityPreferences'].includes(field)); this.setCalls.push([field, value]); this.publishValue({ [field]: value }); return true; },
    publishValue(changes) { this.snapshot = { ...this.snapshot, status: 'ready', value: { ...this.snapshot.value, ...changes }, revision: this.snapshot.revision + 1 }; for (const fn of listeners) fn(); },
    publish(value) { this.publishValue({ workspaceViewsEnabled: value }); },
    setStatus(status) { this.snapshot = { ...this.snapshot, status, revision: this.snapshot.revision + 1 }; for (const fn of listeners) fn(); },
  };
  const nativeEntries = new Set();
  const nativeFactory = nativeBuild === 'rc1' ? nativeRc1 : native;
  const entries = [...(nativePresent ? [nativeOverride || nativeFactory(rawScoped)] : []), ...peers];
  if (nativePresent) nativeEntries.add(entries[0]);
  const settingsPages = new Map();
  const changes = new Set();
  let notificationCount = 0;
  const notify = () => { for (const fn of changes) { if (syncCallbacks) { assert.ok(++notificationCount < 30, 'slot callback loop'); fn(); } else queueMicrotask(fn); } };
  const slots = {
    spec(name) { return name === 'sidebar.workspaces' ? { kind: 'single', scope: 'root' } : null; },
    entries(name) { return name === 'sidebar.workspaces' ? [...entries] : []; },
    entriesOfSlot(name) { return this.entries(name).sort((a, b) => (a.options.priority ?? 0) - (b.options.priority ?? 0)); },
    subscribe(name, callback) { if (name === 'sidebar.workspaces') changes.add(callback); return () => changes.delete(callback); },
    inject(_name, fn) { return fn(); },
    register(options, component) { const entry = { options: { ...(rawScoped && options.name === 'sidebar.workspaces' ? {} : { name: options.name }), priority: options.priority }, component, registrant: options.registrant, children: options.children, locale: options.locale }; if (options.name === 'plugins.bundle.config') settingsPages.set(options.key, component); if (options.name === 'sidebar.workspaces') { entries.push(entry); notify(); } return () => { settingsPages.delete(options.key); const index = entries.indexOf(entry); if (index >= 0) { entries.splice(index, 1); notify(); } }; },
    addNative() { const entry = nativeFactory(rawScoped); nativeEntries.add(entry); entries.push(entry); notify(); },
    addPeer(registrant = 'another-sidebar', priority = 50) { const entry = { options: { ...(rawScoped ? {} : { name: 'sidebar.workspaces' }), priority }, registrant }; entries.push(entry); notify(); return entry; },
    removePeer(registrant = 'another-sidebar') { const index = entries.findIndex(entry => entry.registrant === registrant && !nativeEntries.has(entry)); if (index >= 0) { entries.splice(index, 1); notify(); } },
  };
  let bundle;
  vm.runInNewContext(source, { window: Object.assign(dom.window, { __ModuleLoader__: { load: (value) => { bundle = value; } } }), document: dom.window.document, MutationObserver: dom.window.MutationObserver, Error });
  const client = bundle.factory((id) => id === 'react' ? React : id === '@deepseek-ai/dsh-client-ui-primitives'
    ? {
      StateDot: ({ state }) => React.createElement('i', { 'data-dsh-state-dot': state }),
      Menu: ({ anchor, children, open, onClose }) => React.createElement('span', null, anchor,
        open && React.createElement('div', { role: 'menu', onKeyDown: event => { if (event.key === 'Escape') onClose(); } }, children)),
      MenuItemButton: ({ icon, onSelect, children }) => React.createElement('button', { type: 'button', role: 'menuitem', onClick: onSelect },
        icon && React.createElement('span', { 'data-menu-icon': '' }, icon), React.createElement('span', { 'data-menu-label': '' }, children)),
      IconEllipsisOutlineRegular: () => React.createElement('svg', { 'aria-hidden': true }),
      IconPinOutlineRegular: () => React.createElement('svg', { 'aria-hidden': true }),
      IconPinFillRegular: () => React.createElement('svg', { 'aria-hidden': true }),
      IconArchiveOutlineRegular: () => React.createElement('svg', { 'aria-hidden': true }),
      Button: ({ children, ...props }) => React.createElement('button', { type: 'button', ...props }, children),
      Modal: ({ open, title, description, footer, onClose, children }) => open && React.createElement('div', { role: 'dialog', 'aria-label': title,
        onKeyDown: event => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } } },
        React.createElement('p', null, description), children, footer,
        React.createElement('button', { type: 'button', 'aria-label': 'Close dialog', onClick: onClose }, '×')),
    }
    : (() => { throw Error(`unexpected dependency ${id}`); })());
  const disposers = [];
  const ctx = { effect: fn => { const disposer = fn(); if (typeof disposer === 'function') disposers.push(disposer); },
    slots, sessions: {}, uiWorkspace, get: name => name === 'contextMenus' && nativeBuild === 'rc1' ? contextMenus : undefined,
    configForms: { get: () => form } };
  if (nativeBuild === 'rc1') Object.defineProperty(ctx, 'contextMenus', { get() { throw Error('cannot get property "contextMenus" without inject'); } });
  client.apply(ctx);
  return { dom, doc: dom.window.document, slots, form, entries, settingsPages, dispose: () => { for (const fn of disposers.reverse()) fn(); dom.window.close(); } };
}

test('legacy localStorage on cannot bypass settings default off', async () => {
  const app = mount({ savedOn: true });
  try {
    await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-toggle]'), null);
    assert.equal(app.entries.length, 1);
    assert.equal(app.doc.querySelector('#workspaces').textContent, 'Native workspace tree');
  } finally { app.dispose(); }
});

test('settings accepted on creates icon tab; accepted off restores native slot without removing native DOM', async () => {
  const app = mount();
  try {
    app.form.publish(true);
    await flush();
    assert.equal(app.doc.querySelectorAll('[data-dsh-workspace-tabs] button[data-view]').length, 3);
    app.doc.querySelector('[data-view="activity"]').click();
    assert.equal(app.entries.length, 2);
    app.form.publish(false);
    await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
    assert.equal(app.entries.length, 1);
    assert.equal(app.doc.querySelector('#workspaces').textContent, 'Native workspace tree');
  } finally { app.dispose(); }
});

test('rc1 native shows three views and never saves them off during ordinary switching', async () => {
  const app = mount({ active: true, nativeBuild: 'rc1' });
  try {
    await flush();
    assert.deepEqual([...app.doc.querySelectorAll('[data-dsh-workspace-tabs] button[data-view]')].map(node => node.dataset.view), ['workspace', 'activity', 'favorites']);
    assert.deepEqual(app.form.setCalls, []);
    for (const view of ['activity', 'favorites']) {
      app.doc.querySelector(`[data-view="${view}"]`).click();
      await flush();
      assert.equal(app.entries.filter(entry => entry.registrant === 'dsh-nav-fold:workspace-views').length, 1);
      assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    }
    app.doc.querySelector('[data-view="workspace"]').click();
    await flush();
    assert.deepEqual(app.entries.map(entry => entry.registrant), ['tk']);
    assert.deepEqual(app.form.setCalls, []);
    app.form.publish(false); await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
    app.form.publish(true); await flush();
    assert.equal(app.doc.querySelectorAll('[data-dsh-workspace-tabs] button[data-view]').length, 3);
    assert.deepEqual(app.form.setCalls, []);
  } finally { app.dispose(); }
});

test('rc1 peer suspends tabs without modifying saved opt-in and restores after leaving', async () => {
  const app = mount({ active: true, nativeBuild: 'rc1' });
  try {
    const activity = app.doc.querySelector('[data-view="activity"]');
    assert.ok(activity, 'recognized rc1 native exposes tabs before peer arrives');
    activity.click();
    app.slots.addPeer('peer-plugin', -101); await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    assert.deepEqual(app.form.setCalls, []);
    app.slots.removePeer('peer-plugin'); await flush();
    assert.equal(app.doc.querySelector('[data-view="activity"]')?.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(app.form.setCalls, []);
  } finally { app.dispose(); }
});

test('rc1 malformed or augmented native children and lone tk imposter remain quarantined', async () => {
  const malformed = nativeRc1();
  delete malformed.children['sidebar.session.row.trailing'];
  const augmented = nativeRc1();
  augmented.children['sidebar.workspaces.unknown'] = { kind: 'list', scope: 'root' };
  const wrongInline = nativeRc1();
  wrongInline.children['sidebar.workspaces.directoryFlow'].inline = true;
  for (const options of [{ active: true, nativeBuild: 'rc1', nativeOverride: malformed },
    { active: true, nativeBuild: 'rc1', nativeOverride: augmented },
    { active: true, nativeBuild: 'rc1', nativeOverride: wrongInline },
    { active: true, nativePresent: false, peers: [{ options: { name: 'sidebar.workspaces' }, registrant: 'tk' }] }]) {
    const app = mount(options);
    try {
      await flush();
      assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
      assert.deepEqual(app.form.setCalls, [['workspaceViewsEnabled', false]]);
    } finally { app.dispose(); }
  }
});

test('unrecognized native registrant stamp with the shipped shape is accepted', async () => {
  // 0.2.2-rc.2 renames the native stamp `tk` -> `WC`; shape is unchanged.
  const wcNative = { ...nativeRc1(), registrant: 'WC' };
  const app = mount({ active: true, nativeBuild: 'rc1', nativeOverride: wcNative });
  try {
    await flush();
    assert.deepEqual([...app.doc.querySelectorAll('[data-dsh-workspace-tabs] button[data-view]')].map(node => node.dataset.view), ['workspace', 'activity', 'favorites']);
    assert.deepEqual(app.form.setCalls, [], 'a recognized shape must not be saved off');
    app.doc.querySelector('[data-view="activity"]').click();
    await flush();
    assert.equal(app.entries.filter(entry => entry.registrant === 'dsh-nav-fold:workspace-views').length, 1);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
  } finally { app.dispose(); }
});

test('unrecognized registrant stamp still quarantines a shape that does not match', async () => {
  const wcImposter = { ...nativeRc1(), registrant: 'WC', children: { ...nativeRc1().children, 'sidebar.session.row.hover': { kind: 'list', scope: 'root', inline: true } } };
  const unnamed = { ...nativeRc1(), registrant: '' };
  for (const nativeOverride of [wcImposter, unnamed]) {
    const app = mount({ active: true, nativeBuild: 'rc1', nativeOverride });
    try {
      await flush();
      assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
      assert.deepEqual(app.form.setCalls, [['workspaceViewsEnabled', false]]);
    } finally { app.dispose(); }
  }
});

test('0.4.0-rc.1 native header action shape exposes tabs and switches without saving off', async () => {
  const app = mount({ active: true, nativeBuild: 'rc1', nativeOverride: native040(), nested: true });
  try {
    await flush();
    assert.deepEqual([...app.doc.querySelectorAll('[data-dsh-workspace-tabs] button[data-view]')].map(node => node.dataset.view), ['workspace', 'activity', 'favorites']);
    const bar = app.doc.querySelector('[data-dsh-workspace-tabs-row]');
    assert.ok(bar, 'tabs row must render for DSH 0.4.0-rc.1');
    assert.equal(bar.parentElement.className, 'kB3qhq_scrollArea');
    assert.equal(bar.nextElementSibling.id, 'workspaces');
    for (const view of ['activity', 'favorites']) {
      app.doc.querySelector(`[data-view="${view}"]`).click();
      await flush();
      assert.equal(app.entries.filter(entry => entry.registrant === 'dsh-nav-fold:workspace-views').length, 1);
      assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    }
    app.doc.querySelector('[data-view="workspace"]').click();
    await flush();
    assert.deepEqual(app.entries.map(entry => entry.registrant), ['Av']);
    assert.deepEqual(app.form.setCalls, [], 'a recognized 0.4.0 shape must not be saved off');
  } finally { app.dispose(); }
});

test('0.4.0-rc.1 malformed header action children remain quarantined', async () => {
  const inlineHeader = native040();
  inlineHeader.children['sidebar.workspaces.header.action'].inline = true;
  const wrongHeaderScope = native040();
  wrongHeaderScope.children['sidebar.workspaces.header.action'].scope = 'local';
  const extraChild = native040();
  extraChild.children['sidebar.workspaces.unknown'] = { kind: 'list', scope: 'root' };
  for (const nativeOverride of [inlineHeader, wrongHeaderScope, extraChild]) {
    const app = mount({ active: true, nativeBuild: 'rc1', nativeOverride });
    try {
      await flush();
      assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
      assert.deepEqual(app.form.setCalls, [['workspaceViewsEnabled', false]]);
    } finally { app.dispose(); }
  }
});

test('scroll-grid host (0.2.2-rc.2) inserts the tabs row between nav and region', async () => {
  const app = mount({ active: true, nativeBuild: 'rc1', nested: true });
  try {
    await flush();
    const bar = app.doc.querySelector('[data-dsh-workspace-tabs-row]');
    assert.ok(bar, 'tabs row must render when nav and region share a scroll grid');
    assert.equal(bar.parentElement.className, 'kB3qhq_scrollArea');
    assert.equal(bar.nextElementSibling.id, 'workspaces');
    assert.deepEqual(app.form.setCalls, [], 'a wrapped host must not be quarantined');
    app.doc.querySelector('[data-view="activity"]').click();
    await flush();
    assert.equal(app.entries.filter(entry => entry.registrant === 'dsh-nav-fold:workspace-views').length, 1);
  } finally { app.dispose(); }
});

test('pre-existing competing occupant suspends and restores the saved workspace view', async () => {
  const peer = { options: { name: 'sidebar.workspaces', priority: 50 }, registrant: 'peer-plugin' };
  const app = mount({ active: true, peers: [peer] });
  try {
    await flush();
    assert.equal(app.entries.includes(peer), true);
    assert.equal(app.entries.length, 2);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    app.slots.removePeer('peer-plugin'); await flush();
    assert.equal(app.entries.length, 1);
    assert.equal(app.doc.querySelectorAll('[data-dsh-workspace-tabs] [data-view]').length, 3);
  } finally { app.dispose(); }
});

test('DS-Bot slot entry pauses views and leaves saved intent intact across Bot-Agent switches', async () => {
  const app = mount({ active: true });
  const writes = [];
  const set = app.form.set.bind(app.form);
  app.form.set = async (field, value) => { writes.push([field, value]); return set(field, value); };
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    for (let i = 0; i < 2; i++) {
      app.slots.addPeer('ds-bot-client', -101);
      await flush();
      assert.deepEqual(app.entries.map(entry => entry.registrant).sort(), ['Gb', 'ds-bot-client'].sort());
      assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
      assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
      app.slots.removePeer('ds-bot-client');
      await flush();
      assert.equal(app.doc.querySelector('[data-view="activity"]')?.getAttribute('aria-pressed'), 'true');
      assert.equal(app.entries.filter(entry => entry.registrant === 'dsh-nav-fold:workspace-views').length, 1);
    }
    assert.deepEqual(writes, []);
  } finally { app.dispose(); }
});

test('actual scoped Gb peer suspends Activity through two Bot-Agent cycles without saving off', async () => {
  const app = mount({ active: true, rawScoped: true });
  const writes = [];
  const set = app.form.set.bind(app.form);
  app.form.set = async (field, value) => { writes.push([field, value]); return set(field, value); };
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    assert.equal(app.entries.length, 2);
    assert.ok(app.entries.every(entry => entry.options.name === undefined));
    for (let i = 0; i < 2; i++) {
      const peer = app.slots.addPeer('Gb', -101);
      await flush();
      assert.equal(peer.locale, undefined);
      assert.equal(peer.children, undefined);
      assert.equal(app.entries.length, 2, 'only the native entry and Gb peer remain');
      assert.ok(app.entries.includes(peer), 'the peer remains registered');
      assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
      assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
      assert.deepEqual(writes, []);
      app.slots.removePeer('Gb'); await flush();
      assert.equal(app.entries.length, 2, 'native and own entry return after peer removal');
      assert.equal(app.entries.includes(peer), false, 'peer removal does not remove the native Gb entry');
      assert.equal(app.doc.querySelector('[data-view="activity"]')?.getAttribute('aria-pressed'), 'true');
      assert.deepEqual(writes, []);
    }
  } finally { app.dispose(); }
});

test('wrong explicit native slot name during scoped Gb peer suspension hard-quarantines on departure', async () => {
  const app = mount({ active: true, rawScoped: true });
  const writes = [];
  const set = app.form.set.bind(app.form);
  app.form.set = async (field, value) => { writes.push([field, value]); return set(field, value); };
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    const peer = app.slots.addPeer('Gb', -101); await flush();
    assert.equal(app.entries.length, 2);
    assert.ok(app.entries.includes(peer));
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    assert.deepEqual(writes, []);
    app.entries[0].options.name = 'wrong-slot';
    app.slots.removePeer('Gb'); await flush();
    assert.deepEqual(writes, [['workspaceViewsEnabled', false]]);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    assert.deepEqual(app.entries.map(entry => entry.registrant), ['Gb'], 'no own slot override remains');
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.doc.querySelector('#workspaces').textContent, 'Native workspace tree');
    app.form.publish(true); await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null, 'ready(true) alone cannot rearm hard quarantine');
    assert.deepEqual(app.entries.map(entry => entry.registrant), ['Gb']);
  } finally { app.dispose(); }
});

test('wrong explicit own slot name during scoped registration hard-quarantines', async () => {
  const app = mount({ active: true, rawScoped: true });
  const writes = [];
  const set = app.form.set.bind(app.form);
  app.form.set = async (field, value) => { writes.push([field, value]); return set(field, value); };
  const register = app.slots.register.bind(app.slots);
  app.slots.register = (options, component) => {
    const unregister = register(options, component);
    if (options.registrant === 'dsh-nav-fold:workspace-views') {
      app.entries.find(entry => entry.registrant === options.registrant).options.name = 'wrong-slot';
    }
    return unregister;
  };
  try {
    app.doc.querySelector('[data-view="activity"]').click(); await flush();
    assert.deepEqual(writes, [['workspaceViewsEnabled', false]]);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    assert.deepEqual(app.entries.map(entry => entry.registrant), ['Gb']);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.doc.querySelector('#workspaces').textContent, 'Native workspace tree');
  } finally { app.dispose(); }
});

test('actual scoped Gb peer suspends Workspace without saving off', async () => {
  const app = mount({ active: true, rawScoped: true });
  const writes = [];
  app.form.set = async (field, value) => { writes.push([field, value]); return true; };
  try {
    assert.ok(app.doc.querySelector('[data-dsh-workspace-tabs-row]'));
    app.slots.addPeer('Gb', -101); await flush();
    assert.equal(app.entries.length, 2);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    assert.deepEqual(writes, []);
    app.slots.removePeer('Gb'); await flush();
    assert.equal(app.entries.length, 1);
    assert.ok(app.doc.querySelector('[data-dsh-workspace-tabs-row]'));
    assert.deepEqual(writes, []);
  } finally { app.dispose(); }
});

test('peer arriving while Activity selected withdraws only our occupant and bar', async () => {
  const app = mount({ active: true });
  try {
    await flush();
    app.doc.querySelector('[data-view="activity"]').click();
    assert.equal(app.entries.length, 2);
    app.slots.addPeer();
    await flush();
    assert.equal(app.entries.length, 2, 'native and peer only');
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true, 'verified peer leaves saved intent intact');
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
    assert.equal(app.doc.querySelector('#workspaces').textContent, 'Native workspace tree');
    app.slots.removePeer(); await flush();
    assert.equal(app.doc.querySelector('[data-view="activity"]')?.getAttribute('aria-pressed'), 'true');
    assert.equal(app.entries.length, 2, 'own view returns only after peer leaves');
  } finally { app.dispose(); }
});

test('synchronous slot notifications do not recursively register or unregister our occupant', async () => {
  const app = mount({ active: true, syncCallbacks: true });
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    assert.equal(app.entries.length, 2, 'one native and one plugin-owned entry');
    app.doc.querySelector('[data-view="workspace"]').click();
    assert.equal(app.entries.length, 1, 'switching to native removes only our entry');
    app.doc.querySelector('[data-view="favorites"]').click();
    assert.equal(app.entries.length, 2);
    app.slots.addPeer();
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    assert.equal(app.entries.length, 2, 'native and peer remain');
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
    app.slots.removePeer(); await flush();
    assert.equal(app.doc.querySelector('[data-view="favorites"]')?.getAttribute('aria-pressed'), 'true');
    assert.equal(app.entries.length, 2, 'native and own entry return');
  } finally { app.dispose(); }
});

test('auto-resume never exposes controls while own registration loses native priority', async () => {
  const app = mount({ active: true, syncCallbacks: true });
  const writes = [];
  const set = app.form.set.bind(app.form);
  app.form.set = async (field, value) => { writes.push(value); return set(field, value); };
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    app.slots.addPeer(); await flush();
    app.entries.find(entry => entry.registrant === 'Gb').options.priority = -200;
    const observed = [];
    app.slots.subscribe('sidebar.workspaces', () => {
      if (app.entries.some(entry => entry.registrant === 'dsh-nav-fold:workspace-views')) {
        observed.push(Boolean(app.doc.querySelector('[data-dsh-workspace-tabs-row]')));
      }
    });
    app.slots.removePeer(); await flush();
    assert.deepEqual(observed, [false], 'failed winner registration cannot show unverified controls');
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.entries.length, 1);
    assert.deepEqual(writes, [false], 'genuine own override failure is hard quarantine');
  } finally { app.dispose(); }
});

test('Workspace view remains suspended until every peer leaves', async () => {
  const app = mount({ active: true, syncCallbacks: true });
  const writes = [];
  app.form.set = async (field, value) => { writes.push(value); return true; };
  try {
    assert.ok(app.doc.querySelector('[data-dsh-workspace-tabs-row]'));
    app.slots.addPeer('peer-one'); await flush();
    app.slots.addPeer('peer-two'); await flush();
    app.slots.removePeer('peer-one'); await flush();
    assert.equal(app.entries.length, 2);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    assert.deepEqual(writes, []);
    app.slots.removePeer('peer-two'); await flush();
    assert.equal(app.entries.length, 1);
    assert.ok(app.doc.querySelector('[data-dsh-workspace-tabs-row]'));
    assert.deepEqual(writes, []);
  } finally { app.dispose(); }
});

test('peer joining synchronously during own register keeps Activity suspended without saving off', async () => {
  const app = mount({ active: true, syncCallbacks: true, rawScoped: true, peers: [{ options: { priority: -101 }, registrant: 'Gb' }], mode: 'activity' });
  const writes = [];
  app.form.set = async (field, value) => { writes.push(value); return true; };
  try {
    await flush();
    let join = true;
    const observed = [];
    app.slots.subscribe('sidebar.workspaces', () => {
      if (join && app.entries.some(entry => entry.registrant === 'dsh-nav-fold:workspace-views')) {
        join = false;
        observed.push(Boolean(app.doc.querySelector('[data-dsh-workspace-tabs-row]')));
        app.slots.addPeer('Gb', -101);
      }
    });
    app.slots.removePeer('Gb'); await flush();
    assert.equal(join, false, 'race was exercised');
    assert.deepEqual(observed, [false]);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.deepEqual(writes, []);
    app.slots.removePeer('Gb'); await flush();
    assert.equal(app.doc.querySelector('[data-view="activity"]')?.getAttribute('aria-pressed'), 'true');
    assert.equal(app.entries.filter(entry => entry.registrant === 'dsh-nav-fold:workspace-views').length, 1);
    assert.deepEqual(writes, []);
  } finally { app.dispose(); }
});

test('a peer joining synchronously during our unregister is detected after the transition', async () => {
  const app = mount({ active: true, syncCallbacks: true });
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    let join = true;
    app.slots.subscribe('sidebar.workspaces', () => {
      if (join && app.entries.length === 1) { join = false; app.slots.addPeer(); }
    });
    app.doc.querySelector('[data-view="workspace"]').click();
    await flush();
    assert.equal(app.entries.length, 2, 'native and peer remain');
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
    app.slots.removePeer(); await flush();
    assert.equal(app.doc.querySelectorAll('[data-dsh-workspace-tabs] [data-view]').length, 3);
    assert.equal(app.entries.length, 1, 'native view remains selected after peer leaves');
  } finally { app.dispose(); }
});

test('failed automatic disable and form loading cannot silently rearm a quarantined view', async () => {
  const app = mount({ active: true });
  try {
    app.form.set = async () => false;
    app.doc.querySelector('[data-dsh-workspace-tabs]').remove(); await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true, 'failed disable leaves saved state unchanged');
    app.form.setStatus('loading');
    app.form.publish(true);
    await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null, 'ready(true) is not a saved off→on user retry');
  } finally { app.dispose(); }
});

test('settings Save rejection keeps a retryable draft and explains the failure', async () => {
  const app = mount();
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(app.settingsPages.get('dsh-nav-fold'), { view: 'page' })); });
    await React.act(async () => { host.querySelector('input').click(); });
    assert.equal(host.querySelector('input').checked, true);
    app.form.set = async () => { throw Error('temporary write failure'); };
    await React.act(async () => { host.querySelector('button').click(); await flush(); });
    assert.match(host.textContent, /未能保存，请重试/);
    assert.equal(host.querySelector('input').checked, true, 'failed Save leaves the draft available');
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('settings layout stays scoped, uses host theme tokens and adapts at narrow widths', () => {
  assert.match(source, /\[data-dsh-nav-fold-settings\] \[data-dsh-nav-fold-option\] \{[^}]*grid-template-columns/s);
  assert.match(source, /\[data-dsh-nav-fold-settings\][^{}]*\{[^}]*var\(--dsw-alias-border-l1\)/s);
  assert.match(source, /@media \(max-width: 540px\)[^{}]*\{[^}]*\[data-dsh-nav-fold-settings\]/s);
});

test('settings groups navigation and space with concise binding help and visible module credit', async () => {
  const app = mount({ active: true });
  const previousWindow = globalThis.window, previousDocument = globalThis.document;
  const previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(app.settingsPages.get('dsh-nav-fold'), { view: 'page' })); });
    const navigation = host.querySelector('[data-dsh-nav-fold-group="navigation"]');
    const space = host.querySelector('[data-dsh-nav-fold-group="space"]');
    assert.ok(navigation && space, 'two purpose-based settings groups replace unrelated headings');
    assert.deepEqual([...navigation.querySelectorAll('[data-dsh-nav-fold-option]')].map((row) => row.dataset.dshNavFoldOption), ['views', 'session-navigation']);
    assert.deepEqual([...space.querySelectorAll('[data-dsh-nav-fold-option]')].map((row) => row.dataset.dshNavFoldOption), ['brand']);
    assert.match(navigation.querySelector('[data-dsh-nav-fold-option="views"]').textContent, /待处理.*最近/,
      'Activity description includes waiting and recent sessions, not just running ones');
    assert.equal(host.querySelectorAll('input[type="checkbox"]').length, 3);
    assert.equal(host.querySelectorAll('button[type="button"]').length, 3, 'each persisted choice keeps its independent Save');
    const guide = navigation.querySelector('[data-dsh-nav-fold-guide]');
    assert.equal(guide?.tagName, 'OL', 'set up steps have a scannable order');
    assert.equal(guide.querySelectorAll('li').length, 3);
    assert.match(guide.textContent, /DSH 设置.*快捷键.*会话导航/s);
    assert.match(guide.textContent, /无线麦.*小米蓝牙遥控器/s);
    assert.match(navigation.textContent, /不直接连接蓝牙/);
    assert.match(navigation.textContent, /↑↓.*←→.*Enter.*Esc/s);
    const credit = space.querySelector('a[href="https://github.com/stoner-byte/dsh-hide-brand"]');
    assert.ok(credit, 'the included source is credited at its own switch');
    assert.match(space.textContent, /收录并适配.*stoner-byte.*dsh-hide-brand.*MIT/s);
    assert.match(space.textContent, /macOS/);
    assert.match(space.textContent, /关闭仅移除 Fold 自身的隐藏样式/);
    assert.doesNotMatch(space.textContent, /关闭后恢复 DSH 原有品牌行/);
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('navigation setting guides shortcut mapping and independently preserves retryable draft', async () => {
  const app = mount({ active: true });
  const previousWindow = globalThis.window, previousDocument = globalThis.document;
  const previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(app.settingsPages.get('dsh-nav-fold'), { view: 'page' })); });
    const navigation = host.querySelector('input[data-dsh-nav-fold-navigation-enabled]');
    const save = host.querySelector('button[data-dsh-nav-fold-navigation-save]');
    assert.ok(navigation && save, 'dedicated navigation switch and Save appear in the plugin settings');
    assert.equal(navigation.checked, true, 'existing shortcut users are not disabled on upgrade');
    assert.match(host.textContent, /DSH 设置.*快捷键.*会话导航/s);
    assert.match(host.textContent, /无线麦/);
    assert.match(host.textContent, /冲突/);
    await React.act(async () => { navigation.click(); app.form.publishValue({ hideBrandEnabled: true }); });
    assert.equal(navigation.checked, false, 'another setting does not discard the unsaved navigation draft');
    const set = app.form.set.bind(app.form);
    app.form.set = async () => false;
    await React.act(async () => { save.click(); await flush(); });
    assert.equal(navigation.checked, false);
    assert.match(host.textContent, /导航设置未能保存/);
    assert.equal(app.form.getSnapshot().value.navigationEnabled, undefined);
    app.form.set = set;
    await React.act(async () => { save.click(); await flush(); });
    assert.equal(app.form.getSnapshot().value.navigationEnabled, false);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    assert.equal(app.form.getSnapshot().value.hideBrandEnabled, true);
    await React.act(async () => { app.form.publish(false); });
    assert.match(host.textContent, /先.*三栏/, 'workspace views are an explicit prerequisite');
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('brand setting saves independently and a failed save keeps its retryable draft', async () => {
  const app = mount();
  const previousWindow = globalThis.window, previousDocument = globalThis.document;
  const previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(app.settingsPages.get('dsh-nav-fold'), { view: 'page' })); });
    const brandInput = host.querySelector('input[data-dsh-nav-fold-brand-enabled]');
    const save = host.querySelector('button[data-dsh-nav-fold-brand-save]');
    assert.ok(brandInput && save, 'brand checkbox and its own Save button are present');
    assert.equal(brandInput.checked, false);
    assert.equal(save.disabled, true);
    await React.act(async () => { brandInput.click(); });
    assert.equal(brandInput.checked, true);
    await React.act(async () => { app.form.publishValue({ workspaceViewsEnabled: false }); });
    assert.equal(brandInput.checked, true, 'unrelated workspace snapshot must not discard an unsaved brand draft');
    assert.equal(save.disabled, false);
    const originalSet = app.form.set.bind(app.form);
    app.form.set = async () => false;
    await React.act(async () => { save.click(); await flush(); });
    assert.equal(brandInput.checked, true, 'failed save leaves the draft available');
    assert.equal(app.form.getSnapshot().value.hideBrandEnabled, false);
    assert.match(host.textContent, /品牌设置未能保存/);
    app.form.set = originalSet;
    await React.act(async () => { save.click(); await flush(); });
    assert.equal(app.form.getSnapshot().value.hideBrandEnabled, true);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false, 'brand is independent of workspace views');
    assert.ok(app.doc.querySelector('style[data-plugin-css="dsh-nav-fold/hide-brand"]'));
    await React.act(async () => { brandInput.click(); save.click(); await flush(); });
    assert.equal(app.form.getSnapshot().value.hideBrandEnabled, false);
    assert.equal(app.doc.querySelector('style[data-plugin-css="dsh-nav-fold/hide-brand"]'), null);
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('saving either setting preserves the other unsaved draft in both orders', async () => {
  const app = mount();
  const previousWindow = globalThis.window, previousDocument = globalThis.document;
  const previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(app.settingsPages.get('dsh-nav-fold'), { view: 'page' })); });
    const workspace = host.querySelector('input:not([data-dsh-nav-fold-brand-enabled])');
    const brand = host.querySelector('input[data-dsh-nav-fold-brand-enabled]');
    const saveWorkspace = host.querySelector('button:not([data-dsh-nav-fold-brand-save])');
    const saveBrand = host.querySelector('button[data-dsh-nav-fold-brand-save]');
    await React.act(async () => { workspace.click(); brand.click(); });
    await React.act(async () => { saveWorkspace.click(); await flush(); });
    assert.equal(brand.checked, true, 'saving workspace does not reset brand draft');
    assert.equal(app.form.getSnapshot().value.hideBrandEnabled, false);
    await React.act(async () => { saveBrand.click(); await flush(); });
    assert.equal(app.form.getSnapshot().value.hideBrandEnabled, true);
    await React.act(async () => { workspace.click(); brand.click(); });
    await React.act(async () => { saveBrand.click(); await flush(); });
    assert.equal(workspace.checked, false, 'saving brand does not reset workspace draft');
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    await React.act(async () => { saveWorkspace.click(); await flush(); });
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('brand style remains independent while DS-Bot temporarily occupies the workspace slot', async () => {
  const app = mount({ active: true });
  const style = () => app.doc.querySelector('style[data-plugin-css="dsh-nav-fold/hide-brand"]');
  try {
    await app.form.set('hideBrandEnabled', true);
    assert.ok(style());
    app.slots.addPeer('ds-bot-client', -101); await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    assert.ok(style(), 'brand style is unrelated to temporary workspace suspension');
    app.form.publish(false); await flush();
    assert.ok(style(), 'switching workspace views off does not reset the brand choice');
    app.slots.removePeer('ds-bot-client'); await flush();
    assert.ok(style());
  } finally { app.dispose(); }
  assert.equal(style(), null, 'disposing the bundle removes the brand rule');
});

test('after structural damage only settings off-to-on Save can rearm a now-safe view', async () => {
  const app = mount({ active: true });
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    app.doc.querySelector('[data-dsh-workspace-tabs]').remove(); await flush();
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(app.settingsPages.get('dsh-nav-fold'), { view: 'page' })); });
    await React.act(async () => { host.querySelector('input').click(); });
    await React.act(async () => { host.querySelector('button').click(); await flush(); });
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    assert.equal(app.doc.querySelectorAll('[data-dsh-workspace-tabs] [data-view]').length, 3);
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('a concurrent ready(true) cannot release quarantine while settings Save is still pending', async () => {
  const app = mount({ active: true });
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    app.doc.querySelector('[data-dsh-workspace-tabs]').remove(); await flush();
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(app.settingsPages.get('dsh-nav-fold'), { view: 'page' })); });
    await React.act(async () => { host.querySelector('input').click(); });
    let rejectPending;
    app.form.set = () => new Promise((_, reject) => { rejectPending = reject; });
    await React.act(async () => { host.querySelector('button').click(); });
    await React.act(async () => { app.form.publish(true); }); // unrelated external/reload notification, not a successful Save
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
    await React.act(async () => { rejectPending(Error('Save refused')); await flush(); });
    assert.match(host.textContent, /未能保存，请重试/);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('a peer masquerading as the native workspace cannot be shadowed', async () => {
  const masquerade = { options: { name: 'sidebar.workspaces' }, registrant: 'peer-plugin', locale: 'workspace', children: native().children };
  const app = mount({ active: true, nativePresent: false, peers: [masquerade] });
  try {
    await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
    assert.equal(app.entries.length, 1);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
  } finally { app.dispose(); }
});

test('peer arriving with damaged owned DOM hard-quarantines instead of suspending', async () => {
  const app = mount({ active: true });
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    app.doc.querySelector('[data-dsh-workspace-tabs]').remove();
    app.slots.addPeer('ds-bot-client', -101); await flush();
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    assert.deepEqual(app.entries.map(entry => entry.registrant).sort(), ['Gb', 'ds-bot-client'].sort());
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    app.slots.removePeer('ds-bot-client'); await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null, 'peer departure cannot rearm hard quarantine');
  } finally { app.dispose(); }
});

test('peer with malformed host slot specification still hard-quarantines', async () => {
  const app = mount({ active: true });
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    app.slots.spec = () => ({ kind: 'list', scope: 'root' });
    app.slots.addPeer(); await flush();
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    assert.equal(app.entries.length, 2, 'only native and peer remain');
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
  } finally { app.dispose(); }
});

test('peer with corrupted native registration still hard-quarantines', async () => {
  const app = mount({ active: true });
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    app.entries[0].children = {};
    app.slots.addPeer(); await flush();
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    assert.equal(app.entries.length, 2, 'only untrusted native and peer remain');
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
  } finally { app.dispose(); }
});

test('temporarily empty native registration withdraws and resumes without persisting off', async () => {
  const app = mount({ active: true, nativePresent: false });
  const writes = [];
  app.form.set = async (field, value) => { writes.push([field, value]); return true; };
  try {
    await flush();
    assert.equal(app.entries.length, 0);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
    assert.deepEqual(writes, []);
    app.slots.addNative(); await flush();
    assert.equal(app.doc.querySelectorAll('[data-dsh-workspace-tabs] [data-view]').length, 3);
    assert.deepEqual(writes, []);
  } finally { app.dispose(); }
});

test('temporary region or footer loss withdraws Activity without saving off and restores after host recovery', async () => {
  for (const selector of ['.kB3qhq_regionArea', '.kB3qhq_footArea']) {
    const app = mount({ active: true });
    const writes = [];
    app.form.set = async (field, value) => { writes.push([field, value]); return true; };
    try {
      app.doc.querySelector('[data-view="activity"]').click();
      const missing = app.doc.querySelector(selector);
      missing.remove(); await flush();
      assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
      assert.equal(app.entries.length, 1);
      assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
      assert.deepEqual(writes, []);
      const root = app.doc.querySelector('.kB3qhq_root');
      if (selector === '.kB3qhq_regionArea') root.insertBefore(missing, root.querySelector('.kB3qhq_footArea'));
      else root.append(missing);
      await flush();
      assert.equal(app.doc.querySelector('[data-view="activity"]')?.getAttribute('aria-pressed'), 'true');
      assert.equal(app.entries.length, 2);
      assert.deepEqual(writes, []);
    } finally { app.dispose(); }
  }
});

test('moved intact bar with a peer is hard-quarantined, not peer-suspended', async () => {
  const app = mount({ active: true });
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    const bar = app.doc.querySelector('[data-dsh-workspace-tabs-row]');
    app.doc.querySelector('.kB3qhq_root').append(bar);
    app.slots.addPeer(); await flush();
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.entries.length, 2);
  } finally { app.dispose(); }
});

test('malformed peer entry cannot be classified as a reversible competitor', async () => {
  for (const peer of [{ options: { name: 'wrong-slot' }, registrant: 'peer' }, { options: { name: 'sidebar.workspaces' } }]) {
    const app = mount({ active: true });
    try {
      app.slots.addPeer(); await flush();
      app.entries.push(peer); app.slots.removePeer(); await flush();
      assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
      assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    } finally { app.dispose(); }
  }
});

test('duplicate COMPLETE native identity beside the real native hard-quarantines', async () => {
  const app = mount({ active: true, rawScoped: true });
  const writes = [];
  const set = app.form.set.bind(app.form);
  app.form.set = async (field, value) => { writes.push([field, value]); return set(field, value); };
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    app.entries.push(native(true));
    app.slots.addPeer('other'); await flush();
    assert.deepEqual(writes, [['workspaceViewsEnabled', false]]);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    assert.equal(app.entries.filter(entry => entry.registrant === 'dsh-nav-fold:workspace-views').length, 0);
  } finally { app.dispose(); }
});

test('explicit wrong slot name on scoped peer hard-quarantines', async () => {
  const app = mount({ active: true, rawScoped: true });
  const writes = [];
  const set = app.form.set.bind(app.form);
  app.form.set = async (field, value) => { writes.push([field, value]); return set(field, value); };
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    const peer = app.slots.addPeer('Gb', -101);
    peer.options.name = 'wrong-slot';
    await flush();
    assert.deepEqual(writes, [['workspaceViewsEnabled', false]]);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
  } finally { app.dispose(); }
});

test('duplicate own registration beside a peer hard-quarantines', async () => {
  const app = mount({ active: true });
  try {
    app.doc.querySelector('[data-view="activity"]').click();
    app.entries.push({ options: { name: 'sidebar.workspaces', priority: -100 }, registrant: 'dsh-nav-fold:workspace-views' });
    app.slots.addPeer(); await flush();
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]'), null);
  } finally { app.dispose(); }
});

test('approved framed tab is icon-only with accessible names', async () => {
  const app = mount({ active: true });
  try {
    await flush();
    const buttons = [...app.doc.querySelectorAll('[data-dsh-workspace-tabs] button[data-view]')];
    assert.deepEqual(buttons.map(button => button.textContent), ['', '', '']);
    assert.ok(buttons.every(button => button.querySelector('svg[aria-hidden="true"]')));
    assert.ok(buttons.every(button => button.getAttribute('aria-label')));
  } finally { app.dispose(); }
});

test('one-child tabs remain visible while selecting Activity and preserve native slot', async () => {
  const app = mount({ active: true });
  try {
    await flush();
    const row = app.doc.querySelector('[data-dsh-workspace-tabs-row]');
    const tabs = app.doc.querySelector('[data-dsh-workspace-tabs]');
    assert.equal(row.children.length, 1);
    assert.equal(row.firstElementChild, tabs);
    assert.equal(tabs.hidden, false);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-toggle]'), null);
    assert.equal(tabs.querySelectorAll('button[data-view]').length, 3);
    app.doc.querySelector('[data-view="activity"]').click();
    assert.equal(tabs.hidden, false);
    assert.equal(app.doc.querySelector('[data-view="activity"]').getAttribute('aria-pressed'), 'true');
    assert.equal(app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views')?.component !== undefined, true);
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, true);
  } finally { app.dispose(); }
});

test('legacy folded preference is ignored without clearing or rewriting storage', async () => {
  const app = mount({ active: true, folded: true });
  try {
    await flush();
    const key = 'dsh-nav-fold:workspace-tabs-collapsed';
    const tabs = app.doc.querySelector('[data-dsh-workspace-tabs]');
    assert.equal(tabs.hidden, false);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-toggle]'), null);
    app.doc.querySelector('[data-view="favorites"]').click();
    assert.equal(tabs.hidden, false);
    assert.equal(app.dom.window.localStorage.getItem(key), 'true');
    app.form.publish(false); await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.entries.length, 1);
    app.form.publish(true); await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs]').hidden, false);
    assert.equal(app.dom.window.localStorage.getItem(key), 'true');
    app.slots.addPeer(); await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.doc.querySelector('#workspaces').textContent, 'Native workspace tree');
  } finally { app.dispose(); }
});

test('legacy folded key is no longer referenced by the client', () => {
  assert.doesNotMatch(source, /dsh-nav-fold:workspace-tabs-collapsed/);
});

test('host removing the sole owned tabs child quarantines alternate view instead of leaving an invisible override', async () => {
  const app = mount({ active: true });
  try {
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    app.doc.querySelector('[data-dsh-workspace-tabs]').remove(); await flush();
    assert.equal(app.form.getSnapshot().value.workspaceViewsEnabled, false);
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.entries.length, 1, 'own singleton override removed');
    assert.equal(app.doc.querySelector('#workspaces').textContent, 'Native workspace tree');
  } finally { app.dispose(); }
});

test('compact Fold three-tab frame matches native New Session width without double padding', () => {
  const css = source.match(/\[data-dsh-workspace-tabs-row\]\s*\{([^}]*)\}/)?.[1];
  assert.ok(css, 'plugin-owned layout row exists');
  assert.match(css, /display:\s*grid/);
  assert.match(css, /grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  // Native rc.1 uses paint inset 3px + 1px = 4px; rc.5 has no variable, so fallback 1px + 1px = 2px.
  // jsdom cannot resolve calc(var(...)) into computed layout, so assert the actual scoped CSS expression.
  assert.match(css, /margin:\s*0\s+calc\(var\(--dsh-sidebar-paint-inset,\s*1px\)\s*\+\s*1px\)\s+8px\s*;/, 'tab track follows the native New Session horizontal inset and retains its bottom gap');
  assert.doesNotMatch(css, /padding(?:-inline|-left|-right)?\s*:/, 'sidebar root already contributes horizontal padding');
  assert.doesNotMatch(source, /\[data-dsh-workspace-tabs-row\]::before/);
  assert.doesNotMatch(source, /\[data-dsh-workspace-tabs-row\]\[data-collapsed/);
});

test('quiet selected Tab keeps rendered glyphs, pressed state, and native cleanup', async () => {
  const app = mount({ active: true });
  try {
    await flush();
    const tabs = app.doc.querySelector('[data-dsh-workspace-tabs]');
    assert.ok(tabs);
    assert.equal(tabs.querySelectorAll('button[data-view] svg').length, 3);
    assert.deepEqual([...tabs.querySelectorAll('button[data-view]')].map(button => button.getAttribute('aria-pressed')), ['true', 'false', 'false']);
    tabs.querySelector('[data-view="favorites"]').click();
    assert.deepEqual([...tabs.querySelectorAll('button[data-view]')].map(button => button.getAttribute('aria-pressed')), ['false', 'false', 'true']);
    assert.ok(app.doc.querySelector('[data-dsh-workspace-tabs-row]'));
    app.form.publish(false); await flush();
    assert.equal(app.doc.querySelector('[data-dsh-workspace-tabs-row]'), null);
    assert.equal(app.doc.querySelector('#workspaces').textContent, 'Native workspace tree');
  } finally { app.dispose(); }
  const indicator = source.match(/\[data-dsh-workspace-tabs\]::before\s*\{([^}]*)\}/)?.[1];
  assert.ok(indicator);
  assert.match(indicator, /background:\s*color-mix\(in srgb,\s*var\(--dsw-alias-interactive-bg-hover,\s*rgba\(128,128,128,\.10\)\)\s+85%,\s*var\(--dsw-alias-label-primary,\s*currentColor\)\s+15%\)/);
  assert.doesNotMatch(indicator, /--dsw-specific-sidebar-fill|box-shadow|background:\s*(?:#000|black)\b/);
  assert.match(source, /\[data-dsh-workspace-tabs\] > button\[data-view\]:focus-visible\s*\{[^}]*outline:/);
});

test('Pin B remains the lightly tilted Favorites glyph while selected', async () => {
  const app = mount({ active: true });
  try {
    await flush();
    const favorites = app.doc.querySelector('[data-view="favorites"]');
    const path = 'M8.5 5.5h7l-1 4 2 3v1H7.5v-1l2-3-1-4Z';
    assert.equal(favorites.querySelector('svg g')?.getAttribute('transform'), 'rotate(-24 12 12)');
    assert.equal(favorites.querySelector('svg path')?.getAttribute('d'), path);
    favorites.click();
    assert.equal(favorites.getAttribute('aria-pressed'), 'true');
    assert.equal(favorites.querySelector('svg path')?.getAttribute('d'), path);
  } finally { app.dispose(); }
});

test('small tab glyphs and reduced-motion support remain scoped', () => {
  assert.match(source, /\[data-dsh-workspace-tabs\] > button\[data-view\] svg\s*\{[^}]*width:\s*15px/);
  assert.match(source, /@media\s*\(prefers-reduced-motion:\s*reduce\)[^\n]*\[data-dsh-workspace-tabs\]::before/);
  assert.doesNotMatch(source, /\[data-dsh-workspace-tabs-toggle\]/);
});

test('Activity shows native status dots only for explicit pending running and unread completion', async () => {
  const app = mount({ active: true });
  try {
    await flush();
    app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const ids = ['wait', 'run', 'unread', 'idle'];
    const statuses = new Map([['wait', { pendingInteraction: { kind: 'approval' } }], ['run', { running: true }], ['unread', { completionUnread: true }]]);
    const markup = renderToStaticMarkup(React.createElement(View, {
      useSessions: () => ({ phase: 'ready', ids, byId: Object.fromEntries(ids.map((id, index) => [id, { id, title: `Session ${id}`, updatedAt: 100 - index }])) }),
      useSessionStatus: () => statuses,
      useWorkspaces: () => ({ items: [{ title: 'Demo', sessionIds: ids }], pinnedSessionIds: [], archivedSessionIds: [] }),
    }));
    assert.match(markup, /data-dsh-state-dot="warning"/);
    assert.match(markup, /data-dsh-state-dot="ongoing"/);
    assert.match(markup, /data-dsh-state-dot="done"/);
    assert.doesNotMatch(markup, /data-dsh-state-dot="error"/);
    assert.doesNotMatch(markup, />待处理<|>运行中<|>未读</);
    const fragment = app.doc.createElement('div');
    fragment.innerHTML = markup;
    for (const id of ['wait', 'run', 'unread']) {
      const subtitle = fragment.querySelector(`[data-dsh-nav-fold-session-id="${id}"] .dsh-nav-fold-session-subtitle`);
      assert.ok(subtitle, `${id} keeps its workspace subtitle`);
      assert.ok(subtitle.children[0]?.classList.contains('dsh-nav-fold-state-dot'), `${id} status leads the workspace name`);
      assert.equal(subtitle.children[1]?.textContent, 'Demo', `${id} workspace follows its status`);
    }
    const idle = fragment.querySelector('[data-dsh-nav-fold-session-id="idle"] .dsh-nav-fold-session-subtitle');
    assert.equal(idle?.children[0]?.textContent, 'Demo', 'idle workspace keeps its original left alignment');
    assert.equal(idle?.querySelector('.dsh-nav-fold-state-dot'), null, 'idle does not invent a status');
    assert.ok(fragment.querySelector('[data-dsh-nav-fold-session-id="unread"] .dsh-nav-fold-state-dot [data-dsh-state-dot="done"]'), 'completion semantics remain unchanged');
    app.doc.querySelector('[data-view="favorites"]').click();
    const favoritesMarkup = renderToStaticMarkup(React.createElement(View, {
      useSessions: () => ({ phase: 'ready', ids: ['unread'], byId: { unread: { id: 'unread', title: 'Session unread' } } }),
      useSessionStatus: () => statuses,
      useWorkspaces: () => ({ items: [{ title: 'Demo', sessionIds: ['unread'] }], pinnedSessionIds: ['unread'] }),
    }));
    const favorites = app.doc.createElement('div'); favorites.innerHTML = favoritesMarkup;
    const favoriteSubtitle = favorites.querySelector('[data-dsh-nav-fold-session-id="unread"] .dsh-nav-fold-session-subtitle');
    assert.equal(favoriteSubtitle?.children[0]?.textContent, 'Demo', 'Favorites workspace remains first');
    assert.ok(favoriteSubtitle?.children[1]?.classList.contains('dsh-nav-fold-state-dot'), 'Favorites status remains on the right');
  } finally { app.dispose(); }
});

test('current main conversation remains highlighted across Activity and Favorites, but not another main panel', async () => {
  const app = mount({ active: true });
  try {
    await flush();
    const sessions = { phase: 'ready', ids: ['a', 'b'], byId: {
      a: { id: 'a', title: 'Current', retainedBy: { mainView: 1 }, updatedAt: 30 },
      b: { id: 'b', title: 'Other', retainedBy: { mainView: 0 }, updatedAt: 20 },
    } };
    const props = { useSessions: () => sessions, useSessionStatus: () => new Map(),
      useWorkspaces: () => ({ items: [{ title: 'Demo', sessionIds: ['a', 'b'] }], pinnedSessionIds: ['a', 'b'], archivedSessionIds: [] }),
      usePanelInfo: () => false };
    for (const tab of ['activity', 'favorites']) {
      app.doc.querySelector(`[data-view="${tab}"]`).click();
      const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
      const markup = renderToStaticMarkup(React.createElement(View, props));
      assert.match(markup, /aria-current="page"[^>]*>.*Current/);
      assert.match(markup, /<button(?![^>]*aria-current)[^>]*aria-label="Other · Demo"/);
      const hidden = renderToStaticMarkup(React.createElement(View, { ...props, usePanelInfo: () => true }));
      assert.doesNotMatch(hidden, /aria-current="page"/);
    }
  } finally { app.dispose(); }
});

test('running dot alone has a looping pulse and respects reduced motion', async () => {
  const app = mount({ active: true });
  try {
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const markup = renderToStaticMarkup(React.createElement(View, {
      useSessions: () => ({ ids: ['run', 'idle'], byId: { run: { id: 'run', title: 'Run', running: true }, idle: { id: 'idle', title: 'Idle' } } }),
      useSessionStatus: () => new Map(), useWorkspaces: () => ({ items: [{ sessionIds: ['run', 'idle'] }], pinnedSessionIds: [] }),
    }));
    assert.match(markup, /class="dsh-nav-fold-state-dot dsh-nav-fold-state-dot-running"/);
    assert.equal((markup.match(/dsh-nav-fold-state-dot-running/g) || []).length, 1);
    assert.match(source, /\.dsh-nav-fold-state-dot-running\s*\{[^}]*animation:[^}]*infinite/);
    assert.match(source, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[^}]*\.dsh-nav-fold-state-dot-running[^}]*animation:\s*none/);
  } finally { app.dispose(); }
});

test('native session menu hands Activity and Favorites actions to the host', async () => {
  const calls = [];
  let activeTarget = null;
  const contextMenus = {
    open(target, point) { calls.push(['open', target, point]); activeTarget = target; },
    close() { calls.push(['close']); activeTarget = null; },
    active: { getSnapshot: () => activeTarget },
  };
  const app = mount({ active: true, nativeBuild: 'rc1', contextMenus,
    uiWorkspace: { openSession: id => calls.push(['openSession', id]) } });
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    await flush();
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    const useContextMenu = () => ({ getTriggerProps: target => ({
      onContextMenu: event => { event.preventDefault(); contextMenus.open(target, { x: event.clientX, y: event.clientY }); },
      onKeyDown: event => { if (event.key === 'F10' && event.shiftKey) contextMenus.open(target, { x: 0, y: 0 }); },
    }) });
    for (const [view, id, title] of [['activity', 'a', 'Activity A'], ['favorites', 'b', 'Favorite B']]) {
      app.doc.querySelector(`[data-view="${view}"]`).click();
      const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
      await React.act(async () => { if (!root) root = createRoot(host); root.render(React.createElement(View, {
        useContextMenu,
        useSessions: () => ({ ids: ['a', 'b'], byId: { a: { id: 'a', title: 'Activity A' }, b: { id: 'b', title: 'Favorite B' } } }),
        useSessionStatus: () => new Map(),
        useWorkspaces: () => ({ items: [{ title: 'Demo', sessionIds: ['a', 'b'] }], pinnedSessionIds: ['b'] }),
      })); });
      const row = [...host.querySelectorAll('.dsh-nav-fold-session')].find(node => node.querySelector(`[data-dsh-nav-fold-session-id="${id}"]`));
      assert.ok(row, `${view} row exists`);
      const dots = row.querySelector('[data-session-menu]');
      assert.ok(dots, 'native ellipsis exists');
      if (view === 'activity') {
        const organize = row.querySelector('[data-activity-organize]');
        assert.ok(organize, 'Activity has an organization control beside the native ellipsis');
        await React.act(async () => { organize.click(); });
        assert.equal(host.querySelectorAll('[data-activity-swatch]').length, 6, 'native Activity organizer shows a two-row color grid');
        const blue = host.querySelector('[data-activity-swatch="blue"]');
        blue.focus();
        await React.act(async () => { blue.dispatchEvent(new app.dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); });
        assert.equal(organize.getAttribute('aria-expanded'), 'false', 'Tab closes the swatch menu without selecting a color');
        assert.ok(app.doc.activeElement === dots, 'Tab moves to the neighboring native action');
        assert.equal(row.getAttribute('data-activity-color'), null, 'keyboard navigation does not change the marker');
        await React.act(async () => { organize.click(); });
        assert.ok([...host.querySelectorAll('[role="menuitem"]')].some(item => /固定在顶部/.test(item.textContent)), 'Activity-only placement is distinguished from native Pin');
        await React.act(async () => { organize.click(); });
      } else assert.equal(row.querySelector('[data-activity-organize], [data-activity-color]'), null, 'Favorites has no Activity actions');
      dots.getBoundingClientRect = () => ({ left: 12, bottom: 34 });
      await React.act(async () => { dots.click(); });
      assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))), ['open', { kind: 'session', value: { sessionId: id, displayTitle: title } }, { x: 12, y: 34 }]);
      await React.act(async () => { dots.click(); });
      assert.deepEqual(calls.at(-1), ['close'], 'second click closes the native menu');
      await React.act(async () => { row.dispatchEvent(new app.dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 7, clientY: 9 })); });
      assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))), ['open', { kind: 'session', value: { sessionId: id, displayTitle: title } }, { x: 7, y: 9 }]);
      await React.act(async () => { row.dispatchEvent(new app.dom.window.KeyboardEvent('keydown', { bubbles: true, key: 'F10', shiftKey: true })); });
      assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))), ['open', { kind: 'session', value: { sessionId: id, displayTitle: title } }, { x: 0, y: 0 }]);
      for (const event of [new app.dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 7, clientY: 9 }),
        new app.dom.window.KeyboardEvent('keydown', { bubbles: true, key: 'F10', shiftKey: true })]) {
        const before = calls.filter(call => call[0] === 'open').length;
        await React.act(async () => { dots.dispatchEvent(event); });
        assert.equal(calls.filter(call => call[0] === 'open').length - before, 1, `${view} ellipsis ${event.type} opens exactly once`);
        assert.equal(calls.some(call => call[0] === 'openSession'), false, 'menu gesture does not navigate');
      }
      assert.equal(dots.getAttribute('aria-haspopup'), 'menu');
      assert.equal(host.querySelector('[role="menu"], [data-session-pin], [data-session-archive], [role="dialog"]'), null);
      contextMenus.close();
    }
    assert.equal(calls.some(call => call[0] === 'openSession'), false);
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('pin button is a sibling of the open button and persists through uiWorkspace', async () => {
  const calls = [];
  const app = mount({ active: true, uiWorkspace: {
    openSession: id => calls.push(['open', id]),
    pinSession: async id => { calls.push(['pin', id]); },
    unpinSession: async id => { calls.push(['unpin', id]); },
  } });
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(View, {
      useSessions: () => ({ ids: ['a'], byId: { a: { id: 'a', title: 'Session A' } } }),
      useSessionStatus: () => new Map(),
      useWorkspaces: () => ({ items: [{ title: 'Demo', sessionIds: ['a'] }], pinnedSessionIds: [] }),
    })); });
    const row = host.querySelector('.dsh-nav-fold-session');
    const open = row?.querySelector('.dsh-nav-fold-session-main');
    const pin = row?.querySelector('[data-session-pin]');
    assert.ok(open && pin, 'main open and pin are separate controls');
    assert.equal(open.contains(pin), false, 'do not nest interactive buttons');
    assert.equal(pin.getAttribute('aria-pressed'), 'false');
    await React.act(async () => { pin.click(); await flush(); });
    assert.deepEqual(calls, [['pin', 'a']], 'Pin must not open conversation');
    await React.act(async () => { open.click(); });
    assert.deepEqual(calls, [['pin', 'a'], ['open', 'a']]);
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('ellipsis menu opens safe session actions without activating the main row', async () => {
  const calls = [];
  const app = mount({ active: true, uiWorkspace: {
    openSession: id => calls.push(['open', id]),
    pinSession: async id => { calls.push(['pin', id]); },
  } });
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(app.dom.window.navigator, 'clipboard', { configurable: true,
    value: { writeText: async text => { calls.push(['copy', text]); } } });
  let root;
  try {
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(View, {
      useSessions: () => ({ ids: ['a'], byId: { a: { id: 'a', title: 'Session A' } } }),
      useSessionStatus: () => new Map(),
      useWorkspaces: () => ({ items: [{ title: 'Demo', sessionIds: ['a'] }], pinnedSessionIds: [] }),
    })); });
    const row = host.querySelector('.dsh-nav-fold-session');
    const dots = row?.querySelector('[data-session-menu]');
    assert.ok(dots, 'independent ellipsis menu button exists');
    assert.equal(dots.getAttribute('aria-haspopup'), 'menu');
    await React.act(async () => { dots.click(); });
    let items = [...host.querySelectorAll('[role="menuitem"]')];
    assert.equal(items.length, 6, 'four legacy session actions remain alongside two icon-labeled Activity actions');
    for (const label of ['打开会话', '收藏会话', '归档会话', '复制会话 ID', '固定在顶部', '免打扰'])
      assert.ok(items.some(item => item.textContent.includes(label)), `${label} is available without replacing existing actions`);
    for (const label of ['固定在顶部', '免打扰']) {
      const item = items.find(button => button.textContent.includes(label));
      assert.ok(item, `${label} exists`);
      const content = item.lastElementChild?.querySelector('[data-activity-item-content]');
      assert.ok(item.lastElementChild?.matches('[data-menu-label]') && content?.lastElementChild?.matches('[data-activity-action-icon]') && content.lastElementChild.querySelector('svg'), `${label} has an SVG at the right of its text inside Host itemLabel`);
      assert.equal(item.querySelector('[data-menu-icon]'), null, 'Host default left-side icon is intentionally not used');
    }
    const swatches = [...host.querySelectorAll('[data-activity-swatch]')];
    assert.deepEqual(swatches.map(button => button.getAttribute('data-activity-swatch')), ['none', 'green', 'blue', 'violet', 'rose', 'amber']);
    assert.ok(swatches.every(button => button.getAttribute('role') === 'menuitemradio' && button.getAttribute('aria-label') && button.title && !button.disabled));
    assert.equal(swatches[0].getAttribute('aria-checked'), 'true', 'no color is a selected actionable swatch');
    assert.ok(swatches[0].querySelector('[data-activity-no-color-icon] svg'), 'no-color has a slashed mark icon');
    swatches[0].focus(); swatches[0].dispatchEvent(new app.dom.window.KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }));
    assert.equal(app.doc.activeElement, swatches[1], 'keyboard arrows move through the swatch grid');
    assert.deepEqual(calls, [], 'opening menu does not open the conversation');
    await React.act(async () => { items.find(item => /复制会话 ID/.test(item.textContent)).click(); await flush(); });
    assert.deepEqual(calls, [['copy', 'a']]);
    await React.act(async () => { dots.click(); });
    items = [...host.querySelectorAll('[role="menuitem"]')];
    await React.act(async () => { items.find(item => /收藏会话/.test(item.textContent)).click(); await flush(); });
    assert.deepEqual(calls, [['copy', 'a'], ['pin', 'a']]);
    await React.act(async () => { row.dispatchEvent(new app.dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true })); });
    assert.ok(host.querySelector('[role="menu"]'), 'right-click uses the same controlled menu');
    await React.act(async () => { host.querySelector('[role="menu"]').dispatchEvent(new app.dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    assert.equal(host.querySelector('[role="menu"]'), null, 'Escape closes menu');
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('failed unpin leaves the favorite pressed and offers retry', async () => {
  const calls = [];
  let fail;
  const app = mount({ active: true, uiWorkspace: {
    openSession: id => calls.push(['open', id]),
    unpinSession: id => { calls.push(['unpin', id]); return new Promise((_, reject) => { fail = reject; }); },
  } });
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    await flush(); app.doc.querySelector('[data-view="favorites"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(View, {
      useSessions: () => ({ ids: ['a'], byId: { a: { id: 'a', title: 'Saved' } } }),
      useSessionStatus: () => new Map(),
      useWorkspaces: () => ({ items: [{ title: 'Demo', sessionIds: ['a'] }], pinnedSessionIds: ['a'] }),
    })); });
    const pin = host.querySelector('[data-session-pin]');
    assert.equal(pin.getAttribute('aria-pressed'), 'true');
    await React.act(async () => { pin.click(); await flush(); });
    assert.equal(pin.disabled, true, 'in-flight writes cannot be submitted twice');
    await React.act(async () => { fail(Error('network failure')); await flush(); });
    assert.deepEqual(calls, [['unpin', 'a']], 'never navigates while unpinning');
    assert.equal(pin.disabled, false);
    assert.equal(pin.getAttribute('aria-pressed'), 'true', 'failed write cannot fake new snapshot');
    assert.match(host.querySelector('[role="alert"]').textContent, /请重试/);
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('native Activity reserves two actions beside its main button while legacy retains three controls', async () => {
  const app = mount({ active: true, nativeBuild: 'rc1', contextMenus: {
    open() {}, close() {}, active: { getSnapshot: () => null },
  } });
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    const props = { useSessions: () => ({ ids: ['a'], byId: { a: { id: 'a', title: 'Session A' } } }),
      useSessionStatus: () => new Map(), useWorkspaces: () => ({ items: [{ title: 'Demo', sessionIds: ['a'] }], pinnedSessionIds: [] }) };
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(View, {
      ...props, useContextMenu: () => ({ getTriggerProps: () => ({}) }),
    })); });
    const row = host.querySelector('.dsh-nav-fold-session');
    assert.equal(row.querySelectorAll('.dsh-nav-fold-session-actions button').length, 2, 'native Activity contains both independent actions in one reserved strip');
    assert.ok(row.querySelector('.dsh-nav-fold-session-actions [data-session-menu]'), 'Host ellipsis is retained');
    assert.ok(row.querySelector('.dsh-nav-fold-session-actions [data-activity-organize]'), 'Activity organizer anchors inside strip, not a flow-level Menu wrapper');
    assert.equal(row.lastElementChild.className, 'dsh-nav-fold-session-actions', 'Menu wrapper cannot expand the row flow');
    assert.match(row.className, /dsh-nav-fold-session-native/);
    assert.match(source, /\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session \.dsh-nav-fold-session-title,\s*\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session \.dsh-nav-fold-session-quiet-title-row\s*\{[^}]*padding-right:\s*0/,
      'Activity titles use the grid action track instead of obsolete absolute-positioned right padding');
    assert.match(source, /\.dsh-nav-fold-session-actions\s+button\s*\{[^}]*width:\s*24px;[^}]*height:\s*24px/);
    await React.act(async () => { root.render(React.createElement(View, props)); });
    assert.equal(host.querySelectorAll('.dsh-nav-fold-session-actions button').length, 3);
    assert.doesNotMatch(host.querySelector('.dsh-nav-fold-session').className, /dsh-nav-fold-session-native/);
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('session actions reserve title space and reveal on hover, focus or touch', () => {
  assert.match(source, /\.dsh-nav-fold-session-title\s*\{[^}]*padding-right:\s*82px/);
  assert.match(source, /\.dsh-nav-fold-session:hover\s+\.dsh-nav-fold-session-actions,\s*\.dsh-nav-fold-session:focus-within\s+\.dsh-nav-fold-session-actions/);
  assert.match(source, /@media\s*\(hover:\s*none\)\s*\{\s*\.dsh-nav-fold-session-actions\s*\{[^}]*opacity:\s*1/);
  assert.match(source, /\.dsh-nav-fold-session-actions\s+button:focus-visible\s*\{[^}]*outline:/);
});

test('two-line Activity and Favorites rows use compact padding without shrinking action hit targets', () => {
  assert.match(source, /\.dsh-nav-fold-session-main\s*\{[^}]*padding:\s*5px 10px/);
  assert.match(source, /\.dsh-nav-fold-session-actions\s+button\s*\{[^}]*width:\s*24px;[^}]*height:\s*24px/);
  assert.match(source, /\.dsh-nav-fold-activity-organize\s*\{[^}]*width:\s*24px;[^}]*height:\s*24px/);
});

test('reduced motion disables the action strip fade', () => {
  assert.ok(/@media\s*\(prefers-reduced-motion:\s*reduce\)[^\n]*\.dsh-nav-fold-session-actions\s*\{[^}]*transition:\s*none/.test(source), 'action fade must stop when reduced motion is requested');
});

async function withArchiveView(uiWorkspace, check, { favorites = false, url, activityPreferences, legacyActivityPreferences, activityMigrationMarker } = {}) {
  const app = mount({ active: true, uiWorkspace, url, activityPreferences, legacyActivityPreferences, activityMigrationMarker });
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    await flush(); app.doc.querySelector(`[data-view="${favorites ? 'favorites' : 'activity'}"]`).click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    const sessions = { ids: ['a'], byId: { a: { id: 'a', title: 'Session A' } } };
    let archived = [];
    const props = { useSessions: () => sessions, useSessionStatus: () => new Map(),
      useWorkspaces: () => ({ items: [{ title: 'Demo', sessionIds: ['a'] }], pinnedSessionIds: favorites ? ['a'] : [], archivedSessionIds: archived }) };
    const render = async () => React.act(async () => { root ||= createRoot(host); root.render(React.createElement(View, props)); });
    await render();
    await check({ app, host, render, archiveSnapshot: async () => { archived = ['a']; await render(); } });
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
}

test('Activity A hidden action gutter opens its row without turning action clicks into navigation', async () => {
  const calls = [];
  await withArchiveView({ openSession: id => calls.push(id) }, async ({ host }) => {
    const row = host.querySelector('[data-dsh-workspace-view="activity"] .dsh-nav-fold-session');
    const main = row.querySelector('.dsh-nav-fold-session-main');
    await React.act(async () => { row.click(); }); // Anonymous Chrome hit-test maps the hidden action gutter to this root.
    assert.deepEqual(calls, ['a'], 'blank Activity gutter remains part of the open-session hit area');
    await React.act(async () => { main.click(); });
    assert.deepEqual(calls, ['a', 'a'], 'main click opens exactly once, never through a duplicate root handler');
    await React.act(async () => { row.querySelector('[data-session-menu]').click(); });
    assert.deepEqual(calls, ['a', 'a'], 'action clicks cannot bubble into opening the session');
  });
  await withArchiveView({ openSession: id => calls.push(id) }, async ({ host }) => {
    await React.act(async () => { host.querySelector('.dsh-nav-fold-session').click(); });
    assert.deepEqual(calls, ['a', 'a'], 'Favorites root does not gain a new click action');
  }, { favorites: true });
});

const activeArchiveError = () => Object.assign(new Error('session busy'), { name: 'WorkspaceArchiveError', rpcError: { code: 'workspace/session-active' } });

for (const favorites of [false, true]) test(`archive button and menu share native API without navigation in ${favorites ? 'Favorites' : 'Activity'} until host snapshot`, async () => {
  const calls = [];
  await withArchiveView({ openSession: id => calls.push(['open', id]), archiveSession: async (...args) => { calls.push(['archive', ...args]); } }, async ({ host, archiveSnapshot }) => {
    const row = host.querySelector('.dsh-nav-fold-session');
    const open = row.querySelector('.dsh-nav-fold-session-main');
    const actions = row.querySelector('.dsh-nav-fold-session-actions');
    assert.deepEqual([...actions.children].map(child => child.matches('[data-session-menu], [data-session-archive], [data-session-pin]') ? child.getAttributeNames().find(name => name.startsWith('data-session-')) : child.querySelector('button')?.getAttributeNames().find(name => name.startsWith('data-session-'))), ['data-session-menu', 'data-session-archive', 'data-session-pin']);
    assert.ok([...actions.querySelectorAll('button')].every(button => !open.contains(button)), 'all action buttons are siblings of the main button');
    const archive = actions.querySelector('[data-session-archive]');
    assert.ok(archive, 'standalone archive button exists');
    await React.act(async () => { archive.click(); await flush(); });
    assert.deepEqual(calls, [['archive', 'a']]);
    assert.ok(host.querySelector('.dsh-nav-fold-session'), 'no optimistic removal');
    await React.act(async () => { actions.querySelector('[data-session-menu]').click(); });
    const menuArchive = [...host.querySelectorAll('[role="menuitem"]')].find(item => /归档会话/.test(item.textContent));
    assert.ok(menuArchive);
    await React.act(async () => { menuArchive.click(); await flush(); });
    assert.deepEqual(calls, [['archive', 'a'], ['archive', 'a']]);
    assert.equal(host.querySelector('[role="menu"]'), null);
    assert.ok(host.querySelector('.dsh-nav-fold-session'));
    await archiveSnapshot();
    assert.equal(host.querySelector('.dsh-nav-fold-session'), null, 'host archived IDs remove the row');
  }, { favorites });
});

test('known active archive refusal requires explicit confirmation and Cancel never stops work', async () => {
  const calls = [];
  await withArchiveView({ archiveSession: async (...args) => { calls.push(args); throw activeArchiveError(); } }, async ({ host }) => {
    await React.act(async () => { host.querySelector('[data-session-archive]').click(); await flush(); });
    assert.deepEqual(calls, [['a']]);
    const dialog = host.querySelector('[role="dialog"]');
    assert.ok(dialog, 'only known active refusal displays confirmation');
    assert.match(dialog.textContent, /停止.*运行|stop.*running/i);
    const cancel = [...dialog.querySelectorAll('button')].find(button => /取消|Cancel/.test(button.textContent));
    await React.act(async () => { cancel.click(); });
    assert.equal(host.querySelector('[role="dialog"]'), null);
    assert.deepEqual(calls, [['a']], 'Cancel never sends stopActivity');
  });
});

test('explicit archive confirmation stops once, guards pending submissions and preserves dialog for retry', async () => {
  const calls = [];
  let reject, resolve;
  await withArchiveView({ archiveSession: (...args) => {
    calls.push(args);
    if (calls.length === 1) return Promise.reject(activeArchiveError());
    return new Promise((yes, no) => { resolve = yes; reject = no; });
  } }, async ({ host, archiveSnapshot }) => {
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => /归档会话/.test(item.textContent)).click(); await flush(); });
    assert.equal(host.querySelector('[role="menu"]'), null);
    const confirm = () => [...host.querySelector('[role="dialog"]').querySelectorAll('button')].find(button => /归档并停止|Stop and archive/.test(button.textContent));
    assert.ok(confirm());
    await React.act(async () => { confirm().click(); });
    assert.equal(confirm().disabled, true);
    assert.equal(host.querySelector('[data-session-archive]').disabled, true);
    await React.act(async () => { confirm().click(); host.querySelector('[data-session-archive]').click(); host.querySelector('[aria-label="Close dialog"]').click(); });
    assert.deepEqual(JSON.parse(JSON.stringify(calls)), [['a'], ['a', { stopActivity: true }]], 'in-flight guard and close do not resubmit');
    assert.ok(host.querySelector('[role="dialog"]'));
    await React.act(async () => { reject(Error('temporary stop failure')); await flush(); });
    assert.ok(host.querySelector('[role="dialog"]'), 'failed confirmation remains retryable');
    assert.match(host.querySelector('[role="dialog"] [role="alert"]').textContent, /重试|retry/i);
    assert.equal(host.querySelector('[role="dialog"] [role="alert"]').className, 'dsh-nav-fold-archive-error', 'retry error needs styling even when Modal portals outside the row');
    await React.act(async () => { confirm().click(); });
    assert.deepEqual(JSON.parse(JSON.stringify(calls)), [['a'], ['a', { stopActivity: true }], ['a', { stopActivity: true }]]);
    await React.act(async () => { resolve(); await flush(); });
    assert.equal(host.querySelector('[role="dialog"]'), null);
    assert.ok(host.querySelector('.dsh-nav-fold-session'), 'successful promise still waits for authoritative host snapshot');
    await archiveSnapshot();
    assert.equal(host.querySelector('.dsh-nav-fold-session'), null);
  });
});

test('generic archive failure is non-destructive and can retry without forced stop', async () => {
  const calls = [];
  await withArchiveView({ archiveSession: async (...args) => { calls.push(args); throw Error('network'); } }, async ({ host }) => {
    await React.act(async () => { host.querySelector('[data-session-archive]').click(); await flush(); });
    assert.equal(host.querySelector('[role="dialog"]'), null);
    assert.match(host.querySelector('[role="alert"]').textContent, /重试|retry/i);
    assert.ok(host.querySelector('.dsh-nav-fold-session'));
    await React.act(async () => { host.querySelector('[data-session-archive]').click(); await flush(); });
    assert.deepEqual(calls, [['a'], ['a']], 'generic errors never trigger forced stop');
  }, { favorites: true });
});

test('missing archive API fails closed without a stop attempt or navigation', async () => {
  const calls = [];
  await withArchiveView({ openSession: id => calls.push(id) }, async ({ host }) => {
    const button = host.querySelector('[data-session-archive]');
    assert.equal(button.disabled, true);
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => /归档会话/.test(item.textContent)).click(); });
    assert.deepEqual(calls, []);
    assert.match(host.querySelector('[role="alert"]').textContent, /不可用|unavailable/i);
    assert.equal(host.querySelector('[role="dialog"]'), null);
  });
});

test('ordinary archive request blocks concurrent Pin and duplicate menu submissions', async () => {
  const calls = [];
  let resolve;
  await withArchiveView({ archiveSession: id => { calls.push(['archive', id]); return new Promise(yes => { resolve = yes; }); },
    unpinSession: async id => { calls.push(['unpin', id]); } }, async ({ host }) => {
    await React.act(async () => { host.querySelector('[data-session-archive]').click(); });
    assert.equal(host.querySelector('[data-session-pin]').disabled, true);
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    await React.act(async () => {
      [...host.querySelectorAll('[role="menuitem"]')].find(item => /归档会话/.test(item.textContent)).click();
      host.querySelector('[data-session-pin]').click(); });
    assert.deepEqual(calls, [['archive', 'a']]);
    await React.act(async () => { resolve(); await flush(); });
    assert.equal(host.querySelector('[data-session-archive]').disabled, false);
  }, { favorites: true });
});

test('archive confirmation retry error retains danger styling outside the row portal', () => {
  assert.match(source, /\.dsh-nav-fold-archive-error\s*\{[^}]*color:\s*var\(--dsw-alias-label-danger/);
});

test('archive controls reserve three targets at 220px without hover layout shifts', () => {
  const title = source.match(/\.dsh-nav-fold-session-title\s*\{([^}]*)\}/)?.[1];
  const actions = source.match(/\.dsh-nav-fold-session-actions\s*\{([^}]*)\}/)?.[1];
  assert.match(title, /padding-right:\s*82px/);
  assert.match(title, /overflow:\s*hidden/);
  assert.match(actions, /position:\s*absolute/);
  assert.match(actions, /gap:\s*2px/);
  assert.match(source, /@media\s*\(hover:\s*none\)[^\n]*\.dsh-nav-fold-session-actions/);
});

test('A left stripe spans the compact row while Quiet stays actionable', () => {
  const stripe = source.match(/\.dsh-nav-fold-color-mark\s*\{([^}]*)\}/)?.[1] || '';
  const quietMain = source.match(/\.dsh-nav-fold-session-quiet\s+\.dsh-nav-fold-session-main\s*\{([^}]*)\}/)?.[1] || '';
  assert.match(stripe, /left:\s*3px;[^}]*top:\s*4px;[^}]*bottom:\s*4px;[^}]*width:\s*3px/);
  assert.match(quietMain, /color:/);
  const grid = source.match(/\.dsh-nav-fold-color-grid\s*\{([^}]*)\}/)?.[1] || '';
  const swatch = source.match(/\.dsh-nav-fold-color-swatch\s*\{([^}]*)\}/)?.[1] || '';
  assert.match(grid, /display:\s*grid;[^}]*grid-template-columns:\s*repeat\(6,\s*30px\)/, 'all six preset colors occupy one row');
  assert.match(swatch, /width:\s*30px;[^}]*height:\s*30px/, 'compact swatches retain 30px click targets');
  assert.match(source, /\.dsh-nav-fold-session-actions\s+button\s*\{[^}]*width:\s*24px;[^}]*height:\s*24px/);
});

test('Activity menu A groups equal six-color choices under a visible color heading', async () => {
  await withArchiveView({}, async ({ host }) => {
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    const section = host.querySelector('[data-activity-color-section]');
    assert.ok(section, 'only the Activity organizer adds the color section');
    assert.equal(section.querySelector('[data-activity-color-heading]')?.textContent, '色标');
    const grid = section.querySelector('[role="group"][aria-label="活跃色标"]');
    assert.ok(grid, 'visible title and screen-reader group label agree');
    const swatches = [...grid.querySelectorAll('[data-activity-swatch]')];
    assert.deepEqual(swatches.map(button => button.dataset.activitySwatch),
      ['none', 'green', 'blue', 'violet', 'rose', 'amber'], 'old Host color IDs remain rollback-compatible slots');
    assert.deepEqual(swatches.map(button => button.title), ['清除色标', '青蓝', '钴蓝', '靛蓝', '雾紫', '银灰']);
    const css = source.match(/\.dsh-nav-fold-color-section\s*\{([^}]*)\}/)?.[1] || '';
    assert.match(css, /border-top:\s*1px/);
    assert.match(source, /\.dsh-nav-fold-color-heading\s*\{[^}]*font-size:\s*11px/);
  });
});

test('Activity cool palette uses Host light and dark modes with rollback-safe slots', async () => {
  const saved = JSON.stringify({ version: 1, sessions: { a: { color: 'green', quiet: true } } });
  const app = mount({ active: true, activityPreferences: saved });
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    const sidebarRoot = app.doc.querySelector('.kB3qhq_root');
    const ancestor = app.doc.createElement('div'); ancestor.className = 'host-dark'; sidebarRoot.before(ancestor); ancestor.append(sidebarRoot);
    app.doc.documentElement.style.setProperty('--dsw-alias-label-primary', '#26394f');
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    const props = { useSessions: () => ({ ids: ['a'], byId: { a: { id: 'a', title: 'Session A' } } }),
      useSessionStatus: () => new Map(), useWorkspaces: () => ({ items: [], pinnedSessionIds: [] }) };
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(View, props)); });
    const mark = host.querySelector('.dsh-nav-fold-color-mark');
    assert.equal(mark?.getAttribute('aria-label'), '色标: 青蓝', 'v1 green slot must not be spoken as task green');
    assert.equal(mark.style.backgroundColor, 'rgb(7, 94, 130)', 'explicit Host light foreground selects saturated cyan');
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    const swatches = () => [...host.querySelectorAll('[data-activity-swatch]')];
    assert.deepEqual(swatches().slice(1).map(node => node.style.getPropertyValue('--dsh-nav-fold-swatch')),
      ['#075e82', '#0754bd', '#532bbb', '#7f26a5', '#49586c']);
    await React.act(async () => { app.doc.documentElement.style.setProperty('--dsw-alias-label-primary', '#e8edf4'); await flush(); });
    assert.equal(app.dom.window.getComputedStyle(app.doc.documentElement).getPropertyValue('--dsw-alias-label-primary').trim(), '#e8edf4');
    assert.equal(mark.style.backgroundColor, 'rgb(114, 202, 218)', 'Host dark overrides OS light/dark preference');
    assert.deepEqual(swatches().slice(1).map(node => node.style.getPropertyValue('--dsh-nav-fold-swatch')),
      ['#72cada', '#80afff', '#b09aff', '#cf9ceb', '#b2bac8']);
    app.dom.window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    await React.act(async () => { app.doc.documentElement.style.setProperty('--dsw-alias-label-primary', '#263'); await flush(); });
    assert.equal(mark.style.backgroundColor, 'rgb(7, 94, 130)', 'explicit Host short-hex light text overrides dark OS');
    mark.closest('.dsh-nav-fold-session').style.color = 'rgb(38, 57, 79)';
    await React.act(async () => { app.doc.documentElement.style.setProperty('--dsw-alias-label-primary', 'oklch(0.25 0.04 240)'); await flush(); });
    assert.equal(mark.style.backgroundColor, 'rgb(7, 94, 130)', 'unparsed modern Host token should fall through to computed row color before OS');
    mark.closest('.dsh-nav-fold-session').style.removeProperty('color');
    app.doc.querySelector('.kB3qhq_root').style.color = 'rgb(235, 240, 245)';
    await React.act(async () => { app.doc.documentElement.style.setProperty('--dsw-alias-label-primary', 'color(srgb 0.15 0.22 0.31)'); await flush(); });
    assert.equal(mark.style.backgroundColor, 'rgb(7, 94, 130)', 'Chromium color-mix serializes to color(srgb) and must honor Host light mode');
    await React.act(async () => { app.doc.documentElement.style.setProperty('--dsw-alias-label-primary', 'oklch(0.25 0.04 240)'); await flush(); });
    assert.equal(mark.style.backgroundColor, 'rgb(7, 94, 130)', 'direct oklch Host text lightness wins over stale dark-mode root text');
    const themeRule = app.doc.createElement('style');
    themeRule.textContent = '.host-dark .kB3qhq_root{--dsw-alias-label-primary:#e8edf4}.host-light .kB3qhq_root{--dsw-alias-label-primary:#26394f}';
    app.doc.head.append(themeRule);
    await React.act(async () => { app.doc.documentElement.style.removeProperty('--dsw-alias-label-primary'); await flush(); });
    assert.equal(app.dom.window.getComputedStyle(sidebarRoot).getPropertyValue('--dsw-alias-label-primary').trim(), '#e8edf4');
    assert.equal(mark.style.backgroundColor, 'rgb(114, 202, 218)', 'nested Host dark theme is effective');
    await React.act(async () => { ancestor.className = 'host-light'; await flush(); });
    assert.equal(app.dom.window.getComputedStyle(sidebarRoot).getPropertyValue('--dsw-alias-label-primary').trim(), '#26394f');
    assert.equal(mark.style.backgroundColor, 'rgb(7, 94, 130)', 'a themed ancestor between body and sidebar root must trigger refresh');
    assert.match(source, /\.dsh-nav-fold-session-quiet \.dsh-nav-fold-color-mark\s*\{[^}]*opacity:\s*\.85/);
    assert.equal(app.form.getSnapshot().value.activityPreferences, saved, 'theme and migration do not rewrite Host v1 preferences');
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('Activity top group contains only fixed rows and keeps Quiet in place', async () => {
  const prefs = JSON.stringify({ version: 1, sessions: { a: { top: true }, b: { top: true, quiet: true } } });
  const app = mount({ active: true, activityPreferences: prefs });
  try {
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const ids = ['a', 'b', 'c'];
    const props = { useSessions: () => ({ ids, byId: Object.fromEntries(ids.map((id, i) => [id, { id, title: id, updatedAt: 30 - i }])) }),
      useSessionStatus: () => new Map(), useWorkspaces: () => ({ items: [], pinnedSessionIds: ['a', 'b'] }) };
    const html = () => { const host = app.doc.createElement('div'); host.innerHTML = renderToStaticMarkup(React.createElement(View, props)); return host; };
    let host = html();
    const group = host.querySelector('[data-activity-top-group]');
    assert.ok(group, 'fixed rows have a distinct visible heading');
    assert.equal(group.querySelector('[data-activity-top-heading]')?.textContent, '顶部固定');
    const directRows = [...host.querySelector('[data-dsh-workspace-view="activity"]').children];
    assert.deepEqual(directRows.map(node => node.querySelector('[data-dsh-nav-fold-session-id]')?.dataset.dshNavFoldSessionId ||
      (node.matches('[data-activity-top-group]') ? 'heading' : node.matches('[data-activity-top-divider]') ? 'divider' : 'other')),
      ['heading', 'a', 'b', 'divider', 'c'], 'header and separator define a top lane without reparenting session controls');
    assert.ok(host.querySelector('[data-dsh-nav-fold-session-id="b"]')?.closest('.dsh-nav-fold-session-quiet')?.querySelector('[data-activity-quiet-icon]'));
    assert.ok(host.querySelector('[data-dsh-nav-fold-session-id="c"]'), 'ordinary session stays visible');
    app.form.publishValue({ activityPreferences: '{"version":1,"sessions":{}}' });
    host = html();
    assert.equal(host.querySelector('[data-activity-top-group]'), null, 'no fixed rows means no empty heading');
    app.doc.querySelector('[data-view="favorites"]').click();
    host = html();
    assert.equal(host.querySelector('[data-activity-top-group]'), null, 'native Favorites never inherits the Activity group');
  } finally { app.dispose(); }
});

test('normal subtitle and single-line Activity Quiet title keep light-theme WCAG AA contrast', () => {
  const standard = Number(source.match(/\.dsh-nav-fold-session-subtitle\s*\{[^}]*currentColor\s+(\d+)%/)?.[1]);
  const quiet = Number(source.match(/\.dsh-nav-fold-session-quiet \.dsh-nav-fold-session-main\s*\{[^}]*currentColor\)\s+(\d+)%/)?.[1]);
  assert.ok(standard && quiet, 'read normal subtitle and Quiet title mix percentages from actual CSS');
  const primary = [0x26, 0x39, 0x4f], background = [0xf0, 0xf2, 0xf5];
  const luminance = (rgb) => rgb.reduce((total, channel, index) => {
    const value = channel / 255;
    return total + [0.2126, 0.7152, 0.0722][index] * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  }, 0);
  for (const [name, percent] of [['normal', standard], ['Quiet', quiet]]) {
    const text = primary.map(channel => (channel * percent + 255 * (100 - percent)) / 100);
    const contrast = (luminance(background) + 0.05) / (luminance(text) + 0.05);
    assert.ok(contrast >= 4.5, `${name} session text must remain AA readable on selected #f0f2f5: ${contrast.toFixed(2)}:1`);
  }
});

test('Activity browse hold resets on external Host profile replacement but survives same-profile color edit', async () => {
  const profileA = '{"version":1,"sessions":{}}';
  const profileB = '{"version":1,"sessions":{"a":{"color":"rose"}}}';
  const app = mount({ active: true, activityPreferences: profileA, uiWorkspace: { openSession() {} } });
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const ids = ['a', ...Array.from({ length: 21 }, (_, i) => `recent${i}`)];
    const sessions = { ids, byId: Object.fromEntries(ids.map((id, i) => [id, { id, title: id, updatedAt: i ? 1000 - i : 20 }])) };
    const statuses = new Map([['a', { completionUnread: true }]]);
    const props = { useSessions: () => sessions, useSessionStatus: () => statuses, useWorkspaces: () => ({ items: [], pinnedSessionIds: [] }) };
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    const render = async () => React.act(async () => { root ||= createRoot(host); root.render(React.createElement(View, props)); });
    const visible = () => [...host.querySelectorAll('[data-dsh-nav-fold-session-id]')].map(node => node.dataset.dshNavFoldSessionId);
    await render();
    await React.act(async () => { host.querySelector('[data-dsh-nav-fold-session-id="a"]').click(); });
    statuses.set('a', { completionUnread: false }); await render();
    assert.equal(visible()[0], 'a', 'read A is held only for this browsing period');
    await React.act(async () => { host.querySelector('[data-dsh-nav-fold-session-id="a"]').closest('.dsh-nav-fold-session').querySelector('[data-session-menu]').click(); });
    await React.act(async () => { host.querySelector('[data-activity-swatch="green"]').click(); await flush(); });
    assert.equal(visible()[0], 'a', 'own Host-backed color change must not destroy browsing hold');
    assert.equal(JSON.parse(app.form.getSnapshot().value.activityPreferences).sessions.a.color, 'green');
    await React.act(async () => { app.form.publishValue({ activityPreferences: profileB }); await flush(); });
    assert.equal(app.form.getSnapshot().value.activityPreferences, profileB, 'external profile B is now authoritative');
    assert.deepEqual(visible().slice(0, 2), ['recent0', 'recent1'], 'profile B must recompute true rank and 20-recent cap without A hold');
    assert.ok(!visible().includes('a'), 'profile A clicked row cannot leak visually into B');
    assert.equal(app.form.setCalls.filter(([key]) => key === 'activityPreferences').length, 1, 'only user color action wrote Host');
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('Activity clicked unread rows keep browsing position until switching tabs', async () => {
  const opened = [];
  const app = mount({ active: true, uiWorkspace: { openSession: id => opened.push(id) } });
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const ids = ['a', 'b', 'c', ...Array.from({ length: 21 }, (_, i) => `recent${i}`)];
    const sessions = { ids, byId: Object.fromEntries(ids.map((id, i) => [id, { id, title: id, updatedAt: i < 3 ? 30 - i : 1000 - i }])) };
    const statuses = new Map(['a', 'b', 'c'].map(id => [id, { completionUnread: true }]));
    const props = { useSessions: () => sessions, useSessionStatus: () => statuses,
      useWorkspaces: () => ({ items: [], pinnedSessionIds: ['a'], archivedSessionIds: [] }) };
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    const render = async () => React.act(async () => { root ||= createRoot(host); root.render(React.createElement(View, props)); });
    const visible = () => [...host.querySelectorAll('[data-dsh-nav-fold-session-id]')].map(button => button.dataset.dshNavFoldSessionId);
    const open = async (id) => React.act(async () => { host.querySelector(`[data-dsh-nav-fold-session-id="${id}"]`).click(); });
    await render(); assert.deepEqual(visible().slice(0, 3), ['a', 'b', 'c']);
    await open('a'); sessions.byId.a.retainedBy = { mainView: 1 }; statuses.set('a', { completionUnread: false }); await render();
    assert.deepEqual(visible().slice(0, 3), ['a', 'b', 'c'], 'A remains at the original green position instead of falling below recent cap');
    assert.ok(host.querySelector('[data-dsh-nav-fold-session-id="a"][aria-current="page"]'), 'current session highlight follows Host main view');
    assert.equal(host.querySelector('[data-dsh-nav-fold-session-id="a"] [data-dsh-state-dot="done"]'), null, 'A actual unread dot clears immediately');
    await open('b'); statuses.set('b', { completionUnread: false }); await render();
    assert.deepEqual(visible().slice(0, 3), ['a', 'b', 'c'], 'subsequent B click preserves the first browsing queue');
    assert.deepEqual(opened, ['a', 'b']);
    statuses.set('a', { pendingInteraction: { kind: 'approval' } }); await render();
    assert.equal(visible()[0], 'a', 'urgent approval moves immediately ahead of held B');
    statuses.set('a', { completionUnread: false }); await render();
    assert.deepEqual(visible().slice(0, 3), ['b', 'c', 'recent0'], 'old hold expires once A went through a new approval');
    assert.ok(!visible().includes('a'), 'A may no longer bypass the recent cap after a second task lifecycle');
    app.doc.querySelector('[data-view="favorites"]').click(); await render();
    assert.deepEqual(visible(), ['a'], 'native Favorites still follows Host pins');
    app.doc.querySelector('[data-view="activity"]').click(); await render();
    assert.deepEqual(visible().slice(0, 3), ['c', 'recent0', 'recent1'], 'reentry recalculates rank and the 20-recent cap');
    assert.ok(!visible().includes('a') && !visible().includes('b'), 'opened rows no longer bypass the cap after leaving');
    await React.act(async () => {
      host.querySelector('[data-dsh-nav-fold-session-id="c"]').click();
      app.doc.querySelector('[data-view="favorites"]').click();
      app.doc.querySelector('[data-view="activity"]').click();
      statuses.set('c', { completionUnread: false });
      root.render(React.createElement(View, props));
    });
    assert.ok(!visible().includes('c'), 'leaving synchronously before React commits must discard the former browse click');
    assert.deepEqual(visible().slice(0, 2), ['recent0', 'recent1']);
    statuses.set('a', { completionUnread: true }); statuses.set('b', { completionUnread: true }); await render();
    await React.act(async () => {
      host.querySelector('[data-dsh-nav-fold-session-id="a"]').click();
      host.querySelector('[data-dsh-nav-fold-session-id="b"]').click();
      app.doc.querySelector('[data-view="favorites"]').click();
      app.doc.querySelector('[data-view="activity"]').click();
      statuses.set('a', { completionUnread: false }); statuses.set('b', { completionUnread: false });
      root.render(React.createElement(View, props));
    });
    assert.ok(!visible().includes('a') && !visible().includes('b'), 'both batched click updaters belong to the old Activity epoch');
    assert.deepEqual(app.form.setCalls.filter(([key]) => key === 'activityPreferences'), [], 'in-memory browse hold never writes Host preferences');
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('Quiet running session keeps its Activity row, is muted and can be restored inline without a manager', async () => {
  const app = mount({ active: true });
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let root;
  try {
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    const ids = ['busy', ...Array.from({ length: 24 }, (_, i) => `recent${i}`)];
    const byId = Object.fromEntries(ids.map((id, i) => [id, { id, title: id, updatedAt: id === 'busy' ? 1 : 100 - i,
      running: id === 'busy', cwd: id === 'busy' ? '/projects/quiet-workspace' : undefined }]));
    const viewProps = { useSessions: () => ({ ids, byId }), useSessionStatus: () => new Map(),
      useWorkspaces: () => ({ items: [], pinnedSessionIds: ['busy'] }) };
    await React.act(async () => { root = createRoot(host); root.render(React.createElement(View, viewProps)); });
    const busy = host.querySelector('[data-dsh-nav-fold-session-id="busy"]');
    assert.ok(busy, 'running row starts visible');
    assert.match(busy.querySelector('.dsh-nav-fold-session-subtitle')?.textContent || '', /quiet-workspace/,
      'ordinary Activity row visibly shows the workspace on its second line');
    await React.act(async () => { busy.closest('.dsh-nav-fold-session').querySelector('[data-session-menu]').click(); });
    await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '免打扰').click(); });
    const quiet = host.querySelector('[data-dsh-nav-fold-session-id="busy"]')?.closest('.dsh-nav-fold-session');
    assert.ok(quiet, 'Quiet does not demote a running session past the recent cap');
    assert.match(quiet.className, /dsh-nav-fold-session-quiet/);
    const quietMain = quiet.querySelector('.dsh-nav-fold-session-main');
    const quietTitle = quietMain.querySelector('.dsh-nav-fold-session-quiet-title-row');
    assert.ok(quietTitle, 'only Activity Quiet rows have a dedicated compact title line');
    assert.equal(quietTitle.querySelector('.dsh-nav-fold-session-title')?.textContent, 'busy');
    assert.ok(quietTitle.querySelector('[data-activity-quiet-icon]'), 'moon stays on the same line as the title');
    assert.equal(quietMain.querySelector('.dsh-nav-fold-session-subtitle'), null, 'no invisible workspace line retains height');
    assert.match(quietMain.getAttribute('aria-label'), /quiet-workspace/, 'accessible name still includes the workspace');
    assert.ok(host.querySelector('[data-dsh-nav-fold-session-id="recent0"]')?.querySelector('.dsh-nav-fold-session-subtitle'),
      'non-Quiet Activity rows keep the existing two-line layout');
    assert.equal(host.querySelector('[data-activity-quiet-manage]'), null, 'no separate management header');
    await React.act(async () => { quiet.querySelector('[data-session-menu]').click(); });
    await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '取消免打扰').click(); });
    const restored = host.querySelector('[data-dsh-nav-fold-session-id="busy"]')?.closest('.dsh-nav-fold-session');
    assert.ok(restored);
    assert.equal(host.querySelector('[data-activity-quiet-icon]'), null, 'restored row has its real running indicator');
    assert.match(restored.querySelector('.dsh-nav-fold-session-subtitle')?.textContent || '', /quiet-workspace/,
      'canceling Quiet restores the visible workspace line');
    assert.ok(restored.querySelector('.dsh-nav-fold-state-dot-running'), 'running state is restored with the subtitle');
    await React.act(async () => { restored.querySelector('[data-session-menu]').click(); });
    await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '免打扰').click(); });
    await React.act(async () => { app.doc.querySelector('[data-view="favorites"]').click(); root.render(React.createElement(View, viewProps)); });
    const favorite = host.querySelector('[data-dsh-nav-fold-session-id="busy"]')?.closest('.dsh-nav-fold-session');
    assert.ok(favorite, 'pinned session remains accessible in Favorites');
    assert.equal(favorite.classList.contains('dsh-nav-fold-session-quiet'), false, 'Quiet is Activity-only');
    assert.equal(favorite.querySelector('.dsh-nav-fold-session-quiet-title-row'), null);
    assert.match(favorite.querySelector('.dsh-nav-fold-session-subtitle')?.textContent || '', /quiet-workspace/,
      'Favorites retain the existing two-line row even when Activity Quiet is enabled');
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
});

test('adjacent Quiet rows remain separate Activity surfaces without changing order', async () => {
  const prefs = JSON.stringify({ version: 1, sessions: { a: { quiet: true }, b: { quiet: true }, c: { quiet: true }, e: { quiet: true } } });
  const app = mount({ active: true, activityPreferences: prefs });
  try {
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const byId = Object.fromEntries(ids.map((id, index) => [id, { id, title: id, updatedAt: 100 - index }]));
    const host = app.doc.createElement('div');
    host.innerHTML = renderToStaticMarkup(React.createElement(View, {
      useSessions: () => ({ ids, byId }), useSessionStatus: () => new Map(),
      useWorkspaces: () => ({ items: [], pinnedSessionIds: [] }),
    }));
    const rows = [...host.querySelectorAll('[data-dsh-workspace-view="activity"] > .dsh-nav-fold-session')];
    assert.deepEqual(rows.map(row => row.querySelector('[data-dsh-nav-fold-session-id]')?.dataset.dshNavFoldSessionId), ids);
    assert.ok(rows.slice(0, 3).every(row => row.classList.contains('dsh-nav-fold-session-quiet')));
    assert.ok(rows[0].nextElementSibling === rows[1] && rows[1].nextElementSibling === rows[2], 'first Quiet block is contiguous');
    assert.ok(!rows[3].classList.contains('dsh-nav-fold-session-quiet') && rows[3].nextElementSibling === rows[4],
      'ordinary row splits the block before a single Quiet row');
  } finally { app.dispose(); }
  assert.doesNotMatch(source, /\.dsh-nav-fold-session-quiet:has\(\s*\+\s*\.dsh-nav-fold-session-quiet/, 'adjacent Quiet rows must not flatten their corners');
  assert.doesNotMatch(source, /\.dsh-nav-fold-session-quiet\s*\+\s*\.dsh-nav-fold-session-quiet\s*\{/, 'each Quiet row retains its own shape');
  const activityRow = source.match(/\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session\s*\{([^}]*)\}/)?.[1] || '';
  assert.match(activityRow, /border-radius:\s*6px/);
  assert.match(activityRow, /margin-bottom:\s*2px/);
  assert.match(activityRow, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/);
  assert.match(source, /\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session-quiet\s*\{[^}]*background:\s*color-mix/);
  assert.match(source, /\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session-selected\s*\{[^}]*background:\s*color-mix/);
  assert.match(source, /@media\s*\(hover:\s*hover\)\s*\{[^}]*\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session:not\(\.dsh-nav-fold-session-selected\):hover/);
});

test('Activity A reserves distinct title, action, color-mark and keyboard-focus tracks', () => {
  const activityMain = source.match(/\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session-main\s*\{([^}]*)\}/)?.[1] || '';
  const activityActions = source.match(/\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session-actions\s*\{([^}]*)\}/)?.[1] || '';
  const focusRing = source.match(/\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session-main:focus-visible::after,\s*\[data-dsh-nav-fold-navigation\] \+ \.kB3qhq_regionArea \[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session-main:focus::after\s*\{([^}]*)\}/)?.[1] || '';
  assert.match(activityMain, /min-height:\s*34px/);
  assert.match(activityMain, /position:\s*static/);
  assert.match(source, /\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session:not\(\.dsh-nav-fold-session-quiet\) \.dsh-nav-fold-session-main\s*\{[^}]*min-height:\s*46px/);
  assert.match(activityActions, /position:\s*static/);
  assert.match(activityActions, /margin-right:\s*5px/);
  assert.match(focusRing, /left:\s*8px/);
  assert.match(focusRing, /right:\s*3px/);
  assert.match(focusRing, /pointer-events:\s*none/);
  assert.match(source, /\[data-dsh-workspace-view="activity"\] \.dsh-nav-fold-session-main:active\s*\{\s*transform:\s*none/);
  assert.match(source, /@media\s*\(hover:\s*none\)\s*\{\s*\.dsh-nav-fold-session-actions\s*\{[^}]*opacity:\s*1/);
});

test('Quiet menu action reports Host save rejection and rolls back the local preview', async () => {
  await withArchiveView({}, async ({ app, host }) => {
    const set = app.form.set.bind(app.form);
    app.form.set = async (field, value) => field === 'activityPreferences' ? false : set(field, value);
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '免打扰').click(); await flush(); });
    assert.equal(host.querySelector('[data-activity-quiet-manage]'), null);
    assert.ok(!host.querySelector('.dsh-nav-fold-session-quiet'), 'rejected write cannot masquerade as saved');
    assert.match(host.querySelector('[data-dsh-workspace-view="activity"] [role="alert"]')?.textContent || '', /未能保存/);
  });
});

test('Activity organize menu persists independent top, quiet and color without touching native Pin', async () => {
  const calls = [];
  await withArchiveView({ pinSession: id => calls.push(['pin', id]), unpinSession: id => calls.push(['unpin', id]) }, async ({ app, host, render }) => {
    const open = async () => React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    const choose = async (label) => {
      const item = [...host.querySelectorAll('[role="menuitem"]')].find(node => node.textContent.includes(label));
      assert.ok(item, `Activity action ${label} exists`);
      await React.act(async () => { item.click(); });
    };
    await open(); await choose('固定在顶部');
    assert.equal(host.querySelector('[data-dsh-nav-fold-session-id="a"]').closest('.dsh-nav-fold-session').getAttribute('data-activity-top'), 'true');
    await open(); await choose('免打扰');
    await open();
    const blue = host.querySelector('[data-activity-swatch="blue"]'); blue.focus();
    await React.act(async () => { blue.click(); });
    assert.ok(app.doc.activeElement === host.querySelector('[data-session-menu]'), 'selecting a swatch returns keyboard focus to the menu anchor');
    const stored = JSON.parse(app.form.getSnapshot().value.activityPreferences);
    assert.deepEqual(JSON.parse(JSON.stringify(stored.sessions.a)), { top: true, quiet: true, color: 'blue' });
    assert.deepEqual(calls, [], 'activity preference never calls host Pin');
    assert.ok(host.querySelector('[data-activity-color="blue"]'));
    await open(); await React.act(async () => { host.querySelector('[data-activity-swatch="blue"]').click(); });
    assert.equal(host.querySelector('[data-activity-color]'), null, 'selecting the active color again clears it');
    assert.deepEqual(JSON.parse(app.form.getSnapshot().value.activityPreferences).sessions.a, { top: true, quiet: true }, 'clearing color preserves other Activity settings');
    await render();
    assert.equal(host.querySelector('[data-activity-top="true"]').querySelector('[data-dsh-nav-fold-session-id]').getAttribute('data-dsh-nav-fold-session-id'), 'a');
  });
});

test('custom HEX Host v1 slot renders literally and survives ordinary preset and Quiet writes', async () => {
  const original = JSON.stringify({ version: 1, customColor: '#c68ae2', sessions: { a: { color: '#c68ae2', top: true, quiet: true } } });
  await withArchiveView({}, async ({ app, host }) => {
    const row = host.querySelector('[data-activity-color="#C68AE2"]');
    assert.ok(row, 'strict HEX is normalized when read from the Host');
    const marker = row.querySelector('.dsh-nav-fold-color-mark');
    assert.equal(marker.style.backgroundColor, 'rgb(198, 138, 226)', 'custom marker renders the actual saved HEX');
    assert.match(marker.getAttribute('aria-label'), /#C68AE2/, 'custom color is accessible without a made-up palette label');
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    await React.act(async () => { host.querySelector('[data-activity-swatch="blue"]').click(); await flush(); });
    let saved = JSON.parse(app.form.getSnapshot().value.activityPreferences);
    assert.equal(saved.customColor, '#C68AE2', 'preset selection does not erase the reusable slot');
    assert.deepEqual(saved.sessions.a, { top: true, quiet: true, color: 'blue' });
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '取消免打扰').click(); await flush(); });
    saved = JSON.parse(app.form.getSnapshot().value.activityPreferences);
    assert.equal(saved.customColor, '#C68AE2', 'ordinary Quiet write keeps the slot');
    assert.deepEqual(saved.sessions.a, { top: true, color: 'blue' });
  }, { activityPreferences: original });
});

test('restored custom HEX color keeps no-color as keyboard entry without claiming it selected', async () => {
  const original = JSON.stringify({ version: 1, customColor: '#C68AE2', sessions: { a: { color: '#C68AE2' } } });
  await withArchiveView({}, async ({ app, host }) => {
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    const swatches = [...host.querySelectorAll('[data-activity-swatch]')];
    assert.deepEqual(swatches.map(button => button.tabIndex), [0, -1, -1, -1, -1, -1]);
    assert.ok(swatches.every(button => button.getAttribute('aria-checked') === 'false'), 'HEX does not select a preset');
    swatches[0].focus();
    await React.act(async () => { swatches[0].dispatchEvent(new app.dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); });
    assert.equal(app.doc.activeElement, swatches[1], 'old 2×3 arrow traversal still works from the fallback');
    const tab = new app.dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    await React.act(async () => { swatches[1].dispatchEvent(tab); });
    assert.equal(tab.defaultPrevented, true, 'Tab exits the grid rather than moving to another swatch');
    assert.equal(host.querySelector('[role="menu"]'), null, 'Tab closes the Activity menu');
    assert.equal(app.form.getSnapshot().value.activityPreferences, original, 'keyboard traversal does not write');
  }, { activityPreferences: original });
});

test('Host set true without matching authoritative snapshot rolls back Activity preview', async () => {
  const original = JSON.stringify({ version: 1, customColor: '#C68AE2', sessions: { a: { color: '#C68AE2', top: true } } });
  await withArchiveView({}, async ({ app, host }) => {
    const nativeSet = app.form.set.bind(app.form);
    app.form.set = async (field, value) => field === 'activityPreferences' ? true : nativeSet(field, value);
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    await React.act(async () => { host.querySelector('[data-activity-swatch="blue"]').click(); await flush(); });
    assert.equal(app.form.getSnapshot().value.activityPreferences, original, 'the Host document remains authoritative');
    assert.ok(host.querySelector('[data-activity-color="#C68AE2"]'), 'unconfirmed blue preview must roll back');
    assert.match(host.querySelector('[role="alert"]')?.textContent || '', /未能保存/, 'false confirmation reports a retryable failure');
    app.form.set = nativeSet;
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '免打扰').click(); await flush(); });
    const saved = JSON.parse(app.form.getSnapshot().value.activityPreferences);
    assert.deepEqual(saved.sessions.a, { color: '#C68AE2', top: true, quiet: true }, 'later writes cannot reuse unconfirmed blue');
    assert.equal(saved.customColor, '#C68AE2');
  }, { activityPreferences: original });
});

test('Activity color persists through a new localhost port using the same Host profile value', async () => {
  let persisted;
  await withArchiveView({}, async ({ app, host }) => {
    await React.act(async () => { host.querySelector('[data-session-menu]').click(); });
    await React.act(async () => { host.querySelector('[data-activity-swatch="blue"]').click(); await flush(); });
    persisted = app.form.getSnapshot().value.activityPreferences;
    assert.equal(JSON.parse(persisted).sessions.a.color, 'blue', 'color is saved to Host, not merely localStorage');
  }, { url: 'http://127.0.0.1:56029/' });
  await withArchiveView({}, async ({ app, host }) => {
    assert.equal(app.dom.window.localStorage.getItem('dsh-nav-fold:activity-preferences'), null, 'different origin has no old browser key');
    assert.ok(host.querySelector('[data-activity-color="blue"]'), 'Host document restores the preference across browser origins');
  }, { url: 'http://127.0.0.1:56030/', activityPreferences: persisted });
});

test('rapid Activity changes queue in order without dropping either color or Quiet', async () => {
  await withArchiveView({}, async ({ app, host }) => {
    const original = app.form.set.bind(app.form);
    let release, first = true;
    app.form.set = async (field, value) => {
      if (field === 'activityPreferences' && first) { first = false; await new Promise(resolve => { release = resolve; }); }
      return original(field, value);
    };
    try {
      const menu = host.querySelector('[data-session-menu]');
      await React.act(async () => { menu.click(); });
      await React.act(async () => { host.querySelector('[data-activity-swatch="blue"]').click(); });
      await React.act(async () => { menu.click(); });
      await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '免打扰').click(); });
      assert.ok(host.querySelector('[data-activity-color="blue"].dsh-nav-fold-session-quiet'), 'both pending changes preview together');
    } finally { release?.(); }
    await React.act(async () => { await flush(); await flush(); });
    assert.deepEqual(JSON.parse(app.form.getSnapshot().value.activityPreferences).sessions.a, { color: 'blue', quiet: true });
    assert.equal(app.form.setCalls.filter(([field]) => field === 'activityPreferences').length, 2, 'writes commit in order');
  });
});

test('a rejected color write cannot leak into a later successful queued Quiet write', async () => {
  await withArchiveView({}, async ({ app, host }) => {
    const original = app.form.set.bind(app.form);
    let release, first = true;
    app.form.set = async (field, value) => {
      if (field === 'activityPreferences' && first) { first = false; await new Promise(resolve => { release = resolve; }); return false; }
      return original(field, value);
    };
    try {
      const menu = host.querySelector('[data-session-menu]');
      await React.act(async () => { menu.click(); });
      await React.act(async () => { host.querySelector('[data-activity-swatch="blue"]').click(); });
      await React.act(async () => { menu.click(); });
      await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '免打扰').click(); });
    } finally { release?.(); }
    await React.act(async () => { await flush(); await flush(); });
    assert.deepEqual(JSON.parse(app.form.getSnapshot().value.activityPreferences).sessions.a, { quiet: true });
    assert.ok(!host.querySelector('[data-activity-color]'), 'rejected color does not reappear in later payload');
    assert.ok(host.querySelector('.dsh-nav-fold-session-quiet'), 'successful later Quiet setting remains');
  });
});

test('Host conflict on rejected Activity write rehydrates remote value before the next action', async () => {
  const initial = JSON.stringify({ version: 1, sessions: { a: { top: true } } });
  const remote = JSON.stringify({ version: 1, sessions: { a: { top: true, color: 'rose' }, b: { color: 'green' } } });
  await withArchiveView({}, async ({ app, host }) => {
    const original = app.form.set.bind(app.form);
    let rejectOnce = true, settleConflict;
    app.form.set = async (field, value) => {
      if (field === 'activityPreferences' && rejectOnce) {
        rejectOnce = false; app.form.publishValue({ activityPreferences: remote });
        return new Promise(resolve => { settleConflict = resolve; });
      }
      return original(field, value);
    };
    const menu = host.querySelector('[data-session-menu]');
    try {
      await React.act(async () => { menu.click(); });
      await React.act(async () => { host.querySelector('[data-activity-swatch="blue"]').click(); });
      await React.act(async () => { await flush(); });
    } finally { settleConflict?.(false); }
    await React.act(async () => { await flush(); });
    assert.ok(host.querySelector('[data-activity-color="rose"]'), 'rejected blue write must display remote Host rose instead of stale local state');
    await React.act(async () => { menu.click(); });
    await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '免打扰').click(); await flush(); });
    assert.deepEqual(JSON.parse(app.form.getSnapshot().value.activityPreferences).sessions,
      { a: { top: true, color: 'rose', quiet: true }, b: { color: 'green' } }, 'next write merges remote data instead of overwriting it');
  }, { activityPreferences: initial });
});

test('switching to a fresh Host profile clears prior Activity flags before the next action', async () => {
  await withArchiveView({}, async ({ app, host }) => {
    const menu = host.querySelector('[data-session-menu]');
    await React.act(async () => { menu.click(); });
    await React.act(async () => { host.querySelector('[data-activity-swatch="blue"]').click(); await flush(); });
    assert.ok(host.querySelector('[data-activity-color="blue"]'), 'profile A color committed');
    app.dom.window.localStorage.setItem('dsh-nav-fold:activity-preferences', JSON.stringify({ version: 1, sessions: { a: { color: 'green' } } }));
    await React.act(async () => { app.form.publishValue({ activityPreferences: '' }); await flush(); });
    assert.ok(!host.querySelector('[data-activity-color]'), 'a new empty Host profile does not inherit A blue');
    await React.act(async () => { menu.click(); });
    await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '免打扰').click(); await flush(); });
    assert.deepEqual(JSON.parse(app.form.getSnapshot().value.activityPreferences).sessions.a, { quiet: true }, 'new Host profile receives only its own setting');
  });
});

test('queued Activity edits are cancelled when Host switches profiles during an in-flight write', async () => {
  const profileA = JSON.stringify({ version: 1, sessions: { a: { top: true } } });
  await withArchiveView({}, async ({ app, host }) => {
    let release, first = true;
    const original = app.form.set.bind(app.form);
    app.form.set = async (field, value) => {
      if (field === 'activityPreferences' && first) {
        first = false; return new Promise(resolve => { release = () => resolve(true); }); // First set belonged to profile A, not currently active B.
      }
      return original(field, value);
    };
    const menu = host.querySelector('[data-session-menu]');
    try {
      await React.act(async () => { menu.click(); });
      await React.act(async () => { host.querySelector('[data-activity-swatch="blue"]').click(); });
      await React.act(async () => { menu.click(); });
      await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '免打扰').click(); });
      await React.act(async () => { app.form.publishValue({ activityPreferences: '' }); await flush(); });
    } finally { release?.(); }
    await React.act(async () => { await flush(); await flush(); });
    assert.equal(app.form.getSnapshot().value.activityPreferences, '', 'pending profile A edits must not be written into B');
    assert.ok(!host.querySelector('[data-activity-color], .dsh-nav-fold-session-quiet'), 'new profile shows neither A color nor A Quiet');
    assert.equal(app.form.setCalls.filter(([field]) => field === 'activityPreferences').length, 0, 'second queued A edit never touches B');
  }, { activityPreferences: profileA });
});

test('new profile actions queued behind an old in-flight write survive the epoch transition', async () => {
  const profileA = JSON.stringify({ version: 1, sessions: { a: { top: true } } });
  for (const profileB of ['', JSON.stringify({ version: 1, sessions: { a: { color: 'rose' } } })]) {
    await withArchiveView({}, async ({ app, host }) => {
      let release, first = true;
      const original = app.form.set.bind(app.form);
      app.form.set = async (field, value) => {
        if (field === 'activityPreferences' && first) { first = false; return new Promise(resolve => { release = () => resolve(true); }); }
        return original(field, value);
      };
      const menu = host.querySelector('[data-session-menu]');
      try {
        await React.act(async () => { menu.click(); });
        await React.act(async () => { host.querySelector('[data-activity-swatch="blue"]').click(); });
        await React.act(async () => { app.form.publishValue({ activityPreferences: profileB }); await flush(); });
        await React.act(async () => { menu.click(); });
        await React.act(async () => { host.querySelector('[data-activity-swatch="green"]').click(); });
      } finally { release?.(); }
      await React.act(async () => { await flush(); await flush(); });
      assert.deepEqual(JSON.parse(app.form.getSnapshot().value.activityPreferences).sessions.a, { color: 'green' }, 'B action saves to B after cancelling A');
      assert.ok(host.querySelector('[data-activity-color="green"]'), 'B own green remains visible');
      assert.equal(app.form.setCalls.filter(([field]) => field === 'activityPreferences').length, 1, 'exactly B write reached active profile');
    }, { activityPreferences: profileA });
  }
});

test('in-flight profile switch to another nonempty Host document also cancels old queued edits', async () => {
  const profileA = JSON.stringify({ version: 1, sessions: { a: { top: true } } });
  const profileB = JSON.stringify({ version: 1, sessions: { a: { color: 'rose' } } });
  await withArchiveView({}, async ({ app, host }) => {
    let release, first = true;
    const original = app.form.set.bind(app.form);
    app.form.set = async (field, value) => {
      if (field === 'activityPreferences' && first) { first = false; return new Promise(resolve => { release = () => resolve(true); }); }
      return original(field, value);
    };
    const menu = host.querySelector('[data-session-menu]');
    try {
      await React.act(async () => { menu.click(); });
      await React.act(async () => { host.querySelector('[data-activity-swatch="blue"]').click(); });
      await React.act(async () => { menu.click(); });
      await React.act(async () => { [...host.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === '免打扰').click(); });
      await React.act(async () => { app.form.publishValue({ activityPreferences: profileB }); await flush(); });
    } finally { release?.(); }
    await React.act(async () => { await flush(); await flush(); });
    assert.equal(app.form.getSnapshot().value.activityPreferences, profileB, 'B document never receives A queued patch');
    assert.ok(host.querySelector('[data-activity-color="rose"]'), 'B own marker is shown');
    assert.ok(!host.querySelector('.dsh-nav-fold-session-quiet'));
    assert.equal(app.form.setCalls.filter(([field]) => field === 'activityPreferences').length, 0);
  }, { activityPreferences: profileA });
});

test('failed explicit legacy import keeps a retry button and never marks the old cache as migrated', async () => {
  const legacy = JSON.stringify({ version: 1, sessions: { a: { color: 'green' } } });
  await withArchiveView({}, async ({ app, host }) => {
    const original = app.form.set.bind(app.form);
    app.form.set = async () => false;
    await React.act(async () => { host.querySelector('[data-activity-import-legacy]').click(); await flush(); });
    assert.equal(app.form.getSnapshot().value.activityPreferences, '');
    assert.ok(!host.querySelector('[data-activity-color]'));
    assert.ok(host.querySelector('[data-activity-import-legacy]'), 'same-profile retry remains possible');
    assert.match(host.querySelector('[role="alert"]')?.textContent || '', /未能导入/);
    assert.equal(app.dom.window.localStorage.getItem('dsh-nav-fold:activity-migration-completed'), null);
    app.form.set = original;
    await React.act(async () => { host.querySelector('[data-activity-import-legacy]').click(); await flush(); });
    assert.equal(JSON.parse(app.form.getSnapshot().value.activityPreferences).sessions.a.color, 'green');
    assert.equal(app.dom.window.localStorage.getItem('dsh-nav-fold:activity-migration-completed'), '1');
  }, { legacyActivityPreferences: legacy });
});

test('old origin Activity preferences require explicit current-profile import and never auto-leak', async () => {
  const legacy = JSON.stringify({ version: 1, sessions: { a: { quiet: true, color: 'green' } } });
  let marker;
  await withArchiveView({}, async ({ app, host }) => {
    await React.act(async () => { await flush(); });
    assert.equal(app.form.getSnapshot().value.activityPreferences, '', 'unattributed browser cache is never automatically written to a Host profile');
    assert.ok(!host.querySelector('[data-activity-color], .dsh-nav-fold-session-quiet'), 'legacy data is not displayed as saved');
    const importButton = host.querySelector('[data-activity-import-legacy]');
    assert.ok(importButton, 'explicit import is offered only for uninitialized Host data');
    assert.match(importButton.parentElement.textContent, /其他.*配置|其他.*profile/, 'old cache may belong to another profile');
    await React.act(async () => { importButton.click(); await flush(); });
    assert.deepEqual(JSON.parse(app.form.getSnapshot().value.activityPreferences).sessions.a, { quiet: true, color: 'green' });
    assert.ok(host.querySelector('[data-activity-color="green"]'));
    marker = app.dom.window.localStorage.getItem('dsh-nav-fold:activity-migration-completed');
    assert.equal(marker, '1', 'successful explicit import prevents repeated offers for the old origin cache');
    assert.equal(app.dom.window.localStorage.getItem('dsh-nav-fold:activity-preferences'), legacy, 'old cache stays for rollback');
  }, { legacyActivityPreferences: legacy, activityPreferences: '' });
  await withArchiveView({}, async ({ app, host }) => {
    await React.act(async () => { await flush(); });
    assert.ok(!host.querySelector('[data-activity-color], [data-activity-import-legacy]'), 'Host saved empty JSON wins over stale browser cache');
    assert.equal(app.form.setCalls.filter(([field]) => field === 'activityPreferences').length, 0);
  }, { legacyActivityPreferences: legacy, activityPreferences: '{"version":1,"sessions":{}}' });
  await withArchiveView({}, async ({ app, host }) => {
    await React.act(async () => { await flush(); });
    assert.ok(!host.querySelector('[data-activity-color], [data-activity-import-legacy]'), 'fresh profile B cannot automatically import profile A cache after A imported');
    assert.equal(app.form.getSnapshot().value.activityPreferences, '');
  }, { legacyActivityPreferences: legacy, activityPreferences: '', activityMigrationMarker: marker });
});

test('choosing an Activity swatch restores focus to its row menu anchor', async () => {
  await withArchiveView({}, async ({ app, host }) => {
    const anchor = host.querySelector('[data-session-menu]');
    await React.act(async () => { anchor.click(); });
    const blue = host.querySelector('[data-activity-swatch="blue"]'); blue.focus();
    await React.act(async () => { blue.click(); });
    assert.ok(app.doc.activeElement === anchor, 'closing the color menu never strands keyboard focus on BODY');
    assert.equal(host.querySelector('[data-activity-color="blue"]') !== null, true);
  });
});

async function withCustomColorView(nativeBuild, check, { activityPreferences = '' } = {}) {
  const contextMenus = { open() {}, close() {}, active: { getSnapshot: () => null } };
  const app = mount({ active: true, nativeBuild, contextMenus, activityPreferences });
  const previousWindow = globalThis.window, previousDocument = globalThis.document, previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = app.dom.window; globalThis.document = app.doc; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // ReactDOM was imported before JSDOM; its legacy input-event fallback needs the absent IE hooks on focus.
  app.dom.window.HTMLInputElement.prototype.attachEvent = () => {};
  app.dom.window.HTMLInputElement.prototype.detachEvent = () => {};
  let root;
  try {
    await flush(); app.doc.querySelector('[data-view="activity"]').click();
    const View = app.entries.find(entry => entry.registrant === 'dsh-nav-fold:workspace-views').component;
    const host = app.doc.createElement('div'); app.doc.body.append(host);
    const useContextMenu = () => ({ getTriggerProps: () => ({}) });
    await React.act(async () => {
      root = createRoot(host);
      root.render(React.createElement(View, {
        ...(nativeBuild === 'rc1' ? { useContextMenu } : {}),
        useSessions: () => ({ ids: ['a', 'b'], byId: { a: { id: 'a', title: 'A' }, b: { id: 'b', title: 'B' } } }),
        useSessionStatus: () => new Map(),
        useWorkspaces: () => ({ items: [{ title: 'Demo', sessionIds: ['a', 'b'] }], pinnedSessionIds: [] }),
      }));
    });
    const row = (id) => [...host.querySelectorAll('.dsh-nav-fold-session')].find(node => node.querySelector(`[data-dsh-nav-fold-session-id="${id}"]`));
    const anchor = (id) => row(id).querySelector('[data-activity-organize]');
    const open = async (id) => React.act(async () => { anchor(id).click(); });
    const change = async (selector, value) => React.act(async () => {
      const input = host.querySelector(selector);
      const setter = Object.getOwnPropertyDescriptor(app.dom.window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, value);
      input.dispatchEvent(new app.dom.window.Event('input', { bubbles: true }));
      input.dispatchEvent(new app.dom.window.Event('change', { bubbles: true }));
    });
    await check({ app, host, row, anchor, open, change });
  } finally {
    if (root) await React.act(async () => root.unmount());
    globalThis.window = previousWindow; globalThis.document = previousDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
    app.dispose();
  }
}

for (const nativeBuild of ['rc5', 'rc1']) test(`compact Activity palette ${nativeBuild} follows one-row focus order without writing`, async () => {
  await withCustomColorView(nativeBuild, async ({ app, host, open }) => {
    await open('a');
    const swatches = [...host.querySelectorAll('[data-activity-swatch]')];
    const key = async (node, name) => React.act(async () => {
      node.dispatchEvent(new app.dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    });
    swatches[5].focus(); await key(swatches[5], 'ArrowRight');
    assert.ok(app.doc.activeElement === swatches[0], 'the sixth swatch wraps to the first on one row');
    await key(swatches[0], 'ArrowDown');
    assert.ok(app.doc.activeElement === host.querySelector('[data-activity-custom-open]'), 'Down goes to the custom color row');
    swatches[0].focus(); await key(swatches[0], 'ArrowUp');
    const quiet = [...host.querySelectorAll('[role="menuitem"]')].find(node => node.textContent.includes('免打扰'));
    assert.ok(app.doc.activeElement === quiet, 'Up returns to the preceding Quiet menu item');
    assert.equal(app.form.setCalls.length, 0, 'focus movement never writes Host preferences');
  });
});

for (const nativeBuild of ['rc5', 'rc1']) test(`custom HEX picker ${nativeBuild} opens without writing, validates and cancels back to its own anchor`, async () => {
  await withCustomColorView(nativeBuild, async ({ app, host, anchor, open, change }) => {
    await open('a');
    const swatches = [...host.querySelectorAll('[data-activity-swatch]')];
    assert.deepEqual(swatches.map(node => node.dataset.activitySwatch), ['none', 'green', 'blue', 'violet', 'rose', 'amber']);
    assert.ok(host.querySelector('[data-activity-custom-open]'), 'separate custom action below unchanged grid');
    await React.act(async () => { host.querySelector('[data-activity-custom-open]').click(); });
    assert.equal(app.form.setCalls.length, 0);
    assert.equal(host.querySelector('[role="menu"]'), null, 'menu closes before dialog opens');
    const dialog = host.querySelector('[role="dialog"]');
    assert.ok(dialog);
    assert.equal(dialog.querySelector('[data-activity-custom-picker]').type, 'color');
    assert.equal(dialog.querySelector('[data-activity-custom-hex]').type, 'text');
    assert.ok(app.doc.activeElement === dialog.querySelector('[data-activity-custom-hex]'), 'opening Modal focuses editable HEX field');
    assert.equal(dialog.querySelectorAll('[data-activity-custom-preview] [data-color-bar]').length, 2);
    assert.match(source, /\.dsh-nav-fold-custom-color-preview[^}]*width:\s*3px/, 'light/dark bars are 3px');
    await change('[data-activity-custom-hex]', '#ZZ9900');
    assert.equal(host.querySelector('[data-activity-custom-confirm]').disabled, true, 'invalid HEX disables explicit confirmation');
    assert.ok(host.querySelector('[role="dialog"] [role="alert"]'));
    await change('[data-activity-custom-picker]', '#c68ae2');
    assert.equal(host.querySelector('[data-activity-custom-hex]').value, '#C68AE2', 'native picker and HEX synchronize');
    assert.equal(host.querySelector('[data-activity-custom-confirm]').disabled, false);
    await React.act(async () => { host.querySelector('[data-activity-custom-cancel]').click(); });
    assert.equal(host.querySelector('[role="dialog"]'), null);
    assert.equal(app.doc.activeElement, anchor('a'));
    assert.equal(app.form.setCalls.length, 0, 'cancel does not save');
    await open('a');
    const last = host.querySelector('[data-activity-swatch="amber"]'); last.focus();
    await React.act(async () => { last.dispatchEvent(new app.dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); });
    assert.equal(app.doc.activeElement, host.querySelector('[data-activity-custom-open]'), 'last palette swatch tabs to separate custom action');
    assert.ok(host.querySelector('[role="menu"]'));
    await React.act(async () => { host.querySelector('[data-activity-custom-open]').click(); });
    await React.act(async () => { host.querySelector('[role="dialog"]').dispatchEvent(new app.dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    assert.equal(host.querySelector('[role="dialog"]'), null, 'Escape cancels the native Modal');
    assert.equal(app.doc.activeElement, anchor('a'));
    assert.equal(app.form.setCalls.length, 0, 'Escape does not save');
  });
});

for (const nativeBuild of ['rc5', 'rc1']) test(`custom HEX ${nativeBuild} confirms once, reuses slot, and editing only recolors current row`, async () => {
  await withCustomColorView(nativeBuild, async ({ app, host, row, anchor, open, change }) => {
    await open('a');
    await React.act(async () => { host.querySelector('[data-activity-custom-open]').click(); });
    await change('[data-activity-custom-hex]', '#c68ae2');
    await React.act(async () => { host.querySelector('[data-activity-custom-confirm]').click(); await flush(); });
    assert.equal(app.form.setCalls.filter(([field]) => field === 'activityPreferences').length, 1);
    let saved = JSON.parse(app.form.getSnapshot().value.activityPreferences);
    assert.equal(saved.customColor, '#C68AE2');
    assert.equal(saved.sessions.a.color, '#C68AE2');
    assert.equal(host.querySelector('[role="dialog"]'), null);
    assert.equal(app.doc.activeElement, anchor('a'));
    await open('b');
    const customUse = host.querySelector('[data-activity-custom-use]');
    const customEdit = host.querySelector('[data-activity-custom-edit]');
    assert.ok(customUse && customEdit);
    assert.equal(customEdit.getAttribute('aria-label'), '编辑自定义颜色', 'icon-only Edit names its action');
    assert.ok(customEdit.querySelector('svg path'), 'Edit is a visible pen icon rather than another text label');
    assert.equal(customUse.parentElement, customEdit.parentElement, 'Use and Edit share one compact custom row');
    customEdit.focus();
    assert.equal(app.doc.activeElement, customEdit, 'Edit remains a separately focusable button');
    await React.act(async () => { customUse.click(); await flush(); });
    saved = JSON.parse(app.form.getSnapshot().value.activityPreferences);
    assert.equal(saved.sessions.b.color, '#C68AE2', 'one-click saved custom color applies to another row');
    await open('b');
    await React.act(async () => { host.querySelector('[data-activity-custom-use]').click(); await flush(); });
    saved = JSON.parse(app.form.getSnapshot().value.activityPreferences);
    assert.equal(saved.sessions.b?.color, undefined, 'one-click matching custom swatch clears this row, not the saved slot');
    assert.equal(saved.customColor, '#C68AE2');
    await open('b');
    await React.act(async () => { host.querySelector('[data-activity-custom-edit]').click(); });
    await change('[data-activity-custom-hex]', '#2266dd');
    await React.act(async () => { host.querySelector('[data-activity-custom-confirm]').click(); await flush(); });
    saved = JSON.parse(app.form.getSnapshot().value.activityPreferences);
    assert.equal(saved.customColor, '#2266DD');
    assert.equal(saved.sessions.a.color, '#C68AE2', 'older rows retain literal HEX, not a reference to global slot');
    assert.equal(saved.sessions.b.color, '#2266DD');
    assert.equal(row('a').querySelector('.dsh-nav-fold-color-mark').style.backgroundColor, 'rgb(198, 138, 226)');
  });
});

test('custom HEX rejected save keeps dialog retryable then closes after an authoritative Host commit', async () => {
  await withCustomColorView('rc5', async ({ app, host, open, change }) => {
    const originalSet = app.form.set.bind(app.form);
    let reject = true;
    app.form.set = (field, value) => reject && field === 'activityPreferences' ? Promise.resolve(false) : originalSet(field, value);
    await open('a');
    await React.act(async () => { host.querySelector('[data-activity-custom-open]').click(); });
    await change('[data-activity-custom-hex]', '#22AA88');
    await React.act(async () => { host.querySelector('[data-activity-custom-confirm]').click(); await flush(); });
    assert.ok(host.querySelector('[role="dialog"] [role="alert"]'), 'failed save explains how to retry');
    assert.equal(app.form.getSnapshot().value.activityPreferences, '');
    reject = false;
    await React.act(async () => { host.querySelector('[data-activity-custom-confirm]').click(); await flush(); });
    assert.equal(host.querySelector('[role="dialog"]'), null);
    assert.equal(JSON.parse(app.form.getSnapshot().value.activityPreferences).sessions.a.color, '#22AA88');
  });
});

test('custom HEX same-raw Host refresh preserves typed draft but requires explicit reopen before saving', async () => {
  await withCustomColorView('rc5', async ({ app, host, open, change }) => {
    await open('a');
    await React.act(async () => { host.querySelector('[data-activity-custom-open]').click(); });
    await change('[data-activity-custom-hex]', '#2288AA');
    const previousSnapshot = app.form.getSnapshot();
    await React.act(async () => { app.form.publishValue({ activityPreferences: '' }); await flush(); });
    assert.notEqual(app.form.getSnapshot(), previousSnapshot, 'Host snapshot identity changed without changing its raw preferences');
    assert.equal(app.form.getSnapshot().value.activityPreferences, '');
    assert.ok(host.querySelector('[role="dialog"]'), 'same-raw refresh must not erase typed draft');
    assert.equal(host.querySelector('[data-activity-custom-hex]').value, '#2288AA');
    assert.equal(host.querySelector('[data-activity-custom-confirm]').disabled, true);
    assert.match(host.querySelector('[role="dialog"] [role="alert"]').textContent, /设置|配置|档案/);
    await React.act(async () => { host.querySelector('[data-activity-custom-confirm]').click(); });
    assert.equal(app.form.setCalls.length, 0, 'possible same-raw profile B receives no stale write');
    await React.act(async () => { host.querySelector('[data-activity-custom-cancel]').click(); });
    await open('a');
    await React.act(async () => { host.querySelector('[data-activity-custom-open]').click(); });
    assert.equal(host.querySelector('[data-activity-custom-hex]').value, '', 'reopen starts from current saved slot, not previous draft');
  });
});

test('custom HEX rejected save plus same-raw Host snapshot refresh leaves failed draft visible but blocks retry', async () => {
  await withCustomColorView('rc5', async ({ app, host, open, change }) => {
    let attempts = 0;
    app.form.set = async (field) => { if (field === 'activityPreferences') { attempts++; app.form.publishValue({ activityPreferences: '' }); return false; } return false; };
    await open('a');
    await React.act(async () => { host.querySelector('[data-activity-custom-open]').click(); });
    await change('[data-activity-custom-hex]', '#22AA88');
    await React.act(async () => { host.querySelector('[data-activity-custom-confirm]').click(); await flush(); });
    assert.ok(host.querySelector('[role="dialog"]'), 'failed save never closes a drafted picker');
    assert.equal(host.querySelector('[data-activity-custom-hex]').value, '#22AA88');
    assert.equal(host.querySelector('[data-activity-custom-confirm]').disabled, true);
    assert.match(host.querySelector('[role="dialog"] [role="alert"]').textContent, /设置|配置|档案/);
    await React.act(async () => { host.querySelector('[data-activity-custom-confirm]').click(); });
    assert.equal(attempts, 1, 'same-raw snapshot refresh blocks a possibly cross-profile retry');
    assert.equal(app.form.getSnapshot().value.activityPreferences, '');
  });
});

test('custom HEX draft closes on external Host profile switch and cannot write stale profile A', async () => {
  await withCustomColorView('rc5', async ({ app, host, open, change }) => {
    await open('a');
    await React.act(async () => { host.querySelector('[data-activity-custom-open]').click(); });
    await change('[data-activity-custom-hex]', '#2288AA');
    const profileB = JSON.stringify({ version: 1, sessions: { b: { top: true } } });
    await React.act(async () => { app.form.publishValue({ activityPreferences: profileB }); await flush(); });
    assert.equal(host.querySelector('[role="dialog"]'), null, 'external Host document invalidates current draft');
    assert.equal(app.form.getSnapshot().value.activityPreferences, profileB);
    assert.equal(app.form.setCalls.length, 0);
  });
});
