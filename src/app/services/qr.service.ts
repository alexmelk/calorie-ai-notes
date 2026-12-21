import { Injectable } from '@angular/core';
import * as QRCode from 'qrcode';
import { Settings } from '../models';

export interface AccountPayload { app: string; v: number; userName: string | null; settings: Settings; }

@Injectable({ providedIn: 'root' })
export class QrService {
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
      // старый формат: просто settings без обёртки
      const s = (data.settings && typeof data.settings === 'object') ? data.settings : (data.baseUrl || data.apiKey ? data : null);
      if (!s) return null;
      if (!('baseUrl' in s) && !('apiKey' in s) && !('goal' in s) && !('cloudBinId' in s)) return null;
      return { userName: (typeof data.userName === 'string' && data.userName.trim()) ? data.userName.trim() : null, settings: s as Partial<Settings> };
    } catch {
      return null;
    }
  }
}
