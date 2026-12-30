'use client';

import { useEffect } from 'react';

export function ClientPolyfills() {
  useEffect(() => {
    if (typeof window !== 'undefined' && !Object.hasOwn(HTMLElement.prototype, 'popover')) {
      import('@oddbird/popover-polyfill').catch(() => {});
    }
  }, []);

  return null;
}
