import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, KeyboardEvent, PointerEvent } from 'react';

import { fetchScooterRoute, searchAddresses } from '@/services/routing';
import type { AddressMatch, LatLng, RouteResult } from '@/services/routing';

import { demoCity, isInMumbaiRoutingArea, isMumbai, places, sample } from './demo';
import RideMap from './RideMap';
import { hasOutOfRangeCoordinates, parsePoint } from './point-input';
import { routingErrorMessage } from './routing-error';
import VoiceDirections from './VoiceDirections';
import type { VoiceLanguage } from './VoiceDirections';

const options = ['20', '25', '30', '35', '40', '45', '50'];
const distanceFactor = isMumbai ? 1.609344 : 1;
const distanceUnit = isMumbai ? 'km' : 'mi';
const speedUnit = isMumbai ? 'km/h' : 'mph';
const searchCountry = isMumbai ? 'IN' : 'US';
const elevationFactor = isMumbai ? 1 : 1 / 0.3048;
const elevationUnit = isMumbai ? 'm' : 'ft';
const displaySpeed = (speed: string) => String(Math.round(Number(speed) * distanceFactor));
const endpoints = ['Start', 'Destination'] as const;
const mapHintPreference = 'scootroute.hideMapHint';
type Endpoint = typeof endpoints[number];
type Endpoints<T> = Record<Endpoint, T>;
const addressListId = (endpoint: Endpoint) => `sr-address-options-${endpoint.toLowerCase()}`;

