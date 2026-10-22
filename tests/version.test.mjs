import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WORKER_VERSION} from '../.test-build/version.js';
test('Worker identity and locked package version agree',()=>{
 const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url)));
 const lock=JSON.parse(readFileSync(new URL('../package-lock.json',import.meta.url)));
 assert.equal(WORKER_VERSION,pkg.version);assert.equal(lock.version,pkg.version);
 assert.equal(lock.packages[''].version,pkg.version);
});
