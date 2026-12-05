// Tiện ích DOM nhỏ gọn: tạo phần tử, hộp thoại, thông báo, menu.
import { ICONS, type IconName } from './icons';
import { t } from './i18n';

type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown> & { class?: string; style?: string };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null = null, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      else if (k === 'class') el.className = String(v);
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (k === 'html') el.innerHTML = String(v);
      else if (k in el && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

export function icon(name: IconName): HTMLSpanElement {
  return h('span', { class: 'ic', html: ICONS[name] });
}

export function iconBtn(name: IconName, title: string, onClick: (e: MouseEvent) => void, extraClass = ''): HTMLButtonElement {
  return h('button', { class: 'ibtn ' + extraClass, title, 'aria-label': title, type: 'button', onclick: onClick }, icon(name));
}

// ---------- Thông báo ngắn ----------
let toastBox: HTMLDivElement | null = null;
export function toast(msg: string, ms = 2600, action?: { label: string; run: () => void }) {
  if (!toastBox) { toastBox = h('div', { class: 'toasts' }); document.body.append(toastBox); }
  const el = h('div', { class: 'toast', role: 'status' }, msg,
    action ? h('button', { class: 'toast-act', onclick: () => { action.run(); el.remove(); } }, action.label) : null);
  toastBox.append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
  return el;
}

// ---------- Hộp thoại ----------
export function modal(title: string, body: Node, buttons: { label: string; primary?: boolean; danger?: boolean; run?: () => boolean | void | Promise<boolean | void> }[], opts: { wide?: boolean } = {}): { close: () => void; el: HTMLElement } {
  const prevFocus = document.activeElement as HTMLElement | null;
  const back = h('div', { class: 'modal-back' });
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey, true); prevFocus?.focus?.(); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement)) {
      const prim = buttons.find((b) => b.primary);
      if (prim) { e.preventDefault(); e.stopPropagation(); void click(prim); }
    }
  };
  const click = async (b: (typeof buttons)[number]) => {
    const r = b.run ? await b.run() : undefined;
    if (r !== false) close();
  };
  const box = h('div', { class: 'modal' + (opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal-head' }, h('h2', null, title), iconBtn('close', t('close'), close)),
    h('div', { class: 'modal-body' }, body),
    buttons.length ? h('div', { class: 'modal-foot' }, buttons.map((b) =>
      h('button', { class: 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : ''), type: 'button', onclick: () => void click(b) }, b.label))) : null,
  );
  back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
  back.append(box);
  document.body.append(back);
  document.addEventListener('keydown', onKey, true);
  setTimeout(() => (box.querySelector('input, select, textarea, .btn.primary') as HTMLElement | null)?.focus(), 30);
  return { close, el: box };
}

export function confirmDialog(msg: string, okLabel = t('ok'), danger = false): Promise<boolean> {
  return new Promise((res) => {
    let done = false;
    const m = modal(t('appName'), h('p', null, msg), [
      { label: t('cancel'), run: () => { done = true; res(false); } },
      { label: okLabel, primary: true, danger, run: () => { done = true; res(true); } },
    ]);
    const obs = new MutationObserver(() => { if (!m.el.isConnected) { obs.disconnect(); if (!done) res(false); } });
    obs.observe(document.body, { childList: true });
  });
}

export function promptDialog(title: string, value = '', placeholder = ''): Promise<string | null> {
  return new Promise((res) => {
    let done = false;
    const inp = h('input', { class: 'inp', value, placeholder, type: 'text' });
    const m = modal(title, inp, [
      { label: t('cancel'), run: () => { done = true; res(null); } },
      { label: t('ok'), primary: true, run: () => { done = true; res(inp.value.trim()); } },
    ]);
    setTimeout(() => inp.select(), 40);
    const obs = new MutationObserver(() => { if (!m.el.isConnected) { obs.disconnect(); if (!done) res(null); } });
    obs.observe(document.body, { childList: true });
  });
}

// ---------- Menu thả xuống ----------
export interface MenuItem { label: string; icon?: IconName; run: () => void; danger?: boolean; disabled?: boolean }
export function popupMenu(anchor: HTMLElement, items: (MenuItem | 'sep')[]) {
  document.querySelectorAll('.menu').forEach((m) => m.remove());
  const menu = h('div', { class: 'menu', role: 'menu' },
    items.map((it) => it === 'sep' ? h('div', { class: 'menu-sep' }) :
      h('button', { class: 'menu-item' + (it.danger ? ' danger' : ''), role: 'menuitem', type: 'button', disabled: !!it.disabled, onclick: () => { menu.remove(); off(); it.run(); } },
        it.icon ? icon(it.icon) : h('span', { class: 'ic' }), h('span', null, it.label))));
  document.body.append(menu);
  const r = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  let x = r.left, y = r.bottom + 4;
  if (x + mw > innerWidth - 8) x = innerWidth - mw - 8;
  if (y + mh > innerHeight - 8) y = Math.max(8, r.top - mh - 4);
  menu.style.left = Math.max(8, x) + 'px';
  menu.style.top = y + 'px';
  const onDown = (e: PointerEvent) => { if (!menu.contains(e.target as Node)) { menu.remove(); off(); } };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { menu.remove(); off(); } };
  const off = () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey, true); };
  setTimeout(() => { document.addEventListener('pointerdown', onDown, true); document.addEventListener('keydown', onKey, true); }, 0);
  (menu.querySelector('.menu-item') as HTMLElement | null)?.focus();
}

export function pickFile(accept: string, multiple = false): Promise<File[]> {
  return new Promise((res) => {
    const inp = h('input', { type: 'file', accept, style: 'position:fixed;left:-1000px;top:0;opacity:0' }) as HTMLInputElement;
    inp.multiple = multiple;
    let settled = false;
    inp.addEventListener('change', () => { settled = true; res(Array.from(inp.files ?? [])); inp.remove(); });
    inp.addEventListener('cancel', () => { if (!settled) { settled = true; res([]); } inp.remove(); });
    document.body.append(inp);
    inp.click();
  });
}

export function busy(msg: string) {
  const el = h('div', { class: 'busy' }, h('div', { class: 'busy-box' }, h('div', { class: 'spinner' }), h('span', null, msg)));
  document.body.append(el);
  return { set: (m: string) => { (el.querySelector('span') as HTMLElement).textContent = m; }, done: () => el.remove() };
}
