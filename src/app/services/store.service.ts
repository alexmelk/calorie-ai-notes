import { Injectable, computed, signal } from '@angular/core';
import { Entry, Settings } from '../models';

const LS_KEY = 'calorie-angular-entries-v1';
const CFG_KEY = 'calorie-angular-settings-v2';
const USER_KEY = 'calorie-angular-user';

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
  readonly entries = signal<Entry[]>(this.read());
  readonly settings = signal<Settings>(this.readCfg());
  readonly userName = signal<string | null>(this.readUser());

  setUserName(name: string | null) {
    const clean = (name || '').trim();
    this.userName.set(clean || null);
    try {
      if (clean) localStorage.setItem(USER_KEY, clean);
      else localStorage.removeItem(USER_KEY);
    } catch { /* no storage */ }
  }

  readonly today = computed(() => this.entries().filter(e => dayKey(e.ts) === dayKey(Date.now())));

  readonly dayTotals = computed(() =>
    this.today().filter(e => e.source !== 'manual')
      .reduce((a, e) => ({ k: a.k + e.kcal, p: a.p + e.p, f: a.f + e.f, c: a.c + e.c }), { k: 0, p: 0, f: 0, c: 0 })
  );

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
    localStorage.setItem(CFG_KEY, JSON.stringify(s));
  }

  private read(): Entry[] {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]') as Entry[]; } catch { return []; }
  }
  private persist() {
    localStorage.setItem(LS_KEY, JSON.stringify(this.entries()));
  }
  private readCfg(): Settings {
    try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(CFG_KEY) || '{}') }; }
    catch { return { ...DEFAULT_SETTINGS }; }
  }
  private readUser(): string | null {
    try { return localStorage.getItem(USER_KEY); } catch { return null; }
  }
}
