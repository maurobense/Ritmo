const symbols = {
  success: '<path d="m5 12 4 4L19 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  error: '<path d="m12 3 10 18H2Z"/><path d="M12 9v5m0 3v1"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>'
};
const symbol = name => '<svg viewBox="0 0 24 24" aria-hidden="true">' + symbols[name] + '</svg>';
let host;
let notice;
let noticeTimer;
let pendingChoice;

function activeDialog() {
  return [...document.querySelectorAll('dialog[open]')].at(-1);
}

function positionNotice() {
  if (!host?.isConnected || !notice) return;
  const modal = activeDialog();
  const footer = modal?.querySelector('.dialog-footer');
  const navigation = document.querySelector('.sidebar:not([hidden])');
  const dock = footer ?? (navigation && getComputedStyle(navigation).position === 'fixed' ? navigation : null);
  const safe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom')) || 0;
  const offset = dock ? Math.max(16 + safe, window.innerHeight - dock.getBoundingClientRect().top + 12) : 20 + safe;
  host.style.setProperty('--snackbar-offset', offset + 'px');
}

function pauseNotice() {
  if (!notice || !noticeTimer) return;
  clearTimeout(noticeTimer);
  noticeTimer = null;
  notice.remaining = Math.max(0, notice.remaining - (performance.now() - notice.started));
}

function resumeNotice() {
  if (!notice || noticeTimer || document.hidden || host.matches(':hover, :focus-within')) return;
  notice.started = performance.now();
  noticeTimer = setTimeout(dismissNotice, notice.remaining);
}

function showNotice() {
  const parent = activeDialog() ?? document.body;
  if (host.parentElement !== parent) {
    if (host.showPopover && host.matches(':popover-open')) host.hidePopover();
    parent.append(host);
  }
  positionNotice();
  host.hidden = false;
  if (host.showPopover && !host.matches(':popover-open')) host.showPopover();
}

function dismissNotice() {
  const previousFocus = notice?.previousFocus;
  const restoreFocus = host?.contains(document.activeElement);
  clearTimeout(noticeTimer);
  noticeTimer = null;
  notice = null;
  if (!host) return;
  if (host.showPopover && host.matches(':popover-open')) host.hidePopover();
  host.hidden = true;
  host.replaceChildren();
  if (restoreFocus && previousFocus?.isConnected && !previousFocus.closest('dialog:not([open])'))
    previousFocus.focus({ preventScroll: true });
}

export function notify(message, { tone = 'info', duration } = {}) {
  dismissNotice();
  if (!message) return;
  if (!host) {
    host = document.createElement('div');
    host.className = 'snackbar-host';
    host.id = 'snackbar';
    host.setAttribute('popover', 'manual');
    host.addEventListener('pointerenter', pauseNotice);
    host.addEventListener('pointerleave', resumeNotice);
    host.addEventListener('focusin', pauseNotice);
    host.addEventListener('focusout', () => queueMicrotask(resumeNotice));
  }
  const card = document.createElement('div');
  card.className = 'snackbar';
  card.dataset.tone = Object.hasOwn(symbols, tone) && tone !== 'close' ? tone : 'info';
  const mark = document.createElement('span');
  mark.className = 'snackbar-symbol';
  mark.innerHTML = symbol(card.dataset.tone);
  const copy = document.createElement('p');
  copy.className = 'snackbar-message';
  copy.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  copy.setAttribute('aria-atomic', 'true');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'snackbar-close';
  close.setAttribute('aria-label', 'Cerrar aviso');
  close.innerHTML = symbol('close');
  close.addEventListener('click', dismissNotice);
  card.append(mark, copy, close);
  host.append(card);
  notice = { remaining: duration ?? (tone === 'error' || String(message).length > 100 ? 8000 : 5000), previousFocus: document.activeElement };
  showNotice();
  requestAnimationFrame(() => { if (copy.isConnected) copy.textContent = String(message); });
  resumeNotice();
}

document.addEventListener('visibilitychange', () => document.hidden ? pauseNotice() : resumeNotice());
window.addEventListener('resize', positionNotice);
new MutationObserver(changes => {
  if (notice && changes.some(change => change.target.tagName === 'DIALOG')) showNotice();
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
document.addEventListener('close', event => {
  if (notice && event.target.contains(host)) showNotice();
}, true);

export function confirmAction({ title, message, confirmLabel = 'Continuar', cancelLabel = 'Cancelar', danger = false }) {
  if (pendingChoice) return Promise.resolve(false);
  dismissNotice();
  const previousFocus = document.activeElement;
  const owner = activeDialog();
  const popup = document.createElement('dialog');
  popup.className = 'action-confirm';
  popup.setAttribute('aria-labelledby', 'action-confirm-title');
  popup.setAttribute('aria-describedby', 'action-confirm-message');
  popup.dataset.danger = String(danger);
  const copy = document.createElement('div');
  copy.className = 'action-confirm-copy';
  const mark = document.createElement('span');
  mark.className = 'action-confirm-symbol';
  mark.innerHTML = symbol(danger ? 'error' : 'info');
  const heading = document.createElement('h2');
  heading.id = 'action-confirm-title';
  heading.textContent = title;
  const explanation = document.createElement('p');
  explanation.id = 'action-confirm-message';
  explanation.textContent = message;
  copy.append(mark, heading, explanation);
  const actions = document.createElement('div');
  actions.className = 'action-confirm-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'button subtle';
  cancel.textContent = cancelLabel;
  const accept = document.createElement('button');
  accept.type = 'button';
  accept.className = 'button ' + (danger ? 'danger' : 'primary');
  accept.textContent = confirmLabel;
  actions.append(cancel, accept);
  popup.append(copy, actions);
  const decision = new Promise(resolve => {
    const finish = accepted => {
      if (popup.open) popup.close(accepted ? 'confirmed' : 'cancelled');
    };
    const stop = () => finish(false);
    cancel.addEventListener('click', stop);
    accept.addEventListener('click', () => finish(true));
    popup.addEventListener('cancel', event => { event.preventDefault(); stop(); });
    popup.addEventListener('close', () => {
      const accepted = popup.returnValue === 'confirmed';
      window.removeEventListener('hashchange', stop);
      window.removeEventListener('pagehide', stop);
      owner?.removeEventListener('close', stop);
      popup.remove();
      pendingChoice = null;
      if (previousFocus?.isConnected && !previousFocus.closest('[inert]')) previousFocus.focus({ preventScroll: true });
      resolve(accepted);
    }, { once: true });
    window.addEventListener('hashchange', stop);
    window.addEventListener('pagehide', stop);
    owner?.addEventListener('close', stop, { once: true });
    document.body.append(popup);
    popup.showModal();
    cancel.focus({ preventScroll: true });
  });
  pendingChoice = decision;
  return decision;
}
