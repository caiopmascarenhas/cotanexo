import { beforeEach, expect, it, vi } from "vitest";
import { readReceipt, parseReceipt } from "./receipt";

const pdf = vi.hoisted(() => {
  const cleanup = vi.fn();
  const destroy = vi.fn();
  const render = vi.fn();
  const embedded = { width: 804, height: 11878, data: new Uint8Array() };
  const page = {
    getTextContent: vi.fn(async () => ({ items: [] })),
    getOperatorList: vi.fn(async () => ({ fnArray: [85], argsArray: [["image", 804, 11878]] })),
    objs: { get: vi.fn((_key, callback) => callback(embedded)) },
    cleanup, render,
  };
  const getDocument = vi.fn(() => ({
    promise: Promise.resolve({ numPages: 1, getPage: async () => page }), destroy,
  }));
  return { getDocument, page, embedded, destroy };
});
const raster = vi.hoisted(() => {
  const original = { width: 804, height: 11878, draw: vi.fn() };
  return { original, fromPdfPixels: vi.fn(() => original), recognizeRaster: vi.fn() };
});
vi.mock("pdfjs-dist", () => ({
  getDocument: pdf.getDocument, OPS: { paintImageXObject: 85 },
  GlobalWorkerOptions: {},
}));
vi.mock("./receiptRaster", () => ({
  fromPdfPixels: raster.fromPdfPixels, recognizeRaster: raster.recognizeRaster, fromImage: vi.fn(),
}));

beforeEach(() => vi.clearAllMocks());

it("preserva pixels originais de um PDF alto e importa todas as 34 linhas", async () => {
  // Generated test data, not a real receipt.
  const rows = Array.from({ length: 34 }, (_, i) =>
    [1, 2, 3, 4, 5, i + 6, 1234].join(" "));
  raster.recognizeRaster.mockResolvedValue(
    ["Mega-Sena Concurso", "Linhas da tabela: 34", ...rows, "Total da Compra: R$ 204,00"].join("\n"),
  );
  const raw = await readReceipt(new File(["fake PDF"], "long.pdf", { type: "application/pdf" }), vi.fn());
  expect(pdf.getDocument).toHaveBeenCalledWith(expect.objectContaining({
    isOffscreenCanvasSupported: false,
    isImageDecoderSupported: false,
  }));
  expect(raster.fromPdfPixels).toHaveBeenCalledWith(pdf.embedded);
  expect(raster.recognizeRaster).toHaveBeenCalledWith(raster.original, expect.any(Function));
  expect(pdf.page.render).not.toHaveBeenCalled();
  expect(pdf.page.cleanup).toHaveBeenCalledOnce();
  expect(pdf.destroy).toHaveBeenCalledOnce();
  expect(parseReceipt(raw, "megasena")).toMatchObject({
    rows: rows.map(row => row.replace(/ 1234$/, "")),
    expectedRows: 34, contest: "1234", unitCost: "6",
  });
});
