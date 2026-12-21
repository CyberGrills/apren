import type { DiscoverySearchResponse, Offering, Sector } from '@7even/contracts';
import { Compass, Hotel, Search, SlidersHorizontal, Utensils } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExploreLocationFields } from '../../components/ExploreLocationFields.tsx';
import {
  EmptyState,
  ErrorNotice,
  ListingSkeletons,
  Loading,
  OfferingCard,
  useFeedback,
} from '../../components/ui.tsx';
import { useApi } from '../../hooks/useApi.ts';
import { api } from '../../lib/api.ts';
import { stayDatesError } from '../../lib/datePicker.ts';
import { localDateNow, PublicFooter, PublicHeader } from './PublicShell.tsx';
import { addCalendarDays } from '../../lib/datePicker.ts';
import { useSevenLanguage } from '../../lib/sevenLanguage.ts';
import { BusinessDirectoryCard, type BusinessDirectoryProfile } from './BusinessDirectoryCard.tsx';
import { DirectoryListingCard } from './DirectoryListingCard.tsx';
import { sevenPartnerDirectoryListings, type DirectoryListing } from '../../lib/nigeriaDirectory.ts';
import { IbomFestivalEvents } from './IbomFestivalEvents.tsx';

export function ExplorePage() {
  const [params, setParams] = useSearchParams();
  const language = useSevenLanguage();
  const { showError } = useFeedback();
  const [aiMessage, setAiMessage] = useState('');
  const [quickSearch, setQuickSearch] = useState(params.get('q') ?? '');
  const [startDate, setStartDate] = useState(params.get('startDate') ?? '');
  const [endDate, setEndDate] = useState(params.get('endDate') ?? '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<'location' | 'name'>(params.get('searchMode') === 'name' ? 'name' : 'location');
  const [placeName, setPlaceName] = useState(params.get('searchMode') === 'name' ? params.get('q') ?? '' : '');
  const [locationText, setLocationText] = useState(params.get('searchMode') === 'location' ? params.get('location') ?? params.get('q') ?? '' : '');
  const [selectedState, setSelectedState] = useState(params.get('state') ?? '');
  useEffect(() => {
    setStartDate(params.get('startDate') ?? '');
    setEndDate(params.get('endDate') ?? '');
    const nextMode = params.get('searchMode') === 'name' ? 'name' : 'location';
    setSearchMode(nextMode);
    setPlaceName(nextMode === 'name' ? params.get('q') ?? '' : '');
    setLocationText(nextMode === 'location' ? params.get('location') ?? params.get('q') ?? '' : '');
    setSelectedState(params.get('state') ?? '');
  }, [params]);
  const [aiLoading, setAiLoading] = useState(false);
  const page = Math.min(10000, Math.max(1, Math.trunc(Number(params.get('page')) || 1)));
  const pageSize = 12;
  const requestedKind = params.get('kind');
  const kind: Sector =
    requestedKind === 'DINING' || requestedKind === 'EXPERIENCE' ? requestedKind : 'STAY';
  const isStaySearch = kind === 'STAY';
  const heading = language === 'pcm'
    ? kind === 'DINING'
      ? { title: 'Find correct place chop.', description: 'Discover restaurants and dining places, whether or not dem dey listed for 7even.' }
      : kind === 'EXPERIENCE'
        ? { title: 'Find wetin you fit do.', description: 'Discover things to do and experiences for your area, including places not listed on 7even.' }
        : { title: 'Find where you fit stay.', description: 'Discover hotels and apartments across Nigeria, including places not yet listed on 7even.' }
    : kind === 'DINING'
      ? { title: 'Find dining worth your time.', description: 'Discover restaurants and places to eat, whether or not they are listed on 7even.' }
      : kind === 'EXPERIENCE'
        ? { title: 'Find things to do.', description: 'Discover local experiences and activities, including places not listed on 7even.' }
        : { title: 'Find your next stay.', description: 'Discover hotels and apartments across Nigeria, including places not yet listed on 7even. Booking details are shown for eligible 7even listings.' };
  const query = new URLSearchParams(params);
  query.set('pageSize', String(pageSize));
  query.set('page', String(page));
  query.set('kind', kind);
  const nearbySearch = Boolean(params.get('latitude') && params.get('longitude'));
  const { data, loading, error, reload } = useApi<Offering[]>(nearbySearch ? null : `/offerings?${query}`);
  const discoveryParams = new URLSearchParams({ kind });
  if (params.get('q')) discoveryParams.set('q', params.get('q')!);
  const discoveryLocation = params.get('location')?.trim() || [params.get('city'), params.get('state')].filter(Boolean).join(', ');
  const hasDiscoverySearch = Boolean(params.get('q')?.trim() || discoveryLocation || (params.get('latitude') && params.get('longitude')));
  if (discoveryLocation) discoveryParams.set('location', discoveryLocation);
  if (params.get('latitude') && params.get('longitude')) {
    discoveryParams.set('latitude', params.get('latitude')!);
    discoveryParams.set('longitude', params.get('longitude')!);
    discoveryParams.set('radiusMeters', params.get('radiusMeters') ?? '10000');
  }
  const discoveryPath = hasDiscoverySearch ? `/discovery/search?${discoveryParams.toString()}` : null;
  const [externalDiscovery, setExternalDiscovery] = useState<DiscoverySearchResponse | null>(null);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [discoveryRevision, setDiscoveryRevision] = useState(0);
  useEffect(() => {
    if (!discoveryPath) {
      setExternalDiscovery(null);
      setDiscoveryLoading(false);
      setDiscoveryError(null);
      return;
    }
    const controller = new AbortController();
    setDiscoveryLoading(true);
    setDiscoveryError(null);
    api<DiscoverySearchResponse>(discoveryPath, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setExternalDiscovery(result);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setDiscoveryError(cause instanceof Error ? cause.message : 'External discovery is unavailable.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setDiscoveryLoading(false);
      });
    return () => controller.abort();
  }, [discoveryPath, discoveryRevision]);
  const reloadDiscovery = () => setDiscoveryRevision((value) => value + 1);

  interface ExploreDirectoryResponse {
    listings: DirectoryListing[];
    businesses?: BusinessDirectoryProfile[];
  }
  const directoryPath = nearbySearch ? null : `/directory?kind=${kind}&page=1&pageSize=100${params.get('q') ? `&q=${encodeURIComponent(params.get('q')!)}` : ''}`;
  const {
    data: directoryData,
    loading: directoryLoading,
    error: directoryError,
    reload: reloadDirectory,
  } = useApi<ExploreDirectoryResponse>(directoryPath);
  const directoryProfiles = useMemo(() => {
    const state = params.get('state')?.trim().toLocaleLowerCase('en-NG') ?? '';
    const city = params.get('city')?.trim().toLocaleLowerCase('en-NG') ?? '';
    return (directoryData?.businesses ?? []).filter((profile) => {
      if (profile.kind !== kind) return false;
      if ((data ?? []).some((offering) => offering.businessId === profile.id)) return false;
      if (state && (profile.state ?? '').toLocaleLowerCase('en-NG') !== state) return false;
      if (city && !profile.city.toLocaleLowerCase('en-NG').includes(city)) return false;
      return true;
    });
  }, [data, directoryData, kind, params]);
  const directoryListings = useMemo(() => {
    const state = params.get('state')?.trim().toLocaleLowerCase('en-NG') ?? '';
    const city = params.get('city')?.trim().toLocaleLowerCase('en-NG') ?? '';
    // Stay discovery only includes the two partner profiles with supplied details.
    // Other source-directory records remain in their existing dining/experience flows.
    const candidates = nearbySearch
      ? []
      : kind === 'STAY'
        ? sevenPartnerDirectoryListings
        : (directoryData?.listings ?? []);
    const searchText = params.get('q')?.trim().toLocaleLowerCase('en-NG') ?? '';
    return candidates.filter((listing) => {
      if (listing.kind !== kind) return false;
      if (searchText && ![listing.name, listing.city, listing.state, listing.address, listing.description].filter(Boolean).join(' ').toLocaleLowerCase('en-NG').includes(searchText)) return false;
      if (state && listing.state.toLocaleLowerCase('en-NG') !== state) return false;
      if (city && !listing.city.toLocaleLowerCase('en-NG').includes(city)) return false;
      return true;
    });
  }, [directoryData, kind, params, nearbySearch]);
  function quickSearchPlaces(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = quickSearch.trim();
    const next = new URLSearchParams();
    next.set('kind', kind);
    if (term) next.set('q', term);
    next.set('page', '1');
    setParams(next);
  }
  function filter(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const dateError = isStaySearch
      ? stayDatesError(
          String(form.get('startDate') ?? ''),
          String(form.get('endDate') ?? ''),
        )
      : null;
    if (dateError) {
      showError(dateError);
      return;
    }
    const next = new URLSearchParams();
    next.set('kind', kind);
    if (searchMode === 'name') {
      const name = String(form.get('q') ?? '').trim();
      if (name) next.set('q', name);
      next.set('searchMode', 'name');
    } else {
      const place = String(form.get('location') ?? '').trim();
      const state = String(form.get('state') ?? '').trim();
      if (place) {
        next.set('location', place);
        next.set('q', place);
      }
      if (state) next.set('state', state);
      next.set('searchMode', 'location');
    }
    for (const key of (isStaySearch ? ['startDate', 'endDate', 'rooms'] : ['startDate'])) {
      const value = String(form.get(key) ?? '').trim();
      if (value) next.set(key, value);
    }
    for (const key of ['amenities', 'maxBaseTotalMinor']) {
      const value = params.get(key);
      if (value) next.set(key, value);
    }
    setParams(next);
  }
  async function searchWithAssistant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (aiLoading || aiMessage.trim().length < 2) return;
    setAiLoading(true);
    try {
      const result = await api<{
        intent: {
          city: string | null;
          checkInDate: string | null;
          checkOutDate: string | null;
          rooms: number;
          amenities: string[];
          maxBudgetNaira: string | null;
          clarification: string | null;
        };
        searchParams: Record<string, string>;
      }>('/ai/interpret-search', {
        method: 'POST',
        body: { message: aiMessage.trim() },
      });
      if (result.intent.clarification) {
        showError(result.intent.clarification);
        return;
      }
      const nextParams = new URLSearchParams(result.searchParams);
      nextParams.set('kind', kind);
      nextParams.set('page', '1');
      setParams(nextParams);
    } catch (cause) {
      showError(
        cause instanceof Error ? cause.message : 'AI search is unavailable. Use the filters below.',
      );
    } finally {
      setAiLoading(false);
    }
  }
  return (
    <div className="public-page">
      <PublicHeader />
      <main id="main-content" className="public-container explore-page">
        <div className="explore-heading">
          <span className="public-eyebrow">{language === 'pcm' ? 'Wetin be your next plan?' : 'Find your next plan'}</span>
          <h1>{heading.title}</h1>
          <p>{heading.description}</p>
        </div>
        <nav className="explore-category-tabs" aria-label="Explore categories">
          {[
            { value: 'STAY', label: 'Hotels & stays', Icon: Hotel },
            { value: 'DINING', label: 'Dining', Icon: Utensils },
            { value: 'EXPERIENCE', label: 'Things to do', Icon: Compass },
          ].map(({ value, label, Icon }) => (
            <button
              type="button"
              key={value}
              className={kind === value ? 'active' : ''}
              aria-pressed={kind === value}
              onClick={() => setParams({ kind: value })}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{language === 'pcm' ? (value === 'STAY' ? 'Places to stay' : value === 'DINING' ? 'Food' : 'Things to do') : label}</span>
            </button>
          ))}
        </nav>
        {kind === 'EXPERIENCE' && <IbomFestivalEvents />}
        <div className="explore-filter-toolbar">
          <span>{language === 'pcm' ? 'Search places directly, or open filters to narrow your search.' : 'Search places directly, or show filters to refine your results.'}</span>
        </div>
        <form className="explore-quick-search" onSubmit={quickSearchPlaces}>
          <label htmlFor="explore-quick-query"><Search size={17} aria-hidden="true" /> Search places</label>
          <div className="explore-quick-search-row">
            <input id="explore-quick-query" className="field-input" value={quickSearch} onChange={(event) => setQuickSearch(event.target.value)} placeholder="Search hotels, restaurants, attractions or a location" maxLength={160} />
            <button type="submit" className="btn btn-primary">Search</button>
          </div>
        </form>
        {isStaySearch && <form className="explore-ai-search" onSubmit={searchWithAssistant} aria-busy={aiLoading}>
            <div className="explore-ai-field">
              <label htmlFor="explore-ai-query">
                <Search size={17} aria-hidden="true" />
                {language === 'pcm' ? 'Tell us the kind place you need' : 'Describe your stay'}
              </label>
              <input
                className="field-input"
                id="explore-ai-query"
                name="aiQuery"
                aria-describedby="explore-ai-note"
                value={aiMessage}
                onChange={(event) => setAiMessage(event.target.value)}
                placeholder={language === 'pcm' ? 'Example: Two nights for Lagos, swimming pool, budget naira 80,000' : 'e.g. Two nights in Lagos, a pool, and under ₦80,000'}
                maxLength={2000}
                minLength={2}
                required
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={aiLoading || aiMessage.trim().length < 2}
            >
              {aiLoading ? (language === 'pcm' ? 'We dey understand your request…' : 'Understanding your request…') : 'Search with AI'}
            </button>
            <p className="explore-ai-note" id="explore-ai-note">
              {language === 'pcm' ? 'We use your request to set search filters. 7even supplies the prices and availability wey e get.' : 'Your request goes to OpenAI to turn it into search filters. Prices and availability come from 7even.'}
            </p>
        </form>}
        <form id="explore-filter-form" className={`explore-filters ${filtersOpen ? 'is-open' : ''}`} key={params.toString()} onSubmit={filter}>
          <div className="explore-filter-heading">
            <div className="explore-filter-title">
              <SlidersHorizontal size={17} aria-hidden="true" />
              <span>{language === 'pcm' ? 'Set your search' : 'Make it yours'}</span>
            </div>
            <button type="button" className="explore-filter-toggle" aria-expanded={filtersOpen} aria-controls="explore-filter-form" onClick={() => setFiltersOpen((open) => !open)}>
              <SlidersHorizontal size={17} aria-hidden="true" /> {filtersOpen ? 'Hide filters' : 'Show filters'}
            </button>
          </div>
          <div className="explore-search-mode" role="group" aria-label="Search method">
            <button type="button" className={searchMode === 'location' ? 'active' : ''} aria-pressed={searchMode === 'location'} onClick={() => setSearchMode('location')}>Search by location</button>
            <button type="button" className={searchMode === 'name' ? 'active' : ''} aria-pressed={searchMode === 'name'} onClick={() => setSearchMode('name')}>Search by name</button>
          </div>
          <button type="button" className="btn btn-secondary explore-nearby-button" onClick={() => {
            if (!navigator.geolocation) {
              showError('Location access is not supported by this browser. Search by city or area instead.');
              return;
            }
            navigator.geolocation.getCurrentPosition(
              (position) => {
                const next = new URLSearchParams(params);
                next.set('kind', kind);
                next.delete('q');
                next.delete('location');
                next.delete('city');
                next.delete('state');
                next.set('latitude', String(position.coords.latitude));
                next.set('longitude', String(position.coords.longitude));
                next.set('radiusMeters', '10000');
                next.set('page', '1');
                setParams(next);
              },
              () => showError('We could not access your location. Allow location permission or search by city or area.'),
              { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 },
            );
          }}>Near me</button>
          {searchMode === 'location' ? (
            <ExploreLocationFields
              state={selectedState}
              onStateChange={setSelectedState}
              value={locationText}
              onChange={setLocationText}
            />
          ) : (
            <div className="explore-place-name-field">
              <label htmlFor="explore-place-name">Place or business name</label>
              <input id="explore-place-name" name="q" value={placeName} onChange={(event) => setPlaceName(event.target.value)} placeholder="Type a hotel, restaurant, attraction or venue name" maxLength={160} autoComplete="off" />
            </div>
          )}
          <div>
            <label htmlFor="explore-start">{isStaySearch ? (language === 'pcm' ? 'When you go enter' : 'Check-in') : 'Date'}</label>
            <input
              id="explore-start"
              name="startDate"
              type="date"
              min={localDateNow()}
              value={startDate}
              onChange={(event) => {
                const nextStart = event.target.value;
                setStartDate(nextStart);
                if (endDate && nextStart && endDate <= nextStart) setEndDate('');
              }}
            />
          </div>
          {isStaySearch ? (
            <>
              <div>
                <label htmlFor="explore-end">{language === 'pcm' ? 'When you go comot' : 'Check-out'}</label>
                <input
                  id="explore-end"
                  name="endDate"
                  type="date"
                  min={startDate ? addCalendarDays(startDate, 1) : localDateNow()}
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                />
              </div>
              <div>
                <label htmlFor="explore-rooms">{language === 'pcm' ? 'Rooms' : 'Rooms'}</label>
                <input
                  id="explore-rooms"
                  name="rooms"
                  type="number"
                  min={1}
                  max={20}
                  step={1}
                  required
                  defaultValue={params.get('rooms') && Number(params.get('rooms')) >= 1 && Number(params.get('rooms')) <= 20 ? params.get('rooms')! : '1'}
                />
              </div>
            </>
          ) : null}
          <button type="submit" className="btn btn-primary">
            <Search size={17} aria-hidden="true" /> {language === 'pcm' ? 'Find places' : 'Find places'}
          </button>
        </form>
        <section
          id="explore-results-region"
          className="explore-results-region"
          tabIndex={-1}
          aria-label="Search results"
        >
          <div className="explore-results-heading">
            <p aria-live="polite">
              {loading
                ? (language === 'pcm' ? 'We dey find places…' : 'Finding places…')
                : nearbySearch
                  ? 'Nearby discoveries'
                  : data
                    ? `${data.length} ${data.length === 1 ? 'place' : 'places'} on this page`
                    : (language === 'pcm' ? 'Places for 7even' : 'Places on 7even')}
            </p>
            <span>
              {language === 'pcm' ? 'These listings come from 7even. Confirm room availability, final price and capacity before you book.' : '7even inventory is shown separately from places discovered online. Only eligible 7even listings can be booked here.'}
            </span>
          </div>
        {loading && <ListingSkeletons count={3} />}
        {error && <ErrorNotice message={error} retry={reload} />}
        {directoryError && (
          <div className="seven-api-unavailable seven-directory-api-note" role="status">
            <p>Business directory profiles are temporarily unavailable. Published 7even offerings remain available below.</p>
            <button type="button" className="btn btn-secondary" onClick={() => void reloadDirectory()}>
              Retry business directory
            </button>
          </div>
        )}
        {directoryLoading && <Loading inline label="Loading additional business listings" />}
        {discoveryError && (
          <div className="seven-api-unavailable" role="status">
            <p>External place discovery is temporarily unavailable. Existing 7even listings are still shown.</p>
            <button type="button" className="btn btn-secondary" onClick={() => void reloadDiscovery()}>Retry external search</button>
          </div>
        )}
        {discoveryLoading && <Loading inline label="Discovering places beyond 7even" />}
        {hasDiscoverySearch && externalDiscovery && !externalDiscovery.configured && (
          <p className="public-small" role="status">External discovery is ready to connect. Configure GEOAPIFY_API_KEY on the backend to search places beyond 7even.</p>
        )}
        {externalDiscovery?.places && externalDiscovery.places.length > 0 && (
          <section className="explore-results" aria-labelledby="explore-external-results-title">
            <div className="explore-results-heading">
              <h2 id="explore-external-results-title">More places to discover</h2>
              <span>Found online · not listed or bookable on 7even</span>
            </div>
            {nearbySearch && <p className="public-small">Nearby mode currently shows geospatial external results. 7even inventory will join this view once its listings have searchable coordinates.</p>}
            <div className="explore-grid">
              {externalDiscovery.places.map((place) => (
                <article className="external-place-card" key={place.id}>
                  <div className="external-place-card-body">
                    <span className="public-eyebrow">{place.categoryLabel?.split('.').join(' · ') ?? place.kind}</span>
                    <h3>{place.name}</h3>
                    <p>{place.address ?? [place.city, place.state].filter(Boolean).join(', ') ?? 'Location details unavailable'}</p>
                    {place.distanceMeters !== null && <p className="public-small">{place.distanceMeters >= 1000 ? `${(place.distanceMeters / 1000).toFixed(1)} km away` : `${Math.round(place.distanceMeters)} m away`}</p>}
                    <div className="external-place-card-links">
                      <a href={`https://www.google.com/maps/search/?api=1&query=${place.latitude},${place.longitude}`} target="_blank" rel="noreferrer">View map</a>
                      {place.websiteUrl && <a href={place.websiteUrl} target="_blank" rel="noreferrer">Website</a>}
                      {place.phone && <a href={`tel:${place.phone}`}>Call</a>}
                    </div>
                    <p className="public-small">Discovered online. Details may need confirmation with the venue.</p>
                    <p className="public-small">Place data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, via Geoapify.</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
        {directoryProfiles.length > 0 && (
          <section className="explore-results" aria-labelledby="explore-business-profiles-title">
            <div className="explore-results-heading">
              <h2 id="explore-business-profiles-title">Business profiles</h2>
              <span>Directory listings only · not bookable through 7even</span>
            </div>
            <div className="explore-grid">
              {directoryProfiles.map((profile) => (
                <BusinessDirectoryCard key={profile.id} profile={profile} />
              ))}
            </div>
          </section>
        )}
        {directoryListings.length > 0 && (
          <section className="explore-results" aria-labelledby="explore-source-listings-title">
            <div className="explore-results-heading">
              <h2 id="explore-source-listings-title">
                {kind === 'STAY' ? 'Featured hotel partners' : kind === 'DINING' ? 'Dining around you' : 'Things to explore'}
              </h2>
              <span>{kind === 'STAY' ? 'Partner hotel profiles · book directly with the property' : 'Source-backed directory listings · confirm details with each venue'}</span>
            </div>
            <div className="explore-grid">
              {directoryListings.map((listing) => (
                <DirectoryListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          </section>
        )}
        {data && data.length > 0 && (
          <section className="explore-results" aria-labelledby="explore-results-title">
            <h2 className="sr-only" id="explore-results-title">
              Places matching your search
            </h2>
            <div className="explore-grid">
              {data.map((offering) => (
                <OfferingCard offering={offering} key={offering.id} />
              ))}
            </div>
          </section>
        )}
        {data && data.length > 0 && (page > 1 || data.length >= pageSize) && (
          <nav className="explore-pagination" aria-label="Results pages">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={page <= 1}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set('page', String(page - 1));
                setParams(next);
              }}
            >
              Previous places
            </button>
            <p>Page {page}</p>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={data.length < pageSize || page >= 10000}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set('page', String(page + 1));
                setParams(next);
              }}
            >
              More places
            </button>
          </nav>
        )}
        {data?.length === 0 && directoryProfiles.length === 0 && directoryListings.length === 0 && (
          <EmptyState
            title={language === 'pcm' ? 'No place match this search yet.' : 'No places match this search yet.'}
            description={isStaySearch
              ? (language === 'pcm' ? 'Try another city or date. Na only verified 7even stays go show as places wey you fit book.' : 'Try another city or date. Only verified 7even stays appear as bookable results.')
              : 'Try another location or check back as more businesses publish their listings.'}
            action={
              page > 1 ? (
                <div className="explore-empty-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      const previous = new URLSearchParams(params);
                      previous.set('page', String(page - 1));
                      setParams(previous);
                    }}
                  >
                    Previous results
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setParams({ kind })}
                  >
                    {isStaySearch ? 'See all stays' : 'Clear filters'}
                  </button>
                </div>
              ) : (
                <button type="button" className="btn btn-secondary" onClick={() => setParams({ kind })}>
                  {isStaySearch ? 'See all stays' : 'Clear filters'}
                </button>
              )
            }
          />
        )}
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
