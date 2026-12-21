import { Injectable, computed, signal } from '@angular/core';
import { Entry, Settings } from '../models';

const CFG_KEY = 'calorie-angular-settings-v2';      // общие настройки устройства (API-ключ и т.п.)
const USER_KEY = 'calorie-angular-user';
const THEME_KEY = 'calorie-angular-theme';
const LEGACY_ENTRIES = 'calorie-angular-entries-v1'; // старые общие заметки (мигрируем)
const MIG_FLAG = 'calorie-angular-entries-mig-v3';

export type Theme = 'dark' | 'light';

// Ключи НЕ хранятся в коде (публичный репозиторий). Пользователь добавляет их
// в «Настройках» — они сохраняются только в localStorage этого браузера.
export const DEFAULT_SETTINGS: Settings = {
  baseUrl: 'https://api.aitunnel.ru/v1',
  model: 'qwen4-35b-a3b',
  apiKey: '',
  goal: 2000,
  aiTimeout: 90,
  cloudEnabled: false,
  cloudBinId: '',
  cloudKey: '',
};

const dayKey = (ts: number) => new Date(ts).toISOString().slice(0, 10);

@Injectable({ providedIn: 'root' })
export class Store {
  readonly userName = signal<string | null>(this.readUser());
  readonly entries = signal<Entry[]>([]);
  readonly settings = signal<Settings>(this.readCfg());
  readonly theme = signal<Theme>(this.readTheme());

  constructor() {
    this.migrateLegacyEntries();
    this.entries.set(this.readEntries());
    this.applyThemeClass(this.theme());
  }

  setTheme(t: Theme) {
    this.theme.set(t);
    try { localStorage.setItem(THEME_KEY, t); } catch { /* no storage */ }
    this.applyThemeClass(t);
  }

  private applyThemeClass(t: Theme) {
    try {
      const b = document.body;
      if (b) {
        b.classList.toggle('app-dark', t === 'dark');
        b.classList.toggle('app-light', t === 'light');
      }
      const mc = document.querySelector('meta[name="theme-color"]');
      if (mc) mc.setAttribute('content', t === 'light' ? '#eef1f6' : '#0b0f14');
    } catch { /* no DOM */ }
  }

  private readTheme(): Theme {
    try {
      const v = localStorage.getItem(THEME_KEY);
      if (v === 'light' || v === 'dark') return v;
    } catch { /* no storage */ }
    return 'dark';
  }

  setUserName(name: string | null) {
    const clean = (name || '').trim() || null;
    this.userName.set(clean);
    try {
      if (clean) localStorage.setItem(USER_KEY, clean);
      else localStorage.removeItem(USER_KEY);
    } catch { /* no storage */ }
    this.migrateLegacyEntries();
    this.entries.set(this.readEntries());
  }

  readonly today = computed(() => this.entries().filter(e => dayKey(e.ts) === dayKey(Date.now())));

  readonly dayTotals = computed(() => {
    const t = this.today().filter(e => e.source !== 'manual')
      .reduce((a, e) => ({ k: a.k + e.kcal, p: a.p + e.p, f: a.f + e.f, c: a.c + e.c }), { k: 0, p: 0, f: 0, c: 0 });
    // ккал — целое, БЖУ — максимум один знак после запятой (без «хвостов» float)
    return { k: Math.round(t.k), p: +t.p.toFixed(1), f: +t.f.toFixed(1), c: +t.c.toFixed(1) };
  });

  add(entry: Entry) {
    this.entries.update(list => [entry, ...list]);
    this.persist();
  }

  update(entry: Entry) {
    this.entries.update(list => list.map(x => (x.id === entry.id ? entry : x)));
    this.persist();
  }

  remove(id: number) {
    this.entries.update(list => list.filter(x => x.id !== id));
    this.persist();
  }

  clear() {
    this.entries.set([]);
    this.persist();
  }

  replaceAll(list: Entry[]) {
    this.entries.set(list);
    this.persist();
  }

  saveSettings(s: Settings) {
    this.settings.set(s);
    try { localStorage.setItem(CFG_KEY, JSON.stringify(s)); } catch { /* no storage */ }
  }

  // --- ключи заметок по пользователю ---
  private userTag(): string {
    const u = this.userName();
    return u ? encodeURIComponent(u) : 'guest';
  }
  private entriesKey(): string {
    return `calorie-angular-entries-v3-${this.userTag()}`;
  }

  /** Разовый перенос старых общих заметок под текущего пользователя. */
  private migrateLegacyEntries() {
    try {
      if (localStorage.getItem(MIG_FLAG)) return;
      const u = this.userName();
      if (!u) return; // ждём, пока выберут пользователя
      const legacy = localStorage.getItem(LEGACY_ENTRIES);
      const key = this.entriesKey();
      if (legacy && !localStorage.getItem(key)) {
        localStorage.setItem(key, legacy);
      }
      localStorage.setItem(MIG_FLAG, '1');
    } catch { /* no storage */ }
  }

  private readEntries(): Entry[] {
    try { return JSON.parse(localStorage.getItem(this.entriesKey()) || '[]') as Entry[]; } catch { return []; }
  }
  private persist() {
    try { localStorage.setItem(this.entriesKey(), JSON.stringify(this.entries())); } catch { /* no storage */ }
  }
  private readCfg(): Settings {
    try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(CFG_KEY) || '{}') }; }
    catch { return { ...DEFAULT_SETTINGS }; }
  }
  private readUser(): string | null {
    try { return localStorage.getItem(USER_KEY); } catch { return null; }
  }
}
