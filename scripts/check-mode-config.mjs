const requestedMode = process.argv[2];
const allowedModes = new Set(["production", "review"]);

if (!allowedModes.has(requestedMode)) {
  throw new Error("Usage: node scripts/check-mode-config.mjs <production|review>");
}

const value = (name) => process.env[name]?.trim();
const appMode = value("APP_MODE") ?? requestedMode;
const authEnabled = value("AUTH_ENABLED") ?? (appMode === "review" ? "false" : "true");
const dataProvider = value("DATA_PROVIDER") ?? (appMode === "review" ? "fixtures" : "production");
const externalWrites = value("EXTERNAL_WRITES_ENABLED") ?? (appMode === "review" ? "false" : "true");

if (appMode !== requestedMode) {
  throw new Error(`APP_MODE=${appMode} does not match the requested ${requestedMode} build.`);
}

if (appMode === "review") {
  if (authEnabled !== "false" || dataProvider !== "fixtures" || externalWrites !== "false") {
    throw new Error("Review builds require AUTH_ENABLED=false, DATA_PROVIDER=fixtures, and EXTERNAL_WRITES_ENABLED=false.");
  }
  const prohibited = [
    "DATABASE_URL", "DEMO_SESSION_SECRET", "SALESFORCE_CLIENT_SECRET", "RINGCENTRAL_CLIENT_SECRET",
    "ZOOM_CLIENT_SECRET", "EMAIL_API_KEY", "WEBHOOK_SECRET",
  ].filter((name) => value(name));
  if (prohibited.length) {
    throw new Error(`Review builds cannot receive production secrets: ${prohibited.join(", ")}.`);
  }
} else if (authEnabled !== "true" || dataProvider !== "production") {
  throw new Error("Production builds require AUTH_ENABLED=true and DATA_PROVIDER=production.");
}

console.log(`${appMode} configuration guard passed.`);
