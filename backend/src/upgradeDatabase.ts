import profiles from "./services/profiles.js";
import { upgradeDatabase } from "./services/schema.js";

upgradeDatabase()
  .then((version) => console.log(`Database is at version ${version}.`))
  .catch((error) => {
    console.error(`Database upgrade failed: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  })
  .finally(() => profiles.close());
