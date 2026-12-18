import type { SourceType } from '../types';

export interface RawItem {
  url: string;
  title: string;
  summary?: string;
  author?: string;
  publishedAt?: number;
  points?: number;
  comments?: number;
  commentsUrl?: string;
  image?: string;
}

export interface ParamDef {
  key: string;
  label: { zh: string; en: string };
  placeholder?: string;
  multiline?: boolean;
  default?: string;
}

export interface Adapter {
  type: SourceType;
  label: { zh: string; en: string };
  params: ParamDef[];
  /** Source sites that need host permission (match patterns) */
  origins(params: Record<string, string>): string[];
  fetch(params: Record<string, string>): Promise<RawItem[]>;
}
