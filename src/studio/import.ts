import { LIMITS } from "@/domain/memory/limits";
import type { Brief } from "./brief";

export async function readLocal(input: File | string, signal: AbortSignal, progress: (value: string) => void) {
  let label = "Pasted notes", raw: string, note = "";
  if (typeof input === "string") raw = input;
  else {
    label = input.name;
    const pdf = /\.pdf$/i.test(label) || input.type === "application/pdf";
    if (!pdf && !/\.(txt|md|markdown|json)$/i.test(label)) throw new Error("Choose a PDF, TXT, Markdown or memoRABLE JSON file.");
    if (input.size > (pdf ? 20 * 1024 * 1024 : LIMITS.maxInputBytes)) throw new Error("Use a PDF under 20 MB or a text file under 1 MB.");
    if (pdf) {
      const { readPdfFile } = await import("@/import/read-pdf");
      const result = await readPdfFile(input, (n) => {
        signal.throwIfAborted();
        progress("Reading PDF · " + n + "%");
      }, { skipOcr: true, skipImages: true });
      raw = result.text;
      note = result.truncated ? `Only the first 40 of ${result.pages} pages were read.` : "Read text layers only. Images and scans were skipped.";
    } else raw = await input.text();
  }
  signal.throwIfAborted();
  if (new TextEncoder().encode(raw).length > LIMITS.maxInputBytes) throw new Error("The extracted text exceeds 1 MB. Split the document first.");
  progress("Finding highlights…");
  return new Promise<Brief>((resolve, reject) => {
    const worker = new Worker(new URL("./parse.worker.ts", import.meta.url));
    const finish = () => { worker.terminate(); clearTimeout(timer); signal.removeEventListener("abort", cancel); };
    const cancel = () => { finish(); reject(new Error("Reading cancelled.")); };
    const timer = setTimeout(() => { finish(); reject(new Error("Reading took too long. Try a shorter excerpt.")); }, 30000);
    signal.addEventListener("abort", cancel);
    worker.onerror = () => { finish(); reject(new Error("The local parser could not start. Reload and try again.")); };
    worker.onmessage = ({ data }: MessageEvent<{ brief?: Brief; error?: string }>) => {
      finish();
      if (!data.brief) { reject(new Error(data.error)); return; }
      if (note) data.brief.warnings.unshift(note);
      resolve(data.brief);
    };
    worker.postMessage({ raw, label });
  });
}
