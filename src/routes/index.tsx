import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Search, ArrowUpRight, BadgeCheck, CalendarCheck, ShieldCheck, Star, MapPin, Scissors, Sparkles } from 'lucide-react';
import { Brand } from '@/components/Brand';
import { filterBarbers, services, barbers } from '@/lib/barberly';
import man from '@/assets/hero-man.asset.json';
import woman from '@/assets/hero-woman.asset.json';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
export const Route = createFileRoute('/')({
 validateSearch: (s: Record<string, unknown>): { q?: string; service?: string } => ({ ...(typeof s['q'] === 'string' ? {q:s['q']} : {}), ...(typeof s['service'] === 'string' ? {service:s['service']} : {}) }),
 head: () => ({meta:[{title:'Barberly — Find your stylist. Find your confidence.'},{name:'description',content:'Discover exceptional barbers and hair stylists. Your next great look starts with the right person.'},{property:'og:title',content:'Barberly — Your next great look'},{property:'og:description',content:'Find your stylist. Find your confidence.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),
 component: Landing,
});
function Landing() {
 const {q = '', service = 'All'} = Route.useSearch();
 const navigate = Route.useNavigate();
 const [draft, setDraft] = useState(q);
 const [selected,setSelected] = useState<(typeof barbers)[number] | null>(null);
 const [ready,setReady] = useState(false);
 useEffect(()=>setReady(true),[]);
 useEffect(()=>setDraft(q),[q]);
 const results=filterBarbers(q,service);
 function search(e: React.FormEvent) {e.preventDefault(); void navigate({search:{q:draft,service}}); document.getElementById('popular')?.scrollIntoView({behavior:'smooth',block:'start'});}
 return <div className="landing">
 <header className="navbar page-width"><Brand/><form className="nav-search" onSubmit={search}><Search size={17}/><input aria-label="Search barbers" placeholder="Search for a stylist…" value={draft} onChange={e=>setDraft(e.target.value)}/></form><Link to="/login" className="pill primary-pill">Login <ArrowUpRight size={15}/></Link></header>
 <main>
 <section className="hero page-width">
 <div className="hero-photo photo-left"><img src={man.url} alt="Textured waves and a precision taper haircut" fetchPriority="high"/><div className="photo-caption"><Scissors size={15}/> A cut above the ordinary</div></div>
 <div className="hero-center fade-in"><span className="eyebrow"><span/> New Look</span><h1>Style with<br/><em>Confident</em><br/>Hair</h1><p>Find your stylist. Find your confidence.<br/>A great look starts with the right person.</p><form className="hero-search" onSubmit={search}><Search size={20}/><input aria-label="Find your stylist or search a style" placeholder="Find your stylist or search a style" value={draft} onChange={e=>setDraft(e.target.value)}/><button aria-label="Find barbers" className="search-submit" disabled={!ready}><ArrowUpRight size={21}/></button></form><div className="filter-chips" aria-label="Service filters">{services.map(s=><button key={s} className={service===s?'chip active':'chip'} aria-pressed={service===s} onClick={()=>void navigate({search:{q,service:s}})}>{s}</button>)}</div><div className="hero-note"><Sparkles size={13}/> Good hair days, made simple.</div></div>
 <div className="hero-photo photo-right"><img src={woman.url} alt="Glossy dark bob styled in soft waves" fetchPriority="high"/><div className="photo-caption"><Sparkles size={15}/> Your look. Your kind of stylist.</div></div>
 </section>
 <section className="trust page-width" aria-label="Salon inspiration"><p>GOOD COMPANY. GREAT HAIR.</p><div className="trust-logos"><span className="logo-serif">AVEDA</span><span className="logo-spaced">KEVIN.MURPHY</span><span className="logo-serif logo-davines">davines</span><span className="logo-ouai">OUAI</span><span className="logo-serif">KÉRASTASE<small>PARIS</small></span></div><span className="sample-partners">Illustrative brand strip · no partnerships implied</span></section>
 <section className="experience page-width"><div className="section-heading"><span className="eyebrow small">A LITTLE LESS EFFORT. A LOT MORE STYLE.</span><h2>Best booking experience</h2></div><div className="features">{[{icon:BadgeCheck,label:'Verified Barbers',text:'Great hands. Exceptional talent.'},{icon:CalendarCheck,label:'Instant Booking',text:'Your time, beautifully respected.'},{icon:ShieldCheck,label:'Secure Payment',text:'Peace of mind, from start to finish.'},{icon:Star,label:'Top-Rated Styles',text:'Loved looks. Real recommendations.'}].map(f=><div className="feature" key={f.label}><div className="feature-icon"><f.icon size={25} strokeWidth={1.4}/></div><h3>{f.label}</h3><p>{f.text}</p></div>)}</div><p className="preview-caption">A glimpse of what’s coming. Booking and payments arrive in a later milestone.</p></section>
 <section className="popular page-width" id="popular"><div className="popular-heading"><div><span className="eyebrow small">THE PEOPLE BEHIND YOUR NEXT LOOK</span><h2>Popular<span className="heading-star">✳</span></h2></div><p>A few favorites, for a fresh start.</p></div><div className="barber-grid">{results.map(b=><button className="barber-card" key={b.name} onClick={()=>setSelected(b)} aria-label={`View ${b.name}`}><div className="card-photo"><img src={b.image} alt={`${b.name}, featured barber`} loading="lazy"/><span className="popular-badge"><Star size={11} fill="currentColor"/> Popular</span><span className="card-arrow"><ArrowUpRight size={18}/></span></div><div className="card-body"><h3>{b.name}<BadgeCheck size={16}/></h3><p className="shop-name">{b.shop}</p><p className="location"><MapPin size={12}/>{b.location}</p><div className="service-tags">{b.services.map(s=><span key={s}>{s}</span>)}</div><div className="card-bottom"><span><Star className="rating-star" size={13} fill="currentColor"/> <strong>{b.rating}</strong> <span className="review-count">({b.reviews} reviews)</span></span><span className="price">from <strong>${b.price}</strong></span></div></div></button>)}</div>{results.length===0&&<div className="empty-results"><Scissors size={30}/><h3>No matches just yet</h3><p>Try another name, location, or service.</p><button className="pill primary-pill" onClick={()=>void navigate({search:{}})}>Clear filters</button></div>}<p className="preview-caption">Meet our example barbers. Profiles, reviews and prices are illustrative.</p></section>
 </main><footer className="footer page-width"><Brand/><p>Good hair. Good company.</p><span>© 2026 Barberly</span></footer>
 <Dialog open={!!selected} onOpenChange={open=>!open&&setSelected(null)}><DialogContent className="rounded-2xl"><DialogTitle className="dialog-heading">{selected?.name}</DialogTitle><DialogDescription>This is a sample barber profile. Full profiles and online booking arrive in the next milestone.</DialogDescription><div className="dialog-details"><Scissors size={24}/><p>Your next great look is coming soon.</p></div><Link to="/barbers" className="pill primary-pill">Explore the app preview <ArrowUpRight size={16}/></Link></DialogContent></Dialog>
 </div>;
}
