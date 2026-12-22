import { Injectable, inject, signal } from '@angular/core';
import { Entry } from '../models';
import { Store } from './store.service';

const API = 'https://api.jsonbin.io/v3';

export interface CloudResult { ok: boolean; message: string; }
interface RemoteState { entries: Entry[]; deleted: number[]; }

@Injectable({ providedIn: 'root' })
export class CloudSync {
  private store = inject(Store);

  readonly syncing = signal(false);
  readonly lastSync = signal<number | null>(null);
  readonly error = signal<string | null>(null);

  private fail(e: any) { this.error.set(e?.message ? String(e.message) : String(e)); }
  private ok() { this.error.set(null); }

  private headers(): Record<string, string> {
    const key = this.store.settings().cloudKey.trim();
    return { 'Content-Type': 'application/json', 'X-Access-Key': key };
  }

  private async request(url: string, init: RequestInit): Promise<any> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000); // таймаут 15с — чтобы «зависшая» синхронизация не крутилась вечно
    try {
      const r = await fetch(url, { ...init, signal: ctrl.signal });
      if (!r.ok) {
        let msg = 'HTTP ' + r.status;
        try { const t = await r.text(); if (t) msg += ': ' + t.slice(0, 160); } catch { /* */ }
        throw new Error(msg);
      }
      return await r.json();
    } catch (e: any) {
      if (e?.name === 'AbortError') throw new Error('Облако не ответило за 15с (проверь интернет/ключ)');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  private async loadRemote(): Promise<RemoteState> {
    const binId = this.store.settings().cloudBinId.trim();
    if (!binId) throw new Error('Нет ID bin.');
    const data = await this.request(`${API}/b/${binId}/latest`, { method: 'GET', headers: this.headers() });
    const rec = data?.record;
    const entries: Entry[] = Array.isArray(rec?.entries) ? rec.entries : (Array.isArray(rec) ? rec : []);
    const deleted: number[] = Array.isArray(rec?.deleted) ? rec.deleted : [];
    return { entries, deleted };
  }

  private async writeRemote(entries: Entry[], deleted: number[]): Promise<void> {
    const binId = this.store.settings().cloudBinId.trim();
    if (!binId) throw new Error('Нет ID bin.');
    await this.request(`${API}/b/${binId}`, { method: 'PUT', headers: this.headers(), body: JSON.stringify({ entries, deleted }) });
    this.lastSync.set(Date.now());
  }

  /** Слияние локального и удалённого состояния с облаком. При одинаковых id побеждает более свежая версия (по modified/ts). */
  private merge(remote: RemoteState): { entries: Entry[]; deleted: number[] } {
    const deleted = new Set<number>([...remote.deleted, ...this.store.getDeletedArr()]);
    const map = new Map<number, Entry>();
    const put = (e: Entry) => {
      const cur = map.get(e.id);
      if (!cur || (e.modified ?? e.ts) >= (cur.modified ?? cur.ts)) map.set(e.id, e);
    };
    for (const e of remote.entries) put(e);
    for (const e of this.store.entries()) put(e);
    const entries = [...map.values()].filter(e => !deleted.has(e.id));
    return { entries, deleted: [...deleted] };
  }

  /**
   * Безопасная отправка в облако: сливает данные с облаком, поэтому НЕ теряются записи
   * с других устройств. Локальные данные не изменяет (чтобы не запустить цикл автосинхронизации).
   * Если облако недоступно — НЕ перезаписываем (чтобы случайно не oblить чужие данные).
   */
  async push(): Promise<void> {
    const binId = this.store.settings().cloudBinId.trim();
    if (!binId) return;
    let remote: RemoteState;
    try { remote = await this.loadRemote(); }
    catch (e) { this.fail(e); return; } // облако недоступно — пропускаем отправку, данные не пострадают
    try {
      const merged = this.merge(remote);
      await this.writeRemote(merged.entries, merged.deleted);
      this.store.markSynced();
      this.ok();
    } catch (e) { this.fail(e); }
  }

  /** Создать bin и вернуть его id. */
  private async createBin(): Promise<string> {
    const data = await this.request(`${API}/b`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ entries: this.store.entries(), deleted: this.store.getDeletedArr() }),
    });
    const id = data?.metadata?.id;
    if (!id) throw new Error('Не удалось создать bin (нет id в ответе).');
    return id as string;
  }

  /** Первый запуск: если облако пустое — залить текущие заметки, иначе слить облако в локальные. */
  async initialSync(): Promise<CloudResult> {
    const s = this.store.settings();
    if (!s.cloudEnabled || !s.cloudBinId || !s.cloudKey) return { ok: false, message: 'off' };
    this.syncing.set(true);
    try {
      const remote = await this.loadRemote();
      if (remote.entries.length === 0 && this.store.entries().length > 0) {
        await this.push();
        this.ok();
        return { ok: true, message: `Сохранено ${this.store.entries().length} заметок в облако.` };
      }
      const merged = this.merge(remote);
      this.store.applyCloud(merged.entries, merged.deleted);
      this.lastSync.set(Date.now());
      this.ok();
      return { ok: true, message: `Синхронизировано: ${merged.entries.length} записей.` };
    } catch (e: any) {
      this.fail(e);
      return { ok: false, message: e?.message || String(e) };
    } finally {
      this.syncing.set(false);
    }
  }

  /** Ручная отправка: создать bin (если нет) и безопасно записать текущие заметки. */
  async pushCurrent(): Promise<CloudResult> {
    if (!this.store.settings().cloudKey.trim()) return { ok: false, message: 'Укажи API-ключ JSON-bin в настройках.' };
    this.syncing.set(true);
    try {
      let binId = this.store.settings().cloudBinId.trim();
      if (!binId) {
        binId = await this.createBin();
        this.store.saveSettings({ ...this.store.settings(), cloudBinId: binId, cloudEnabled: true });
      }
      await this.push();
      return { ok: true, message: binId };
    } catch (e: any) {
      return { ok: false, message: e?.message || String(e) };
    } finally {
      this.syncing.set(false);
    }
  }

  /** Ручное скачивание: слить облако в локальные (безопасно, ничего не теряя). */
  async pull(): Promise<CloudResult> {
    if (!this.store.settings().cloudBinId.trim()) return { ok: false, message: 'Нет ID bin.' };
    this.syncing.set(true);
    try {
      const remote = await this.loadRemote();
      const merged = this.merge(remote);
      this.store.applyCloud(merged.entries, merged.deleted);
      this.lastSync.set(Date.now());
      this.ok();
      return { ok: true, message: `Синхронизировано: ${merged.entries.length} записей.` };
    } catch (e: any) {
      this.fail(e);
      return { ok: false, message: e?.message || String(e) };
    } finally {
      this.syncing.set(false);
    }
  }
}
