import Papa from "papaparse";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { action, internalAction } from "../_generated/server";
import { fail, isAppError } from "../lib/errors";
import {
  csvLine,
  MAX_CELL_LENGTH,
  MAX_COLUMNS,
  MAX_FILE_BYTES,
  MAX_ROWS,
} from "./fields";

const importId = v.id("imports");
type ParsedRow = { cells: string[]; parseError?: string };

async function* csvBatches(file: Blob) {
  // Read bounded byte slices so the UTF-8 decoder and CSV parser can carry an incomplete character or quoted row.
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let parser: Papa.Parser | undefined;
  let tail = "";
  for (let offset = 0; offset < file.size; offset += 128 * 1024) {
    const end = Math.min(file.size, offset + 128 * 1024);
    const final = end === file.size;
    tail += decoder.decode(await file.slice(offset, end).arrayBuffer(), {
      stream: !final,
    });
    if (!parser) {
      const { meta } = Papa.parse<string[]>(tail, {
        preview: 5,
        delimitersToGuess: [",", ";", "\t"],
      });
      parser = new Papa.Parser({
        delimiter: meta.delimiter,
        newline: meta.linebreak as "\n" | "\r" | "\r\n",
      });
    }
    const result: Papa.ParseResult<string[]> = parser.parse(tail, 0, !final);
    if (result.errors.length)
      fail(
        "VALIDATION",
        "A quoted CSV field is malformed. Fix the CSV and upload it again.",
      );
    yield result.data;
    tail = tail.slice(result.meta.cursor);
  }
}

export const parse = internalAction({
  args: { importId },
  returns: v.null(),
  handler: async (ctx, { importId }) => {
    let phase: "uploaded" | "parsing" = "uploaded";
    try {
      const storageId: import("../_generated/dataModel").Id<"_storage"> | null =
        await ctx.runMutation(internal.imports.internal.beginParse, {
          importId,
        });
      if (!storageId) return null;
      phase = "parsing";
      const file = await ctx.storage.get(storageId);
      if (!file || file.size < 1 || file.size > MAX_FILE_BYTES)
        fail("VALIDATION", "Choose a CSV file no larger than 10 MB.");
      let headers: string[] | undefined;
      let batch: ParsedRow[] = [];
      let offset = 0;
      let bytes = 0;
      const encoder = new TextEncoder();
      async function flush() {
        if (!headers || !batch.length) return;
        await ctx.runMutation(internal.imports.internal.appendRows, {
          importId,
          offset,
          rows: batch,
          headers: offset === 0 ? headers : undefined,
        });
        offset += batch.length;
        batch = [];
        bytes = 0;
      }
      for await (const rows of csvBatches(file)) {
        for (const raw of rows) {
          if (!raw.some((cell) => cell.trim())) continue;
          if (!headers) {
            if (
              raw.length > MAX_COLUMNS ||
              raw.some((cell) => cell.length > 180)
            )
              fail(
                "VALIDATION",
                "Use up to 128 CSV columns with headers of 180 characters or fewer.",
              );
            headers = raw.map(
              (cell, index) => cell.trim() || `Column ${index + 1}`,
            );
            continue;
          }
          if (offset + batch.length >= MAX_ROWS)
            fail("VALIDATION", "A CSV can have up to 50,000 contact rows.");
          const parseError =
            raw.length !== headers.length
              ? "The column count differs from the CSV header."
              : raw.some((cell) => cell.length > MAX_CELL_LENGTH)
                ? "A field is longer than 10,000 characters."
                : undefined;
          const cells = raw
            .slice(0, headers.length)
            .map((cell) => cell.slice(0, MAX_CELL_LENGTH));
          let row = { cells, parseError };
          let size = encoder.encode(JSON.stringify(row)).length;
          if (size > 256 * 1024) {
            row = {
              cells: cells.map((cell) => cell.slice(0, 150)),
              parseError: "This CSV row exceeds 256 KB.",
            };
            size = encoder.encode(JSON.stringify(row)).length;
          }
          if (batch.length >= 500 || (batch.length && bytes + size > 750_000))
            await flush();
          batch.push(row);
          bytes += size;
        }
      }
      await flush();
      if (!offset)
        fail(
          "VALIDATION",
          "The CSV needs a header and at least one contact row.",
        );
      await ctx.runMutation(internal.imports.internal.finishParse, {
        importId,
      });
    } catch (error) {
      await ctx.runMutation(internal.imports.internal.markFailed, {
        importId,
        phase,
        error: isAppError(error)
          ? error.data.message
          : "The file could not be read as a UTF-8 CSV.",
      });
    }
    return null;
  },
});

export const errors = action({
  args: { businessId: v.id("businesses"), importId },
  returns: v.object({ url: v.string(), count: v.number() }),
  handler: async (ctx, args): Promise<{ url: string; count: number }> => {
    let offset = 0;
    let count = 0;
    const parts: string[] = [];
    for (;;) {
      const page: {
        headers: string[];
        rows: { cells: string[]; reason: string; rowIndex: number }[];
        offset: number;
        done: boolean;
      } = await ctx.runQuery(internal.imports.queries.errorPage, {
        ...args,
        offset,
      });
      if (!offset) parts.push(csvLine(["Data row", "Reason", ...page.headers]));
      for (const row of page.rows) {
        parts.push(
          csvLine([String(row.rowIndex + 1), row.reason, ...row.cells]),
        );
        count++;
      }
      if (page.done) break;
      offset = page.offset;
    }
    if (!count)
      fail("VALIDATION", "There are no skipped or invalid rows to download.");
    const file = await ctx.storage.store(
      new Blob(parts, { type: "text/csv;charset=utf-8" }),
    );
    try {
      const url: string = await ctx.runMutation(
        internal.imports.internal.publishErrors,
        { ...args, file, count },
      );
      return { url, count };
    } catch (error) {
      await ctx.storage.delete(file);
      throw error;
    }
  },
});
