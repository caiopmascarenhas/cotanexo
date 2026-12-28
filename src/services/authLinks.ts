export function authLinkState(url:string){
  const {search,hash}=new URL(url);
  const query=new URLSearchParams(search),fragment=new URLSearchParams(hash.slice(1));
  return {
    recovery:(fragment.get("type")??query.get("type"))==="recovery",
    error:fragment.get("error_code")??query.get("error_code")??fragment.get("error")??query.get("error"),
  };
}
export function authErrorMessage(error:unknown){
  const code=(error as {code?:string}|null)?.code;
  switch(code){
    case "invalid_credentials":return "E-mail ou senha incorretos.";
    case "email_not_confirmed":return "Confirme seu e-mail antes de entrar.";
    case "otp_expired":return "O código ou link expirou. Solicite outro.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":return "Aguarde alguns instantes antes de solicitar novamente.";
    case "weak_password":return "Escolha uma senha mais forte.";
    default:return "Não foi possível concluir. Confira os dados e tente novamente.";
  }
}
