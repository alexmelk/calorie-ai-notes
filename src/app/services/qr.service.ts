import { Injectable, inject } from '@angular/core';
import * as QRCode from 'qrcode';
import { Settings } from '../models';
import { Store } from './store.service';
import { CloudSync, CloudResult } from './cloud-sync.service';

export interface AccountPayload { app: string; v: number; userName: string | null; settings: Settings; }

@Injectable({ providedIn: 'root' })
export class QrService {
  private store = inject(Store);
  private cloud = inject(CloudSync);

  /**
   * Кодирует АККАУНТ в QR: имя пользователя + все настройки (включая API-ключ и облако).
   * ВНИМАНИЕ: содержит секреты — это полный бэкап для входа на другом устройстве.
   */
  async generateAccountDataUrl(userName: string | null, settings: Settings): Promise<string> {
    const payload: AccountPayload = { app: 'calorie-notes', v: 2, userName, settings };
    return QRCode.toDataURL(JSON.stringify(payload), { width: 360, margin: 1, errorCorrectionLevel: 'M' });
  }

  /**
   * Разбирает QR. Поддерживает v2 (userName + settings) и старый v1 (только settings).
   * Возвращает null, если это не наш код.
   */
  parseAccount(text: string): { userName: string | null; settings: Partial<Settings> } | null {
    try {
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object') return null;
      const s = (data.settings && typeof data.settings === 'object') ? data.settings : ((data.baseUrl || data.apiKey) ? data : null);
      if (!s) return null;
      if (!('baseUrl' in s) && !('apiKey' in s) && !('goal' in s) && !('cloudBinId' in s)) return null;
      return { userName: (typeof data.userName === 'string' && data.userName.trim()) ? data.userName.trim() : null, settings: s as Partial<Settings> };
    } catch {
      return null;
    }
  }

  /**
   * Вход в аккаунт по тексту QR: применяет настройки, переключает пользователя и
   * (если облако подключено) подтягивает заметки. Uses слияние — данные не теряются.
   */
  async loginWithAccount(text: string): Promise<CloudResult> {
    const acc = this.parseAccount(text);
    if (!acc) return { ok: false, message: 'Это не QR-код аккаунта приложения' };
    const cur = this.store.settings();
    const s = acc.settings;
    this.store.saveSettings({
      baseUrl: s.baseUrl ?? cur.baseUrl,
      model: s.model ?? cur.model,
      apiKey: s.apiKey ?? cur.apiKey,
      goal: s.goal ?? cur.goal,
      aiTimeout: s.aiTimeout ?? cur.aiTimeout,
      cloudEnabled: s.cloudEnabled ?? cur.cloudEnabled,
      cloudBinId: s.cloudBinId ?? cur.cloudBinId,
      cloudKey: s.cloudKey ?? cur.cloudKey,
      supabaseUrl: s.supabaseUrl ?? cur.supabaseUrl,
      supabaseKey: s.supabaseKey ?? cur.supabaseKey,
    });
    if (acc.userName) this.store.setUserName(acc.userName);
    const who = acc.userName ? '«' + acc.userName + '»' : '';
    const ns = this.store.settings();
    if (ns.cloudEnabled && ns.supabaseUrl && ns.supabaseKey) {
      const r = await this.cloud.pull();
      return r.ok
        ? { ok: true, message: `Аккаунт ${who} загружен из облака. ${r.message}` }
        : { ok: true, message: `Аккаунт ${who} применён, но облако не подтянулось: ${r.message}` };
    }
    return { ok: true, message: `Аккаунт ${who} и настройки применены. Заметки подтянутся, если в аккаунте включено облако.` };
  }
}
