import { useEffect, useState } from 'react';

export interface DemoAccount { key: 'citizen' | 'admin'; role: 'citizen' | 'admin'; name: string; email: string; password: string; description: string }
export interface AppConfig { passwordResetEnabled: boolean; demoMode: boolean; demoAccounts: DemoAccount[]; defaultCenter: { lat: number; lng: number } }

let cached: Promise<AppConfig> | null = null;
export function loadConfig() {
  cached ||= fetch('/api/auth/config').then((r) => (r.ok ? r.json() : Promise.reject(new Error('config')))).catch((e) => { cached = null; throw e; });
  return cached;
}

export function useAppConfig() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  useEffect(() => { loadConfig().then(setConfig).catch(() => setConfig(null)); }, []);
  return config;
}
