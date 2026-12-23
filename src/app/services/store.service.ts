import { Injectable, computed, signal } from '@angular/core';
import { Entry, Settings } from '../models';
import { dayKey } from '../utils/date.util';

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
  supabaseUrl: '',
  supabaseKey: '',
};

@Injectable({ providedIn: 'root' })
export class Store {
  readonly userName = signal<string | null>(this.readUser());
  readonly entries = signal<Entry[]>([]);
  readonly settings = signal<Settings>(this.readCfg());
  readonly theme = signal<Theme>(this.readTheme());
  /** ID удалённых записей («надгробные метки») — чтобы удаления не «воскресали» при синхронизации. */
  readonly deletedIds = signal<Set<number>>(this.readDeleted());
  /** Локально созданные/изменённые записи, ещё не отправленные в облако (для индикации). */
  readonly pendingSync = signal<Set<number>>(new Set());

  markSynced() { this.pendingSync.set(new Set()); }
  isPending(id: number): boolean { return this.pendingSync().has(id); }
  private markPending(id: number) { this.pendingSync.update(s => { const n = new Set(s); n.add(id); return n; }); }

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
    this.deletedIds.set(this.readDeleted());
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
    this.markPending(entry.id);
    this.persist();
  }

  update(entry: Entry) {
    const stamped: Entry = { ...entry, modified: Date.now() };
    this.entries.update(list => list.map(x => (x.id === stamped.id ? stamped : x)));
    this.markPending(stamped.id);
    this.persist();
  }

  remove(id: number) {
    this.entries.update(list => list.filter(x => x.id !== id));
    this.deletedIds.update(s => { const n = new Set(s); n.add(id); return n; });
    this.pendingSync.update(s => { const n = new Set(s); n.delete(id); return n; });
    this.persist(); this.persistDeleted();
  }

  clear() {
    this.deletedIds.update(s => { const n = new Set(s); this.entries().forEach(e => n.add(e.id)); return n; });
    this.entries.set([]);
    this.persist(); this.persistDeleted();
  }

  replaceAll(list: Entry[]) {
    this.entries.set(list);
    this.persist();
  }

  /** Применяет синхронизированное состояние из облака (записи + метки удалений). */
  applyCloud(entries: Entry[], deleted: number[]) {
    const sorted = [...entries].sort((a, b) => b.ts - a.ts); // храним упорядоченно (новые сверху)
    // сравнение без учёта порядка — чтобы лишний раз не триггерить отправку
    const sig = (l: Entry[]) => l.map(e => `${e.id}:${e.modified ?? e.ts}:${e.kcal}`).sort().join('|');
    if (sig(this.entries()) !== sig(sorted)) {
      this.entries.set(sorted);
      this.persist();
    }
    const cur = this.deletedIds();
    const next = new Set(deleted);
    if (cur.size !== next.size || [...next].some(id => !cur.has(id))) {
      this.deletedIds.set(next);
      this.persistDeleted();
    }
  }

  getDeletedArr(): number[] { return [...this.deletedIds()]; }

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
  private deletedKey(): string {
    return `calorie-angular-deleted-v3-${this.userTag()}`;
  }
  private readDeleted(): Set<number> {
    try { const v = JSON.parse(localStorage.getItem(this.deletedKey()) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); }
  }
  private persistDeleted() {
    try { localStorage.setItem(this.deletedKey(), JSON.stringify([...this.deletedIds()])); } catch { /* no storage */ }
  }
  private readCfg(): Settings {
    try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(CFG_KEY) || '{}') }; }
    catch { return { ...DEFAULT_SETTINGS }; }
  }
  private readUser(): string | null {
    try { return localStorage.getItem(USER_KEY); } catch { return null; }
  }
}
