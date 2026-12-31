import { randomUUID } from 'node:crypto'
import releases from '../../src/shared/community.json'
import { libraryMetadata } from '../../src/features/chart/libraryMetadata'
import { totalNotes } from '../../src/features/chart/chartTracks'
import { app, BrowserWindow, dialog, ipcMain, protocol, shell } from 'electron'
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SYSTEM_LANGUAGES_ARG, type ChartLibraryItem, type ManagedChart, type TitlebarTheme } from '../../src/shared/electron'
import { defaultThemePalettes } from '../../src/app/theme'
import { embeddedCoverExtension } from '../../src/shared/embeddedCover'
import { chartPackageExtensions, createChartPackage, isChartPackageFile, readChartPackage } from '../../src/features/chart/chartPackage'
import { normalizeChart, normalizeManagedChart } from '../../src/features/chart/types'
import { packRefresh, unpackRefresh } from '../../src/features/chart/refreshStorage'
import { readAnalysisAudio } from './analysisAudio'
import { discardYoutubeImport, getYoutubeImport, registerYoutubeImport } from './youtubeImport'

const TITLEBAR_HEIGHT = 42
const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.flac'])
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif'])
const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm'])
const CONTENT_TYPES: Record<string, string> = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.flac': 'audio/flac', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm' }
const BUNDLED_TEST_PACKAGES = new Set(["Rrhar'il.mwchart", '田中.mwchart'])
const validId = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9-]{8,64}$/i.test(value)
const libraryRoot = () => path.join(app.getPath('userData'), 'library')
const chartsDirectory = () => path.join(libraryRoot(), 'charts')
const audioDirectory = () => path.join(libraryRoot(), 'audio')
const backgroundDirectory = () => path.join(libraryRoot(), 'backgrounds')
const coverDirectory = () => path.join(libraryRoot(), 'covers')
const chartFile = (id: string) => path.join(chartsDirectory(), `${id}.json`)
const ensureLibrary = () => { mkdirSync(chartsDirectory(), { recursive: true }); mkdirSync(audioDirectory(), { recursive: true }); mkdirSync(backgroundDirectory(), { recursive: true }); mkdirSync(coverDirectory(), { recursive: true }) }
const audioUrlFor = (id: string, audioPath: string) => `moon-audio://library/${id}/${encodeURIComponent(path.basename(audioPath))}`
const backgroundUrlFor = (id: string, backgroundPath: string, version: number) => `moon-media://library/${id}/${encodeURIComponent(path.basename(backgroundPath))}?v=${version}`
const coverUrlFor = (id: string, coverPath: string, version: number) => `moon-cover://library/${id}/${encodeURIComponent(path.basename(coverPath))}?v=${version}`

interface StoredChart { id: string; chart: Record<string, unknown>; updatedAt: number }

function parseStoredChart(id: string): StoredChart | null {
  if (!validId(id)) return null
  try {
    const value = JSON.parse(readFileSync(chartFile(id), 'utf8')) as Partial<StoredChart>
    if (!value.chart || typeof value.chart !== 'object') return null
    return { id, chart: unpackRefresh(value.chart), updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : 0 }
  } catch { return null }
}

function summaryOf(record: StoredChart, normalized = normalizeManagedChart(record.chart)): ChartLibraryItem {
  const chart = record.chart
  const coverPath = typeof chart.coverPath === 'string' ? chart.coverPath : ''
  const resolvedCover = coverPath ? path.join(coverDirectory(), path.basename(coverPath)) : ''
  return {
    id: record.id,
    title: typeof chart.title === 'string' ? chart.title : 'Untitled constellation',
    artist: typeof chart.artist === 'string' ? chart.artist : '',
    audioName: typeof chart.audioName === 'string' ? chart.audioName : '',
    library: libraryMetadata(normalized.library),
    noteCount: totalNotes(normalized),
    updatedAt: record.updatedAt,
    coverUrl: resolvedCover && existsSync(resolvedCover) ? coverUrlFor(record.id, coverPath, statSync(resolvedCover).mtimeMs) : '',
  }
}

