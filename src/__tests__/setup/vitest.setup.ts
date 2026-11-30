// MongoDB publishes no mongod build for Debian 12 on arm64 (the Claude dev
// container). The Ubuntu 22.04 arm64 build runs there, so point
// mongodb-memory-server at it. macOS and x86 Linux keep the default download.
if (process.platform === 'linux' && process.arch === 'arm64') {
  process.env.MONGOMS_DISTRO ??= 'ubuntu-22.04';
}

// Close every in-memory Postgres (PGlite) a test opened via @fantasy/db/testing.
import { closeAllDbs } from '@fantasy/db/testing';
afterEach(async () => {
  await closeAllDbs();
});
