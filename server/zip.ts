import { readdirSync, readFileSync } from 'node:fs'
import { crc32, deflateRawSync } from 'node:zlib'

/** One folder of files as a .zip, so the download on the site is always the code in this repo. No subfolders. */
export function zipFolder(folder: string, name: string): Buffer {
  const files: Buffer[] = [], index: Buffer[] = []
  let at = 0
  for (const f of readdirSync(folder).filter((f) => !f.startsWith('.')).sort()) {
    const data = readFileSync(`${folder}/${f}`), packed = deflateRawSync(data), path = Buffer.from(`${name}/${f}`)
    const shared = Buffer.alloc(26) // the part that both headers have, dated 1 January 1980 so the same files give the same zip
    shared.writeUInt16LE(20, 0); shared.writeUInt16LE(0x800, 2); shared.writeUInt16LE(8, 4); shared.writeUInt16LE(33, 8)
    shared.writeUInt32LE(crc32(data), 10); shared.writeUInt32LE(packed.length, 14); shared.writeUInt32LE(data.length, 18); shared.writeUInt16LE(path.length, 22)
    const entry = Buffer.alloc(14)
    entry.writeUInt32LE(at, 10)
    files.push(Buffer.from('PK\x03\x04'), shared, path, packed)
    index.push(Buffer.from('PK\x01\x02\x14\x00'), shared, entry, path)
    at += 30 + path.length + packed.length
  }
  const list = Buffer.concat(index), end = Buffer.alloc(22), count = index.length / 4
  end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16)
  return Buffer.concat([...files, list, end])
}
