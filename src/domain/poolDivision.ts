// Legacy equal/custom modes split contributions only. These stored modes remain
// valid so previously agreed prize allocations never change on an app update.
export const divisionModes=["shares","equal","custom","equal_split","custom_split"] as const;
export type DivisionMode=typeof divisionModes[number];
export const usesShares=(mode?:DivisionMode)=>mode!=="equal_split"&&mode!=="custom_split";
export const isCustom=(mode?:DivisionMode)=>mode==="custom"||mode==="custom_split";
export const divisionLabel=(mode?:DivisionMode)=>{
 switch(mode){
  case "equal_split": return "Igual por participante";
  case "custom_split": return "Valores personalizados";
  case "equal": return "Contribuição igual · prêmio por cotas";
  case "custom": return "Contribuição personalizada · prêmio por cotas";
  default: return "Proporcional às cotas";
 }
};
