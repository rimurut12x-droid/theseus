import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.daily("rehearse presets", { hourUTC: 3, minuteUTC: 0 }, internal.presets.rehearseAll);
export default crons;
