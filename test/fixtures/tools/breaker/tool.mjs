// A made-up tool whose file is damaged. The test runner opens every file here by itself, and that one time it is fine.
import { fileURLToPath } from 'node:url';

if (process.argv[1] !== fileURLToPath(import.meta.url)) throw new Error('this file is damaged');
