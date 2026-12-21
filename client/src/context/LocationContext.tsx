import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Place } from '../lib/types';

// The place the user is "looking at": drives weather, nearby hazards and area risk.
const DEFAULT: Place = { name: 'Bengaluru', detail: 'Default area', lat: 12.9716, lng: 77.5946 };
const KEY = 'rakshak.place';

interface LocState {
  place: Place;
  setPlace: (p: Place) => void;
  locating: boolean;
  gpsError: string | null;
  locate: () => Promise<Place | null>;
  isDefault: boolean;
}
const Ctx = createContext<LocState | null>(null);

export function getCurrentPosition(): Promise<{ lat: number; lng: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('This browser does not support location access.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? 'Location permission was denied. Allow it in your browser settings, or search for a place instead.' : e.code === e.TIMEOUT ? 'Getting your location timed out. Try again.' : 'Your location is unavailable right now.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const [place, setPlaceState] = useState<Place>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) || '') as Place; } catch { return DEFAULT; }
  });
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/config').then((r) => r.json()).then((c) => {
      if (c?.defaultCenter && !localStorage.getItem(KEY)) setPlaceState((p) => (p === DEFAULT ? { ...DEFAULT, lat: c.defaultCenter.lat, lng: c.defaultCenter.lng } : p));
    }).catch(() => {});
  }, []);

  const setPlace = useCallback((p: Place) => {
    setPlaceState(p);
    localStorage.setItem(KEY, JSON.stringify(p));
  }, []);

  const locate = useCallback(async () => {
    setLocating(true);
    setGpsError(null);
    try {
      const pos = await getCurrentPosition();
      const p: Place = { name: 'Current location', detail: `±${Math.round(pos.accuracy)} m`, lat: pos.lat, lng: pos.lng };
      setPlace(p);
      return p;
    } catch (e) {
      setGpsError((e as Error).message);
      return null;
    } finally {
      setLocating(false);
    }
  }, [setPlace]);

  return <Ctx.Provider value={{ place, setPlace, locating, gpsError, locate, isDefault: place.detail === 'Default area' }}>{children}</Ctx.Provider>;
}

export function useLocationCtx() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLocationCtx outside LocationProvider');
  return c;
}
