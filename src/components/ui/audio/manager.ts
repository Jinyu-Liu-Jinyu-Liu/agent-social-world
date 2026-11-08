export type SoundEvent = 'click' | 'panelOpen' | 'panelClose' | 'toast' | 'messageIn' | 'messageOut' | 'ring' | 'activityStart' | 'activityFinish' | 'cardCommon' | 'cardRare' | 'cardEpic' | 'cardLegendary' | 'arcadeStart' | 'arcadeHit' | 'arcadeWin' | 'footstep';
export type AudioSettings = { volume: number; muted: boolean; effects: boolean; ambient: boolean };
export const defaults: AudioSettings = { volume: 0.4, muted: false, effects: true, ambient: false };
const files: Record<SoundEvent, string> = { click:'click_001', panelOpen:'open_001', panelClose:'close_001', toast:'confirmation_001', messageIn:'pluck_001', messageOut:'select_001', ring:'question_001', activityStart:'open_001', activityFinish:'confirmation_002', cardCommon:'confirmation_001', cardRare:'confirmation_002', cardEpic:'confirmation_003', cardLegendary:'confirmation_004', arcadeStart:'open_001', arcadeHit:'drop_001', arcadeWin:'glass_001', footstep:'tick_001' };
// Only assets in this manifest are fetched. Calls are deliberately fire-and-forget.
export class AudioManager {
 private context: AudioContext | null = null;
 private buffers = new Map<string, Promise<AudioBuffer | null>>();
 private seen = new Set<string>();
 settings = { ...defaults };
 reduced = false;
 constructor(private createContext: () => AudioContext = () => new AudioContext(), private fetchAudio: typeof fetch = fetch) {}
 setSettings(settings: AudioSettings) { this.settings = settings; }
 setReduced(reduced: boolean) { this.reduced = reduced; }
 async unlock() {
  try {
   this.context ??= this.createContext();
   if (this.context.state !== 'running') await this.context.resume();
   for (const name of new Set(Object.values(files))) void this.load(name);
  } catch { /* Audio is optional, including when autoplay is denied. */ }
 }
 private load(name: string): Promise<AudioBuffer | null> {
  const existing = this.buffers.get(name); if (existing) return existing;
  const context = this.context;
  const pending = (async () => {
   if (!context) return null;
   for (const ext of ['ogg', 'mp3']) try {
    const response = await this.fetchAudio(`/assets/sfx/${name}.${ext}`);
    if (!response.ok) continue;
    return await context.decodeAudioData(await response.arrayBuffer());
   } catch { /* Try the other format. */ }
   return null;
  })();
  this.buffers.set(name, pending); return pending;
 }
 async play(event: SoundEvent, id?: string) {
  if (id) { const key = `${event}:${id}`; if (this.seen.has(key)) return; this.seen.add(key); if (this.seen.size > 500) this.seen.delete(this.seen.values().next().value!); }
  if (!this.context || this.context.state !== 'running' || this.settings.muted || !this.settings.effects || this.settings.volume <= 0) return;
  try {
   const buffer = await this.load(files[event]);
   if (!buffer || !this.context || this.context.state !== 'running' || this.settings.muted || !this.settings.effects) return;
   const source = this.context.createBufferSource(); const gain = this.context.createGain();
   source.buffer = buffer; gain.gain.value = this.settings.volume * (this.reduced ? 0.5 : 1) * (event === 'footstep' ? 0.2 : 1);
   source.connect(gain); gain.connect(this.context.destination); source.start();
  } catch { /* Missing or unsupported audio must never interrupt interaction. */ }
 }
}
export function readSettings(storage: Pick<Storage, 'getItem'>, owner: string): AudioSettings {
 try { const value = JSON.parse(storage.getItem(`asw:audio:${owner}`) || '{}'); return { volume: typeof value.volume === 'number' && Number.isFinite(value.volume) ? Math.max(0, Math.min(1, value.volume)) : defaults.volume, muted: typeof value.muted === 'boolean' ? value.muted : defaults.muted, effects: typeof value.effects === 'boolean' ? value.effects : defaults.effects, ambient: typeof value.ambient === 'boolean' ? value.ambient : defaults.ambient }; } catch { return { ...defaults }; }
}
export function saveSettings(storage: Pick<Storage, 'setItem'>, owner: string, settings: AudioSettings) { try { storage.setItem(`asw:audio:${owner}`, JSON.stringify(settings)); } catch { /* Private browsing may disable storage. */ } }
