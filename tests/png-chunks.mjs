import assert from "node:assert/strict";
import { crc32 } from "node:zlib";

export function pngChunks(bytes) {
  assert.deepEqual(bytes.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const chunks = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    const dataEnd = offset + 8 + length;
    assert.ok(dataEnd + 4 <= bytes.length, `truncated ${type}`);
    assert.equal(crc32(bytes.subarray(offset + 4, dataEnd)), bytes.readUInt32BE(dataEnd), `invalid ${type} CRC`);
    chunks.push({ type, data: bytes.subarray(offset + 8, dataEnd) });
    offset = dataEnd + 4;
  }
  assert.equal(chunks[0].type, "IHDR");
  assert.equal(chunks.at(-1).type, "IEND");
  return chunks;
}
