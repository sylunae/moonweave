import { expect, it } from 'vitest'
import { readLocalAudioDetails } from '@/features/chart/localAudioDetails'

function id3Frame(id: string, data: Buffer) {
  const header = Buffer.alloc(10)
  header.write(id)
  header.writeUInt32BE(data.length, 4)
  return Buffer.concat([header, data])
}

it('reads an MP3 title, artist, tempo, duration and embedded cover', async () => {
  const cover = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW8sAAAAASUVORK5CYII=', 'base64')
  const frames = Buffer.concat([
    id3Frame('TIT2', Buffer.from('\0Tagged Song')),
    id3Frame('TPE1', Buffer.from('\0Tagged Artist')),
    id3Frame('TBPM', Buffer.from('\0' + '172')),
    id3Frame('APIC', Buffer.concat([Buffer.from('\0image/png\0\x03\0'), cover])),
  ])
  const tag = Buffer.from([73, 68, 51, 3, 0, 0, 0, 0, frames.length >> 7, frames.length & 127])
  const audioFrame = Buffer.alloc(417)
  audioFrame.set([0xff, 0xfb, 0x90, 0x64])
  const bytes = new Uint8Array(Buffer.concat([tag, frames, ...Array<Buffer>(10).fill(audioFrame)]))
  const file = new File([bytes], 'alternate-name.mp3', { type: 'audio/mpeg' })

  const details = await readLocalAudioDetails(file)
  expect(details).toMatchObject({ title: 'Tagged Song', artist: 'Tagged Artist', bpm: 172 })
  expect(details.duration).toBeCloseTo(261, 0)
  expect([...details.embeddedCover ?? []]).toEqual([...cover])
})

it('uses the filename and the usual chart defaults when metadata cannot be read', async () => {
  const file = new File(['no tags'], 'Filename.MP3', { type: 'audio/mpeg' })
  await expect(readLocalAudioDetails(file)).resolves.toMatchObject({ title: 'Filename', artist: '', bpm: 120, embeddedCover: undefined })
})
