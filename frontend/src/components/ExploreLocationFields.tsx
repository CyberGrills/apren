import { nigeriaStates, type NigeriaLocation } from '@7even/contracts';
import { MapPin, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../lib/api.ts';

export function ExploreLocationFields({ state, onStateChange, value, onChange }: {
  state: string; onStateChange: (value: string) => void; value: string; onChange: (value: string) => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [stateText, setStateText] = useState(state);
  const [stateOpen, setStateOpen] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<NigeriaLocation[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const matchingStates = nigeriaStates.filter((item) => item.name.toLocaleLowerCase('en-NG').includes(stateText.trim().toLocaleLowerCase('en-NG'))).slice(0, 8);
  useEffect(() => { setStateText(state); }, [state]);
  useEffect(() => {
    if (!placeOpen || value.trim().length < 2) { setSuggestions([]); setLoading(false); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      api<NigeriaLocation[]>(`/locations?q=${encodeURIComponent(value.trim())}&state=${encodeURIComponent(state)}&limit=8`, { signal: controller.signal })
        .then((results) => { if (!controller.signal.aborted) setSuggestions(results); })
        .catch(() => { if (!controller.signal.aborted) setSuggestions([]); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 220);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [value, state, placeOpen]);
  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) { setStateOpen(false); setPlaceOpen(false); }
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);
  function chooseState(name: string) { onStateChange(name); setStateText(name); setStateOpen(false); setSuggestions([]); }
  function choosePlace(item: NigeriaLocation) { onChange(item.name); if (item.state && item.state !== state) chooseState(item.state); setPlaceOpen(false); setActive(-1); }
  return <div className="explore-location-fields" ref={root}>
    <div className="explore-state-control">
      <label htmlFor={`${id}-state`}>State (optional)</label>
      <input id={`${id}-state`} value={stateText} placeholder="Type or choose a state" autoComplete="off" role="combobox" aria-expanded={stateOpen} aria-controls={`${id}-states`}
        onFocus={() => setStateOpen(true)} onChange={(event) => { const typed = event.target.value; setStateText(typed); const exact = nigeriaStates.find((item) => item.name.toLocaleLowerCase('en-NG') === typed.trim().toLocaleLowerCase('en-NG')); onStateChange(exact?.name ?? ''); setStateOpen(true); }}
        onKeyDown={(event) => { if (event.key === 'Escape') setStateOpen(false); if (event.key === 'Enter' && matchingStates[0] && stateOpen) { event.preventDefault(); chooseState(matchingStates[0].name); } }} />
      {stateOpen && stateText.trim() && matchingStates.length > 0 && <div className="explore-location-suggestions explore-state-suggestions" id={`${id}-states`} role="listbox" aria-label="Nigerian states">
        {matchingStates.map((item) => <button type="button" role="option" key={item.code} onClick={() => chooseState(item.name)}>{item.name}</button>)}
      </div>}
    </div>
    <div className="explore-place-name-field explore-unified-location">
      <label htmlFor={`${id}-place`}>City, area, LGA, address or landmark</label>
      <div className="explore-location-input-wrap"><MapPin size={17} aria-hidden="true" /><input id={`${id}-place`} name="location" value={value}
        onChange={(event) => { onChange(event.target.value); setPlaceOpen(true); setActive(-1); }} onFocus={() => setPlaceOpen(true)}
        placeholder={state ? `Search anywhere in ${state}` : 'Type a city, area, LGA, address or landmark'} maxLength={200} autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={placeOpen && suggestions.length > 0} aria-controls={`${id}-places`} aria-activedescendant={active >= 0 ? `${id}-place-${active}` : undefined}
        onKeyDown={(event) => { if (event.key === 'Escape') setPlaceOpen(false); if (event.key === 'ArrowDown' && suggestions.length) { event.preventDefault(); setActive((index) => Math.min(index + 1, suggestions.length - 1)); } if (event.key === 'ArrowUp' && suggestions.length) { event.preventDefault(); setActive((index) => Math.max(index - 1, 0)); } if (event.key === 'Enter' && active >= 0 && suggestions[active]) { event.preventDefault(); choosePlace(suggestions[active]); } }} /><Search size={16} aria-hidden="true" /></div>
      {placeOpen && (loading || suggestions.length > 0) && <div className="explore-location-suggestions" id={`${id}-places`} role="listbox" aria-label="Location suggestions" aria-busy={loading}>
        {suggestions.map((item, index) => <button type="button" role="option" aria-selected={active === index} className={active === index ? 'active' : ''} id={`${id}-place-${index}`} key={item.id} onPointerDown={(event) => event.preventDefault()} onClick={() => choosePlace(item)}><MapPin size={16} aria-hidden="true" /><span><strong>{item.name}</strong><small>{item.area ? `${item.area} · ` : ''}{item.state}</small></span></button>)}
        {loading && <p role="status">Finding places…</p>}
      </div>}
      <p className="explore-location-hint">{state ? `Suggestions are limited to ${state}. You can also enter any location manually.` : 'Choose a state to narrow suggestions, or enter a location directly.'}</p>
    </div>
    <input type="hidden" name="state" value={state} />
  </div>;
}
