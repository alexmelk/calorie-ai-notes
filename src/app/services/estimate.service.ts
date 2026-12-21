import { Injectable, inject } from '@angular/core';
import { Entry, FoodItem } from '../models';
import { Store } from './store.service';

interface FoodDef {
  k: string[]; name: string; kcal: number; p: number; f: number; c: number;
}

const FOOD_DB: FoodDef[] = [
  { k: ['овсян', 'овсянк', 'геркулес'], name: 'Овсяная каша', kcal: 68, p: 3, f: 3, c: 12 },
  { k: ['греч', 'гречк'], name: 'Гречка', kcal: 110, p: 4, f: 1, c: 20 },
  { k: ['рис'], name: 'Рис отварной', kcal: 116, p: 2.2, f: 0.5, c: 24 },
  { k: ['макарон', 'паста', 'спагетти'], name: 'Макароны', kcal: 110, p: 5, f: 1.5, c: 23 },
  { k: ['картош', 'картоф', 'пюре'], name: 'Картофель', kcal: 80, p: 2, f: 0.4, c: 17 },
  { k: ['борщ'], name: 'Борщ', kcal: 49, p: 1.6, f: 2.2, c: 6 },
  { k: ['суп'], name: 'Суп', kcal: 45, p: 2, f: 1.5, c: 5 },
  { k: ['куриц', 'курин', 'котлет', 'филе'], name: 'Курица', kcal: 190, p: 27, f: 8, c: 0 },
  { k: ['говяд', 'говяжин', 'стейк'], name: 'Говядина', kcal: 250, p: 26, f: 15, c: 0 },
  { k: ['свинин'], name: 'Свинина', kcal: 280, p: 22, f: 20, c: 0 },
  { k: ['индейк'], name: 'Индейка', kcal: 170, p: 29, f: 2, c: 0 },
  { k: ['рыба', 'лосос', 'форел', 'треск', 'сёмга', 'семга', 'тунец'], name: 'Рыба', kcal: 140, p: 22, f: 5, c: 0 },
  { k: ['яйц', 'яичн', 'омлет', 'омл'], name: 'Яйца', kcal: 78, p: 6.5, f: 5, c: 0.6 },
  { k: ['творог'], name: 'Творог', kcal: 120, p: 17, f: 4, c: 3 },
  { k: ['сыр'], name: 'Сыр', kcal: 350, p: 25, f: 28, c: 2 },
  { k: ['молок', 'молока'], name: 'Молоко', kcal: 50, p: 3, f: 3, c: 4.5 },
  { k: ['кефир'], name: 'Кефир', kcal: 50, p: 3, f: 2.5, c: 4 },
  { k: ['йогурт'], name: 'Йогурт', kcal: 60, p: 4, f: 2, c: 7 },
  { k: ['масл', 'сливочн'], name: 'Сливочное масло', kcal: 730, p: 1, f: 80, c: 1 },
  { k: ['хлеб', 'батон', 'булк'], name: 'Хлеб', kcal: 250, p: 8, f: 3, c: 47 },
  { k: ['банан'], name: 'Банан', kcal: 90, p: 1.5, f: 0.3, c: 23 },
  { k: ['яблок'], name: 'Яблоко', kcal: 47, p: 0.4, f: 0.4, c: 10 },
  { k: ['апельсин', 'мандарин'], name: 'Цитрус', kcal: 43, p: 1, f: 0.2, c: 8 },
  { k: ['виноград'], name: 'Виноград', kcal: 69, p: 0.7, f: 0.2, c: 15 },
  { k: ['клубник', 'земляник', 'малин', 'черник', 'смородин'], name: 'Ягоды', kcal: 50, p: 0.8, f: 0.5, c: 8 },
  { k: ['помидор', 'томат', 'огурц', 'перец', 'кабачк', 'броккол', 'цветн', 'морков', 'свёкл', 'свекл', 'салат', 'зелен'], name: 'Овощи', kcal: 35, p: 1.5, f: 0.3, c: 6 },
  { k: ['орех', 'миндал', 'фундук', 'кешью', 'арахис', 'грецкий'], name: 'Орехи', kcal: 600, p: 20, f: 55, c: 15 },
  { k: ['шоколад', 'конфет', 'печень', 'торт', 'пирожн', 'джем', 'мёд', 'мед', 'сахар'], name: 'Сладкое', kcal: 450, p: 5, f: 18, c: 65 },
  { k: ['кофе', 'капуч', 'латте', 'американо'], name: 'Кофе', kcal: 5, p: 0.3, f: 0.2, c: 0.5 },
  { k: ['чай'], name: 'Чай', kcal: 1, p: 0, f: 0, c: 0.2 },
  { k: ['сок', 'компот', 'морс'], name: 'Напиток', kcal: 45, p: 0.5, f: 0.1, c: 10 },
  { k: ['пицц'], name: 'Пицца', kcal: 250, p: 11, f: 10, c: 31 },
  { k: ['бургер', 'гамбургер'], name: 'Бургер', kcal: 295, p: 15, f: 14, c: 28 },
  { k: ['сосиск', 'колбас', 'сардел', 'ветчин', 'бекон'], name: 'Колбаса', kcal: 300, p: 15, f: 25, c: 2 },
  { k: ['фасол', 'чечевич', 'чечевиц', 'нут', 'горох'], name: 'Бобовые', kcal: 110, p: 8, f: 1, c: 18 },
];