function managedChart(record: StoredChart): ManagedChart {
  const audioPath = typeof record.chart.audioPath === 'string' ? record.chart.audioPath : ''
  const resolved = audioPath ? path.join(audioDirectory(), path.basename(audioPath)) : ''
  const backgroundPath = typeof record.chart.backgroundPath === 'string' ? record.chart.backgroundPath : ''
  const resolvedBackground = backgroundPath ? path.join(backgroundDirectory(), path.basename(backgroundPath)) : ''
  const coverPath = typeof record.chart.coverPath === 'string' ? record.chart.coverPath : ''
  const resolvedCover = coverPath ? path.join(coverDirectory(), path.basename(coverPath)) : ''
  return {
    id: record.id, chart: record.chart, updatedAt: record.updatedAt,
    audioUrl: resolved && existsSync(resolved) ? audioUrlFor(record.id, audioPath) : '',
    backgroundUrl: resolvedBackground && existsSync(resolvedBackground) ? backgroundUrlFor(record.id, backgroundPath, record.updatedAt) : '',
    coverUrl: resolvedCover && existsSync(resolvedCover) ? coverUrlFor(record.id, coverPath, statSync(resolvedCover).mtimeMs) : '',
  }
}

function writeStoredChart(id: string, chart: Record<string, unknown>) {
  ensureLibrary()
  const record = { id, chart: { ...normalizeChart(chart) }, updatedAt: Date.now() }
  const target = chartFile(id)
  const temporary = `${target}.${process.pid}.tmp`
  writeFileSync(temporary, JSON.stringify({ ...record, chart: packRefresh(record.chart) }, null, 2), 'utf8')
  renameSync(temporary, target)
  return record
}

function discardMedia(file: string) {
  try { rmSync(file, { force: true }) } catch { /* Library deletion can retry cleanup. */ }
}

function isOwnedMedia(id: string, name: string) {
  return path.basename(name) === name && name.startsWith(`${id}.`) && Object.hasOwn(CONTENT_TYPES, path.extname(name))
}

function writeChartInfo(id: string, chart: Record<string, unknown>, media: Record<string, unknown>) {
  const previous = parseStoredChart(id)
  if ((!previous && typeof media.audio !== 'string') || media.audio === null) throw new Error('请选择音频文件 / Select an audio file')
  ensureLibrary()
  const next = { ...chart }
  const staged: string[] = []
  const replaced: string[] = []
  const fields = [
    { source: media.audio, directory: audioDirectory(), extensions: AUDIO_EXTENSIONS, pathKey: 'audioPath', nameKey: 'audioName' },
    { source: media.background, directory: backgroundDirectory(), extensions: new Set([...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS]), pathKey: 'backgroundPath', nameKey: 'backgroundName' },
    { source: media.cover, directory: coverDirectory(), extensions: IMAGE_EXTENSIONS, pathKey: 'coverPath', nameKey: 'coverName' },
  ]
  let record: StoredChart
  try {
    for (const { source, directory, extensions, pathKey, nameKey } of fields) {
      const oldName = previous?.chart[pathKey]
      next[pathKey] = oldName ?? ''
      next[nameKey] = previous?.chart[nameKey] ?? ''
      if (source === undefined) continue
      if (typeof oldName === 'string' && isOwnedMedia(id, oldName)) replaced.push(path.join(directory, oldName))
      if (source === null) {
        next[pathKey] = next[nameKey] = ''
        if (pathKey === 'backgroundPath') {
          next.backgroundType = ''
          next.backgroundVideoStartTime = 0
        }
        continue
      }
      if (pathKey === 'coverPath' && source instanceof Uint8Array) {
        const extension = embeddedCoverExtension(source)
        if (!extension) throw new Error('封面格式不受支持 / Unsupported cover format')
        const name = `${id}.${randomUUID()}.${extension}`
        const target = path.join(directory, name)
        staged.push(target)
        writeFileSync(target, source, { flag: 'wx' })
        next[pathKey] = name
        next[nameKey] = `cover.${extension}`
        continue
      }
      if (typeof source !== 'string' || !path.isAbsolute(source)) throw new Error('媒体文件无效 / Invalid media file')
      const extension = path.extname(source).toLowerCase()
      if (!extensions.has(extension) || !statSync(source).isFile()) throw new Error('媒体格式不受支持 / Unsupported media format')
      const name = `${id}.${randomUUID()}${extension}`
      const target = path.join(directory, name)
      staged.push(target)
      copyFileSync(source, target)
      next[pathKey] = name
      next[nameKey] = path.basename(source)
      if (pathKey === 'backgroundPath') {
        next.backgroundType = VIDEO_EXTENSIONS.has(extension) ? 'video' : 'image'
        if (next.backgroundType === 'image') next.backgroundVideoStartTime = 0
      }
    }
    record = writeStoredChart(id, next)
  } catch (error) {
    staged.forEach(discardMedia)
    throw error
  }
  replaced.forEach(discardMedia)
  return managedChart(record)
}

