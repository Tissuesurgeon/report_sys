// All week math runs in Africa/Accra (UTC+0). Node reads TZ dynamically, so set it before any Date work.
process.env.TZ = process.env.TZ || "Africa/Accra";
export {};
