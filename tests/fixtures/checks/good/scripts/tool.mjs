// A Node script: paths starting with / and node: imports are fine here.
import { readFileSync } from 'node:fs';

export const read = () => readFileSync('/tmp/example.txt', 'utf8');
