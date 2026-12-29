// Only suggest names in recognizable participant lists/fields, not arbitrary
// text from receipts. Names are candidates and never become members on sight.
export const participantNameKey=(name:string)=>name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toLowerCase();
const nonName=/^(?:nome(?: completo| do participante)?|participantes?|cotistas?|integrantes?|apostadores?|members?|participants?|nombres?|nombre|name|total|subtotal|valor|cotas?|pag(?:o|amento|amentos)|pendente|confirmado|sim|não|nao|yes|no|paid|unpaid|lista|resumo|geral|jogos?|apostas?|bol[aã]o|planilha|sheet|concurso|resultado|caixa|loterias?|mega[ -]?sena|mega da virada|lotof[aá]cil|lotomania|quina|timemania|dupla sena|dia de sorte|super sete|federal|loteca|milion[aá]ria)$/i;
const metadata=/\b(?:concurso|sorteio|dezenas|comprovante|recibo|loterias?|caixa|cpf|cnpj|c[oó]digo|autentica[cç][aã]o|validade|telefone|e-?mail|total|subtotal|valor|cotas?|pagamento|data|hora|modalidade|ag[eê]ncia|terminal|n[uú]mero|resultado|pr[eê]mio|assinatura|organizador|respons[aá]vel|benefici[aá]rio|endere[cç]o|cliente|apostador)\b/i;
export function isCandidateName(name:string){
 const s=name.trim();
 return s.length>=2&&s.length<=100&&/^[\p{L}][\p{L} .’'-]*$/u.test(s)&&s.split(/\s+/).length<=8&&!nonName.test(s)&&!metadata.test(s);
}
export function uniqueParticipantNames(names:readonly string[], existing:readonly string[]=[]){
 const seen=new Set(existing.map(participantNameKey));
 return names.flatMap(n=>{
  const name=n.trim().replace(/\s+/g," "),key=participantNameKey(name);
  if(!isCandidateName(name)||seen.has(key))return [];
  seen.add(key);return [name];
 }).slice(0,500);
}
const header=/^(?:(?:lista|rela[cç][aã]o)\s+(?:de|dos|das)\s+)?(?:participantes?|cotistas?|integrantes?|apostadores?|participants?|members?|nombre(?:s)?(?:\s+(?:del|de los)\s+participante(?:s)?)?|nome(?:s)?(?:\s+(?:do|dos|da|das)\s+(?:participante|cotista|integrante)s?)?)\b\s*(?:[:–—-]\s*)?/i;
function fromList(line:string){
 const cleaned=line.replace(/^\s*(?:[•●*–-]\s*|\d{1,3}[.)-]\s+)/,"");
 return cleaned.split(/\s*[,;|]\s*/).flatMap(piece=>{
  const name=piece.replace(/\s+(?:R\$\s*)?\d+(?:[,.]\d+)?(?:\s.*)?$/i,"").replace(/\s+[-–—]\s*(?:pago|pendente|confirmado|paid|unpaid).*$/i,"").trim();
  return isCandidateName(name)?[name]:[];
 });
}
export function detectParticipantNames(raw:string){
 const names:string[]=[];
 let section=false;
 for(const line of raw.split(/\r?\n/).slice(0,5000)){
  const value=line.trim();
  if(!value){section=false;continue;}
  const label=value.match(header);
  if(label){
   const rest=value.slice(label[0].length).trim();
   // A table header (Nome | Cotas | Valor) also starts a list.
   if(!rest||/^[|;\s]*(?:cotas?|valor|pagamento|shares|amount|payment)\b/i.test(rest)){section=true;continue;}
   names.push(...fromList(rest));
   section=/^(?:lista|rela[cç][aã]o|participantes|cotistas|integrantes|apostadores|nomes|participants|members|nombres)\b/i.test(value);
   continue;
  }
  if(!section)continue;
  if(metadata.test(value)&&!value.match(/^[\p{L}][\p{L} .’'-]+\s*(?:[|;]|\d)/u)){section=false;continue;}
  const found=fromList(value);
  if(found.length)names.push(...found);else section=false;
 }
 return uniqueParticipantNames(names);
}
