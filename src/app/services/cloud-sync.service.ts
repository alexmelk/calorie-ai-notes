import { Injectable, inject, signal } from '@angular/core';
import { Entry } from '../models';
import { Store } from './store.service';

const API = 'https://api.jsonbin.io/v3';

export interface CloudResult { ok: boolean; message: string; }

@Injectable({ providedIn: 'root' })
export class CloudSync {
  private store = inject(Store);

  readonly syncing = signal(false);
  readonly lastSync = signal<number | null>(null);

  private headers(): Record<string, string> {
    const key = this.store.settings().cloudKey.trim();
    return { 'Content-Type': 'application/json', 'X-Access-Key': key };
  }

  private async request(url: string, init: RequestInit): Promise<any> {
    const r = await fetch(url, init);
    if (!r.ok) {
      let msg = 'HTTP ' + r.status;
      try { const t = await r.text(); if (t) msg += ': ' + t.slice(0, 160); } catch { /* */ }
      throw new Error(msg);
    }
    return r.json();
  }

  /** Создаёт новый bin и возвращает его id. */
  async createBin(entries: Entry[]): Promise<string> {
    const data = await this.request(`${API}/b`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ entries }),
    });
    const id = data?.metadata?.id;
    if (!id) throw new Error('Не удалось создать bin (нет id в ответе).');
    return id as string;
  }

  /** Записывает состояние в существующий bin. */
  async save(entries: Entry[]): Promise<void> {
    const binId = this.store.settings().cloudBinId.trim();
    if (!binId) throw new Error('Нет ID bin — сначала создай его.');
    await this.request(`${API}/b/${binId}`, {
      method: 'PUT',
      headers: this.headers(),
      body: JSON.stringify({ entries }),
    });
    this.lastSync.set(Date.now());
  }

  /** Читает записи из bin. */
  async load(): Promise<Entry[]> {
    const binId = this.store.settings().cloudBinId.trim();
    if (!binId) throw new Error('Нет ID bin.');
    const data = await this.request(`${API}/b/${binId}/latest`, { method: 'GET', headers: this.headers() });
    const rec = data?.record;
    if (rec && Array.isArray(rec.entries)) return rec.entries as Entry[];
    if (Array.isArray(rec)) return rec as Entry[];
    return [];
  }

  /** Первый запуск: если облако пустое — залить текущие заметки, иначе слить облако в локальные. */
  async initialSync(): Promise<CloudResult> {
    const s = this.store.settings();
    if (!s.cloudEnabled || !s.cloudBinId || !s.cloudKey) return { ok: false, message: 'off' };
    this.syncing.set(true);
    try {
      const remote = await this.load();
      if (remote.length === 0 && this.store.entries().length > 0) {
        await this.save(this.store.entries());
        this.lastSync.set(Date.now());
        return { ok: true, message: `Сохранено ${this.store.entries().length} заметок в облако.` };
      }
      const map = new Map<number, Entry>();
      for (const e of this.store.entries()) map.set(e.id, e);
      for (const e of remote) map.set(e.id, e);
      this.store.replaceAll([...map.values()].sort((a, b) => b.ts - a.ts));
      this.lastSync.set(Date.now());
      return { ok: true, message: `Синхронизировано (${remote.length} из облака).` };
    } catch (e: any) {
      return { ok: false, message: e?.message || String(e) };
    } finally {
      this.syncing.set(false);
    }
  }

  /** Полный цикл: создать bin (если нет) и загрузить туда текущие заметки. */
  async pushCurrent(): Promise<CloudResult> {
    if (!this.store.settings().cloudKey.trim()) return { ok: false, message: 'Укажи API-ключ JSON-bin в настройках.' };
    this.syncing.set(true);
    try {
      let binId = this.store.settings().cloudBinId.trim();
      if (!binId) {
        binId = await this.createBin(this.store.entries());
        this.store.saveSettings({ ...this.store.settings(), cloudBinId: binId, cloudEnabled: true });
      } else {
        await this.save(this.store.entries());
      }
      return { ok: true, message: binId };
    } catch (e: any) {
      return { ok: false, message: e?.message || String(e) };
    } finally {
      this.syncing.set(false);
    }
  }

  /** Скачать из облака и заменить локальные записи (слияние по id). */
  async pull(): Promise<CloudResult> {
    if (!this.store.settings().cloudBinId.trim()) return { ok: false, message: 'Нет ID bin.' };
    this.syncing.set(true);
    try {
      const remote = await this.load();
      const map = new Map<number, Entry>();
      for (const e of this.store.entries()) map.set(e.id, e);
      for (const e of remote) map.set(e.id, e);
      const merged = [...map.values()].sort((a, b) => b.ts - a.ts);
      this.store.replaceAll(merged);
      this.lastSync.set(Date.now());
      return { ok: true, message: `Загружено ${remote.length} записей.` };
    } catch (e: any) {
      return { ok: false, message: e?.message || String(e) };
    } finally {
      this.syncing.set(false);
    }
  }
}
