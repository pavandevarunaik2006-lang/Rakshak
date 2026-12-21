export type Role = 'citizen' | 'admin';
export type Category = 'flooding' | 'waterlogging' | 'landslide' | 'pothole' | 'road_damage' | 'fallen_tree' | 'traffic_obstruction' | 'other';
export type Severity = 'low' | 'moderate' | 'high' | 'critical';
export type Status = 'pending' | 'verified' | 'in_progress' | 'resolved' | 'rejected';
export type RiskCategory = 'low' | 'moderate' | 'high' | 'critical';

export interface User { id: number; name: string; email: string; role: Role; phone: string | null; city: string | null; isDemo?: boolean; createdAt: string }

export interface Incident {
  id: number; title: string; category: Category; description: string; severity: Severity; status: Status;
  latitude: number; longitude: number; address: string | null; occurredAt: string; createdAt: string; updatedAt: string;
  verifiedAt: string | null; resolvedAt: string | null; isDemo: boolean; reporterId: number | null; reporterName: string;
  imageUrl: string | null; imageCount: number;
  images?: { id: number; url: string; name: string }[];
  updates?: { id: number; oldStatus: Status | null; newStatus: Status; note: string | null; createdAt: string; by: string | null; byRole: Role | null }[];
  distanceM?: number;
}

export interface RouteHazard extends Incident { distanceFromRouteM: number; alongRouteM: number; proximity: 'on' | 'near'; road: string }

export interface RiskFactor { key: string; label: string; points: number; max: number; detail: string; unavailable?: boolean }
export interface RiskResult {
  score: number; category: RiskCategory; factors: RiskFactor[]; updatedAt: string;
  method: { id: string; label: string; isMachineLearning: boolean };
  verifiedCount: number; unverifiedCount: number;
}

export interface PlannedRoute {
  index: number; summary: string; distanceM: number; durationS: number; geometry: [number, number][];
  steps: { instruction: string; distanceM: number; durationS: number; road: string; location: [number, number]; type: string }[];
  hazards: RouteHazard[];
  affectedSegments: { road: string; fromM: number; toM: number; hazards: number; worst: Severity }[];
  counts: { total: number; onRoute: number; verified: number; unverified: number; critical: number };
  risk: RiskResult; isFastest: boolean; isRecommended: boolean;
}

export interface Place { name: string; detail?: string; lat: number; lng: number }
export interface GeoResult extends Place { id: string; type?: string }

export interface Weather {
  provider: string; location: { lat: number; lng: number; timezone: string }; fetchedAt: string; observedAt: string;
  current: { temperature: number; apparentTemperature: number; humidity: number; precipitation: number; rain: number; windSpeed: number; windGusts: number; weatherCode: number; condition: string; isDay: boolean };
  rainPast24h: number; rainNext24h: number; rainPast24hCategory: string; rainNext24hCategory: string;
  hourly: { time: number; precipitation: number; probability: number; temperature: number }[];
  daily: { date: string; weatherCode: number; condition: string; tempMax: number; tempMin: number; precipitation: number; probability: number; windMax: number }[];
  advisories: { level: RiskCategory; title: string; detail: string }[];
  advisoryNote: string;
}

export interface Notification { id: number; type: string; title: string; message: string; incidentId: number | null; isRead: boolean; createdAt: string }
export interface SavedLocation { id: number; label: string; address: string | null; latitude: number; longitude: number }
