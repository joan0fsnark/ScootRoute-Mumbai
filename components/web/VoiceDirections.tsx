import { useEffect, useRef, useState } from 'react';
import type { RouteResult } from '@/services/routing';
import { localVoiceInstruction, localVoiceLanguages } from './voice-instructions';

export type VoiceLanguage = 'english' | keyof typeof localVoiceLanguages;

type Props = {
  maneuvers: RouteResult['maneuvers'];
  mumbai: boolean;
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  language: VoiceLanguage;
  onLanguageChange: (language: VoiceLanguage) => void;
};

export default function VoiceDirections({
  maneuvers, mumbai, enabled, onEnabledChange, language, onLanguageChange,
}: Props) {
  const active = useRef<SpeechSynthesisUtterance[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');

  function cancelSpeech() {
    if (!active.current) return;
    active.current = null;
    window.speechSynthesis.cancel();
  }

  useEffect(() => {
    window.speechSynthesis?.getVoices();
    function onPageHide() {
      cancelSpeech();
      setPlaying(false);
    }

    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      cancelSpeech();
    };
  }, []);

  function togglePlayback() {
    if (active.current) {
      cancelSpeech();
      setPlaying(false);
      return;
    }

    const synthesis = window.speechSynthesis;
    if (!synthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
      setError('Voice directions are unavailable in this browser.');
      return;
    }

    const locale = language === 'english' ? (mumbai ? 'en-IN' : 'en-US') : language;
    const voices = synthesis.getVoices();
    const voice = voices.find(voice => voice.lang.toLowerCase() === locale.toLowerCase())
      ?? voices.find(voice => voice.lang.split(/[-_]/)[0].toLowerCase() === locale.split('-')[0]);
    if (language !== 'english' && !voice) {
      setError('A voice for this language is unavailable in this browser. Choose another language or add a matching voice in your device settings.');
      return;
    }
    const instructions = maneuvers.map(step => language === 'english'
      ? step.instruction.trim()
      : localVoiceInstruction(step, language));
    if (instructions.includes(null)) {
      setError('Some steps in this route are unavailable in this language. Choose English to hear the full route.');
      return;
    }
    const utterances = instructions.filter((instruction): instruction is string => Boolean(instruction))
      .map(instruction => {
        const utterance = new SpeechSynthesisUtterance(instruction);
        utterance.lang = voice?.lang ?? locale;
        if (voice) utterance.voice = voice;
        return utterance;
      });
    const last = utterances.at(-1);
    if (!last) return;

    last.onend = () => {
      if (active.current === utterances) {
        active.current = null;
        setPlaying(false);
      }
    };
    active.current = utterances;
    setError('');
    setPlaying(true);

    for (const utterance of utterances) {
      utterance.onerror = () => {
        if (active.current !== utterances) return;
        cancelSpeech();
        setPlaying(false);
        setError('Couldn’t play voice directions. Try again or use the written directions.');
      };
      synthesis.speak(utterance);
    }
  }

  if (!maneuvers.some(step => step.instruction.trim())) return null;

  return <div className="sr-voice">
    <label>
      <input type="checkbox" role="switch" checked={enabled} onChange={event => {
        cancelSpeech();
        setPlaying(false);
        setError('');
        onEnabledChange(event.target.checked);
      }} />
      Voice directions
    </label>
    {enabled && mumbai && <label>
      Voice language
      <select value={language} onChange={event => {
        cancelSpeech();
        setPlaying(false);
        setError('');
        onLanguageChange(event.target.value as VoiceLanguage);
      }}>
        <option value="english">English</option>
        {Object.entries(localVoiceLanguages).map(([locale, label]) =>
          <option key={locale} value={locale}>{label}</option>)}
      </select>
    </label>}
    {enabled && <button type="button" onClick={togglePlayback}>
      {playing ? 'Stop voice directions' : 'Read directions aloud'}
    </button>}
    {error && <p role="status">{error}</p>}
  </div>;
}