export interface EstimateResult {
  items: FoodItem[];
  kcal: number; p: number; f: number; c: number;
  source: 'ai' | 'local';
  error?: string;
}

@Injectable({ providedIn: 'root' })
export class Estimate {
  private store = inject(Store);

  local(text: string): EstimateResult | null {
    const low = text.toLowerCase();
    const items: FoodItem[] = [];
    let K = 0, P = 0, F = 0, C = 0;
    for (const f of FOOD_DB) {
      for (const key of f.k) {
        const idx = low.indexOf(key);
        if (idx < 0) continue;
        const slice = low.slice(idx, idx + 40);
        let g = 100;
        const gm = slice.match(/(\d+(?:[.,]\d+)?)\s*(г|гр|грамм|граммов|кг|мл|шт|штука|штуки|порц|порция|ложка|ложек|ст|стакан|чашк)/);
        if (gm) {
          const val = parseFloat(gm[1].replace(',', '.'));
          const u = gm[2];
          if (u === 'кг') g = val * 1000;
          else if (u === 'мл') g = val;
          else if (u === 'шт' || u === 'штука' || u === 'штуки') g = val * 120;
          else if (u === 'порц' || u === 'порция') g = val * 300;
          else if (u === 'ложка' || u === 'ложек') g = val * 15;
          else if (u === 'ст' || u === 'стакан' || u === 'чашк') g = val * 250;
          else g = val;
        }
        const x = g / 100;
        const it: FoodItem = { name: f.name, grams: Math.round(g), kcal: Math.round(f.kcal * x), p: +(f.p * x).toFixed(1), f: +(f.f * x).toFixed(1), c: +(f.c * x).toFixed(1) };
        items.push(it); K += it.kcal; P += it.p; F += it.f; C += it.c;
        break;
      }
    }
    if (!items.length) return null;
    return { items, kcal: Math.round(K), p: +P.toFixed(1), f: +F.toFixed(1), c: +C.toFixed(1), source: 'local' };
  }

  async ai(text: string, onSec?: (s: number) => void): Promise<EstimateResult> {
    const cfg = this.store.settings();
    const base = (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
    const ctrl = new AbortController();
    const t0 = Date.now();
    const LIMIT = cfg.aiTimeout || 90;
    const timer = setTimeout(() => ctrl.abort(), LIMIT * 1000);
    const tick = onSec ? setInterval(() => onSec(Math.floor((Date.now() - t0) / 1000)), 500) : null;
    let data: any;
    try {
      const res = await fetch(base + '/chat/completions', {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.apiKey },
        body: JSON.stringify({
          model: cfg.model || 'gpt-4o-mini',
          temperature: 0.2,
          max_tokens: 4000,
          messages: [
            { role: 'system', content: 'Ты диетолог. Определи калорийность по описанию еды. Отвечай ТОЛЬКО JSON без поясствий вида {"items":[{"name":"блюд","grams":0,"kcal":0,"protein":0,"fat":0,"carbs":0}],"kcal":0,"protein":0,"fat":0,"carbs":0}. Числа — суммарно по всему съеденному с учётом граммовок. Если граммов нет — бери среднюю порцию.' },
            { role: 'user', content: text },
          ],
        }),
      });
      if (!res.ok) throw new Error('API ' + res.status + ': ' + (await res.text()).slice(0, 160));
      data = await res.json();
    } catch (e: any) {
      if (e?.name === 'AbortError') throw new Error('ИИ не ответил за ' + LIMIT + 'с. Увеличь таймаут в настройках или используй офлайн-оценку.');
      if (e instanceof TypeError) throw new Error('Сеть/CORS блокирует запрос из браузера. Используй офлайн-оценку.');
      throw e;
    } finally {
      clearTimeout(timer);
      if (tick) clearInterval(tick);
    }
    const msg = data?.choices?.[0]?.message || {};
    const content = (msg.content || msg.reasoning || '').toString();
    const raw = this.extractJson(content);
    const items: FoodItem[] = (raw.items || []).map((i: any) => ({ name: i.name, grams: i.grams ?? null, kcal: Math.round(i.kcal || 0), p: +(i.protein || 0).toFixed(1), f: +(i.fat || 0).toFixed(1), c: +(i.carbs || 0).toFixed(1) }));
    const sum = (k: keyof FoodItem) => items.reduce((a, b) => a + ((b[k] as number) || 0), 0);
    return {
      items,
      kcal: raw.kcal != null ? Math.round(raw.kcal) : Math.round(sum('kcal')),
      p: raw.protein != null ? +raw.protein.toFixed(1) : +sum('p').toFixed(1),
      f: raw.fat != null ? +raw.fat.toFixed(1) : +sum('f').toFixed(1),
      c: raw.carbs != null ? +raw.carbs.toFixed(1) : +sum('c').toFixed(1),
      source: 'ai',
    };
  }

