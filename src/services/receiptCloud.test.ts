import {beforeEach,expect,it,vi} from "vitest";
import {getReceiptFile,uploadReceiptFile} from "./cloudVault";
import {fileFingerprint} from "./localVault";
const mocks=vi.hoisted(()=>({
  upload:vi.fn(),download:vi.fn(),getArchived:vi.fn(),archive:vi.fn(),
}));
vi.mock("./supabase",()=>({supabase:{storage:{from:vi.fn(()=>({upload:mocks.upload,download:mocks.download}))}}}));
vi.mock("./localVault",async importOriginal=>{
  const original=await importOriginal<typeof import("./localVault")>();
  return {...original,getArchivedFile:mocks.getArchived,archiveFile:mocks.archive};
});
beforeEach(()=>{vi.resetAllMocks();});
const file=new File(["synthetic receipt"],"test.pdf",{type:"application/pdf"});

it("envia o comprovante ao caminho privado da conta, sem alterar sua assinatura",async()=>{
  const fp=await fileFingerprint(file);
  mocks.upload.mockResolvedValue({error:null});
  await uploadReceiptFile("owner",file,fp);
  expect(mocks.upload).toHaveBeenCalledWith("owner/"+fp,file,{upsert:true,contentType:"application/pdf"});
  await expect(uploadReceiptFile("owner",file,"a".repeat(64))).rejects.toThrow("Invalid receipt");
  expect(mocks.upload).toHaveBeenCalledTimes(1);
});
it("recupera o PDF da nuvem privada e guarda uma cópia no dispositivo",async()=>{
  const fp=await fileFingerprint(file);
  mocks.getArchived.mockResolvedValue(undefined);
  mocks.download.mockResolvedValue({data:file,error:null});
  mocks.archive.mockResolvedValue(fp);
  const result=await getReceiptFile(fp,"test.pdf","owner");
  expect(result.blob).toBe(file);
  expect(mocks.download).toHaveBeenCalledWith("owner/"+fp);
  expect(mocks.archive).toHaveBeenCalledWith(expect.any(File),fp);
});
it("nunca aceita um arquivo remoto com conteúdo diferente",async()=>{
  const fp=await fileFingerprint(file);
  mocks.getArchived.mockResolvedValue(undefined);
  mocks.download.mockResolvedValue({data:new Blob(["wrong"]),error:null});
  await expect(getReceiptFile(fp,"test.pdf","owner")).rejects.toThrow("Receipt unavailable");
  expect(mocks.archive).not.toHaveBeenCalled();
});
