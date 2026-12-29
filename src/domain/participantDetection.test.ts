import {describe,it,expect} from "vitest";
import {detectParticipantNames,uniqueParticipantNames} from "./participantDetection";
describe("participant name suggestions",()=>{
 it("reads explicit lists and deduplicates names with accents",()=>{
  expect(detectParticipantNames("MEGA-SENA\nConcurso 3100\nParticipantes: João Silva; Maria Souza\nParticipante: Joao Silva\n01 02 03 04 05 06\nTotal R$ 25,00")).toEqual(["João Silva","Maria Souza"]);
 });
 it("recognizes numbered and tabular participant rows",()=>{
  expect(detectParticipantNames("Cotistas\n1. Caio Pereira\n2. Riton Santos | 2 | Pago\n3. Jessica Lima 1 R$ 10,00\nTotal R$ 30\nCAIXA")).toEqual(["Caio Pereira","Riton Santos","Jessica Lima"]);
  expect(detectParticipantNames("Nome | Cotas | Valor\nAna Paula | 2 | 10\nBruno | 1 | 5\nConcurso 123")).toEqual(["Ana Paula","Bruno"]);
 });
 it("does not invent participants on ordinary lottery receipts",()=>{
  expect(detectParticipantNames("CAIXA ECONÔMICA FEDERAL\nMEGA-SENA\nConcurso 3100\nTotal da Compra R$ 6,00\n01 02 03 04 05 06\nObrigado pela preferência")).toEqual([]);
  expect(detectParticipantNames("Participantes\nCPF: 12345678901\nTotal R$ 10")).toEqual([]);
 });
 it("deduplicates existing names and rejects non-name content",()=>{
  expect(uniqueParticipantNames([" Joao Silva ","João Silva","Maria","TOTAL","123","mail@example.com"],["JOÃO SILVA"])).toEqual(["Maria"]);
 });
});
