import { parseBrief } from "./brief";

self.onmessage = ({ data }: MessageEvent<{ raw: string; label: string }>) => {
  try {
    self.postMessage({ brief: parseBrief(data.raw, data.label) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Could not parse the document." });
  }
};
