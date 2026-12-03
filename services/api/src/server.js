import { loadEnv } from './config/env.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';

const env = loadEnv();
if (env.personalDataEncryptionKeyInvalid) {
  console.warn(JSON.stringify({
    level: 'warn',
    code: 'PERSONAL_DATA_ENCRYPTION_KEY_INVALID',
    msg: 'ID capture is disabled because PERSONAL_DATA_ENCRYPTION_KEY must be 64 hexadecimal characters.',
  }));
}
await connectDb(env.MONGODB_URI);
const app = createApp({ env });
app.listen(env.PORT, () => console.log(JSON.stringify({ level: 'info', msg: 'api listening', port: env.PORT })));
