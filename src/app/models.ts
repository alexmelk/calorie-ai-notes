export interface FoodItem {
  name: string;
  grams: number | null;
  kcal: number;
  p: number;
  f: number;
  c: number;
}

export type EntrySource = 'ai' | 'local' | 'manual';

export interface Entry {
  id: number;
  ts: number;
  /** время последнего изменения (для разрешения конфликтов при синхронизации) */
  modified?: number;
  text: string;
  kcal: number;
  p: number;
  f: number;
  c: number;
  items: FoodItem[];
  source: EntrySource;
  note?: string;
  image?: string;
}

export interface Settings {
  baseUrl: string;
  model: string;
  apiKey: string;
  goal: number;
  aiTimeout: number;
  cloudEnabled: boolean;
  cloudBinId: string;
  cloudKey: string;
  supabaseUrl: string;
  supabaseKey: string;
}
