// Public demo accounts. These credentials are intentionally published (README,
// login page) so anyone can explore the app. They only work while DEMO_MODE is on,
// and they cannot change their password or be promoted/deactivated.
export const DEMO_ACCOUNTS = [
  {
    key: 'citizen',
    role: 'citizen',
    name: 'Ananya Rao',
    email: 'citizen@demo.rakshak.app',
    password: 'Citizen@2026',
    city: 'Bengaluru',
    description: 'Report hazards, plan routes, track your reports and get alerts.',
  },
  {
    key: 'admin',
    role: 'admin',
    name: 'Vikram Shetty',
    email: 'admin@demo.rakshak.app',
    password: 'Admin@2026',
    city: 'Bengaluru',
    description: 'Everything a citizen can do, plus verifying reports and managing users.',
  },
];

// Demo incidents (by title) that belong to the demo citizen, so "My reports" has history.
export const CITIZEN_REPORT_TITLES = [
  'Cluster of deep potholes on ORR Bellandur',
  'Road surface caved in near KR Puram',
  'Underpass waterlogging near Majestic',
  'Flooding on Sarjapur Road',
  'Reported pothole on Old Airport Road',
  'Branch fallen on Bannerghatta Road',
];

export const CITIZEN_SAVED_PLACES = [
  { label: 'Home', address: 'Koramangala 4th Block, Bengaluru', latitude: 12.9339, longitude: 77.6268 },
  { label: 'Office', address: 'Bellandur, Outer Ring Road, Bengaluru', latitude: 12.9258, longitude: 77.6766 },
];
