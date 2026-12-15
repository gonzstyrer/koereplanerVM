import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const GTFS_URL = 'https://www.rejseplanen.info/labs/GTFS.zip';
const ZIP_PATH = path.resolve('data/GTFS.zip');
const RAW_DIR = path.resolve('data/gtfs_raw');

async function main() {
  console.log(`Henter nyeste GTFS fra ${GTFS_URL}...`);
  fs.mkdirSync(path.dirname(ZIP_PATH), { recursive: true });

  const res = await fetch(GTFS_URL);
  if (!res.ok) {
    throw new Error(`Kunne ikke hente GTFS.zip: HTTP ${res.status} ${res.statusText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(ZIP_PATH, buf);
  console.log(`Gemt ${(buf.length / 1024 / 1024).toFixed(1)} MB til ${ZIP_PATH}`);

  console.log('Udpakker GTFS.zip...');
  fs.rmSync(RAW_DIR, { recursive: true, force: true });
  fs.mkdirSync(RAW_DIR, { recursive: true });

  if (process.platform === 'win32') {
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', `Expand-Archive -Path '${ZIP_PATH}' -DestinationPath '${RAW_DIR}' -Force`],
      { stdio: 'inherit' }
    );
  } else {
    execFileSync('unzip', ['-o', ZIP_PATH, '-d', RAW_DIR], { stdio: 'inherit' });
  }

  console.log('Bygger NT køreplan-data...');
  execFileSync(process.execPath, [path.resolve('scripts/build-gtfs.mjs')], { stdio: 'inherit' });

  console.log('Udtrækker vognmænd fra NT PDF-køreplaner...');
  execFileSync(process.execPath, [path.resolve('scripts/extract-operators.mjs')], { stdio: 'inherit' });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
