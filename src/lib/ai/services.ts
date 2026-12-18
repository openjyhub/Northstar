// Known AI services, grouped by the API format they speak. Picking one fills in the base URL and suggests models;
// any other compatible endpoint works by typing its base URL.

export type ApiFormat = 'anthropic' | 'openai';

export interface AIService {
  id: string;
  name: string;
  format: ApiFormat;
  base: string;
  models: string[];
  /** Runs on the user's machine: no API key needed */
  local?: boolean;
  keyUrl?: string;
}

export const ANTHROPIC_BASE = 'https://api.anthropic.com';

export const AI_SERVICES: AIService[] = [
  // Anthropic Messages API format
  { id: 'anthropic', name: 'Anthropic (Claude)', format: 'anthropic', base: ANTHROPIC_BASE, models: ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5', 'claude-fable-5-2'], keyUrl: 'https://console.anthropic.com/settings/keys' },
  { id: 'deepseek-a', name: 'DeepSeek', format: 'anthropic', base: 'https://api.deepseek.com/anthropic', models: ['deepseek-chat', 'deepseek-reasoner'], keyUrl: 'https://platform.deepseek.com/api_keys' },
  { id: 'moonshot-a', name: 'Moonshot (Kimi)', format: 'anthropic', base: 'https://api.moonshot.ai/anthropic', models: ['kimi-k2-turbo-preview', 'kimi-k2-0905-preview'], keyUrl: 'https://platform.moonshot.ai/console/api-keys' },
  { id: 'zhipu-a', name: 'Zhipu (GLM)', format: 'anthropic', base: 'https://open.bigmodel.cn/api/anthropic', models: ['glm-4.6', 'glm-4.5-air'], keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys' },
  { id: 'minimax-a', name: 'MiniMax', format: 'anthropic', base: 'https://api.minimax.io/anthropic', models: ['MiniMax-M2'], keyUrl: 'https://www.minimax.io/platform' },
  // OpenAI Chat Completions format
  { id: 'openai', name: 'OpenAI', format: 'openai', base: 'https://api.openai.com/v1', models: ['gpt-5-mini', 'gpt-5', 'gpt-4.1-mini'], keyUrl: 'https://platform.openai.com/api-keys' },
  { id: 'gemini', name: 'Google Gemini', format: 'openai', base: 'https://generativelanguage.googleapis.com/v1beta/openai', models: ['gemini-2.5-flash', 'gemini-2.5-pro'], keyUrl: 'https://aistudio.google.com/apikey' },
  { id: 'openrouter', name: 'OpenRouter', format: 'openai', base: 'https://openrouter.ai/api/v1', models: ['anthropic/claude-sonnet-5.5', 'openai/gpt-5-mini', 'google/gemini-2.5-flash'], keyUrl: 'https://openrouter.ai/keys' },
  { id: 'deepseek', name: 'DeepSeek', format: 'openai', base: 'https://api.deepseek.com/v1', models: ['deepseek-chat', 'deepseek-reasoner'], keyUrl: 'https://platform.deepseek.com/api_keys' },
  { id: 'groq', name: 'Groq', format: 'openai', base: 'https://api.groq.com/openai/v1', models: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b'], keyUrl: 'https://console.groq.com/keys' },
  { id: 'mistral', name: 'Mistral', format: 'openai', base: 'https://api.mistral.ai/v1', models: ['mistral-small-latest', 'mistral-medium-latest'], keyUrl: 'https://console.mistral.ai/api-keys' },
  { id: 'qwen', name: 'Alibaba Qwen (DashScope)', format: 'openai', base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', models: ['qwen-plus', 'qwen-turbo', 'qwen-max'], keyUrl: 'https://bailian.console.alibabacloud.com/' },
  { id: 'siliconflow', name: 'SiliconFlow', format: 'openai', base: 'https://api.siliconflow.cn/v1', models: ['deepseek-ai/DeepSeek-V3', 'Qwen/Qwen2.5-72B-Instruct'], keyUrl: 'https://cloud.siliconflow.cn/account/ak' },
  { id: 'ollama', name: 'Ollama (local)', format: 'openai', base: 'http://localhost:11434/v1', models: ['llama3.2', 'qwen2.5', 'gemma3'], local: true },
  { id: 'lmstudio', name: 'LM Studio (local)', format: 'openai', base: 'http://localhost:1234/v1', models: [], local: true },
];

const norm = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();

/** The known service a base URL belongs to, if any */
export const serviceFor = (format: ApiFormat, base: string) => AI_SERVICES.find(x => x.format === format && norm(x.base) === norm(base));

export const isOfficialAnthropic = (base: string) => !base.trim() || norm(base) === ANTHROPIC_BASE;

/** Host permission pattern needed to call a base URL from the extension (null for the official Anthropic API, which allows CORS) */
export function baseOrigin(format: ApiFormat, base: string): string | null {
  if (format === 'anthropic' && isOfficialAnthropic(base)) return null;
  try {
    const u = new URL(base);
    return `${u.protocol}//${u.hostname}/*`;
  } catch {
    return null;
  }
}
