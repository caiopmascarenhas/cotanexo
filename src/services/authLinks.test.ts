import {describe,it,expect} from "vitest";
import {authLinkState,authErrorMessage} from "./authLinks";
describe("auth links",()=>{
  it("recognizes recovery and expired email links without exposing the token",()=>{
    expect(authLinkState("https://example.test/cotanexo/#type=recovery&access_token=secret")).toEqual({recovery:true,error:null});
    expect(authLinkState("https://example.test/cotanexo/#error_code=otp_expired")).toEqual({recovery:false,error:"otp_expired"});
  });
  it("provides usable error messages",()=>{
    expect(authErrorMessage({code:"email_not_confirmed"})).toBe("Confirme seu e-mail antes de entrar.");
    expect(authErrorMessage({code:"otp_expired"})).toBe("O código ou link expirou. Solicite outro.");
  });
});
