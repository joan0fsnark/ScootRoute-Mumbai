import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, KeyboardEvent, PointerEvent } from 'react';

import { fetchScooterRoute, searchAddresses } from '@/services/routing';
import type { AddressMatch, LatLng, RideMode, RouteResult, ScooterProfile } from '@/services/routing';

import { demoCity, isInMumbaiRoutingArea, isMumbai, places, sample } from './demo';
import { recordRedditStage } from './reddit-visit';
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
const presets = { '50cc': '30', '125cc': '40', '150cc+': '50', custom: '30' };
const modes = [
  { id: 'relaxed', label: 'Relaxed', icon: 'M4 19Q7 12 16 8M6 15C2 6 14 6 20 3C21 15 14 22 6 15Z',
    hint: 'Seek quieter streets. Ask before including busier stretches.' },
  { id: 'balanced', label: 'Balanced', icon: 'M3 17H8C17 17 7 7 16 7H21M17 3L21 7L17 11M3 7H6M18 17H21',
    hint: isMumbai ? 'Allow up to 2 km on busier roads. Ask before adding more.' : 'Allow up to 1.24 mi on busier roads. Ask before adding more.' },
  { id: 'direct', label: 'Direct', icon: 'M3 12H20M13 5L20 12L13 19',
    hint: 'Favor a direct ride, even on busier streets.' },
] as const;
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
  const [scooter, setScooter] = useState<ScooterProfile>('50cc');
  const [mode, setMode] = useState<RideMode>('balanced');
  const [preview, setPreview] = useState<RouteResult | null>(null);
  const offer = useRef<HTMLDivElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState('');
  const problem = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) problem.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);
  useEffect(() => {
    if (preview) offer.current?.focus();
  }, [preview]);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [isSample, setIsSample] = useState(false);
  const [fitMap, setFitMap] = useState(true);
  const [mapCenter, setMapCenter] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState<'start' | 'map' | null>(null);
  const [mapLocationError, setMapLocationError] = useState('');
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

  useEffect(() => { if (isMumbai) recordRedditStage('visit'); }, []);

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
    setPreview(null);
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
      if (isMumbai) recordRedditStage('route_submitted');
      lookingUpAddresses = false;
      const next = await fetchScooterRoute(from, to, {
        maxSpeedMph: Number(speed), avoidHills: hills, scooterProfile: scooter, rideMode: mode,
      });
      if (request.current !== id) return;
      setFitMap(true);
      if (next.roadReport?.needsConsent) {
        setPreview(next);
        setPlannerExpanded(false);
      } else {
        setRoute(next);
        if (isMumbai) recordRedditStage('route_ready');
      }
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
    setScooter('50cc');
    setMode('balanced');
    setDetails('elevation');
    setIsSample(true);
    setRoute(sample);
  }

  const displayed = preview ?? route;
  const busyKm = displayed?.roadReport?.busyKm ?? 0;
  const busyDistance = busyKm / 1.609344 * distanceFactor;
  const busyLabel = busyDistance < 0.05 ? '<0.1' : busyDistance.toFixed(1);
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
    <div className="sr-masthead">
      <header className="sr-header">
        <img className="sr-brand" src="/scootroute-wordmark.png" alt="ScootRoute" />
        {isMumbai && <div className="sr-header-tag">Mumbai metro</div>}
        {!isMumbai && <button type="button" className="sr-example" onClick={loadSample}>Explore SF example</button>}
      </header>
      <div className="sr-journey-banner">
        <img className="sr-journey-art" src="/daytime-winding-road.jpg" width="1086" height="362" alt="A winding road through green hills in the sunshine" />
      </div>
    </div>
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
            <div className="sr-presets">
              <label>Scooter
                <select value={scooter} onChange={event => {
                  const profile = event.target.value as ScooterProfile;
                  setScooter(profile);
                  if (profile !== 'custom') setSpeed(presets[profile]);
                  clearRoute();
                }}>
                  <option value="50cc">50cc · Low speed</option>
                  <option value="125cc">125cc · City</option>
                  <option value="150cc+">150cc+ · Touring</option>
                  <option value="custom">Custom</option>
                </select>
              </label>
              <label>Top speed
                <select value={speed} onChange={event => { setSpeed(event.target.value); clearRoute(); }}>
                  {options.filter(value => scooter !== '50cc' || Number(value) <= 30).map(value =>
                    <option key={value} value={value}>{displaySpeed(value)} {speedUnit}</option>)}
                </select>
              </label>
            </div>
            <div className="sr-modes" role="group" aria-label="Ride style" aria-describedby="sr-style-hint">
              {modes.map(item => <button key={item.id} type="button" aria-pressed={mode === item.id}
                onClick={() => { if (mode !== item.id) { setMode(item.id); clearRoute(); } }}>
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={item.icon} /></svg>
                {item.label}
              </button>)}
            </div>
            <p className="sr-style-hint" id="sr-style-hint">{modes.find(item => item.id === mode)?.hint}</p>
            <label className="sr-setting">Favor flatter streets
              <input type="checkbox" checked={hills} onChange={event => { setHills(event.target.checked); clearRoute(); }} />
            </label>
          </fieldset>
          <p className="sr-route-caution"><strong>Freeways excluded in every mode.</strong> Busier roads are estimated from map data and posted limits, not live traffic. Check local signs.</p>
          <button ref={submit} className="sr-submit" disabled={busy} type="submit">{busy
            ? origin && destination ? 'Calculating…' : 'Finding addresses…'
            : 'Find my route'}</button>
          <p className="sr-search-credit">Address search by <a href="https://photon.komoot.io/">Photon</a> and <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.</p>
          {error && <p ref={problem} className="sr-error" role="alert">{error}</p>}
        </form>
      </aside>
      <div className="sr-results">
        <div className="sr-map-wrap">
          <RideMap origin={origin} destination={destination} coordinates={displayed?.coordinates} busyRanges={displayed?.roadReport?.busyRanges}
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
        {preview && <div ref={offer} className="sr-ride sr-offer" tabIndex={-1} role="region" aria-label="Route preview">
          <strong>A little compromise?</strong>
          <p>This {(preview.distanceMiles * distanceFactor).toFixed(1)} {distanceUnit} ride takes about {Math.ceil(preview.durationSeconds / 60)} min.
            {' '}It includes <b>{busyLabel} {distanceUnit} on busier roads</b>, marked in amber. Freeways stay excluded.</p>
          <div>
            <button type="button" onClick={() => {
              setRoute(preview); setPreview(null); setDetails('elevation');
              if (isMumbai) recordRedditStage('route_ready');
            }}>Use this route</button>
            <button type="button" onClick={() => {
              clearRoute(); setPlannerExpanded(true); requestAnimationFrame(() => submit.current?.focus());
            }}>Keep my preferences</button>
          </div>
        </div>}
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
          {!!route.roadReport?.busyRanges.length && <p className="sr-busy-key">Amber · {busyLabel} {distanceUnit} on busier roads</p>}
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
