import { fileURLToPath } from "node:url";
import { createApp, work } from "./app";
import { projectRoot, startServer } from "./platform/node";

startServer({ createApp, work }, projectRoot(fileURLToPath(import.meta.url)));
