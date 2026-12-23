export type Role = 'customer' | 'shop';
export const services = ['All', 'Cut', 'Color', 'Perm', 'Beard'] as const;
export const barbers = [
 { name: 'Marco Bennett', shop: 'The Gentlemen’s Room', location: 'Brooklyn, NY', services: ['Cut', 'Beard'], rating: '4.9', reviews: 128, price: 35, image: '/images/marco.webp' },
 { name: 'Elena Carter', shop: 'Studio & Strand', location: 'Manhattan, NY', services: ['Cut', 'Color'], rating: '4.9', reviews: 96, price: 50, image: '/images/elena.webp' },
 { name: 'James Wright', shop: 'The Modern Barber', location: 'Brooklyn, NY', services: ['Cut', 'Beard'], rating: '4.8', reviews: 214, price: 30, image: '/images/james.webp' },
 { name: 'Kai Morgan', shop: 'Atelier Hair Studio', location: 'Queens, NY', services: ['Cut', 'Color', 'Perm'], rating: '4.9', reviews: 87, price: 45, image: '/images/kai.webp' },
];
export function filterBarbers(query: string, service: string) {
 const q = query.trim().toLowerCase();
 return barbers.filter(b => (service === 'All' || b.services.includes(service)) && [b.name,b.shop,b.location,...b.services].join(' ').toLowerCase().includes(q));
}
export function shellCopy(role: Role) {
 return role === 'shop' ? { title: 'A new chapter for your craft.', chinese: '理髮師後台即將上線 — 下一個里程碑會加上個人檔案、服務項目與排班管理。', english: 'Your barber dashboard is coming soon — profile, services & schedule arrive in the next milestone.' } : { title: 'Your next great haircut starts here.', chinese: '附近的理髮師即將上線 — 下一個里程碑會加上瀏覽與預約功能。', english: 'Barbers near you are coming soon — browse & booking arrive in the next milestone.' };
}
