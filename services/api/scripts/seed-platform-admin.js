import { stdin, stdout } from 'node:process';
import { StringDecoder } from 'node:string_decoder';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { loadEnv } from '../src/config/env.js';
import { passwordSchema } from '../src/modules/auth/auth.validation.js';
import { User } from '../src/modules/users/user.model.js';
import { recordAudit } from '../src/modules/audit/audit.service.js';

function readHiddenInput(prompt) {
  if (!stdin.isTTY || !stdout.isTTY || typeof stdin.setRawMode !== 'function') {
    throw new Error('Run this command in an interactive terminal to enter the password privately.');
  }
  return new Promise((resolve, reject) => {
    const wasRaw = Boolean(stdin.isRaw);
    const decoder = new StringDecoder('utf8');
    let value = '';
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();

    function finish(error) {
      stdin.removeListener('data', onData);
      stdin.setRawMode(wasRaw);
      stdin.pause();
      stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    }

    function onData(buffer) {
      const input = decoder.write(buffer);
      if (input.includes('\u0003')) return finish(new Error('Password entry cancelled.'));
      const lineEnd = input.search(/[\r\n]/);
      const key = lineEnd === -1 ? input : input.slice(0, lineEnd);
      for (const character of key) {
        if (character === '\u007f' || character === '\b') {
          const characters = [...value];
          if (characters.length) {
            characters.pop();
            value = characters.join('');
            stdout.write('\b \b');
          }
          continue;
        }
        if (character === '\u001b') continue;
        if (character >= ' ') {
          value += character;
          stdout.write('*');
        }
      }
      if (lineEnd !== -1) finish();
    }

    stdin.on('data', onData);
  });
}

async function seedPlatformAdmin() {
  const env = loadEnv();
  if (env.platformAdminEmails.length !== 1) {
    throw new Error('Set exactly one address in PLATFORM_ADMIN_EMAILS before running this seed command.');
  }
  const [email] = env.platformAdminEmails;
  await mongoose.connect(env.MONGODB_URI);
  try {
    if (await User.exists({ email })) {
      throw new Error('An account already exists for the configured platform admin email; no changes were made.');
    }

    const password = await readHiddenInput('Initial password (hidden): ');
    const confirmation = await readHiddenInput('Confirm password (hidden): ');
    if (password !== confirmation) throw new Error('The passwords did not match; no account was created.');
    const validatedPassword = passwordSchema.safeParse(password);
    if (!validatedPassword.success) {
      throw new Error(validatedPassword.error.issues[0]?.message ?? 'The password does not meet the requirements.');
    }

    const passwordHash = await bcrypt.hash(validatedPassword.data, env.BCRYPT_ROUNDS);
    await mongoose.connection.transaction(async (session) => {
      const [user] = await User.create([{
        name: 'EME Platform Admin',
        email,
        passwordHash,
      }], { session });
      await recordAudit({
        action: 'platform.admin.seeded',
        entityType: 'user',
        entityId: String(user._id),
        metadata: { source: 'local-seed-command' },
      }, { session });
    });
    console.log(`Created the platform Admin User for the configured address. Sign in at http://localhost:5173/.`);
  } finally {
    await mongoose.disconnect();
  }
}

seedPlatformAdmin().catch((error) => {
  console.error(`Platform admin seed failed: ${error.message}`);
  process.exitCode = 1;
});