export default function RoutePlanner() {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [selected, setSelected] = useState<Partial<Endpoints<AddressMatch>>>({});
  const [matches, setMatches] = useState<Partial<Endpoints<AddressMatch[]>>>({});
  const [editing, setEditing] = useState<Endpoint | null>(null);
  const [highlighted, setHighlighted] = useState<{ endpoint: Endpoint; index: number } | null>(null);
  const [suggestionStatus, setSuggestionStatus] = useState<'loading' | 'unavailable' | null>(null);
  const [speed, setSpeed] = useState('30');
  const [hills, setHills] = useState(true);
  const [highways, setHighways] = useState(true);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [isSample, setIsSample] = useState(false);
  const [fitMap, setFitMap] = useState(true);
  const [mapCenter, setMapCenter] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState<'start' | 'map' | null>(null);
  const [mapLocationError, setMapLocationError] = useState('');
  const [error, setError] = useState('');
  const [details, setDetails] = useState<'elevation' | 'directions'>('elevation');
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [detailsSize, setDetailsSize] = useState<{ width: number; height: number }>();
  const detailsPanel = useRef<HTMLElement>(null);
  const resizeStart = useRef<{ x: number; y: number; width: number; height: number; narrow: boolean } | null>(null);
  const [plannerExpanded, setPlannerExpanded] = useState(true);
  const [mapHintHidden, setMapHintHidden] = useState(false);
  const [rememberMapHint, setRememberMapHint] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>('english');
  const request = useRef(0);
  const locationRequest = useRef(0);
  const mapInteracted = useRef(false);
  const parsedStart = useMemo(() => parsePoint(start, places), [start]);
  const parsedEnd = useMemo(() => parsePoint(end, places), [end]);
  const origin = selected.Start ?? parsedStart;
  const destination = selected.Destination ?? parsedEnd;
  const nextPin: Endpoint = origin ? 'Destination' : 'Start';
  const searchText = editing === 'Start' && !origin ? start.trim()
    : editing === 'Destination' && !destination ? end.trim() : '';

  useEffect(() => {
    try {
      setMapHintHidden(window.localStorage.getItem(mapHintPreference) === 'true');
    } catch {
      // Storage can be blocked. Dismissing the hint still works for this visit.
    }
  }, []);

  function dismissMapHint() {
    setMapHintHidden(true);
    if (rememberMapHint) {
      try {
        window.localStorage.setItem(mapHintPreference, 'true');
      } catch {
        // Keep the hint hidden for this visit even if persistence fails.
      }
    }
  }

  useEffect(() => {
    if (!isMumbai || !navigator.geolocation) return;
    let active = true;
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (!active || mapInteracted.current) return;
      setFitMap(false);
      setMapCenter({ latitude: coords.latitude, longitude: coords.longitude });
    }, () => {
      // Keep the initial Mumbai view when location is declined or unavailable.
    }, { timeout: 10000 });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!editing || searchText.length < 2 || hasOutOfRangeCoordinates(searchText)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSuggestionStatus('loading');
      try {
        const suggestions = await searchAddresses(searchText, searchCountry, controller.signal);
        if (!controller.signal.aborted) {
          setMatches(current => ({ ...current, [editing]: suggestions }));
          setSuggestionStatus(null);
        }
      } catch {
        if (!controller.signal.aborted) setSuggestionStatus('unavailable');
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [editing, searchText]);

  function clearRoute() {
    request.current++;
    setBusy(false);
    setRoute(null);
    setError('');
  }

  function updateEndpoint(endpoint: Endpoint, value: string, match?: AddressMatch) {
    mapInteracted.current = true;
    setFitMap(true);
    setEditing(null);
    setHighlighted(null);
    setSuggestionStatus(null);
    if (endpoint === 'Start') {
      locationRequest.current++;
      setLocating(null);
      setStart(value);
    } else setEnd(value);
    setSelected(current => ({ ...current, [endpoint]: match }));
    setMatches(current => ({ ...current, [endpoint]: undefined }));
    clearRoute();
  }

  function handleSuggestionKey(event: KeyboardEvent<HTMLInputElement>, endpoint: Endpoint) {
    if (event.nativeEvent.isComposing) return;
    const options = matches[endpoint] ?? [];
    const index = highlighted?.endpoint === endpoint ? highlighted.index : -1;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        if (!options.length) return;
        event.preventDefault();
        const next = event.key === 'ArrowDown'
          ? (index + 1) % options.length
          : (index < 0 ? options.length - 1 : (index + options.length - 1) % options.length);
        setHighlighted({ endpoint, index: next });
        document.getElementById(`${addressListId(endpoint)}-${next}`)?.scrollIntoView({ block: 'nearest' });
        break;
      }
      case 'Enter':
        if (options[index]) {
          event.preventDefault();
          updateEndpoint(endpoint, options[index].label, options[index]);
        }
        break;
      case 'Escape':
        if (editing !== endpoint && !options.length) return;
        event.preventDefault();
        setEditing(null);
        setHighlighted(null);
        setSuggestionStatus(null);
        setMatches(current => ({ ...current, [endpoint]: undefined }));
        break;
    }
  }

  function locate(target: 'start' | 'map') {
    mapInteracted.current = true;
    const showError = target === 'map' ? setMapLocationError : setError;
    if (!navigator.geolocation) {
      showError('Location is unavailable in this browser.');
      return;
    }
    const id = ++locationRequest.current;
    setLocating(target);
    showError('');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (id !== locationRequest.current) return;
      setLocating(null);
      if (target === 'map') {
        setFitMap(false);
        setMapCenter({ latitude: coords.latitude, longitude: coords.longitude });
      } else {
        updateEndpoint('Start', `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`);
      }
    }, () => {
      if (id !== locationRequest.current) return;
      setLocating(null);
      showError('Couldn’t get your location. Check browser permissions and try again.');
    }, { timeout: 10000 });
  }

  async function calculate(event: FormEvent) {
    event.preventDefault();
    setEditing(null);
    setHighlighted(null);
    setSuggestionStatus(null);
    if (!start.trim() || !end.trim()) {
      setError('Enter a start and destination.');
      return;
    }
    clearRoute();
    if ((!origin && hasOutOfRangeCoordinates(start)) || (!destination && hasOutOfRangeCoordinates(end))) {
      setError('Enter coordinates with latitude between −85 and 85 and longitude between −180 and 180.');
      return;
    }
    const id = request.current;
    setBusy(true);
    let lookingUpAddresses = !origin || !destination;
    try {
      const [startMatches, endMatches] = await Promise.all([
        origin ? undefined : searchAddresses(start.trim(), searchCountry),
        destination ? undefined : searchAddresses(end.trim(), searchCountry),
      ]);
      if (request.current !== id) return;
      setMatches({
        Start: startMatches && startMatches.length > 1 ? startMatches : undefined,
        Destination: endMatches && endMatches.length > 1 ? endMatches : undefined,
      });
      const from = origin ?? (startMatches?.length === 1 ? startMatches[0] : null);
      const to = destination ?? (endMatches?.length === 1 ? endMatches[0] : null);
      if (startMatches?.length === 1) {
        setStart(startMatches[0].label);
        setSelected(current => ({ ...current, Start: startMatches[0] }));
      }
      if (endMatches?.length === 1) {
        setEnd(endMatches[0].label);
        setSelected(current => ({ ...current, Destination: endMatches[0] }));
      }
      if (!from || !to) {
        const missing = startMatches?.length === 0 || endMatches?.length === 0;
        const ambiguous = (startMatches?.length ?? 0) > 1 || (endMatches?.length ?? 0) > 1;
        const guidance = [
          missing ? 'For an address with no matches, add a neighbourhood or postcode, or use a map pin.' : '',
          ambiguous ? 'Choose a place from each list of matches, then select Find my route again.' : '',
        ].filter(Boolean);
        setError(guidance.join(' '));
        return;
      }
      if (from.latitude === to.latitude && from.longitude === to.longitude) {
        setError('Choose a different destination.');
        return;
      }
      if (isMumbai) {
        const startOutside = !isInMumbaiRoutingArea(from);
        const endOutside = !isInMumbaiRoutingArea(to);
        if (startOutside || endOutside) {
          const affected = startOutside && endOutside ? 'Both pins are' : startOutside
            ? 'Your start is' : 'Your destination is';
          setError(`${affected} outside live routing coverage. Choose two places in the Mumbai area.`);
          return;
        }
      }
      lookingUpAddresses = false;
      const next = await fetchScooterRoute(from, to, {
        maxSpeedMph: Number(speed), avoidHills: hills, avoidHighways: highways,
      });
      if (request.current !== id) return;
      setFitMap(true);
      setRoute(next);
      setIsSample(false);
    } catch (error) {
      if (request.current === id) {
        setError(lookingUpAddresses
          ? 'Couldn’t look up the addresses. Try again or use a map pin.'
          : routingErrorMessage(error, displaySpeed(speed), speedUnit));
      }
    } finally {
      if (request.current === id) setBusy(false);
    }
  }

  function loadSample() {
    updateEndpoint('Start', places[0].name);
    updateEndpoint('Destination', places[1].name);
    setSpeed('30');
    setHills(true);
    setHighways(true);
    setDetails('elevation');
    setIsSample(true);
    setRoute(sample);
  }

  const elevation = route?.elevationProfile ?? [];
  const low = Math.min(...elevation), high = Math.max(...elevation);
  const profile = elevation.map((value, index) =>
    `${index / Math.max(1, elevation.length - 1) * 700},${66 - (value - low) / Math.max(1, high - low) * 52}`).join(' ');

  function startDetailsResize(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || !detailsPanel.current) return;
    const { width, height } = detailsPanel.current.getBoundingClientRect();
    resizeStart.current = {
      x: event.clientX, y: event.clientY, width, height,
      narrow: window.matchMedia('(max-width: 760px)').matches,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function resizeDetails(event: PointerEvent<HTMLButtonElement>) {
    const start = resizeStart.current;
    if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    setDetailsSize({
      width: start.width + start.x - event.clientX,
      height: start.height + (event.clientY - start.y) * (start.narrow ? 1 : -1),
    });
    setDetailsExpanded(true);
  }

  function resizeDetailsWithKeys(event: KeyboardEvent<HTMLButtonElement>) {
    if (!detailsPanel.current) return;
    const { width, height } = detailsPanel.current.getBoundingClientRect();
    const narrow = window.matchMedia('(max-width: 760px)').matches;
    const step = event.shiftKey ? 80 : 24;
    const verticalStep = narrow ? -step : step;
    switch (event.key) {
      case 'ArrowLeft':
        if (narrow) return;
        setDetailsSize({ width: width + step, height });
        break;
      case 'ArrowRight':
        if (narrow) return;
        setDetailsSize({ width: width - step, height });
        break;
      case 'ArrowUp':
        setDetailsSize({ width, height: height + verticalStep });
        break;
      case 'ArrowDown':
        setDetailsSize({ width, height: height - verticalStep });
        break;
      default:
        return;
    }
    event.preventDefault();
    setDetailsExpanded(true);
  }

  return <main className={`sr-shell${plannerExpanded ? '' : ' sr-planner-collapsed'}`}>
    <header className="sr-header">
      <img className="sr-brand" src="/scootroute-wordmark.png" alt="ScootRoute" />
      {isMumbai && <div className="sr-header-tag">Mumbai metro</div>}
      {!isMumbai && <button type="button" className="sr-example" onClick={loadSample}>Explore SF example</button>}
    </header>
    <div className="sr-workspace">
      <aside className="sr-planner">
        <div className="sr-planner-header">
          <div>
            <h1>Plan a ride</h1>
          </div>
          <button className="sr-planner-toggle" type="button" aria-expanded={plannerExpanded}
            aria-label={plannerExpanded ? 'Collapse ride planner' : 'Open ride planner'}
            aria-controls="sr-planner-form" onClick={() => setPlannerExpanded(value => !value)}>
            <span aria-hidden="true">{plannerExpanded ? '×' : '+'}</span>
          </button>
        </div>
        <svg className="sr-journey-art" viewBox="0 0 320 88" role="img" aria-label="A scooter ride along Mumbai’s coast">
          <rect width="320" height="88" rx="13" fill="#ccecf5" />
          <circle cx="271" cy="22" r="13" fill="#ffc54d" />
          <path d="M0 51 Q41 48 78 51 T154 50 T233 51 T320 49 V88 H0Z" fill="#55a6aa" />
          <path d="M0 57 Q44 54 84 58 T164 56 T240 58 T320 55" fill="none" stroke="#d9f3df" strokeWidth="1.5" opacity=".8" />
          <g fill="#f7f4e5" stroke="#bdc9ac" strokeWidth=".7" opacity=".96">
            <path d="M15 52V38l4-3v-5h19v22zm28 0V43h13V29l5-4 5 4v23zm29 0V38h17V27l7-5 7 5v25zm35 0V41h14V34h17v18z" />
            <path d="M19 36h18M46 41h12M76 36h16M111 39h14" fill="none" />
          </g>
          <g fill="none" stroke="#317f76" strokeWidth="1" opacity=".85">
            <path d="M23 40v2m6-2v2m6-2v2m17 3v2m7-2v2m16-7v2m7-2v2m7-2v2m23 5v2m7-2v2m7-2v2" />
            <path d="M204 22q5-5 10 0q5-5 10 0" strokeLinecap="round" />
          </g>
          <path d="M-7 87 C55 86 92 72 145 70 S238 79 327 58" fill="none" stroke="#f9f3dc" strokeWidth="16" />
          <path d="M-7 87 C55 86 92 72 145 70 S238 79 327 58" fill="none" stroke="#bd563b" strokeWidth="2" strokeDasharray="5 6" />
          <g stroke="#173636" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="239" cy="70" r="6.6" fill="#173636" strokeWidth="2" />
            <circle cx="277" cy="65.5" r="6.6" fill="#173636" strokeWidth="2" />
            <circle cx="239" cy="70" r="2.8" fill="#f9f3dc" stroke="none" />
            <circle cx="277" cy="65.5" r="2.8" fill="#f9f3dc" stroke="none" />
            <path d="M230 65c0-7 5-12 13-12h5c6 0 9 5 8 12l10-1.5 4-15 4 1-1 10c7-3 12 0 14 5l-13 2.5-7 2h-15c-4 2-18 3-21-1.5z"
              fill="#f9f3dc" strokeWidth="2.3" />
            <path d="M232 64q2-7 13-7h3q5 1 5 5v3l-19 3z" fill="#317f76" stroke="none" />
            <path d="M241 53h12" fill="none" strokeWidth="4" />
            <path d="M270 49l-2-8-6 1" fill="none" strokeWidth="2.6" />
            <circle cx="271" cy="42" r="2.7" fill="#ffc54d" strokeWidth="1.2" />
            <path d="M246 38c-4 4-5 11-3 15l10 1 7 4-1 7 7-1"
              fill="none" strokeWidth="4.3" />
            <path d="M245 39q4-2 7 1l6 5 8-3" fill="none" strokeWidth="3.4" />
            <path d="M243 36l-5 3-5-1" fill="none" stroke="#bd563b" strokeWidth="2.3" />
            <path d="M243 33a6 6 0 1 1 11-2l-1 3h-4l-1 3h-4z" fill="#173636" stroke="none" />
            <path d="M249 30h5" fill="none" stroke="#ccecf5" strokeWidth="1.2" />
          </g>
        </svg>
        <form id="sr-planner-form" hidden={!plannerExpanded} onSubmit={calculate}>
          {isMumbai && <p className="sr-coverage">Search across India · live routing in Mumbai metro</p>}
          <div className="sr-endpoint-group">
            <div className="sr-endpoints">
              {endpoints.map((endpoint, index) => {
                const value = index ? end : start;
                const inputId = `sr-address-input-${index}`;
                const results = matches[endpoint];
                const expanded = Boolean(results?.length);
                const listId = addressListId(endpoint);
                const active = highlighted?.endpoint === endpoint ? highlighted.index : -1;
                const status = editing === endpoint && (suggestionStatus === 'loading'
                  ? 'Finding places…'
                  : suggestionStatus === 'unavailable' ? 'Suggestions are unavailable. Try again or use a map pin.'
                  : results?.length === 0 ? 'No places found. Try adding a city or PIN code.' : '');
                return <div key={endpoint}>
                  <div className="sr-field">
                    <span className={`sr-letter sr-letter-${index}`} aria-hidden="true">{index ? 'B' : 'A'}</span>
                    <label>{endpoint}
                      <input id={inputId} role="combobox" aria-autocomplete="list" aria-expanded={expanded}
                        aria-controls={expanded ? listId : undefined}
                        aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
                        value={value} autoComplete="off"
                        dir="auto" maxLength={150} placeholder={editing === endpoint ? '' : 'Address or place'}
                        onFocus={() => setEditing(endpoint)}
                        onKeyDown={event => handleSuggestionKey(event, endpoint)}
                        onChange={event => {
                          updateEndpoint(endpoint, event.target.value);
                          setEditing(endpoint);
                        }} />
                    </label>
                    {value && <button type="button" className="sr-clear-address"
                      aria-label={`Clear ${endpoint.toLowerCase()} address`}
                      onClick={() => {
                        updateEndpoint(endpoint, '');
                        document.getElementById(inputId)?.focus();
                      }}>×</button>}
                  </div>
                  {expanded && <div id={listId} className="sr-address-matches" role="listbox" aria-label={`${endpoint} suggestions`}>
                    {results?.map((match, matchIndex) => <button type="button" role="option" tabIndex={-1}
                      id={`${listId}-${matchIndex}`} aria-selected={active === matchIndex}
                      key={`${match.label}:${match.latitude}:${match.longitude}`}
                      onMouseDown={event => event.preventDefault()}
                      onClick={() => {
                        updateEndpoint(endpoint, match.label, match);
                        document.getElementById(inputId)?.focus();
                      }}>{match.label}</button>)}
                  </div>}
                  {status && <p className="sr-suggestion-status" role="status">{status}</p>}
                </div>;
              })}
            </div>
            <button className="sr-swap" type="button" aria-label="Swap start and destination"
              title="Swap start and destination" disabled={!start && !end}
              onClick={() => {
                updateEndpoint('Start', end, selected.Destination);
                updateEndpoint('Destination', start, selected.Start);
              }}>
              <span aria-hidden="true">↑</span><span aria-hidden="true">↓</span>
            </button>
          </div>
          <div className="sr-endpoint-actions">
            <button className="sr-locate" type="button" onClick={() => locate('start')} disabled={locating !== null}>
              {locating === 'start' ? 'Finding location…' : 'Use my location'}
            </button>
          </div>
          <fieldset>
            <legend>Scooter setup</legend>
            <label className="sr-setting">Top speed
              <select value={speed} onChange={event => { setSpeed(event.target.value); clearRoute(); }}>
                {options.map(value => <option key={value} value={value}>{displaySpeed(value)} {speedUnit}</option>)}
              </select>
            </label>
            <label className="sr-setting">Favor flatter streets
              <input type="checkbox" checked={hills} onChange={event => { setHills(event.target.checked); clearRoute(); }} />
            </label>
            <label className="sr-setting">Avoid highways
              <input type="checkbox" checked={highways} onChange={event => { setHighways(event.target.checked); clearRoute(); }} />
            </label>
          </fieldset>
          <p className="sr-route-caution">Road access varies. Check your route before riding.</p>
          <button className="sr-submit" disabled={busy} type="submit">{busy
            ? origin && destination ? 'Calculating…' : 'Finding addresses…'
            : 'Find my route'}</button>
          <p className="sr-search-credit">Address search by <a href="https://photon.komoot.io/">Photon</a> and <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.</p>
          {error && <p className="sr-error" role="alert">{error}</p>}
        </form>
      </aside>
      <div className="sr-results">
        <div className="sr-map-wrap">
          <RideMap origin={origin} destination={destination} coordinates={route?.coordinates}
            fitView={fitMap} centerOn={mapCenter} onLocate={() => locate('map')} locating={locating === 'map'}
            onInteract={() => { mapInteracted.current = true; }}
            locationButtonDisabled={locating !== null} locationError={mapLocationError} onPick={point => {
              updateEndpoint(nextPin, `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`);
              setFitMap(false);
            }} onRemove={endpoint => {
              updateEndpoint(endpoint, '');
              setFitMap(false);
            }} />
          {(!mapHintHidden || (route && isSample)) && <div className="sr-map-notices">
            {route && isSample && <div className="sr-map-label" role="status">{demoCity} · Sample route</div>}
            {!mapHintHidden && <div className="sr-map-label sr-map-hint">
              <div role="status">{origin && destination ? 'Tap map to move destination' : `Tap map to set ${nextPin.toLowerCase()}`}. Tap a pin to remove it.</div>
              <label><input type="checkbox" checked={rememberMapHint}
                onChange={event => setRememberMapHint(event.target.checked)} /> Remember my decision</label>
              <button type="button" aria-label="Dismiss map hint" onClick={dismissMapHint}>×</button>
            </div>}
          </div>}
        </div>
        {route && <section ref={detailsPanel} className={`sr-ride${detailsExpanded ? ' sr-ride-expanded' : ''}`}
          style={detailsExpanded && detailsSize ? {
            '--ride-width': `${detailsSize.width}px`, '--ride-height': `${detailsSize.height}px`,
          } as CSSProperties : undefined}
          aria-label="Route details">
          <button className="sr-ride-resize" type="button" aria-label="Resize route details using the arrow keys"
            title="Drag or use the arrow keys to resize" onPointerDown={startDetailsResize}
            onPointerMove={resizeDetails} onLostPointerCapture={() => { resizeStart.current = null; }}
            onKeyDown={resizeDetailsWithKeys} />
          <div className="sr-ride-header">
            <div className="sr-metric"><strong>{Math.max(1, Math.round(route.durationSeconds / 60))}</strong> min</div>
            <div className="sr-metric"><strong>{(route.distanceMiles * distanceFactor).toFixed(1)}</strong> {distanceUnit}</div>
            <div className="sr-detail-switch" aria-label="Route detail view">
              <button aria-pressed={details === 'elevation'} onClick={() => setDetails('elevation')}>Elevation</button>
              <button aria-pressed={details === 'directions'} onClick={() => setDetails('directions')}>Directions</button>
            </div>
            <button className="sr-panel-toggle" type="button" aria-expanded={detailsExpanded}
              aria-controls="sr-route-details-content" onClick={() => setDetailsExpanded(value => !value)}>
              {detailsExpanded ? 'Collapse' : 'Expand'}
            </button>
          </div>
          <div id="sr-route-details-content">
          {details === 'elevation' ? elevation.length > 1 ? <div className="sr-profile">
            <div><span>{Math.round(high * elevationFactor)} {elevationUnit}</span><span>{Math.round(low * elevationFactor)} {elevationUnit}</span></div>
            <svg viewBox="0 0 700 70" preserveAspectRatio="none" role="img"
              aria-label={`Elevation profile from ${Math.round(low * elevationFactor)} to ${Math.round(high * elevationFactor)} ${isMumbai ? 'metres' : 'feet'}`}>
              <polygon points={`0,70 ${profile} 700,70`} fill="var(--mint)" />
              <polyline points={profile} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
          </div> : <p>Elevation data is unavailable for this route.</p> : <>
            <VoiceDirections maneuvers={route.maneuvers} mumbai={isMumbai}
              enabled={voiceEnabled} onEnabledChange={setVoiceEnabled}
              language={voiceLanguage} onLanguageChange={setVoiceLanguage} />
            <ol className="sr-directions">{route.maneuvers.map((step, index) =>
              <li key={index}>{step.instruction} <span>{(step.distanceMiles * distanceFactor).toFixed(1)} {distanceUnit}</span></li>)}</ol>
          </>}
          {isSample && <p className="sr-sample-note">Illustrative route and elevation. Use Find my route for live directions.</p>}
          </div>
        </section>}
      </div>
    </div>
  </main>;
}
