import { randomBytes, scryptSync } from 'node:crypto';

let password = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) password += chunk;
password = password.replace(/\r?\n$/, '');
if (password.length < 16 || password.length > 256) throw new Error('Use a unique password between 16 and 256 characters.');
const salt = randomBytes(16);
console.log(JSON.stringify({
  salt: salt.toString('base64url'),
  passwordHash: scryptSync(password, salt, 64).toString('base64url'),
  sessionKey: randomBytes(32).toString('base64url')
}));
