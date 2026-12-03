import { loadEnv } from './config/env.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';
import { fileURLToPath } from 'node:url';

const env = loadEnv();
if (env.personalDataEncryptionKeyInvalid) {
  console.warn(JSON.stringify({
    level: 'warn',
    code: 'PERSONAL_DATA_ENCRYPTION_KEY_INVALID',
    msg: 'ID capture is disabled because PERSONAL_DATA_ENCRYPTION_KEY must be 64 hexadecimal characters.',
  }));
}
await connectDb(env.MONGODB_URI);
const frontendDist = env.isProd
  ? fileURLToPath(new URL('../../../apps/quoteflow/dist/', import.meta.url))
  : undefined;
const app = createApp({ env, frontendDist });
app.listen(env.PORT, () => console.log(JSON.stringify({ level: 'info', msg: 'api listening', port: env.PORT })));
