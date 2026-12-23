// Loads optional local settings (e.g. MONGODB_URI) from .env.local. Imported before core.mjs.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env.local'));
} catch { /* no .env.local: use file storage */ }
