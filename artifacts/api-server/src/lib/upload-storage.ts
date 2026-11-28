import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

declare const __dirname: string | undefined;

const currentDirectory =
  typeof __dirname !== "undefined"
    ? __dirname
    : dirname(fileURLToPath(import.meta.url));

// In development this module is under src/lib; in the production bundle it is
// under dist. Resolve both layouts to artifacts/api-server/uploads.
const serverRoot = basename(currentDirectory) === "dist"
  ? resolve(currentDirectory, "..")
  : resolve(currentDirectory, "../..");

export const UPLOADS_DIR = join(serverRoot, "uploads");