function removeManagedAudio(id: string, except = '') {
  ensureLibrary()
  for (const name of readdirSync(audioDirectory())) if (name.startsWith(`${id}.`) && name !== except) unlinkSync(path.join(audioDirectory(), name))
}

function copyAudioIntoLibrary(id: string, source: string) {
  const extension = path.extname(source).toLowerCase()
  if (!AUDIO_EXTENSIONS.has(extension) || !statSync(source).isFile()) throw new Error('不支持的音频文件')
  ensureLibrary()
  const name = `${id}${extension}`
  const target = path.join(audioDirectory(), name)
  const temporary = `${target}.${process.pid}.tmp`
  copyFileSync(source, temporary)
  if (existsSync(target)) unlinkSync(target)
  renameSync(temporary, target)
  removeManagedAudio(id, name)
  return name
}

function storeAudioBytes(id: string, originalName: string, bytes: Uint8Array) {
  const extension = path.extname(originalName).toLowerCase()
  if (!AUDIO_EXTENSIONS.has(extension)) throw new Error('不支持的音频文件')
  ensureLibrary()
  const name = `${id}${extension}`
  const target = path.join(audioDirectory(), name)
  const temporary = `${target}.${process.pid}.tmp`
  writeFileSync(temporary, bytes)
  if (existsSync(target)) unlinkSync(target)
  renameSync(temporary, target)
  removeManagedAudio(id, name)
  return name
}

function removeManagedBackground(id: string, except = '') {
  ensureLibrary()
  for (const name of readdirSync(backgroundDirectory())) if (name.startsWith(`${id}.`) && name !== except) unlinkSync(path.join(backgroundDirectory(), name))
}

function copyBackgroundIntoLibrary(id: string, source: string) {
  const extension = path.extname(source).toLowerCase()
  const backgroundType = VIDEO_EXTENSIONS.has(extension) ? 'video' as const : IMAGE_EXTENSIONS.has(extension) ? 'image' as const : null
  if (!backgroundType || !statSync(source).isFile()) throw new Error('不支持的背景媒体文件')
  ensureLibrary()
  const name = `${id}${extension}`
  const target = path.join(backgroundDirectory(), name)
  const temporary = `${target}.${process.pid}.tmp`
  copyFileSync(source, temporary)
  if (existsSync(target)) unlinkSync(target)
  renameSync(temporary, target)
  removeManagedBackground(id, name)
  return { name, backgroundType }
}

function storeBackgroundBytes(id: string, originalName: string, bytes: Uint8Array) {
  const extension = path.extname(originalName).toLowerCase()
  const backgroundType = VIDEO_EXTENSIONS.has(extension) ? 'video' as const : IMAGE_EXTENSIONS.has(extension) ? 'image' as const : null
  if (!backgroundType) throw new Error('不支持的背景媒体文件')
  ensureLibrary()
  const name = `${id}${extension}`
  const target = path.join(backgroundDirectory(), name)
  const temporary = `${target}.${process.pid}.tmp`
  writeFileSync(temporary, bytes)
  if (existsSync(target)) unlinkSync(target)
  renameSync(temporary, target)
  removeManagedBackground(id, name)
  return { name, backgroundType }
}

