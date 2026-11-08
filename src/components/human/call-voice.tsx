"use client";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "./language";

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type Recognition = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((event: RecognitionEvent) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void; abort: () => void };
type RecognitionConstructor = new () => Recognition;
type SpeechWindow = Window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
type SpokenLine = { id: string; text: string; species: string };

/** Browser speech stays opt-in and feeds recognized text through the normal send path. */
export function CallVoice({ line, onTranscript }: { line?: SpokenLine; onTranscript: (text: string) => void }) {
 const { language } = useLanguage();
 const [enabled, setEnabled] = useState(false);
 const [listening, setListening] = useState(false);
 const [error, setError] = useState("");
 const recognition = useRef<Recognition | null>(null);
 const lastLine = useRef<string | undefined>(line?.id);
 const transcript = useRef(onTranscript);
 useEffect(() => { transcript.current = onTranscript; }, [onTranscript]);
 useEffect(() => () => { const active = recognition.current; recognition.current = null; active?.abort(); window.speechSynthesis?.cancel(); }, []);
 useEffect(() => {
  if (!line || line.id === lastLine.current) return;
  lastLine.current = line.id;
  if (!enabled || !window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") return;
  const utterance = new SpeechSynthesisUtterance(line.text);
  utterance.lang = language === "zh" ? "zh-CN" : "en-US";
  const voices = window.speechSynthesis.getVoices().filter(voice => voice.lang.toLowerCase().startsWith(language));
  if (voices.length) {
   const hash = [...line.species].reduce((value, char) => ((value * 31) + char.charCodeAt(0)) >>> 0, 0);
   utterance.voice = voices[hash % voices.length];
  }
  window.speechSynthesis.speak(utterance);
 }, [enabled, language, line]);
 function toggle() {
  if (enabled) { const active = recognition.current; recognition.current = null; active?.abort(); window.speechSynthesis?.cancel(); setListening(false); setEnabled(false); }
  else { setError(""); setEnabled(true); }
 }
 function listen() {
  if (listening) { recognition.current?.stop(); return; }
  const SpeechRecognition = (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;
  if (!SpeechRecognition) { setError(language === "zh" ? "此浏览器不支持语音识别。" : "Speech recognition is unavailable in this browser."); return; }
  const instance = new SpeechRecognition(); recognition.current = instance;
  instance.lang = language === "zh" ? "zh-CN" : "en-US"; instance.continuous = false; instance.interimResults = false;
  instance.onresult = event => { if (recognition.current !== instance) return; for (let i = event.resultIndex; i < event.results.length; i++) { const result = event.results[i]; if (result.isFinal && result[0].transcript.trim()) transcript.current(result[0].transcript.trim()); } };
  instance.onerror = () => { setListening(false); setError(language === "zh" ? "语音识别失败，请重试或输入文字。" : "Speech recognition failed. Try again or type instead."); };
  instance.onend = () => { setListening(false); if (recognition.current === instance) recognition.current = null; };
  try { instance.start(); setError(""); setListening(true); } catch { recognition.current = null; setError(language === "zh" ? "无法启动语音识别。" : "Could not start speech recognition."); }
 }
 return <div className="rounded-2xl border border-[#d4c4a3] bg-[#fffaf1] p-3 text-sm"><button type="button" aria-pressed={enabled} onClick={toggle} className="min-h-11 rounded-full border border-[#b89770] px-4">{language === "zh" ? `语音：${enabled ? "开" : "关"}` : `Voice: ${enabled ? "on" : "off"}`}</button><p className="mt-2">{language === "zh" ? "语音可选；浏览器的语音服务可能会处理音频。" : "Voice is optional. Your browser's speech service may process audio."}</p>{enabled && <button type="button" onClick={listen} className="mt-2 min-h-11 rounded-full border border-[#b89770] px-4">{language === "zh" ? (listening ? "停止聆听" : "开始说话") : (listening ? "Stop listening" : "Start speaking")}</button>}{error && <p role="alert">{error}</p>}</div>;
}
