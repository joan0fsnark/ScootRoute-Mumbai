import { useEffect, useRef, useState } from 'react';
import type { LatLng } from '@/services/routing';
import { defaultMapCenter, isMumbai } from './demo';

const tileSize = 256;
const defaultZoom = isMumbai ? 12 : 13;
const world = (zoom: number) => tileSize * 2 ** zoom;
const project = ({ latitude, longitude }: LatLng, zoom: number) => {
  const sin = Math.sin(Math.max(-85.05, Math.min(85.05, latitude)) * Math.PI / 180);
  return [(longitude + 180) / 360 * world(zoom),
    (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world(zoom)];
};
const unproject = (x: number, y: number, zoom: number): LatLng => ({
  longitude: ((x / world(zoom) * 360 % 360) + 360) % 360 - 180,
  latitude: Math.atan(Math.sinh(Math.PI * (1 - 2 * y / world(zoom)))) * 180 / Math.PI,
});

type Props = {
  origin: LatLng | null;
  destination: LatLng | null;
  coordinates?: LatLng[];
  busyRanges?: [number, number][];
  onPick: (point: LatLng) => void;
  onRemove: (endpoint: 'Start' | 'Destination') => void;
  fitView: boolean;
  centerOn: LatLng | null;
  onLocate: () => void;
  onInteract: () => void;
  locating: boolean;
  locationButtonDisabled: boolean;
  locationError: string;
};

export default function RideMap({
  origin, destination, coordinates, busyRanges, onPick, onRemove, fitView, centerOn,
  onLocate, onInteract, locating, locationButtonDisabled, locationError,
}: Props) {
  const map = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const [size, setSize] = useState([0, 0]);
  const [view, setView] = useState(() => {
    const [x, y] = project(defaultMapCenter, defaultZoom);
    return { zoom: defaultZoom, x, y };
  });
  const [width, height] = size;

  useEffect(() => {
    if (!map.current) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize([entry.contentRect.width, entry.contentRect.height]);
    });
    observer.observe(map.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!fitView || !width || !height) return;
    const points = coordinates?.length ? coordinates : [origin, destination].filter(p => p !== null);
    if (!points.length && isMumbai) {
      const zoom = defaultZoom;
      const [x, y] = project(defaultMapCenter, zoom);
      setView({ zoom, x, y });
      return;
    }
    const bounds = (points.length ? points : [defaultMapCenter])
      .map(point => project(point, 0));
    const xs = bounds.map(([x]) => x);
    const ys = bounds.map(([, y]) => y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const desktop = width > 760;
    const leftInset = desktop ? 365 : 0;
    const bottomInset = desktop ? 190 : 0;
    const zoom = Math.max(3, Math.min(points.length > 1 ? 15 : 13, Math.floor(Math.log2(Math.min(
      Math.max(80, width - leftInset - 100) / (maxX - minX || 0.00001),
      Math.max(80, height - bottomInset - 110) / (maxY - minY || 0.00001),
    )))));
    setView({
      zoom,
      x: (minX + maxX) / 2 * 2 ** zoom - leftInset / 2,
      y: (minY + maxY) / 2 * 2 ** zoom + bottomInset / 2,
    });
  }, [coordinates, origin, destination, fitView, width, height]);

  useEffect(() => {
    if (!centerOn) return;
    setView(current => {
      const zoom = Math.max(current.zoom, 13);
      const [x, y] = project(centerOn, zoom);
      return { zoom, x, y };
    });
  }, [centerOn]);

  const left = view.x - width / 2;
  const top = view.y - height / 2;
  const position = (point: LatLng) => {
    const [x, y] = project(point, view.zoom);
    const span = world(view.zoom);
    return [x + Math.round((view.x - x) / span) * span - left, y - top];
  };
  const tiles = [];
  const columns = 2 ** view.zoom;
  if (width && height) {
    for (let y = Math.max(0, Math.floor(top / tileSize)); y < Math.min(columns, Math.ceil((top + height) / tileSize)); y++) {
      for (let x = Math.floor(left / tileSize); x < Math.ceil((left + width) / tileSize); x++) {
        const wrapped = ((x % columns) + columns) % columns;
        tiles.push(<img key={`${view.zoom}/${x}/${y}`} draggable={false} alt="" width="256" height="256"
          src={`https://tile.openstreetmap.org/${view.zoom}/${wrapped}/${y}.png`}
          style={{ left: x * tileSize - left, top: y * tileSize - top }} />);
      }
    }
  }
  function zoomBy(change: number) {
    onInteract();
    setView(current => {
      const zoom = Math.max(3, Math.min(19, current.zoom + change));
      const scale = 2 ** (zoom - current.zoom);
      return { zoom, x: current.x * scale, y: current.y * scale };
    });
  }
  const path = coordinates?.map(point => position(point).join(',')).join(' ');

  return <section className="sr-map" aria-label="Route map">
    <div ref={map} className="sr-map-surface"
      onPointerDown={event => {
        if (event.button !== 0) return;
        onInteract();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, left: view.x, top: view.y, moved: false };
      }}
      onPointerMove={event => {
        const start = drag.current;
        if (!start) return;
        const dx = event.clientX - start.x, dy = event.clientY - start.y;
        if (!start.moved && Math.hypot(dx, dy) < 5) return;
        start.moved = true;
        setView(current => ({ ...current, x: start.left - dx,
          y: Math.max(0, Math.min(world(current.zoom), start.top - dy)) }));
      }}
      onPointerCancel={() => { drag.current = null; }}
      onPointerUp={event => {
        if (drag.current && !drag.current.moved) {
          const rect = event.currentTarget.getBoundingClientRect();
          onPick(unproject(left + event.clientX - rect.left, top + event.clientY - rect.top, view.zoom));
        }
        drag.current = null;
      }}>
      <div className="sr-tiles" aria-hidden="true">{tiles}</div>
      <svg className="sr-overlay" width="100%" height="100%" aria-hidden="true">
        {path && <>
          <polyline points={path} fill="none" stroke="#fffdf4" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points={path} fill="none" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          {busyRanges?.map(([start, end]) => <polyline key={start}
            points={coordinates?.slice(start, end + 1).map(point => position(point).join(',')).join(' ')}
            fill="none" stroke="#dc7900" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />)}
        </>}
      </svg>
    </div>
    {[origin, destination].map((point, index) => {
      if (!point) return null;
      const [x, y] = position(point);
      const endpoint = index ? 'Destination' : 'Start';
      const label = `Remove ${endpoint.toLowerCase()} pin`;
      return <button key={endpoint} type="button" className={`sr-map-pin sr-map-pin-${index}`}
        style={{ left: x, top: y }} aria-label={label} title={label}
        onClick={() => onRemove(endpoint)}>{index ? 'B' : 'A'}</button>;
    })}
    <div className="sr-map-controls">
      <button aria-label="Zoom in" onClick={() => zoomBy(1)}>+</button>
      <button aria-label="Zoom out" onClick={() => zoomBy(-1)}>−</button>
      <button type="button" aria-label={locating ? 'Finding your location' : 'Center map on my location'}
        title="Center map on my location" disabled={locationButtonDisabled} onClick={onLocate}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="2" style={{ verticalAlign: 'middle' }}>
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
        </svg>
      </button>
      {locationError && <p className="sr-map-location-error" role="alert">{locationError}</p>}
    </div>
    <small className="sr-attribution">© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a></small>
  </section>;
}
