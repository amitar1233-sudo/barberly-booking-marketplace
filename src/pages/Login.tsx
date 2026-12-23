import { Link, Navigate } from 'react-router-dom';
import { useState } from 'react';
import { ArrowUpRight, ArrowLeft, Eye, EyeOff, Scissors } from 'lucide-react';
import { Brand } from '@/components/Brand';
import { usePageMeta } from '@/hooks/use-page-meta';
import { useSession } from '@/hooks/use-session';
import { supabase } from '@/integrations/supabase/client';
import type { Role } from '@/lib/barberly';
export default function Login(){usePageMeta({title:'Join Barberly — Sign in or sign up',description:'Your next great look starts here. Sign in or create a customer or barber account.',ogTitle:'Join Barberly',ogDescription:'A little confidence starts with a great connection.'});const [signup,setSignup]=useState(false);const [role,setRole]=useState<Role>('customer');const [visible,setVisible]=useState(false);const [notice,setNotice]=useState('');const [pending,setPending]=useState(false);const session=useSession();
async function submit(e:React.FormEvent<HTMLFormElement>){
 e.preventDefault();setNotice('');setPending(true);
 const form=new FormData(e.currentTarget);const email=String(form.get('email')).trim();const password=String(form.get('password'));
 const {data,error}=signup
  ?await supabase.auth.signUp({email,password,options:{data:{role},emailRedirectTo:`${window.location.origin}/barbers`}})
  :await supabase.auth.signInWithPassword({email,password});
 setPending(false);
 if(error)setNotice(error.message);
 // No session after sign-up means the Supabase project requires email confirmation.
 else if(!data.session)setNotice('Check your email for a confirmation link to finish signing up. Already have an account? Sign in instead.');
}
if(session)return <Navigate to="/barbers" replace/>;
return <div className="account-page"><header className="navbar page-width"><Brand/><Link to="/" className="back-link"><ArrowLeft size={16}/> Back to Barberly</Link></header><main className="account-layout page-width"><div className="account-photo"><img src="/images/hero-woman.png" alt="An effortlessly styled bob"/><div className="account-photo-copy"><span className="eyebrow">YOUR NEXT CHAPTER</span><h2>Good hair.<br/>Great confidence.</h2></div></div><section className="account-form"><span className="eyebrow"><Scissors size={15}/> A CUT ABOVE</span><h1>{signup?'Find your people.':'Welcome back.'}</h1><p>{signup?'A fresh look. A new connection. Start here.':'A little confidence starts with a great connection.'}</p><div className="account-tabs"><button className={!signup?'active':''} onClick={()=>{setSignup(false);setNotice('')}}>Sign In</button><button className={signup?'active':''} onClick={()=>{setSignup(true);setNotice('')}}>Sign Up</button></div><form onSubmit={e=>void submit(e)}>{signup&&<div className="role-section"><span>I’m joining as a</span><div className="role-toggle" role="group" aria-label="Account role"><button type="button" aria-pressed={role==='customer'} className={role==='customer'?'active':''} onClick={()=>setRole('customer')}>Customer</button><button type="button" aria-pressed={role==='shop'} className={role==='shop'?'active':''} onClick={()=>setRole('shop')}>Barber</button></div></div>}<label htmlFor="email">Email address</label><input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required/><label htmlFor="password">Password</label><div className="password-field"><input id="password" name="password" type={visible?'text':'password'} placeholder="At least 8 characters" minLength={8} autoComplete={signup?'new-password':'current-password'} required/><button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div><button className="pill primary-pill form-submit" type="submit" disabled={pending}>{signup?'Create account':'Sign in'} <ArrowUpRight size={17}/></button>{notice&&<p role="status" className="form-notice">{notice}</p>}</form></section></main><footer className="account-footer">© 2026 Barberly</footer></div>}
