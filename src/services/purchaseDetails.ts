import {contestMode, displayModeKeys, modes, type Mode} from "../domain/lotteries";

export type PurchaseIssue = "incomplete" | "mixedPrices" | "noConfirmed" | "partialCapture";
export type ParsedPurchaseDetails = {
  mode: Mode;
  contest: string;
  rows: string[];
  expectedRows?: number;
  purchaseDate?: string;
  unitCost?: string;
  ambiguous?: boolean;
  purchaseIssue?: PurchaseIssue;
  purchaseSegment?: boolean;
  croppedCard?: boolean;
  detailScreen?: boolean;
};

const fold = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const header = /\bconcurso\s+situa[cç][aã]o\s+da\s+aposta\s+valor\s+da\s+aposta\b/i;
const status = "(nao efetivada|efetivada|em processamento|aguardando pagamento(?: pix)?|cancelada|rejeitada|nao processada)";
// The table's printed page boundary may clip the comma in "R$ 6,00".
// Only accept that alternative inside the explicit status/price columns.
const amount = "(\\d{1,3}(?:\\.\\d{3})+|\\d+)[,. ](\\d{2})";
const rowPattern = new RegExp("^(?:(\\d+(?: +\\d+)*) +)?(\\d{1,6}) +"+status+" +r\\$ *"+amount+"$");
const numeric = /^\d+(?: +\d+)*$/;
const moneyCents = (whole: string, fraction: string) => Number(whole.replace(/\./g,""))*100+Number(fraction);
const isPrintChrome = (line: string) => /loteriasonline\.caixa\.gov\.br\/silce-web\//i.test(line)||/^\d+\/\d+$/.test(line);

function validNumbers(mode: Mode, raw: string): number[] | undefined {
  const tokens=raw.split(" ");
  if(mode==="federal"){
    if(tokens.length!==1||!/^\d{5}$/.test(tokens[0]))return;
    return tokens.map(Number);
  }
  if(tokens.some(token=>!/^\d{1,2}$/.test(token)))return;
  const values=tokens.map(Number),m=modes[mode];
  if(values.length<m.min||values.length>(mode==="supersete"?7:m.max))return;
  if(values.some(n=>n<m.first||n>m.range))return;
  if(mode!=="supersete"&&mode!=="loteca"&&new Set(values).size!==values.length)return;
  return values;
}

/**
 * Browser "Print to PDF" from Caixa's purchase-detail screen. The source
 * contains number cells, contest, confirmation status and BRL price; PDF.js
 * sometimes emits the numbers on the previous line and repeats the last
 * three table cells at the top of the following page. Match only complete
 * numeric rows with explicit status, not purchase IDs, dates or page counts.
 */
export function parsePurchaseDetails(text: string, preferred: Mode): ParsedPurchaseDetails | undefined {
  // The raster reader already extracts just the number/contest columns
  // and tags them with an expected row count. Leave that legacy format to
  // the existing parser, even when OCR captured the same table headings.
  if(!header.test(text)||/linhas da tabela\s*:\s*\d+/i.test(text))return;
  const lines=text.split(/\r?\n|\f/).map(line=>fold(line.trim()).replace(/\s+/g," ")).filter(line=>line&&!isPrintChrome(line));
  const headings=displayModeKeys.map(mode=>({mode,label:fold(modes[mode].name)}));
  // A PDF can have multiple tables. Keep the modality of each section and
  // refuse an ambiguous combination instead of applying the first mode to all.
  let current=preferred;
  const rows: string[]=[];
  const contests=new Set<string>(),activeModes=new Set<Mode>();
  const prices:number[]=[];
  let pending:string|undefined;
  let malformedConfirmed=false;
  for(const line of lines){
    const heading=headings.find(h=>line===h.label||line.startsWith(h.label+" concurso"));
    if(heading){current=heading.mode;pending=undefined;continue;}
    const row=line.match(rowPattern);
    if(row){
      const [,numberCells,contest,confirmation,whole,fraction]=row;
      const raw=numberCells??pending;
      pending=undefined;
      // A suffix-only row without a preceding number cell is the duplicate
      // continuation emitted by PDF printing. It must never create a new bet.
      if(!raw)continue;
      if(confirmation!=="efetivada")continue;
      const values=validNumbers(current,raw);
      const cents=moneyCents(whole,fraction);
      if(!values||Number(contest)<=0||!Number.isSafeInteger(cents)||cents<=0){
        malformedConfirmed=true;continue;
      }
      rows.push(values.join(" "));
      contests.add(String(Number(contest)));
      activeModes.add(contestMode(current,Number(contest)));
      prices.push(cents);
      continue;
    }
    // Only adjacent, number-only cells may be carried into a split row.
    // Replacing (rather than appending) avoids joining two unrelated games.
    pending=numeric.test(line)&&validNumbers(current,line)?line:undefined;
  }
  const confirmedTotal=fold(text).match(/total\s+de\s+apostas\s+efetivadas\s*:\s*r\$\s*([\d.]+),(\d{2})/);
  const total=confirmedTotal?moneyCents(confirmedTotal[1],confirmedTotal[2]):undefined;
  const sum=prices.reduce((a,b)=>a+b,0);
  const uniform=prices.length>0&&prices.every(price=>price===prices[0]);
  const date=text.match(/data\s+da\s+compra\s*:\s*(\d{2})[/-](\d{2})[/-](\d{4})/i);
  const incomplete=malformedConfirmed||(total!==undefined&&total!==sum);
  const purchaseIssue:PurchaseIssue|undefined=!rows.length?(total!==undefined&&total>0?"incomplete":"noConfirmed"):incomplete?"incomplete":!uniform?"mixedPrices":undefined;
  const contest=[...contests][0]??"";
  const mode=[...activeModes][0]??contestMode(current,Number(contest));
  return {
    mode,contest,rows,
    ...(contests.size>1||activeModes.size>1?{ambiguous:true}:{}),
    ...(rows.length&&!incomplete?{expectedRows:rows.length}:{}),
    ...(date?{purchaseDate:date[3]+"-"+date[2]+"-"+date[1]}:{}),
    ...(uniform&&!incomplete?{unitCost:String(prices[0]/100)}:{}),
    ...(purchaseIssue?{purchaseIssue}:{}),
  };
}
