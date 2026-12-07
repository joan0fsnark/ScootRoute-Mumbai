import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';

import { fetchScooterRoute, searchAddresses } from '@/services/routing';
import type { AddressMatch, LatLng, RouteResult } from '@/services/routing';

import { demoCity, isInMumbaiRoutingArea, isMumbai, places, sample } from './demo';
import RideMap from './RideMap';
import { parsePoint } from './point-input';
import { routingErrorMessage } from './routing-error';

const options = ['20', '25', '30', '35', '40', '45', '50'];
const distanceFactor = isMumbai ? 1.609344 : 1;
const distanceUnit = isMumbai ? 'km' : 'mi';
const speedUnit = isMumbai ? 'km/h' : 'mph';
const searchCountry = isMumbai ? 'IN' : 'US';
const elevationFactor = isMumbai ? 1 : 1 / 0.3048;
const elevationUnit = isMumbai ? 'm' : 'ft';
const displaySpeed = (speed: string) => String(Math.round(Number(speed) * distanceFactor));
const endpoints = ['Start', 'Destination'] as const;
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
  const request = useRef(0);
  const locationRequest = useRef(0);
  const parsedStart = useMemo(() => parsePoint(start, places), [start]);
  const parsedEnd = useMemo(() => parsePoint(end, places), [end]);
  const origin = selected.Start ?? parsedStart;
  const destination = selected.Destination ?? parsedEnd;
  const nextPin: Endpoint = origin ? 'Destination' : 'Start';
  const searchText = editing === 'Start' && !origin ? start.trim()
    : editing === 'Destination' && !destination ? end.trim() : '';

  useEffect(() => {
    if (!editing || searchText.length < 3) return;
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
    }, 400);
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
        if (startMatches?.length === 0 || endMatches?.length === 0) {
          setError('No match for one or both addresses. Try adding a neighbourhood or postcode, or use a map pin.');
        }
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

  return <main className="sr-shell">
    <header className="sr-header">
      <img className="sr-brand" src="/scootroute-wordmark.png" alt="ScootRoute" />
      <button type="button" className="sr-example" onClick={loadSample}>Explore {isMumbai ? 'Mumbai' : 'SF'} example</button>
    </header>
    <div className="sr-workspace">
      <aside className="sr-planner">
        <h1>Plan a ride</h1>
        {isMumbai && <p className="sr-coverage">Search across India. Live routing covers Mumbai metro.</p>}
        <form onSubmit={calculate}>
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
                        dir="auto" maxLength={150} placeholder="Address or place"
                        onClick={() => {
                          if (value) updateEndpoint(endpoint, '');
                        }}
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
            locationButtonDisabled={locating !== null} locationError={mapLocationError} onPick={point => {
              updateEndpoint(nextPin, `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`);
              setFitMap(false);
            }} onRemove={endpoint => {
              updateEndpoint(endpoint, '');
              setFitMap(false);
            }} />
          <div className="sr-map-label" role="status">
            {route && isSample && <div>{demoCity} · Sample route</div>}
            <div>{origin && destination ? 'Tap map to move destination' : `Tap map to set ${nextPin.toLowerCase()}`}. Tap a pin to remove it.</div>
          </div>
        </div>
        {route && <section className="sr-ride" aria-label="Route details">
          <div className="sr-ride-header">
            <div className="sr-metric"><strong>{Math.max(1, Math.round(route.durationSeconds / 60))}</strong> min</div>
            <div className="sr-metric"><strong>{(route.distanceMiles * distanceFactor).toFixed(1)}</strong> {distanceUnit}</div>
            <div className="sr-detail-switch" aria-label="Route detail view">
              <button aria-pressed={details === 'elevation'} onClick={() => setDetails('elevation')}>Elevation</button>
              <button aria-pressed={details === 'directions'} onClick={() => setDetails('directions')}>Directions</button>
            </div>
          </div>
          {details === 'elevation' ? elevation.length > 1 ? <div className="sr-profile">
            <div><span>{Math.round(high * elevationFactor)} {elevationUnit}</span><span>{Math.round(low * elevationFactor)} {elevationUnit}</span></div>
            <svg viewBox="0 0 700 70" preserveAspectRatio="none" role="img"
              aria-label={`Elevation profile from ${Math.round(low * elevationFactor)} to ${Math.round(high * elevationFactor)} ${isMumbai ? 'metres' : 'feet'}`}>
              <defs><linearGradient id="sr-fill" x1="0%" y1="0%" x2="0%" y2="100%"><stop stopColor="var(--mint)" stopOpacity=".75" /><stop offset="100%" stopColor="var(--mint)" stopOpacity=".04" /></linearGradient></defs>
              <polygon points={`0,70 ${profile} 700,70`} fill="url(#sr-fill)" />
              <polyline points={profile} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
          </div> : <p>Elevation data is unavailable for this route.</p> :
            <ol className="sr-directions">{route.maneuvers.map((step, index) =>
              <li key={index}>{step.instruction} <span>{(step.distanceMiles * distanceFactor).toFixed(1)} {distanceUnit}</span></li>)}</ol>}
          {isSample && <p className="sr-sample-note">Illustrative route and elevation. Use Find my route for live directions.</p>}
        </section>}
      </div>
    </div>
  </main>;
}
