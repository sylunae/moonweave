import releases from '@/shared/community.json'
import { readChartPackage } from '../chart/chartPackage'

export function releaseUrl(file: string) {
  return new URL('./community/' + file, document.baseURI).href
}

// XHR supports relative file URLs in packaged Electron as well as HTTP in the browser.
function loadBytes(file: string, size: number, signal?: AbortSignal) {
  return new Promise<Uint8Array>((resolve, reject) => {
    signal?.throwIfAborted()
    const request = new XMLHttpRequest()
    const abort = () => request.abort()
    request.open('GET', releaseUrl(file))
    request.responseType = 'arraybuffer'
    request.timeout = 120000
    request.onload = () => {
      if ((request.status === 200 || request.status === 0) && request.response?.byteLength === size) {
        resolve(new Uint8Array(request.response))
      } else reject(new Error('Incomplete community file: ' + file))
    }
    request.onabort = () => reject(new DOMException('Cancelled', 'AbortError'))
    request.onerror = request.ontimeout = () => reject(new Error('Could not load ' + file))
    request.onloadend = () => signal?.removeEventListener('abort', abort)
    signal?.addEventListener('abort', abort, { once: true })
    request.send()
  })
}

export async function loadRelease(id: string, video: boolean, signal?: AbortSignal) {
  const release = releases.find(item => item.id === id)
  if (!release || (video && !release.videoBytes)) throw new Error('Unknown release')
  const result = await readChartPackage(await loadBytes(id + '.mwchart', release.bytes, signal))
  if (!result.assets.audio) throw new Error('Missing audio')
  if (video) {
    const name = id + '.mp4'
    result.assets.background = { name, data: await loadBytes(name, release.videoBytes, signal) }
  }
  return result
}
