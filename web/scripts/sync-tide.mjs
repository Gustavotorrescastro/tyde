import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { downloadChmTidePdf } from "../lib/chm-client.js";

const scriptPath = fileURLToPath(new URL("./extract-tide-table.py", import.meta.url));
const outputPath = fileURLToPath(new URL("../app/tide-latest.json", import.meta.url));
const python = process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3");
const temporaryDirectory = await mkdtemp(join(tmpdir(), "tyde-tide-sync-"));
const pdfPath = join(temporaryDirectory, "porto-do-recife.pdf");
const candidatePath = join(temporaryDirectory, "tide-latest.json");

try {
  const pdf = await downloadChmTidePdf();
  await writeFile(pdfPath, pdf);
  const result = spawnSync(python, [scriptPath, pdfPath, candidatePath, "--minimum-year", String(new Date().getFullYear())], {
    encoding: "utf8",
    maxBuffer: 2_000_000,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Tide extraction failed with exit code ${result.status}`);

  let candidate;
  try { candidate = JSON.parse(await readFile(candidatePath, "utf8")); }
  catch (error) {
    if (error?.code === "ENOENT") {
      console.log("Keeping the last valid tide table; CHM has not published the current year yet.");
      process.exitCode = 0;
    } else {
      throw error;
    }
  }

  if (candidate) {
    let existing = null;
    try { existing = JSON.parse(await readFile(outputPath, "utf8")); }
    catch (error) { if (error?.code !== "ENOENT") throw error; }
    if (existing?.metadata?.sourceSha256 === candidate.metadata.sourceSha256) {
      console.log(`CHM tide table ${candidate.metadata.year} is already current.`);
    } else if (existing?.metadata?.year > candidate.metadata.year) {
      console.log(`Keeping newer local CHM table ${existing.metadata.year}; downloaded table is ${candidate.metadata.year}.`);
    } else {
      await rm(outputPath, { force: true });
      await rename(candidatePath, outputPath);
      console.log(`Published ${candidate.events.length} official tide events for ${candidate.metadata.year}.`);
    }
  }
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