function removeManagedCover(id: string, except = '') {
  ensureLibrary()
  for (const name of readdirSync(coverDirectory())) if (name.startsWith(`${id}.`) && name !== except) unlinkSync(path.join(coverDirectory(), name))
}

function storeCoverBytes(id: string, originalName: string, bytes: Uint8Array) {
  const extension = path.extname(originalName).toLowerCase()
  if (!IMAGE_EXTENSIONS.has(extension)) throw new Error('不支持的封面图片文件')
  ensureLibrary()
  const name = `${id}${extension}`
  const target = path.join(coverDirectory(), name)
  const temporary = `${target}.${process.pid}.tmp`
  writeFileSync(temporary, bytes)
  if (existsSync(target)) unlinkSync(target)
  renameSync(temporary, target)
  removeManagedCover(id, name)
  return name
}

function copyCoverIntoLibrary(id: string, source: string) {
  if (!statSync(source).isFile()) throw new Error('无效的封面图片文件')
  return storeCoverBytes(id, source, readFileSync(source))
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'moon-audio', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } },
  { scheme: 'moon-media', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } },
  { scheme: 'moon-cover', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } },
])

function titlebarOverlay(theme: TitlebarTheme) {
  return { color: '#00000000', symbolColor: theme === 'dark' ? '#a1a1a1' : '#707070', height: TITLEBAR_HEIGHT }
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1380, height: 880, minWidth: 360, minHeight: 560, show: false, backgroundColor: defaultThemePalettes.dark.bg,
    icon: app.isPackaged ? undefined : fileURLToPath(new URL('../../build/icon.png', import.meta.url)),
    titleBarStyle: 'hidden', titleBarOverlay: titlebarOverlay('dark'),
    webPreferences: {
      preload: fileURLToPath(new URL('../preload/index.cjs', import.meta.url)),
      contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: true,
      additionalArguments: [SYSTEM_LANGUAGES_ARG + app.getPreferredSystemLanguages().join(',')],
    },
  })
  window.once('ready-to-show', () => window.show())
  const contents = window.webContents
  contents.on('did-start-navigation', (_event, _url, isInPlace, isMainFrame) => {
    if (isMainFrame && !isInPlace) void discardYoutubeImport(contents)
  })
  contents.on('render-process-gone', () => void discardYoutubeImport(contents))
  contents.once('destroyed', () => void discardYoutubeImport(contents))
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env.ELECTRON_RENDERER_URL) void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void window.loadFile(fileURLToPath(new URL('../renderer/index.html', import.meta.url)))
}

