import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { Brand } from '@/components/Brand';
import { ShopDashboard } from '@/components/ShopDashboard';
import { usePageMeta } from '@/hooks/use-page-meta';
import { useSession } from '@/hooks/use-session';
import { supabase } from '@/integrations/supabase/client';
import { customerShellCopy as copy } from '@/lib/barberly';
export default function Barbers(){usePageMeta({title:'Barberly — Your account',description:'Explore the customer and barber dashboards coming to Barberly.',ogTitle:'Your Barberly',ogDescription:'Your next great haircut starts here.'});const session=useSession();const [notice,setNotice]=useState('');
async function signOut(){setNotice('');const {error}=await supabase.auth.signOut();if(error)setNotice(error.message);}
if(session===undefined)return null;
if(session===null)return <Navigate to="/login" replace/>;
// Users can edit their own metadata, so the role only picks the view here. Database policies
// check who owns each shop; never authorize with the role.
const shop=session.user.user_metadata['role']==='shop';return <div className="shell-page"><header className="navbar page-width"><Brand/><div className="shell-user"><span>Hi {session.user.email}</span>{shop&&<span className="barber-tag">barber</span>}<button type="button" className="pill outline" onClick={()=>void signOut()}>Sign Out</button></div></header>{notice&&<p role="status" className="form-notice page-width">{notice}</p>}{shop?<ShopDashboard ownerId={session.user.id}/>:<main className="shell-content"><span className="eyebrow">YOUR BARBERLY, COMING TO LIFE</span><div className="shell-icon"><CalendarDays size={40} strokeWidth={1.2}/></div><h1>{copy.title}</h1><p className="shell-chinese">{copy.chinese}</p><p>{copy.english}</p><Link to="/" className="text-link">Back to Barberly</Link></main>}<footer className="account-footer">© 2026 Barberly</footer></div>}
