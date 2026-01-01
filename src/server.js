const app = require('./app');
const env = require('./config/env');
const prisma = require('./lib/prisma');

const server = app.listen(env.PORT, () => {
  console.log(`VaultX API listening on port ${env.PORT} [${env.NODE_ENV}]`);
});

/** Drain in-flight requests and close the pool before the process exits. */
async function shutdown(signal) {
  console.log(`${signal} received, shutting down`);

  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });

  // Don't hang forever if a connection refuses to close.
  setTimeout(() => process.exit(1), 10_000).unref();
}

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => shutdown(signal));
}