function registerIpc(): void {
  registerYoutubeImport()
  ipcMain.handle('library:read-analysis-audio', async (_event, id: unknown) => {
    if (!validId(id)) throw new Error('无效的谱面 ID')
    const record = parseStoredChart(id)
    if (!record) throw new Error('找不到这份谱面')
    return readAnalysisAudio(audioDirectory(), id, record.chart.audioPath)
  })
  ipcMain.handle('shell:open-external', (_event, value: unknown) => {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return false
    void shell.openExternal(value); return true
  })
  ipcMain.handle('shell:set-titlebar-theme', (event, value: unknown) => {
    if (value !== 'light' && value !== 'dark') return
    BrowserWindow.fromWebContents(event.sender)?.setTitleBarOverlay(titlebarOverlay(value))
  })
  ipcMain.handle('library:read-bundled-package', (_event, value: unknown) => {
    if (typeof value !== 'string' || !BUNDLED_TEST_PACKAGES.has(value)) throw new Error('不允许读取该内置资源')
    const directory = app.isPackaged ? fileURLToPath(new URL('../renderer/tests', import.meta.url)) : path.join(app.getAppPath(), 'public', 'tests')
    return new Uint8Array(readFileSync(path.join(directory, value)))
  })
  ipcMain.handle('library:list', () => {
    ensureLibrary()
    return readdirSync(chartsDirectory()).filter((name) => name.endsWith('.json'))
      .map((name) => parseStoredChart(name.slice(0, -5))).filter((value): value is StoredChart => Boolean(value))
      .map(record => summaryOf(record)).sort((a, b) => b.updatedAt - a.updatedAt)
  })
  ipcMain.handle('library:read', (_event, id: unknown) => {
    if (!validId(id)) return null
    const record = parseStoredChart(id)
    return record ? managedChart(record) : null
  })
  ipcMain.handle('library:write', (_event, id: unknown, chart: unknown) => {
    if (!validId(id) || !chart || typeof chart !== 'object') throw new Error('谱面数据无效')
    const saved = writeStoredChart(id, chart as Record<string, unknown>)
    return summaryOf(saved, saved.chart)
  })
  ipcMain.handle('library:write-info', (event, id: unknown, chart: unknown, media: unknown) => {
    if (!validId(id) || !chart || typeof chart !== 'object' || Array.isArray(chart) || !media || typeof media !== 'object' || Array.isArray(media)) {
      throw new Error('谱面数据无效 / Invalid chart data')
    }
    const { youtubeImportId, ...files } = media as Record<string, unknown>
    if (youtubeImportId !== undefined) {
      const imported = getYoutubeImport(event.sender, youtubeImportId)
      if (!imported || parseStoredChart(id)) throw new Error('YouTube 导入已失效，请重新导入 / Import expired. Import the video again.')
      files.audio ??= imported.audio
      if (files.cover === undefined) files.cover = imported.cover
    }
    const saved = writeChartInfo(id, chart as Record<string, unknown>, files)
    if (typeof youtubeImportId === 'string') void discardYoutubeImport(event.sender, youtubeImportId)
    return saved
  })
  ipcMain.handle('library:duplicate', (_event, source: unknown) => {
    const record = validId(source) && parseStoredChart(source)
    if (!record) throw new Error('Chart not found')
    const id = randomUUID()
    const chart: Record<string, unknown> = { ...normalizeManagedChart(record.chart) }
    const copied: string[] = []
    try {
      for (const [key, directory] of [['audioPath', audioDirectory()], ['backgroundPath', backgroundDirectory()], ['coverPath', coverDirectory()]]) {
        const file = chart[key]
        if (typeof file !== 'string' || !file) continue
        const ext = path.extname(file)
        if (!isOwnedMedia(record.id, file)) throw new Error('Invalid managed media')
        const name = id + ext
        copied.push(path.join(directory, name))
        copyFileSync(path.join(directory, file), path.join(directory, name))
        chart[key] = name
      }
      chart.title = String(chart.title ?? '') + ' (Copy)'
      chart.library = { ...libraryMetadata(chart.library), communityId: undefined, status: 'draft' }
      const saved = writeStoredChart(id, chart)
      return summaryOf(saved, saved.chart)
    } catch (error) {
      for (const file of copied) if (existsSync(file)) unlinkSync(file)
      throw error
    }
  })
  ipcMain.handle('library:delete', (_event, id: unknown) => {
    if (!validId(id)) return false
    const target = chartFile(id)
    if (existsSync(target)) unlinkSync(target)
    removeManagedAudio(id)
    removeManagedBackground(id)
    removeManagedCover(id)
    return true
  })
  ipcMain.handle('library:choose-audio', async (event, id: unknown) => {
    if (!validId(id)) return null
    const owner = BrowserWindow.fromWebContents(event.sender)
    if (!owner) return null
    const result = await dialog.showOpenDialog(owner, { properties: ['openFile'], filters: [{ name: 'Audio', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'flac'] }] })
    if (result.canceled) return null
    const source = result.filePaths[0]
    const audioPath = copyAudioIntoLibrary(id, source)
    return { audioPath, url: audioUrlFor(id, audioPath), name: path.basename(source) }
  })
  ipcMain.handle('library:choose-background', async (event, id: unknown) => {
    if (!validId(id)) return null
    const owner = BrowserWindow.fromWebContents(event.sender)
    if (!owner) return null
    const result = await dialog.showOpenDialog(owner, { properties: ['openFile'], filters: [{ name: 'Background media', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'mp4', 'webm'] }] })
    if (result.canceled) return null
    const source = result.filePaths[0]
    const copied = copyBackgroundIntoLibrary(id, source)
    return { backgroundPath: copied.name, backgroundType: copied.backgroundType, url: backgroundUrlFor(id, copied.name, Date.now()), name: path.basename(source) }
  })
  ipcMain.handle('library:remove-background', (_event, id: unknown) => {
    if (!validId(id)) return false
    removeManagedBackground(id); return true
  })
  ipcMain.handle('library:choose-cover', async (event, id: unknown) => {
    if (!validId(id)) return null
    const owner = BrowserWindow.fromWebContents(event.sender)
    if (!owner) return null
    const result = await dialog.showOpenDialog(owner, { properties: ['openFile'], filters: [{ name: 'Cover image', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif'] }] })
    if (result.canceled) return null
    const source = result.filePaths[0]
    const coverPath = copyCoverIntoLibrary(id, source)
    return { coverPath, url: coverUrlFor(id, coverPath, Date.now()), name: path.basename(source) }
  })
  ipcMain.handle('library:remove-cover', (_event, id: unknown) => {
    if (!validId(id)) return false
    removeManagedCover(id); return true
  })
  ipcMain.handle('library:import', async (event, source?: unknown) => {
    const owner = BrowserWindow.fromWebContents(event.sender)
    if (!owner) return null
    let sourceFile: string
    let videoFile: string | undefined
    if (source !== undefined) {
      if (!source || typeof source !== 'object' || !('id' in source) || !('video' in source) || typeof source.video !== 'boolean') throw new Error('Invalid community request')
      const release = releases.find(item => item.id === source.id)
      if (!release || (source.video && !release.videoBytes)) throw new Error('Unknown community release')
      const directory = app.isPackaged ? fileURLToPath(new URL('../renderer/community', import.meta.url)) : path.join(app.getAppPath(), 'public', 'community')
      sourceFile = path.join(directory, release.id + '.mwchart')
      if (source.video) videoFile = path.join(directory, release.id + '.mp4')
    } else {
      const result = await dialog.showOpenDialog(owner, { properties: ['openFile'], filters: [{ name: 'Moonweave Chart Package', extensions: chartPackageExtensions }, { name: 'Legacy Moonweave Chart', extensions: ['json'] }] })
      if (result.canceled) return null
      sourceFile = result.filePaths[0]
    }
    const id = crypto.randomUUID()
    if (isChartPackageFile(sourceFile)) {
      const packaged = await readChartPackage(readFileSync(sourceFile))
      if (videoFile) packaged.assets.background = { name: path.basename(videoFile), data: readFileSync(videoFile) }
      const chart = packaged.chart
      if (packaged.assets.audio) {
        chart.audioPath = storeAudioBytes(id, packaged.assets.audio.name, packaged.assets.audio.data)
        chart.audioName = packaged.assets.audio.name
      } else { chart.audioPath = ''; chart.audioName = '' }
      if (packaged.assets.background) {
        const stored = storeBackgroundBytes(id, packaged.assets.background.name, packaged.assets.background.data)
        chart.backgroundPath = stored.name; chart.backgroundName = packaged.assets.background.name; chart.backgroundType = stored.backgroundType
      } else { chart.backgroundPath = ''; chart.backgroundName = ''; chart.backgroundType = '' }
      if (packaged.assets.cover) {
        chart.coverPath = storeCoverBytes(id, packaged.assets.cover.name, packaged.assets.cover.data)
        chart.coverName = packaged.assets.cover.name
      } else { chart.coverPath = ''; chart.coverName = '' }
      return managedChart(writeStoredChart(id, { ...normalizeManagedChart(chart) }))
    }
    const chart = JSON.parse(readFileSync(sourceFile, 'utf8')) as Record<string, unknown>
    if (!chart || typeof chart !== 'object') throw new Error('谱面文件格式无效')
    const storedPath = typeof chart.audioPath === 'string' ? chart.audioPath : ''
    const audioName = typeof chart.audioName === 'string' ? chart.audioName : ''
    const candidates = [path.isAbsolute(storedPath) ? storedPath : '', storedPath && !path.isAbsolute(storedPath) ? path.resolve(path.dirname(sourceFile), storedPath) : '', audioName ? path.join(path.dirname(sourceFile), audioName) : '']
    const sourceAudio = candidates.find((candidate) => { try { return Boolean(candidate) && statSync(candidate).isFile() } catch { return false } })
    chart.audioPath = sourceAudio ? copyAudioIntoLibrary(id, sourceAudio) : ''
    const storedBackgroundPath = typeof chart.backgroundPath === 'string' ? chart.backgroundPath : ''
    const backgroundName = typeof chart.backgroundName === 'string' ? chart.backgroundName : ''
    const backgroundCandidates = [path.isAbsolute(storedBackgroundPath) ? storedBackgroundPath : '', storedBackgroundPath && !path.isAbsolute(storedBackgroundPath) ? path.resolve(path.dirname(sourceFile), storedBackgroundPath) : '', backgroundName ? path.join(path.dirname(sourceFile), backgroundName) : '']
    const sourceBackground = backgroundCandidates.find((candidate) => { try { return Boolean(candidate) && statSync(candidate).isFile() } catch { return false } })
    if (sourceBackground) {
      const copied = copyBackgroundIntoLibrary(id, sourceBackground)
      chart.backgroundPath = copied.name; chart.backgroundType = copied.backgroundType
    } else { chart.backgroundPath = ''; chart.backgroundName = ''; chart.backgroundType = '' }
    const storedCoverPath = typeof chart.coverPath === 'string' ? chart.coverPath : ''
    const coverName = typeof chart.coverName === 'string' ? chart.coverName : ''
    const coverCandidates = [path.isAbsolute(storedCoverPath) ? storedCoverPath : '', storedCoverPath && !path.isAbsolute(storedCoverPath) ? path.resolve(path.dirname(sourceFile), storedCoverPath) : '', coverName ? path.join(path.dirname(sourceFile), coverName) : '']
    const sourceCover = coverCandidates.find((candidate) => { try { return Boolean(candidate) && statSync(candidate).isFile() } catch { return false } })
    chart.coverPath = sourceCover ? copyCoverIntoLibrary(id, sourceCover) : ''
    if (!sourceCover) chart.coverName = ''
    return managedChart(writeStoredChart(id, { ...normalizeManagedChart(chart) }))
  })
  ipcMain.handle('library:export', async (event, input: unknown) => {
    if (!input || typeof input !== 'object') return null
    const payload = input as { id?: unknown; chart?: unknown }
    if (!validId(payload.id) || !payload.chart || typeof payload.chart !== 'object') return null
    const owner = BrowserWindow.fromWebContents(event.sender)
    if (!owner) return null
    const chart = normalizeChart(payload.chart)
    const title = typeof chart.title === 'string' ? chart.title : 'untitled'
    const suggested = `${title.replace(/[<>:\"/\\|?*]/g, '_') || 'untitled'}.mwchart`
    const result = await dialog.showSaveDialog(owner, { defaultPath: suggested, filters: [{ name: 'Moonweave Chart Package', extensions: ['mwchart'] }, { name: 'Legacy JSON', extensions: ['json'] }] })
    if (result.canceled || !result.filePath) return null
    if (path.extname(result.filePath).toLowerCase() === '.mwchart') {
      const assets: Parameters<typeof createChartPackage>[1] = {}
      const addManagedAsset = (kind: 'audio' | 'background' | 'cover', directory: string, storedPath: string, originalName: string) => {
        const managedName = path.basename(storedPath)
        const source = managedName ? path.join(directory, managedName) : ''
        if (source && existsSync(source)) assets[kind] = { data: readFileSync(source), name: path.basename(originalName) || managedName }
      }
      addManagedAsset('audio', audioDirectory(), chart.audioPath, chart.audioName)
      addManagedAsset('background', backgroundDirectory(), chart.backgroundPath, chart.backgroundName)
      addManagedAsset('cover', coverDirectory(), chart.coverPath, chart.coverName)
      writeFileSync(result.filePath, await createChartPackage(chart, assets))
      return result.filePath
    }
    const exported = { ...chart }
    const managedName = typeof chart.audioPath === 'string' ? path.basename(chart.audioPath) : ''
    const managedSource = managedName ? path.join(audioDirectory(), managedName) : ''
    if (managedSource && existsSync(managedSource)) {
      const audioName = typeof chart.audioName === 'string' && chart.audioName ? path.basename(chart.audioName) : managedName
      copyFileSync(managedSource, path.join(path.dirname(result.filePath), audioName))
      exported.audioPath = audioName
    }
    const managedBackgroundName = typeof chart.backgroundPath === 'string' ? path.basename(chart.backgroundPath) : ''
    const managedBackgroundSource = managedBackgroundName ? path.join(backgroundDirectory(), managedBackgroundName) : ''
    if (managedBackgroundSource && existsSync(managedBackgroundSource)) {
      const backgroundName = typeof chart.backgroundName === 'string' && chart.backgroundName ? path.basename(chart.backgroundName) : managedBackgroundName
      copyFileSync(managedBackgroundSource, path.join(path.dirname(result.filePath), backgroundName))
      exported.backgroundPath = backgroundName
    }
    const managedCoverName = path.basename(chart.coverPath)
    const managedCoverSource = managedCoverName ? path.join(coverDirectory(), managedCoverName) : ''
    if (managedCoverSource && existsSync(managedCoverSource)) {
      const coverName = chart.coverName ? path.basename(chart.coverName) : managedCoverName
      copyFileSync(managedCoverSource, path.join(path.dirname(result.filePath), coverName))
      exported.coverPath = coverName
    }
    writeFileSync(result.filePath, JSON.stringify(packRefresh(exported), null, 2), 'utf8')
    return result.filePath
  })
  ipcMain.handle('library:reveal', async () => { ensureLibrary(); await shell.openPath(libraryRoot()); return libraryRoot() })
  ipcMain.handle('library:audio-location', (_event, id: unknown, reveal: unknown) => {
    if (!validId(id) || typeof reveal !== 'boolean') return null
    const name = parseStoredChart(id)?.chart.audioPath
    if (typeof name !== 'string' || !isOwnedMedia(id, name) || !AUDIO_EXTENSIONS.has(path.extname(name))) return null
    const file = path.join(audioDirectory(), name)
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) return null
    if (reveal) shell.showItemInFolder(file)
    return file
  })
}

app.whenReady().then(() => {
  const serveManagedAsset = (request: Request, directory: string, schemeHost: string) => {
    const url = new URL(request.url)
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
    const id = url.hostname === schemeHost ? parts[0] : ''
    const name = parts[1]
    if (!validId(id) || !name || path.basename(name) !== name || !name.startsWith(`${id}.`)) return new Response('Invalid audio reference', { status: 400 })
    try {
      const bytes = readFileSync(path.join(directory, name))
      const contentType = CONTENT_TYPES[path.extname(name).toLowerCase()] || 'application/octet-stream'
      const range = request.headers.get('range')
      if (range) {
        const match = /bytes=(\d+)-(\d*)/.exec(range)
        if (match) {
          const start = Number(match[1]); const end = match[2] ? Math.min(Number(match[2]), bytes.length - 1) : bytes.length - 1
          if (start <= end && start < bytes.length) return new Response(bytes.subarray(start, end + 1), { status: 206, headers: { 'Content-Type': contentType, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${bytes.length}`, 'Accept-Ranges': 'bytes' } })
        }
      }
      return new Response(bytes, { status: 200, headers: { 'Content-Type': contentType, 'Content-Length': String(bytes.length), 'Accept-Ranges': 'bytes' } })
    } catch { return new Response('Managed asset not found', { status: 404 }) }
  }
  protocol.handle('moon-audio', (request) => serveManagedAsset(request, audioDirectory(), 'library'))
  protocol.handle('moon-media', (request) => serveManagedAsset(request, backgroundDirectory(), 'library'))
  const rendererUrl = process.env.ELECTRON_RENDERER_URL
  const rendererOrigin = rendererUrl ? new URL(rendererUrl).origin : 'null'
  protocol.handle('moon-cover', (request) => {
    const response = serveManagedAsset(request, coverDirectory(), 'library')
    // The renderer samples cover pixels in a canvas using an anonymous image request.
    response.headers.set('Access-Control-Allow-Origin', rendererOrigin)
    return response
  })
  registerIpc(); createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
