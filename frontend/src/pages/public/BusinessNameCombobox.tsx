import type { DiscoveryPlace, DiscoverySearchResponse, Sector } from '@7even/contracts';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { api } from '../../lib/api.ts';

interface BusinessNameComboboxProps {
  id: string;
  kind: Sector;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  language: 'en' | 'pcm';
}

export function BusinessNameCombobox({
  id,
  kind,
  value,
  onChange,
  placeholder,
  language,
}: BusinessNameComboboxProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [suggestions, setSuggestions] = useState<DiscoveryPlace[]>([]);
  const [suggestionsQuery, setSuggestionsQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const query = value.trim();
    if (query.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams({ kind, q: query });
      api<DiscoverySearchResponse>(`/discovery/search?${params.toString()}`, {
        signal: controller.signal,
      })
        .then((response) => {
          if (controller.signal.aborted) return;
          setSuggestions(response.configured ? response.places.slice(0, 8) : []);
          setSuggestionsQuery(query);
          setError(response.configured
            ? null
            : 'Business suggestions are temporarily unavailable. You can still search by name.');
        })
        .catch((cause: unknown) => {
          if (controller.signal.aborted) return;
          setSuggestions([]);
          setSuggestionsQuery(query);
          setError(cause instanceof Error
            ? 'Could not load business suggestions. You can still search by name.'
            : 'Business suggestions are temporarily unavailable. You can still search by name.');
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [kind, value]);

  const selectSuggestion = (place: DiscoveryPlace) => {
    onChange(place.name);
    setOpen(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (event.key === 'ArrowDown' && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => current >= suggestions.length - 1 ? 0 : current + 1);
      return;
    }
    if (event.key === 'ArrowUp' && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => current <= 0 ? suggestions.length - 1 : current - 1);
      return;
    }
    if (event.key === 'Enter' && open && activeIndex >= 0 && suggestions[activeIndex]) {
      event.preventDefault();
      selectSuggestion(suggestions[activeIndex]);
    }
  };

  const query = value.trim();
  const currentResults = suggestionsQuery === query;
  const statusMessage = loading
    ? (language === 'pcm' ? 'We dey search business names…' : 'Searching business names…')
    : currentResults && error
      ? error
      : currentResults && suggestions.length === 0
        ? (language === 'pcm' ? 'No matching place found. Try another name.' : 'No matching places found. Try another name.')
        : '';

  return (
    <div className="explore-business-autocomplete">
      <input
        ref={inputRef}
        id={id}
        name="q"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setSuggestions([]);
          setSuggestionsQuery('');
          setLoading(false);
          setError(null);
          setActiveIndex(-1);
          setOpen(true);
        }}
        onFocus={() => {
          if (query.length >= 2) setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        maxLength={160}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
        aria-busy={loading}
      />
      {open && query.length >= 2 && (
        <div className="explore-business-suggestions">
          {statusMessage && <p className="explore-business-suggestions-status" role="status" aria-live="polite">{statusMessage}</p>}
          {currentResults && !loading && !error && suggestions.length > 0 && (
            <ul id={listId} role="listbox" aria-label="Business name suggestions">
              {suggestions.map((place, index) => {
                const location = [place.city, place.state].filter(Boolean).join(', ');
                return (
                  <li key={place.id} role="presentation">
                    <button
                      id={`${listId}-option-${index}`}
                      type="button"
                      role="option"
                      aria-selected={activeIndex === index}
                      className="explore-business-suggestion"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectSuggestion(place)}
                    >
                      <span>{place.name}</span>
                      <small>{place.address || location || place.categoryLabel || 'External place result'}</small>
                      <small className="explore-business-suggestion-source">External discovery · not a 7EVEN listing</small>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
