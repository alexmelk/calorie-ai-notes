import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import Aura from '@primeuix/themes/aura';
import { definePreset } from '@primeuix/themes';
import { MessageService, ConfirmationService } from 'primeng/api';

// Emerald-палитра (Tailwind green) в качестве primary вместо индиго по умолчанию в Aura.
const EmeraldAura = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#ecfdf5', 100: '#d1fae5', 200: '#a7f3d0', 300: '#6ee7b7', 400: '#34d399',
      500: '#10b981', 600: '#059669', 700: '#047857', 800: '#065f46', 900: '#064e3b', 950: '#022c22',
    },
    colorScheme: {
      light: { primary: { color: '{primary.600}', focusRing: '{primary.600}', hoverColor: '{primary.500}', activeColor: '{primary.700}' } },
      dark: { primary: { color: '{primary.400}', focusRing: '{primary.400}', hoverColor: '{primary.300}', activeColor: '{primary.500}' } },
    },
  },
} as any);

// PrimeNG лицензия. Вставь ключ с https://www.primefaces.org/license / primeeng.org
// (Non-Commercial — бесплатно). Баннер «Get a License» в углу исчезает при валидном ключе.
// Можно и без правки кода: в консоли браузера
//   localStorage.setItem('primeng-license', '<ключ>')
// и обновить страницу.
function readPrimengLicense(): string {
  try {
    const el = (globalThis as any).localStorage as Storage | undefined;
    if (el) { const v = el.getItem('primeng-license'); if (v && v.trim()) return v.trim(); }
  } catch { /* SSR / no storage */ }
  return 'eyJpZCI6IjIyYTVkODdhLTcwMDMtNDVkNS1iYmQzLWVkNjNiNWY5Y2M1ZSIsInByb2R1Y3QiOiJwcmltZXVpIiwidGllciI6ImNvbW11bml0eSIsInR5cGUiOiJkZXYiLCJpYXQiOjE3OTc4NTYxOTMsImV4cCI6MTgyOTM5MjE5M30._2rCKp_jR_6UZPDIbWY6rHRMHy7HbQsuFuG25F78ghUOfQlGV6Uedjym5XbOj_1GY2HxFBwow6BFVIcm6peLBQ'; // ← PrimeNG dev-ключ
}

const PRIMENG_LICENSE = readPrimengLicense();

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideAnimations(),
    MessageService,
    ConfirmationService,
    providePrimeNG({
      ...(PRIMENG_LICENSE ? { license: PRIMENG_LICENSE } : {}),
      theme: {
        preset: EmeraldAura,
        options: { darkModeSelector: '.app-dark', cssLayer: false },
      },
      ripple: true,
    }),
  ],
};
