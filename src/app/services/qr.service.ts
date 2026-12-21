import { Injectable } from '@angular/core';
import * as QRCode from 'qrcode';
import { Settings } from '../models';

export interface ConfigPayload { app: string; v: number; settings: Settings; }

@Injectable({ providedIn: 'root' })
export class QrService {
  /** Кодирует настройки в QR (dataURL). ВНИМАНИЕ: включает ключи — это полный бэкап. */
  async generateDataUrl(settings: Settings): Promise<string> {
    const payload: ConfigPayload = { app: 'calorie-notes', v: 1, settings };
    return QRCode.toDataURL(JSON.stringify(payload), { width: 320, margin: 1, errorCorrectionLevel: 'M' });
  }

  /** Пытается распарсить настройки из текста QR. Возвращает null, если это не наш конфиг. */
  parseConfig(text: string): Settings | null {
    try {
      const data = JSON.parse(text);
      const s = (data && data.settings) ? data.settings : data;
      if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
      // минимальная валидация: должен быть похож на наши настройки
      if (!('baseUrl' in s) && !('apiKey' in s) && !('goal' in s) && !('cloudBinId' in s)) return null;
      return s as Settings;
    } catch {
      return null;
    }
  }
}
