import { writeFileSync } from 'node:fs';

const sales = { North: 1200, South: 950, West: 1430 };
const lines = Object.entries(sales).map(([region, total]) => `${region.padEnd(8)}${total}`);

writeFileSync('report.txt', `${lines.join('\n')}\n`);
console.log('Wrote report.txt');
