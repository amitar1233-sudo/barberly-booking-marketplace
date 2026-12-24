import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';
import { AdminDashboard } from '@/components/AdminDashboard';
import { Brand } from '@/components/Brand';
import { CustomerDashboard } from '@/components/CustomerDashboard';
import { ShopDashboard } from '@/components/ShopDashboard';
import { usePageMeta } from '@/hooks/use-page-meta';
import { useSession } from '@/hooks/use-session';
import { supabase } from '@/integrations/supabase/client';
import { fetchIsAdmin } from '@/lib/payout';
export default function Barbers(){usePageMeta({title:'Barberly — Your account',description:'Book a barber, or manage your shop on Barberly.',ogTitle:'Your Barberly',ogDescription:'Your next great haircut starts here.'});const session=useSession();const [notice,setNotice]=useState('');
const userId=session?.user.id;const admin=useQuery({queryKey:['is-admin',userId],queryFn:fetchIsAdmin,enabled:!!userId,retry:false,staleTime:Infinity});
async function signOut(){setNotice('');const {error}=await supabase.auth.signOut();if(error)setNotice(error.message);}
if(session===undefined)return null;
if(session===null)return <Navigate to="/login" replace/>;
// Wait for the answer, so an admin never sees the customer view flash by. If the check fails, fall back to the normal view.
if(admin.isPending)return null;
// Users can edit their own metadata, so the role only picks the view here. Database policies
// check who owns each shop; never authorize with the role.
const isAdmin=admin.data===true;const shop=!isAdmin&&session.user.user_metadata['role']==='shop';return <div className="shell-page"><header className="navbar page-width"><Brand/><div className="shell-user"><span>Hi {session.user.email}</span>{isAdmin&&<span className="barber-tag">admin</span>}{shop&&<span className="barber-tag">barber</span>}<button type="button" className="pill outline" onClick={()=>void signOut()}>Sign Out</button></div></header>{notice&&<p role="status" className="form-notice page-width">{notice}</p>}{isAdmin?<AdminDashboard/>:shop?<ShopDashboard ownerId={session.user.id}/>:<CustomerDashboard customerId={session.user.id}/>}<footer className="account-footer">© 2026 Barberly</footer></div>}