  async aiFromImage(dataUrl: string, onSec?: (s: number) => void): Promise<EstimateResult> {
    const cfg = this.store.settings();
    const base = (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
    const ctrl = new AbortController();
    const t0 = Date.now();
    const LIMIT = cfg.aiTimeout || 90;
    const timer = setTimeout(() => ctrl.abort(), LIMIT * 1000);
    const tick = onSec ? setInterval(() => onSec(Math.floor((Date.now() - t0) / 1000)), 500) : null;
    let data: any;
    try {
      const res = await fetch(base + '/chat/completions', {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.apiKey },
        body: JSON.stringify({
          model: cfg.model || 'gpt-4o-mini',
          temperature: 0.2,
          max_tokens: 4000,
          messages: [
            { role: 'system', content: 'Ты диетолог. По фотографии еды оцени её калорийность. Отвечай ТОЛЬКО JSON без пояснений вида {"items":[{"name":"блюд","grams":0,"kcal":0,"protein":0,"fat":0,"carbs":0}],"kcal":0,"protein":0,"fat":0,"carbs":0}. Числа — суммарно по всем видимым блюдам; если порции не ясны — бери средние.' },
            { role: 'user', content: [
              { type: 'text', text: 'Определи калорийность еды на этом фото.' },
              { type: 'image_url', image_url: { url: dataUrl } },
            ] },
          ],
        }),
      });
      if (!res.ok) throw new Error('API ' + res.status + ': ' + (await res.text()).slice(0, 160));
      data = await res.json();
    } catch (e: any) {
      if (e?.name === 'AbortError') throw new Error('ИИ не ответил за ' + LIMIT + 'с. Увеличь таймаут в настройках.');
      if (e instanceof TypeError) throw new Error('Сеть/CORS блокирует запрос из браузера.');
      throw e;
    } finally {
      clearTimeout(timer);
      if (tick) clearInterval(tick);
    }
    const msg = data?.choices?.[0]?.message || {};
    const content = (msg.content || msg.reasoning || '').toString();
    const raw = this.extractJson(content);
    const items: FoodItem[] = (raw.items || []).map((i: any) => ({ name: i.name, grams: i.grams ?? null, kcal: Math.round(i.kcal || 0), p: +(i.protein || 0).toFixed(1), f: +(i.fat || 0).toFixed(1), c: +(i.carbs || 0).toFixed(1) }));
    const sum = (k: keyof FoodItem) => items.reduce((a, b) => a + ((b[k] as number) || 0), 0);
    return {
      items,
      kcal: raw.kcal != null ? Math.round(raw.kcal) : Math.round(sum('kcal')),
      p: raw.protein != null ? +raw.protein.toFixed(1) : +sum('p').toFixed(1),
      f: raw.fat != null ? +raw.fat.toFixed(1) : +sum('f').toFixed(1),
      c: raw.carbs != null ? +raw.carbs.toFixed(1) : +sum('c').toFixed(1),
      source: 'ai',
    };
  }

  private extractJson(s: string): any {
    if (!s) throw new Error('пустой ответ ИИ (модель не вернула content)');
    try { return JSON.parse(s); } catch { /* */ }
    const m = s.match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch { /* */ } }
    if (m) { try { return JSON.parse(this.repair(m[0])); } catch { /* */ } }
    throw new Error('ИИ вернул не-JSON (ответ обрезан — увеличь «Таймаут ИИ» и попробуй снова)');
  }

  // дозакрытие обрезанного JSON: обрезаем до последней полной пары и балансируем скобки
  private repair(s: string): string {
    let out = s.replace(/,?\s*$/, '');
    const stack: string[] = [];
    let inStr = false, esc = false;
    for (let i = 0; i < out.length; i++) {
      const ch = out[i];
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === '{') stack.push('}');
      else if (ch === '[') stack.push(']');
      else if (ch === '}' || ch === ']') stack.pop();
    }
    if (inStr) out += '"';
    // убрать висячий незавершённый ключ/значение после последней запятой
    out = out.replace(/(,|"[^"]*":)\s*$/, '');
    while (stack.length) out += stack.pop();
    return out;
  }

  newEntry(text: string, est: EstimateResult, note?: string, image?: string): Entry {
    return { id: Date.now(), ts: Date.now(), text, ...est, note, ...(image ? { image } : {}) };
  }
}
