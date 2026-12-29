// How a repo's files are cut into chunks. Shared by the browser (which embeds
// them) and the upsert route (which checks uploads against the real source).
import type { ChunkMeta } from "./store";

const CHUNK_LINES = 40;
const OVERLAP = 10;
const MAX_CHUNK_CHARS = 2000;
const MAX_CHUNKS = 6000; // in-browser brute-force stays fast under ~10k

const windowText = (lines: string[], start: number) =>
  lines.slice(start, start + CHUNK_LINES).join("\n").slice(0, MAX_CHUNK_CHARS);

// Slice each file into overlapping line-windows, tracking 1-indexed line ranges
// so a hit can jump straight to the right spot in the source.
export function chunkFiles(files: Record<string, string>): { chunks: ChunkMeta[]; truncated: boolean } {
  const chunks: ChunkMeta[] = [];
  let truncated = false;
  const paths = Object.keys(files).sort();
  for (const path of paths) {
    const lines = files[path].split("\n");
    for (let start = 0; start < lines.length; start += CHUNK_LINES - OVERLAP) {
      const text = windowText(lines, start);
      if (text.trim().length < 3) continue; // skip blank windows
      chunks.push({
        path,
        startLine: start + 1,
        endLine: Math.min(start + CHUNK_LINES, lines.length),
        text,
      });
      if (chunks.length >= MAX_CHUNKS) {
        truncated = true;
        return { chunks, truncated };
      }
      if (start + CHUNK_LINES >= lines.length) break;
    }
  }
  return { chunks, truncated };
}

// Is this chunk really what the repo contains at that position?
export function matchesSource(
  files: Map<string, string>,
  chunk: { path: string; startLine: number; endLine: number; content: string },
): boolean {
  const source = files.get(chunk.path);
  if (source === undefined || chunk.startLine < 1) return false;
  const lines = source.split("\n");
  const start = chunk.startLine - 1;
  return (
    chunk.endLine === Math.min(start + CHUNK_LINES, lines.length) &&
    chunk.content === windowText(lines, start)
  );
}
