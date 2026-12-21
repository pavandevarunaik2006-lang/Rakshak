import { CloudRain, Waves, Mountain, CircleDot, Construction, TreePine, TrafficCone, Siren, type LucideIcon } from 'lucide-react';
import type { Category, Severity, Status, RiskCategory } from './types';

export const CATEGORIES: Record<Category, { label: string; icon: LucideIcon; color: string; hint: string }> = {
  flooding: { label: 'Flooding', icon: Waves, color: '#3b82f6', hint: 'Water flowing across or submerging the road' },
  waterlogging: { label: 'Waterlogging', icon: CloudRain, color: '#06b6d4', hint: 'Standing water that slows or stalls vehicles' },
  landslide: { label: 'Landslide', icon: Mountain, color: '#a16207', hint: 'Soil, rock or debris on the road' },
  pothole: { label: 'Pothole', icon: CircleDot, color: '#a855f7', hint: 'Holes or craters in the road surface' },
  road_damage: { label: 'Road damage', icon: Construction, color: '#f59e0b', hint: 'Cracks, cave-ins, broken edges' },
  fallen_tree: { label: 'Fallen tree', icon: TreePine, color: '#16a34a', hint: 'Trees or branches blocking the way' },
  traffic_obstruction: { label: 'Traffic obstruction', icon: TrafficCone, color: '#f43f5e', hint: 'Breakdowns, accidents or blockages' },
  other: { label: 'Other emergency', icon: Siren, color: '#94a3b8', hint: 'Anything else that makes the road unsafe' },
};
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[];

export const SEVERITIES: Record<Severity, { label: string; color: string; text: string; bg: string; ring: string }> = {
  low: { label: 'Low', color: '#22c55e', text: 'text-risk-low', bg: 'bg-risk-low/12', ring: 'ring-risk-low/30' },
  moderate: { label: 'Moderate', color: '#eab308', text: 'text-risk-moderate', bg: 'bg-risk-moderate/12', ring: 'ring-risk-moderate/30' },
  high: { label: 'High', color: '#f97316', text: 'text-risk-high', bg: 'bg-risk-high/12', ring: 'ring-risk-high/30' },
  critical: { label: 'Critical', color: '#ef4444', text: 'text-risk-critical', bg: 'bg-risk-critical/12', ring: 'ring-risk-critical/30' },
};
export const SEVERITY_KEYS = Object.keys(SEVERITIES) as Severity[];
export const RISK = SEVERITIES as Record<RiskCategory, (typeof SEVERITIES)[Severity]>;

export const STATUSES: Record<Status, { label: string; tone: 'amber' | 'blue' | 'violet' | 'green' | 'gray' }> = {
  pending: { label: 'Pending verification', tone: 'amber' },
  verified: { label: 'Verified', tone: 'blue' },
  in_progress: { label: 'In progress', tone: 'violet' },
  resolved: { label: 'Resolved', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'gray' },
};
export const STATUS_KEYS = Object.keys(STATUSES) as Status[];
