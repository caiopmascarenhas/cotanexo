import type {SupabaseClient} from "@supabase/supabase-js";
import {normalizeNickname} from "../domain/accountProfile";

type EmailAuth=Pick<SupabaseClient["auth"],"signUp"|"verifyOtp">;
const pendingKey="cotanexo:pending-email-confirmation";

// Only the address is retained for the current tab, so refreshing the page
// does not lose the confirmation screen. Never persist the password or OTP.
export function pendingEmailConfirmation():string{
 try{return sessionStorage.getItem(pendingKey)??"";}catch{return "";}
}
export function rememberEmailConfirmation(email:string){
 try{if(email.trim())sessionStorage.setItem(pendingKey,email.trim());else sessionStorage.removeItem(pendingKey);}catch{}
}
export async function signUpForConfirmation(auth:Pick<EmailAuth,"signUp">,{email,password,nickname,redirectTo}:{email:string;password:string;nickname:string;redirectTo:string}){
 const address=email.trim();
 const {data,error}=await auth.signUp({email:address,password,options:{emailRedirectTo:redirectTo,data:{nickname:normalizeNickname(nickname)}}});
 if(error)throw error;
 const awaitingCode=!data.session;
 rememberEmailConfirmation(awaitingCode?address:"");
 return {awaitingCode,email:address};
}
export async function confirmEmailCode(auth:Pick<EmailAuth,"verifyOtp">,email:string,code:string){
 const {data,error}=await auth.verifyOtp({email:email.trim(),token:code.trim(),type:"email"});
 if(error)throw error;
 rememberEmailConfirmation("");
 return {authenticated:!!data.session};
}
