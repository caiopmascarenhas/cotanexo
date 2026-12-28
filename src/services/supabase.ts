import {authLinkState} from "./authLinks";
import {createClient} from "@supabase/supabase-js";
// The project URL and publishable key identify the browser client, not a privileged role.
// Access is controlled by server-side RLS. Never put a secret or service-role key here.
const url=import.meta.env.VITE_SUPABASE_URL || "https://ovwspvoxfcxvgwqorroq.supabase.co";
const publicKey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_Hc0N0kBG04mg531Wds_jrQ_9Lm0P2ZA";
export const initialAuthLink=typeof location!=="undefined"?authLinkState(location.href):{recovery:false,error:null};
export const recoveryLink=initialAuthLink.recovery;
export const supabase=typeof window!=="undefined"?createClient(url,publicKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):undefined;
export const authReturnUrl=()=>new URL(import.meta.env.BASE_URL,location.origin).href;
