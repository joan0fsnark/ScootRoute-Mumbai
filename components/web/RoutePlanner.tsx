import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { fetchScooterRoute } from '@/services/routing';
import type { LatLng, RouteResult } from '@/services/routing';

import { demoCity, isMumbai, places, sample } from './demo';
import RideMap from './RideMap';
import { parsePoint } from './point-input';
import { routingErrorMessage } from './routing-error';

const options = ['20', '25', '30', '35', '40', '45', '50'];
const distanceFactor = isMumbai ? 1.609344 : 1;
const distanceUnit = isMumbai ? 'km' : 'mi';
const speedUnit = isMumbai ? 'km/h' : 'mph';
const elevationFactor = isMumbai ? 1 : 1 / 0.3048;
const elevationUnit = isMumbai ? 'm' : 'ft';
const displaySpeed = (speed: string) => String(Math.round(Number(speed) * distanceFactor));
const endpoints = ['Start', 'Destination'] as const;
type Endpoint = typeof endpoints[number];

export default function RoutePlanner() {
  const [start, setStart] = useState(places[0].name);
  const [end, setEnd] = useState(places[1].name);
  const [speed, setSpeed] = useState('30');
  const [hills, setHills] = useState(true);
  const [highways, setHighways] = useState(true);
  const [route, setRoute] = useState<RouteResult | null>(sample);
  const [isSample, setIsSample] = useState(true);
  const [picking, setPicking] = useState<Endpoint | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [details, setDetails] = useState<'elevation' | 'directions'>('elevation');
  const request = useRef(0);
  const locationRequest = useRef(0);
  const origin = useMemo(() => parsePoint(start, places), [start]);
  const destination = useMemo(() => parsePoint(end, places), [end]);

  function clearRoute() {
    request.current++;
    setBusy(false);
    setRoute(null);
    setError('');
  }

  function updateEndpoint(endpoint: Endpoint, value: string) {
    if (endpoint === 'Start') {
      locationRequest.current++;
      setLocating(false);
      setStart(value);
    } else setEnd(value);
    clearRoute();
  }

  function locate() {
    setPicking(null);
    if (!navigator.geolocation) {
      setError('Location is unavailable in this browser. You can set your start on the map.');
      return;
    }
    const id = ++locationRequest.current;
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (id === locationRequest.current) updateEndpoint('Start', `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`);
    }, () => {
      if (id !== locationRequest.current) return;
      setLocating(false);
      setError('Couldn’t get your location. Check browser permissions or set your start on the map.');
    }, { timeout: 10000 });
  }

  async function calculate(event: FormEvent) {
    event.preventDefault();
    if (!origin || !destination) {
      setError('Choose a suggested place, enter latitude and longitude, or pick both points on the map.');
      return;
    }
    if (origin.latitude === destination.latitude && origin.longitude === destination.longitude) {
      setError('Choose a different destination.');
      return;
    }
    clearRoute();
    setPicking(null);
    const id = request.current;
    setBusy(true);
    try {
      const next = await fetchScooterRoute(origin, destination, {
        maxSpeedMph: Number(speed), avoidHills: hills, avoidHighways: highways,
      });
      if (request.current !== id) return;
      setRoute(next);
      setIsSample(false);
    } catch (error) {
      if (request.current === id) setError(routingErrorMessage(error, displaySpeed(speed), speedUnit));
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
    setPicking(null);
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
      <div className="sr-brand"><span className="sr-logo" aria-hidden="true">⤴</span>Scoot<span>Route</span></div>
      <button type="button" className="sr-example" onClick={loadSample}>Explore {isMumbai ? 'Mumbai' : 'SF'} example</button>
    </header>
    <div className="sr-workspace">
      <aside className="sr-planner">
        <h1>Plan a ride</h1>
        <form onSubmit={calculate}>
          <datalist id="sr-places">{places.map(place => <option key={place.name} value={place.name} />)}</datalist>
          <div className="sr-endpoints">
            {endpoints.map((endpoint, index) => <div className="sr-field" key={endpoint}>
              <span className={`sr-letter sr-letter-${index}`} aria-hidden="true">{index ? 'B' : 'A'}</span>
              <label>{endpoint}
                <input list="sr-places" value={index ? end : start} autoComplete="off"
                  placeholder="Place or lat, lon" onChange={event => updateEndpoint(endpoint, event.target.value)} />
              </label>
              <button type="button" aria-pressed={picking === endpoint}
                aria-label={`Pick ${endpoint.toLowerCase()} on map`}
                onClick={() => setPicking(current => current === endpoint ? null : endpoint)}>Pin</button>
            </div>)}
          </div>
          <div className="sr-endpoint-actions">
            <button className="sr-locate" type="button" onClick={locate} disabled={locating}>
              {locating ? 'Finding location…' : 'Use my location'}
            </button>
            <button className="sr-locate" type="button" onClick={() => {
              updateEndpoint('Start', end);
              updateEndpoint('Destination', start);
              setPicking(null);
            }}>Swap endpoints</button>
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
          <button className="sr-submit" disabled={busy} type="submit">{busy ? 'Calculating…' : 'Find my route'}</button>
          {error && <p className="sr-error" role="alert">{error}</p>}
        </form>
      </aside>
      <div className="sr-results">
        <div className="sr-map-wrap">
          <RideMap origin={origin} destination={destination} coordinates={route?.coordinates}
            picking={!!picking} onPick={point => {
              if (!picking) return;
              updateEndpoint(picking, `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`);
              setPicking(null);
            }} />
          <div className="sr-map-label" role="status">{picking ? `Tap the map to set your ${picking.toLowerCase()}` :
            route && isSample ? `${demoCity} · Sample route` : 'Route map'}</div>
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
              <defs><linearGradient id="sr-fill" x1="0%" y1="0%" x2="0%" y2="100%"><stop stopColor="#a5ff66" stopOpacity=".36" /><stop offset="100%" stopColor="#a5ff66" stopOpacity=".02" /></linearGradient></defs>
              <polygon points={`0,70 ${profile} 700,70`} fill="url(#sr-fill)" />
              <polyline points={profile} fill="none" stroke="#a5ff66" strokeWidth="2" vectorEffect="non-scaling-stroke" />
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
