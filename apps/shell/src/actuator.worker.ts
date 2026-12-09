import { serveJobs } from "../../../packages/core/src";
import { actuatorJobs } from "../../../packages/actuator/src";

// Web Worker entry: runs the actuator jobs (training) off the UI thread.
serveJobs(actuatorJobs, self as unknown as Parameters<typeof serveJobs>[1]);
