export const utcTime = (ms: number) => new Date(ms).toISOString().slice(11, 19);
export const utcDateTime = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC";
export const utcDay = () => new Date().toISOString().slice(0, 10);
export const seconds = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
