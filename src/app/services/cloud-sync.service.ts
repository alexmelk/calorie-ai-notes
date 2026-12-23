import { Injectable, inject, signal } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Entry } from '../models';
import { Store } from './store.service';

const LEGACY_API = 'https://api.jsonbin.io/v3';

export interface CloudResult { ok: boolean; message: string; }
interface RemoteState { entries: Entry[]; deleted: number[]; }

@Injectable({ providedIn: 'root' })
export class CloudSync {
  private store = inject(Store);

  readonly syncing = signal(false);
  readonly lastSync = signal<number | null>(null);
  readonly error = signal<string | null>(null);

  private client: SupabaseClient | null = null;
  private clientKey = '';

  private fail(e: any) { this.error.set(e?.message ? String(e.message) : String(e)); }
  private ok() { this.error.set(null); }

  /** Облако настроено и включено (для автосинхронизации). */
  private isConfigured(): boolean {
    const s = this.store.settings();
    return !!(s.cloudEnabled && s.supabaseUrl.trim() && s.supabaseKey.trim());
  }

  private getClient(): SupabaseClient {
    const s = this.store.settings();
    const url = s.supabaseUrl.trim();
    const key = s.supabaseKey.trim();
    const k = url + '|' + key;
    if (!this.client || this.clientKey !== k) {
      try { this.client = createClient(url, key); }
      catch (e: any) { throw new Error('Некорректный Project URL: ' + (e?.message || e)); }
      this.clientKey = k;
    }
    return this.client;
  }

  /** Превращаем техническую ошибку Supabase в понятную пользователю. */
  private friendlyError(error: any): Error {
    const msg = String(error?.message || error || '');
    if (error?.code === '42P01' || /relation|does not exist|schema cache|could not find/i.test(msg)) {
      return new Error('Таблица не найдена в Supabase. Открой SQL Editor и выполни SQL из шага 1.');
    }
    if (/invalid api key|invalid token|jwt|apikey/i.test(msg)) {
      return new Error('Неверный ключ Supabase. Проверь anon/publishable ключ.');
    }
    if (/failed to fetch|networkerr|load failed|err_/i.test(msg)) {
      return new Error('Supabase недоступен (проверь интернет и Project URL).');
    }
    return new Error(msg || 'Неизвестная ошибка Supabase');
  }

  private async loadRemote(): Promise<RemoteState> {
    const { data, error } = await this.getClient()
      .from('sync_state')
      .select('entries, deleted')
      .eq('id', 'default')
      .maybeSingle();
    if (error) throw this.friendlyError(error);
    const row = data as { entries?: unknown; deleted?: unknown } | null;
    const entries: Entry[] = Array.isArray(row?.entries) ? (row!.entries as Entry[]) : [];
    const deleted: number[] = Array.isArray(row?.deleted) ? (row!.deleted as number[]) : [];
    return { entries, deleted };
  }

  private async writeRemote(entries: Entry[], deleted: number[]): Promise<void> {
    const { error } = await this.getClient()
      .from('sync_state')
      .upsert(
        { id: 'default', entries, deleted, updated_at: new Date().toISOString() },
        { onConflict: 'id' },
      );
    if (error) throw this.friendlyError(error);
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
    const s = this.store.settings();
    if (!s.supabaseUrl.trim() || !s.supabaseKey.trim()) return;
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

  /** Разовое чтение старого JSON-bin — для переноса данных при переходе на Supabase. */
  private async loadLegacyBin(): Promise<RemoteState> {
    const s = this.store.settings();
    const binId = s.cloudBinId.trim();
    const key = s.cloudKey.trim();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const r = await fetch(`${LEGACY_API}/b/${binId}/latest`, { headers: { 'X-Access-Key': key }, signal: ctrl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      const rec = data?.record;
      const entries: Entry[] = Array.isArray(rec?.entries) ? rec.entries : (Array.isArray(rec) ? rec : []);
      const deleted: number[] = Array.isArray(rec?.deleted) ? rec.deleted : [];
      return { entries, deleted };
    } finally {
      clearTimeout(timer);
    }
  }

  /** Первый запуск: если облако пустое — залить текущие заметки (и перенести из старого JSON-bin), иначе слить облако в локальные. */
  async initialSync(): Promise<CloudResult> {
    if (!this.isConfigured()) return { ok: false, message: 'off' };
    this.syncing.set(true);
    try {
      let remote = await this.loadRemote();
      const supabaseEmpty = remote.entries.length === 0;
      const s = this.store.settings();
      // Перенос из старого JSON-bin: если Supabase пуст и старый bin настроен — забираем данные оттуда.
      if (supabaseEmpty && s.cloudBinId.trim() && s.cloudKey.trim()) {
        try {
          const legacy = await this.loadLegacyBin();
          if (legacy.entries.length > 0) remote = legacy;
        } catch { /* старый bin недоступен — игнорируем, работаем с тем, что есть */ }
      }
      if (remote.entries.length === 0 && this.store.entries().length > 0) {
        await this.push();
        this.ok();
        return { ok: true, message: `Сохранено ${this.store.entries().length} заметок в облако.` };
      }
      const merged = this.merge(remote);
      this.store.applyCloud(merged.entries, merged.deleted);
      // Облако было пустым (перенос/первый запуск) — записываем слитое состояние, чтобы данные надёжно легли в Supabase.
      if (supabaseEmpty) {
        await this.writeRemote(merged.entries, merged.deleted);
        this.store.markSynced();
      }
      this.lastSync.set(Date.now());
      this.ok();
      const migrated = supabaseEmpty && remote.entries.length > 0;
      return {
        ok: true,
        message: migrated
          ? `Перенесено из JSON-bin: ${merged.entries.length} записей.`
          : `Синхронизировано: ${merged.entries.length} записей.`,
      };
    } catch (e: any) {
      this.fail(e);
      return { ok: false, message: e?.message || String(e) };
    } finally {
      this.syncing.set(false);
    }
  }

  /** Ручная отправка: безопасно записать текущие заметки (сначала сливаем с облаком). */
  async pushCurrent(): Promise<CloudResult> {
    const s = this.store.settings();
    if (!s.supabaseUrl.trim() || !s.supabaseKey.trim()) return { ok: false, message: 'Укажи Project URL и ключ Supabase в настройках.' };
    this.syncing.set(true);
    try {
      const remote = await this.loadRemote();
      const merged = this.merge(remote);
      await this.writeRemote(merged.entries, merged.deleted);
      this.store.markSynced();
      this.ok();
      return { ok: true, message: `Отправлено ${merged.entries.length} заметок.` };
    } catch (e: any) {
      this.fail(e);
      return { ok: false, message: e?.message || String(e) };
    } finally {
      this.syncing.set(false);
    }
  }

  /** Ручное скачивание: слить облако в локальные (безопасно, ничего не теряя). */
  async pull(): Promise<CloudResult> {
    const s = this.store.settings();
    if (!s.supabaseUrl.trim() || !s.supabaseKey.trim()) return { ok: false, message: 'Укажи Project URL и ключ Supabase в настройках.' };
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