import { createApp, work } from "./app";
import { toWorker } from "./platform/worker";

export default toWorker({ createApp, work });
