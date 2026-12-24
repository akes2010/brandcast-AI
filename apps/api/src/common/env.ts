/** Stop at startup if a required production setting is missing or invalid. */
export function checkEnv() {
  if (process.env.NODE_ENV !== 'production') return;
  const required = ['DATABASE_URL', 'APP_URL', 'SECRETS_ENCRYPTION_KEY'];
  const missing = required.filter(k => !process.env[k]);
  if (missing.length) {
    console.error(`Missing required environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }
  const key = Buffer.from(process.env.SECRETS_ENCRYPTION_KEY!, 'base64');
  if (key.length !== 32) {
    console.error('SECRETS_ENCRYPTION_KEY must be 32 bytes in base64. Generate it with: openssl rand -base64 32');
    process.exit(1);
  }
  if (!/^https:\/\//.test(process.env.APP_URL!)) {
    console.error('APP_URL must start with https:// (for example https://app.example.com)');
    process.exit(1);
  }
  if (!process.env.SMTP_HOST) {
    console.warn('SMTP_HOST is not set. Verification and reset emails will print to the container log instead of being sent.');
  }
  if (process.env.ALLOW_MOCK_PROVIDER === 'true') {
    console.warn('ALLOW_MOCK_PROVIDER=true: the demo provider is on. Set it to false in production.');
  }
}
