'use client';

import { useEffect, useId, useState } from 'react';

export function useFormValidationAnnouncer() {
  useEffect(() => {
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.className = 'visually-hidden';
    document.body.append(announcer);

    let timer: ReturnType<typeof setTimeout> | undefined;
    let announcedField: Element | null = null;
    const flagged = new WeakSet<Element>();
    const announced = new WeakSet<Element>();
    const dirtyState = new WeakMap<Element, { hasInteracted: boolean; hasBlurred: boolean }>();
    const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports('selector(:user-invalid)');

    const linkError = (el: HTMLElement, shown: boolean) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    };

    const announceError = (el: HTMLElement) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const errEl = document.getElementById(errorId);
      if (!errEl) return;
      const label = (el as HTMLInputElement).labels?.[0]?.textContent?.trim() || '';
      clearTimeout(timer);
      announcer.textContent = '';
      announcedField = el;
      timer = setTimeout(() => {
        announcer.textContent = `${label ? `${label}: ` : ''}${errEl.textContent?.trim() || ''}`;
      }, 450);
    };

    const syncAria = (el: EventTarget | null, announce = false) => {
      if (!(el instanceof HTMLElement)) return;
      if (!el.matches('input, select, textarea')) return;
      const control = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      const invalid = supportsUserInvalid
        ? control.matches(':user-invalid')
        : control.classList.contains('user-invalid-fallback');

      if (invalid) {
        if (announce && !announced.has(control)) {
          announceError(control);
          announced.add(control);
        }
        control.setAttribute('aria-invalid', 'true');
        linkError(control, true);
        flagged.add(control);
      } else if (flagged.has(control) || control.getAttribute('aria-invalid') !== 'true') {
        control.setAttribute('aria-invalid', 'false');
        linkError(control, false);
        flagged.delete(control);
        announced.delete(control);
        if (announcedField === control) {
          clearTimeout(timer);
          announcer.textContent = '';
        }
      }
    };

    const onBlur = (e: Event) => {
      const t = e.target;
      if (t instanceof HTMLElement && t.matches('input, select, textarea')) {
        if (!supportsUserInvalid) {
          const st = dirtyState.get(t) || { hasInteracted: false, hasBlurred: false };
          st.hasBlurred = true;
          dirtyState.set(t, st);
          if (st.hasInteracted) {
            const valid = (t as HTMLInputElement).validity.valid;
            t.classList.toggle('user-invalid-fallback', !valid);
          }
        }
        syncAria(t, true);
      }
    };

    const onInput = (e: Event) => {
      const t = e.target;
      if (t instanceof HTMLElement && t.matches('input, select, textarea')) {
        if (!supportsUserInvalid) {
          const st = dirtyState.get(t) || { hasInteracted: false, hasBlurred: false };
          st.hasInteracted = true;
          dirtyState.set(t, st);
          if (st.hasBlurred) {
            const valid = (t as HTMLInputElement).validity.valid;
            t.classList.toggle('user-invalid-fallback', !valid);
          }
        }
        if (t.hasAttribute('aria-invalid')) syncAria(t);
      }
    };

    const onInvalid = (e: Event) => {
      const t = e.target;
      if (t instanceof HTMLElement && t.matches('input, select, textarea')) {
        if (!supportsUserInvalid) {
          t.classList.add('user-invalid-fallback');
          dirtyState.set(t, { hasInteracted: true, hasBlurred: true });
        }
        announced.add(t);
        syncAria(t);
      }
    };

    document.querySelectorAll('input, select, textarea').forEach((el) => syncAria(el));
    document.addEventListener('blur', onBlur, true);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onBlur, true);
    document.addEventListener('invalid', onInvalid, true);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('blur', onBlur, true);
      document.removeEventListener('input', onInput);
      document.removeEventListener('change', onBlur, true);
      document.removeEventListener('invalid', onInvalid, true);
      announcer.remove();
    };
  }, []);
}

export function FormField({
  label,
  hint,
  errorText,
  id,
  children,
}: {
  label: string;
  hint?: string;
  errorText: string;
  id?: string;
  children: (props: { id: string; 'aria-describedby'?: string; 'data-error': string }) => React.ReactNode;
}) {
  const autoId = useId();
  const fieldId = id || `field-${autoId}`;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const [mounted] = useState(true);

  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}</label>
      {hint ? (
        <span id={hintId} className="field-hint">
          {hint}
        </span>
      ) : null}
      {mounted &&
        children({
          id: fieldId,
          ...(hint ? { 'aria-describedby': hintId } : {}),
          'data-error': errorId,
        })}
      <div id={errorId} className="field-error">
        <span role="img" aria-label="Galat">
          ⚠
        </span>
        <span>{errorText}</span>
      </div>
    </div>
  );
}
