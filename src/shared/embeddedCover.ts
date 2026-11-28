export const embeddedCoverLimit = 4 * 1024 * 1024

export function embeddedCoverExtension(bytes: Uint8Array) {
  if (bytes.length > embeddedCoverLimit) return undefined
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return 'png'
  if ([82, 73, 70, 70].every((byte, index) => bytes[index] === byte) &&
    [87, 69, 66, 80].every((byte, index) => bytes[index + 8] === byte)) return 'webp'
}
