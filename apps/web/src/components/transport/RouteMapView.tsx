import * as React from 'react';
import { VFBadge, VFButton, VFEmptyState, cn } from '@vidyafloww/ui';
import {
  Bus,
  Clock,
  LocateFixed,
  MapPin,
  Minus,
  Pencil,
  Phone,
  Plus,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../../hooks/useTranslation';
import {
  DEFAULT_CAMPUS_CENTER,
  getRouteMeta,
  ROUTE_COLORS,
  type RouteStop,
  type TransportRouteMeta,
  type TransportRouteRow,
} from '../../lib/transportMeta';

const TILE_SIZE = 256;

function latLngToWorld(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldToLatLng(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

interface RouteMapViewProps {
  routes: TransportRouteRow[];
  metaMap: Record<string, TransportRouteMeta>;
  selectedRouteId: string | 'ALL';
  onSelectRoute: (routeId: string | 'ALL') => void;
  onEditRoute: (route: TransportRouteRow) => void;
  onSaveMeta: (routeId: string, meta: TransportRouteMeta) => Promise<void>;
}

export function RouteMapView({
  routes,
  metaMap,
  selectedRouteId,
  onSelectRoute,
  onEditRoute,
  onSaveMeta,
}: RouteMapViewProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);

  const mapBoxRef = React.useRef<HTMLDivElement | null>(null);
  const [size, setSize] = React.useState({ w: 800, h: 520 });
  const [center, setCenter] = React.useState(DEFAULT_CAMPUS_CENTER);
  const [zoom, setZoom] = React.useState(13);
  const [addStopMode, setAddStopMode] = React.useState(false);
  const [activeStop, setActiveStop] = React.useState<{
    route: TransportRouteRow;
    stop: RouteStop;
    stopIdx: number;
    color: string;
  } | null>(null);
  // Real road-following GeoJSON geometry fetched from OSRM (keyed by stop coords)
  const [roadPaths, setRoadPaths] = React.useState<Record<string, Array<[number, number]>>>({});
  const roadCacheRef = React.useRef<Record<string, Array<[number, number]>>>({});
  const [routingDistance, setRoutingDistance] = React.useState<Record<string, { km: number; mins: number }>>({});

  const dragRef = React.useRef<{
    startX: number;
    startY: number;
    originWorldX: number;
    originWorldY: number;
    moved: boolean;
  } | null>(null);

  React.useEffect(() => {
    const el = mapBoxRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth || 800, h: el.clientHeight || 520 });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visibleRoutes = React.useMemo(
    () =>
      selectedRouteId === 'ALL'
        ? routes
        : routes.filter((r) => r.id === selectedRouteId),
    [routes, selectedRouteId],
  );

  const fitBounds = React.useCallback(() => {
    const pts: { lat: number; lng: number }[] = [];
    visibleRoutes.forEach((r) => {
      const idx = routes.findIndex((x) => x.id === r.id);
      const m = getRouteMeta(metaMap, r.id, idx);
      m.stops.forEach((s) => pts.push({ lat: s.lat, lng: s.lng }));
    });
    if (pts.length === 0) {
      setCenter(DEFAULT_CAMPUS_CENTER);
      setZoom(13);
      return;
    }
    const avgLat = pts.reduce((a, p) => a + p.lat, 0) / pts.length;
    const avgLng = pts.reduce((a, p) => a + p.lng, 0) / pts.length;
    setCenter({ lat: avgLat, lng: avgLng });
    const spreadLat = Math.max(...pts.map((p) => p.lat)) - Math.min(...pts.map((p) => p.lat));
    const spreadLng = Math.max(...pts.map((p) => p.lng)) - Math.min(...pts.map((p) => p.lng));
    const maxSpread = Math.max(spreadLat, spreadLng);
    setZoom(maxSpread > 0.08 ? 11 : maxSpread > 0.04 ? 12 : maxSpread > 0.015 ? 13 : 14);
  }, [visibleRoutes, routes, metaMap]);

  React.useEffect(() => {
    fitBounds();
    setActiveStop(null);
    if (selectedRouteId === 'ALL') setAddStopMode(false);
  }, [selectedRouteId]);

  const centerWorld = latLngToWorld(center.lat, center.lng, zoom);
  const topLeftX = centerWorld.x - size.w / 2;
  const topLeftY = centerWorld.y - size.h / 2;

  const project = (lat: number, lng: number) => {
    const p = latLngToWorld(lat, lng, zoom);
    return { x: p.x - topLeftX, y: p.y - topLeftY };
  };

  // Fetch real Bhopal street-following routes from open-source OSRM API
  React.useEffect(() => {
    let cancelled = false;
    visibleRoutes.forEach((route) => {
      const idx = routes.findIndex((r) => r.id === route.id);
      const meta = getRouteMeta(metaMap, route.id, idx);
      if (meta.stops.length < 2) return;
      const coordStr = meta.stops.map((s) => `${s.lng.toFixed(5)},${s.lat.toFixed(5)}`).join(';');
      const cacheKey = `${route.id}:${coordStr}`;
      if (roadCacheRef.current[cacheKey]) {
        if (!roadPaths[route.id]) {
          setRoadPaths((prev) => ({ ...prev, [route.id]: roadCacheRef.current[cacheKey] }));
        }
        return;
      }

      fetch(`https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`)
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { routes?: Array<{ distance: number; duration: number; geometry?: { coordinates: Array<[number, number]> } }> } | null) => {
          if (cancelled || !json?.routes?.[0]?.geometry?.coordinates) return;
          const r0 = json.routes[0];
          const latLngs = r0.geometry!.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
          roadCacheRef.current[cacheKey] = latLngs;
          setRoadPaths((prev) => ({ ...prev, [route.id]: latLngs }));
          setRoutingDistance((prev) => ({
            ...prev,
            [route.id]: {
              km: Number((r0.distance / 1000).toFixed(1)),
              mins: Math.max(1, Math.round(r0.duration / 60)),
            },
          }));
        })
        .catch(() => {
          // Offline fallback handled cleanly by stop sequence polyline
        });
    });
    return () => {
      cancelled = true;
    };
  }, [visibleRoutes, routes, metaMap]);

  // Compute visible map tiles using CARTO Basemaps API key from env (fallback to OSM if unset)
  const cartoApiKey = (import.meta.env.VITE_CARTO_API_KEY as string | undefined)?.trim() || '';
  const tiles = React.useMemo(() => {
    const minTileX = Math.floor(topLeftX / TILE_SIZE);
    const maxTileX = Math.floor((topLeftX + size.w) / TILE_SIZE);
    const minTileY = Math.floor(topLeftY / TILE_SIZE);
    const maxTileY = Math.floor((topLeftY + size.h) / TILE_SIZE);
    const maxIdx = 2 ** zoom;
    const out: Array<{ key: string; url: string; left: number; top: number }> = [];
    for (let tx = minTileX; tx <= maxTileX; tx += 1) {
      for (let ty = minTileY; ty <= maxTileY; ty += 1) {
        if (ty < 0 || ty >= maxIdx) continue;
        const wrappedX = ((tx % maxIdx) + maxIdx) % maxIdx;
        const url = cartoApiKey
          ? `https://basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${wrappedX}/${ty}.png?key=${encodeURIComponent(cartoApiKey)}`
          : `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`;
        out.push({
          key: `${zoom}-${tx}-${ty}`,
          url,
          left: tx * TILE_SIZE - topLeftX,
          top: ty * TILE_SIZE - topLeftY,
        });
      }
    }
    return out;
  }, [topLeftX, topLeftY, size.w, size.h, zoom, cartoApiKey]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originWorldX: centerWorld.x,
      originWorldY: centerWorld.y,
      moved: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const dr = dragRef.current;
    if (!dr) return;
    const dx = e.clientX - dr.startX;
    const dy = e.clientY - dr.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dr.moved = true;
    const next = worldToLatLng(dr.originWorldX - dx, dr.originWorldY - dy, zoom);
    setCenter(next);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const dr = dragRef.current;
    dragRef.current = null;
    if (!dr || dr.moved || !addStopMode || selectedRouteId === 'ALL') return;
    const rect = mapBoxRef.current?.getBoundingClientRect();
    if (!rect) return;
    const wx = topLeftX + (e.clientX - rect.left);
    const wy = topLeftY + (e.clientY - rect.top);
    const { lat, lng } = worldToLatLng(wx, wy, zoom);

    const routeIdx = routes.findIndex((r) => r.id === selectedRouteId);
    const meta = getRouteMeta(metaMap, selectedRouteId, routeIdx);
    const nextNum = meta.stops.length + 1;
    const newStop: RouteStop = {
      id: `stop-${Date.now()}`,
      name: `${t('Stop', 'स्टॉप')} ${nextNum}`,
      morningTime: '',
      afternoonTime: '',
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
    };
    setAddStopMode(false);
    void onSaveMeta(selectedRouteId, { ...meta, stops: [...meta.stops, newStop] }).then(
      () => toast.success(`${newStop.name} ${t('added to route!', 'मार्ग में जोड़ा गया!')}`),
      () => toast.error(t('Could not save the stop.', 'स्टॉप सहेजा नहीं जा सका।')),
    );
  };

  const selectedRouteObj =
    selectedRouteId === 'ALL' ? null : routes.find((r) => r.id === selectedRouteId) ?? null;
  const selectedRouteIdx = selectedRouteObj
    ? routes.findIndex((r) => r.id === selectedRouteObj.id)
    : 0;
  const selectedMeta = selectedRouteObj
    ? getRouteMeta(metaMap, selectedRouteObj.id, selectedRouteIdx)
    : null;

  if (routes.length === 0) {
    return (
      <div className="flex-1 min-h-0 rounded-[4px] border border-border bg-white p-8 flex items-center justify-center">
        <VFEmptyState
          icon={<Bus className="h-5 w-5" />}
          title={t('No transport routes yet', 'अभी कोई परिवहन मार्ग नहीं है')}
          description={t(
            'Add a route in the Routes & Vehicles tab to plot stops and timings on the map.',
            'मानचित्र पर स्टॉप और समय देखने के लिए पहले मार्ग जोड़ें।',
          )}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
      {/* LEFT SIDEBAR: Route Switcher & Stop Sequence */}
      <div className="lg:col-span-4 xl:col-span-3 min-h-0 rounded-[4px] border border-border bg-white flex flex-col overflow-hidden">
        <div className="px-3 py-2.5 bg-slate-50 border-b border-border flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] font-black uppercase tracking-wider text-foreground">
            {t('Routes', 'मार्ग')} ({routes.length})
          </span>
          <button
            type="button"
            onClick={() => onSelectRoute('ALL')}
            className={cn(
              'h-6 px-2 rounded-[3px] border text-[10px] font-bold cursor-pointer',
              selectedRouteId === 'ALL'
                ? 'bg-secondary text-white border-cyan-950/70'
                : 'bg-white border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {t('All Routes', 'सभी मार्ग')}
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-2.5 space-y-2">
          {routes.map((route, idx) => {
            const color = ROUTE_COLORS[idx % ROUTE_COLORS.length];
            const meta = getRouteMeta(metaMap, route.id, idx);
            const active = selectedRouteId === route.id;
            return (
              <div
                key={route.id}
                className={cn(
                  'rounded-[4px] border transition-colors overflow-hidden',
                  active ? 'border-slate-400 bg-slate-50/70' : 'border-border bg-white hover:bg-slate-50/50',
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelectRoute(route.id)}
                  className="w-full text-left p-2.5 cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: color }} />
                      <span className="text-xs font-black text-foreground truncate">{route.route_name}</span>
                    </span>
                    <VFBadge variant="outline" className="rounded-[3px] font-mono text-[9px] shrink-0">
                      {route.route_code}
                    </VFBadge>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="font-mono truncate">{route.vehicle_number}</span>
                    <span className="font-mono shrink-0">
                      {meta.morningDeparture} · {meta.stops.length} {t('stops', 'स्टॉप')}
                    </span>
                  </div>
                </button>

                {active && (
                  <div className="px-2.5 pb-2.5 pt-1 border-t border-border/70 space-y-1.5">
                    {meta.stops.map((st, sIdx) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setCenter({ lat: st.lat, lng: st.lng });
                          setZoom(15);
                          setActiveStop({ route, stop: st, stopIdx: sIdx, color });
                        }}
                        className="w-full text-left flex items-center justify-between gap-2 px-2 py-1 rounded-[3px] hover:bg-white border border-transparent hover:border-border cursor-pointer text-[11px]"
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className="h-4 w-4 rounded-sm text-white font-mono font-bold text-[9px] flex items-center justify-center shrink-0"
                            style={{ backgroundColor: color }}
                          >
                            {sIdx + 1}
                          </span>
                          <span className="font-semibold text-foreground truncate">{st.name}</span>
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                          {st.morningTime}
                        </span>
                      </button>
                    ))}
                    <div className="flex gap-1.5 pt-1">
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="flex-1 h-7 rounded-[3px] text-[10px] font-bold"
                        leftIcon={<Pencil className="h-3 w-3" />}
                        onClick={() => onEditRoute(route)}
                      >
                        {t('Edit Stops', 'स्टॉप बदलें')}
                      </VFButton>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* RIGHT: INTERACTIVE OPENSTREETMAP CANVAS */}
      <div className="lg:col-span-8 xl:col-span-9 min-h-[400px] rounded-[4px] border border-border bg-white flex flex-col overflow-hidden relative">
        {/* Top Map Controls */}
        <div className="px-3 py-2 bg-white border-b border-border flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 z-10">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="font-bold text-foreground truncate">
              {selectedRouteObj
                ? `${selectedRouteObj.route_name} (${selectedRouteObj.vehicle_number})`
                : t('Bus route map', 'बस मार्ग मानचित्र')}
            </span>
            {selectedRouteObj && routingDistance[selectedRouteObj.id] && (
              <VFBadge variant="outline" className="rounded-[3px] font-mono text-[10px] shrink-0">
                {routingDistance[selectedRouteObj.id].km} km · ~{routingDistance[selectedRouteObj.id].mins} min
              </VFBadge>
            )}
            {selectedMeta && (
              <span className="text-[11px] text-muted-foreground font-mono shrink-0">
                AM {selectedMeta.morningDeparture} · PM {selectedMeta.afternoonDeparture}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {selectedRouteObj && (
              <VFButton
                size="sm"
                variant={addStopMode ? 'primary' : 'outline'}
                className="h-7 rounded-[3px] text-[11px] font-bold"
                leftIcon={<Plus className="h-3 w-3" />}
                onClick={() => setAddStopMode((p) => !p)}
              >
                {addStopMode ? t('Click on Map…', 'मैप पर क्लिक करें…') : t('Add Stop on Map', 'मैप पर स्टॉप जोड़ें')}
              </VFButton>
            )}
            <VFButton
              size="icon"
              variant="outline"
              className="h-7 w-7 rounded-[3px]"
              title={t('Fit Route', 'रूट फ़िट करें')}
              onClick={fitBounds}
            >
              <LocateFixed className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton
              size="icon"
              variant="outline"
              className="h-7 w-7 rounded-[3px]"
              title={t('Zoom Out', 'ज़ूम आउट')}
              onClick={() => setZoom((z) => Math.max(4, z - 1))}
            >
              <Minus className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton
              size="icon"
              variant="outline"
              className="h-7 w-7 rounded-[3px]"
              title={t('Zoom In', 'ज़ूम इन')}
              onClick={() => setZoom((z) => Math.min(18, z + 1))}
            >
              <Plus className="h-3.5 w-3.5" />
            </VFButton>
          </div>
        </div>

        {/* Slippy Tile Viewport */}
        <div
          ref={mapBoxRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onWheel={(e) => {
            e.preventDefault();
            setZoom((z) => Math.max(4, Math.min(18, z + (e.deltaY < 0 ? 1 : -1))));
          }}
          className={cn(
            'relative flex-1 min-h-0 overflow-hidden select-none bg-slate-100',
            addStopMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing',
          )}
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        >
          {/* OpenStreetMap Tiles */}
          {tiles.map((tile) => (
            <img
              key={tile.key}
              src={tile.url}
              alt=""
              draggable={false}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.opacity = '0';
              }}
              style={{ left: tile.left, top: tile.top, width: TILE_SIZE, height: TILE_SIZE }}
              className="absolute pointer-events-none"
            />
          ))}

          {/* Road-Following Route Polylines (OSRM GeoJSON with fallback) */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none">
            {visibleRoutes.map((route) => {
              const idx = routes.findIndex((r) => r.id === route.id);
              const color = ROUTE_COLORS[idx % ROUTE_COLORS.length];
              const meta = getRouteMeta(metaMap, route.id, idx);
              const roadCoords = roadPaths[route.id];
              const latLngList =
                roadCoords && roadCoords.length >= 2
                  ? roadCoords
                  : meta.stops.map((s) => [s.lat, s.lng] as [number, number]);
              if (latLngList.length < 2) return null;
              const points = latLngList
                .map(([lat, lng]) => {
                  const pt = project(lat, lng);
                  return `${pt.x},${pt.y}`;
                })
                .join(' ');
              return (
                <g key={route.id}>
                  <polyline
                    points={points}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={7}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={0.92}
                  />
                  <polyline
                    points={points}
                    fill="none"
                    stroke={color}
                    strokeWidth={4}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={0.95}
                  />
                </g>
              );
            })}
          </svg>

          {/* Stop Markers */}
          {visibleRoutes.map((route) => {
            const idx = routes.findIndex((r) => r.id === route.id);
            const color = ROUTE_COLORS[idx % ROUTE_COLORS.length];
            const meta = getRouteMeta(metaMap, route.id, idx);
            return meta.stops.map((stop, sIdx) => {
              const pt = project(stop.lat, stop.lng);
              if (pt.x < -30 || pt.y < -30 || pt.x > size.w + 30 || pt.y > size.h + 30) {
                return null;
              }
              const isActive = activeStop?.stop.id === stop.id;
              return (
                <button
                  key={`${route.id}-${stop.id}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveStop({ route, stop, stopIdx: sIdx, color });
                  }}
                  style={{ left: pt.x, top: pt.y, backgroundColor: color }}
                  title={`${route.route_code} · ${stop.name} (${stop.morningTime})`}
                  className={cn(
                    'absolute -translate-x-1/2 -translate-y-1/2 h-7 min-w-7 px-1 rounded-[4px] border-2 border-white text-white font-mono text-[11px] font-black shadow-md flex items-center justify-center cursor-pointer transition-transform hover:scale-110',
                    isActive && 'scale-125',
                  )}
                >
                  {sIdx + 1}
                </button>
              );
            });
          })}

          {/* Selected Stop Detail Card */}
          {activeStop && (
            <div className="absolute bottom-3 left-3 z-20 w-72 max-w-[calc(100%-24px)] rounded-[4px] border border-border bg-white shadow-lg p-3 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-4 w-4 rounded-[3px] text-white font-mono font-bold text-[10px] flex items-center justify-center shrink-0"
                      style={{ backgroundColor: activeStop.color }}
                    >
                      {activeStop.stopIdx + 1}
                    </span>
                    <p className="font-black text-foreground truncate">{activeStop.stop.name}</p>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                    {activeStop.route.route_name} · {activeStop.route.vehicle_number}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveStop(null)}
                  className="h-6 w-6 rounded-[3px] hover:bg-slate-100 flex items-center justify-center text-muted-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-border text-[11px]">
                <div className="flex items-center gap-1">
                  <Clock className="h-3 w-3 text-emerald-700" />
                  <span>AM: <strong className="font-mono">{activeStop.stop.morningTime}</strong></span>
                </div>
                <div className="flex items-center gap-1">
                  <Clock className="h-3 w-3 text-orange-700" />
                  <span>PM: <strong className="font-mono">{activeStop.stop.afternoonTime}</strong></span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border">
                <span className="truncate">{activeStop.route.driver_name}</span>
                {activeStop.route.driver_phone && (
                  <a
                    href={`tel:${activeStop.route.driver_phone}`}
                    className="inline-flex items-center gap-1 font-mono text-primary hover:underline shrink-0"
                  >
                    <Phone className="h-3 w-3" />
                    {activeStop.route.driver_phone}
                  </a>
                )}
              </div>
              <p className="text-[10px] font-mono text-muted-foreground">
                {activeStop.stop.lat.toFixed(5)}, {activeStop.stop.lng.toFixed(5)}
              </p>
            </div>
          )}

          {/* Attribution */}
          <div className="absolute bottom-1 right-2 px-1.5 py-0.5 rounded-[2px] bg-white/85 text-[9px] text-slate-600 pointer-events-none">
            © OpenStreetMap · CARTO · OSRM Road Routing
          </div>
        </div>
      </div>
    </div>
  );
}
