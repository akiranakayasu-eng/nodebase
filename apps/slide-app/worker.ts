import { serveJobs } from "../../packages/core/src";

// Web Worker entry: this app has no background jobs (the Python engine does the work).
serveJobs({}, self as unknown as Parameters<typeof serveJobs>[1]);
