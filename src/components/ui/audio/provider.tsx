"use client";
import { UI as StaticUI } from "../../human/language";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AudioManager, defaults, readSettings, saveSettings, type AudioSettings, type SoundEvent } from './manager';
type AudioValue = { play: (event: SoundEvent, id?: string) => void; settings: AudioSettings; update: (settings: AudioSettings) => void };
const AudioContext = createContext<AudioValue>({ play: () => {}, settings: defaults, update: () => {} });
export function useGameAudio() { return useContext(AudioContext); }
export function GameAudioProvider({ owner, children }: { owner: string; children: ReactNode }) {
 const manager = useMemo(() => new AudioManager(), []);
 const [settings, setSettings] = useState<AudioSettings>(defaults);
 useEffect(() => {
  const initial = readSettings(localStorage, owner); manager.setSettings(initial);
  // Defer state updates so server rendering and hydration agree.
  const timer = setTimeout(() => setSettings(initial), 0);
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const motion = () => { manager.setReduced(!!media?.matches); }; motion(); media?.addEventListener('change', motion);
  const unlock = () => { void manager.unlock(); };
  const click = (event: MouseEvent) => { if ((event.target as Element | null)?.closest?.('button, a, input[type=submit]')) void manager.play('click'); };
  const toggle = (event: Event) => { if (event.target instanceof HTMLDetailsElement) void manager.play(event.target.open ? 'panelOpen' : 'panelClose'); };
  window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock); document.addEventListener('click', click); document.addEventListener('toggle', toggle, true);
  return () => { clearTimeout(timer); media?.removeEventListener('change', motion); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); document.removeEventListener('click', click); document.removeEventListener('toggle', toggle, true); };
 }, [manager, owner]);
 const value: AudioValue = { settings, play: (event, id) => { void manager.play(event, id); }, update: next => { manager.setSettings(next); setSettings(next); saveSettings(localStorage, owner, next); } };
 return <AudioContext.Provider value={value}>{children}</AudioContext.Provider>;
}
export function AudioSettingsPanel() {
 const { settings, update } = useGameAudio();
 return <section className="space-y-3 rounded-3xl border border-[#e5d2b7] bg-[#fffaf1] p-4" aria-labelledby="audio-settings"><h2 id="audio-settings" className="font-serif text-2xl font-semibold"><StaticUI>Sound</StaticUI></h2><label className="grid gap-1"><StaticUI>Master volume:</StaticUI>{" "}{Math.round(settings.volume * 100)}%<input type="range" min="0" max="100" value={settings.volume * 100} onChange={event => update({ ...settings, volume: Number(event.target.value) / 100 })}/></label><label className="block"><input type="checkbox" checked={settings.muted} onChange={event => update({ ...settings, muted: event.target.checked })}/>{" "}<StaticUI>Mute</StaticUI></label><label className="block"><input type="checkbox" checked={settings.effects} onChange={event => update({ ...settings, effects: event.target.checked })}/>{" "}<StaticUI>Sound effects</StaticUI></label><label className="block"><input type="checkbox" checked={settings.ambient} onChange={event => update({ ...settings, ambient: event.target.checked })}/>{" "}<StaticUI>Ambient sound (not yet available)</StaticUI></label><p className="text-sm"><StaticUI>Sound preferences are stored on this browser for your account.</StaticUI></p></section>;
}
