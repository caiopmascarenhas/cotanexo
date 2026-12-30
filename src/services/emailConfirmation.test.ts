import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {confirmEmailCode,pendingEmailConfirmation,rememberEmailConfirmation,signUpForConfirmation} from "./emailConfirmation";
import type {Session,User} from "@supabase/supabase-js";

const user={id:"test-user"} as User;
const session={user} as Session;
const input={email:" test@example.test ",password:"test-password",nickname:" Teste ",redirectTo:"https://example.test/app/"};
let storage:Map<string,string>;
beforeEach(()=>{
 storage=new Map();
 vi.stubGlobal("sessionStorage",{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value),removeItem:(key:string)=>storage.delete(key)});
});
afterEach(()=>vi.unstubAllGlobals());

describe("confirmation after sign-up",()=>{
 it("opens the OTP step when Supabase created the user but no session exists",async()=>{
  const signUp=vi.fn(async()=>({data:{user,session:null},error:null}));
  expect(await signUpForConfirmation({signUp},input)).toEqual({awaitingCode:true,email:"test@example.test"});
  expect(signUp).toHaveBeenCalledWith({email:"test@example.test",password:input.password,options:{emailRedirectTo:input.redirectTo,data:{nickname:"Teste"}}});
  expect(pendingEmailConfirmation()).toBe("test@example.test");
  expect([...storage.values()]).toEqual(["test@example.test"]);
 });
 it("does not request a code if the signup already returned an authenticated session",async()=>{
  rememberEmailConfirmation("old@example.test");
  const signUp=vi.fn(async()=>({data:{user,session},error:null}));
  expect((await signUpForConfirmation({signUp},input)).awaitingCode).toBe(false);
  expect(pendingEmailConfirmation()).toBe("");
 });
 it("verifies the signup OTP with the same e-mail and clears the pending step only after success",async()=>{
  rememberEmailConfirmation(input.email);
  const verifyOtp=vi.fn(async()=>({data:{user,session},error:null}));
  expect(await confirmEmailCode({verifyOtp},input.email," 012345 ")).toEqual({authenticated:true});
  expect(verifyOtp).toHaveBeenCalledWith({email:"test@example.test",token:"012345",type:"email"});
  expect(pendingEmailConfirmation()).toBe("");
 });
 it("preserves the confirmation screen after rejected or expired OTP",async()=>{
  rememberEmailConfirmation(input.email);
  const verifyOtp=vi.fn().mockResolvedValue({data:{user:null,session:null},error:{code:"otp_expired"}});
  await expect(confirmEmailCode({verifyOtp},input.email,"123456")).rejects.toMatchObject({code:"otp_expired"});
  expect(pendingEmailConfirmation()).toBe("test@example.test");
 });
 it("does not open verification on a signup error",async()=>{
  const signUp=vi.fn().mockResolvedValue({data:{user:null,session:null},error:{code:"over_email_send_rate_limit"}});
  await expect(signUpForConfirmation({signUp},input)).rejects.toMatchObject({code:"over_email_send_rate_limit"});
  expect(pendingEmailConfirmation()).toBe("");
 });
});
