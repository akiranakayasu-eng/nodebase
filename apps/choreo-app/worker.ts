import { serveJobs } from "../../packages/core/src";

// Web Worker entry: this app has no background jobs yet.
serveJobs({}, self as unknown as Parameters<typeof serveJobs>[1]);
