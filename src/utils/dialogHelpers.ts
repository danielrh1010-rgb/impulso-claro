export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDateEs(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).format(dt);
}

export function formatShortDayEs(isoDate: string): { weekday: string; dayNum: string } {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  const weekday = new Intl.DateTimeFormat('es-MX', { weekday: 'short' })
    .format(dt)
    .replace('.', '');
  return {
    weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
    dayNum: String(d)
  };
}

let supportsDisplayTransition: boolean | undefined;
function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (typeof window === 'undefined' || !window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return typeof window !== 'undefined' && Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
}

export async function closeTopLayer(dialog: HTMLDialogElement): Promise<void> {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400))
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

export function setupAccessibleDialog(dialog: HTMLDialogElement): void {
  if (dialog.dataset.wired === 'true') return;
  dialog.dataset.wired = 'true';

  // Route Esc / cancel through animated exit helper when needed
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    void closeTopLayer(dialog);
  });

  dialog.addEventListener('close', () => {
    dialog.removeAttribute('data-closing');
    dialog.returnValue = '';
  });

  // Fallback for browsers without <dialog closedby="any">
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e) && dialog.getAttribute('closedby') === 'any') {
        void closeTopLayer(dialog);
      }
    });
  }
}

export function attachImeSafeEnter(textarea: HTMLTextAreaElement, form: HTMLFormElement): void {
  textarea.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      form.requestSubmit();
    }
  });
}

let liveAnnouncerEl: HTMLElement | null = null;
let announceTimer: ReturnType<typeof setTimeout> | undefined;

export function syncAriaValidation(root: ParentNode = document): void {
  if (!liveAnnouncerEl && document.body) {
    liveAnnouncerEl = document.createElement('div');
    liveAnnouncerEl.setAttribute('aria-live', 'polite');
    liveAnnouncerEl.className = 'visually-hidden';
    document.body.appendChild(liveAnnouncerEl);
  }

  const fields = root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
    'input, select, textarea'
  );
  fields.forEach((el) => {
    if (!el.hasAttribute('aria-invalid')) {
      el.setAttribute('aria-invalid', 'false');
    }
  });
}

export function updateFieldAriaState(
  el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  announce = false
): void {
  const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
  const invalid = supportsUserInvalid ? el.matches(':user-invalid') : !el.validity.valid;
  const errorId = el.dataset.error;

  if (invalid) {
    el.setAttribute('aria-invalid', 'true');
    if (errorId) {
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      ids.push(errorId);
      el.setAttribute('aria-describedby', ids.join(' '));
      if (announce && liveAnnouncerEl) {
        const errNode = document.getElementById(errorId);
        if (errNode) {
          clearTimeout(announceTimer);
          liveAnnouncerEl.textContent = '';
          announceTimer = setTimeout(() => {
            if (liveAnnouncerEl) liveAnnouncerEl.textContent = errNode.textContent?.trim() || '';
          }, 450);
        }
      }
    }
  } else {
    el.setAttribute('aria-invalid', 'false');
    if (errorId) {
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    }
  }
}
