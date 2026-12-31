import { Gamepad2, Info, Library, Palette, Settings, SlidersHorizontal, UserRound, UsersRound } from 'lucide-react'
import { englishAppName } from './brand'

export const earlyAccessCopy = {
  title: { zh: '早期版本说明', en: 'Early access' },
  description: {
    zh: '织月制谱目前处于早期开发阶段，暂未提供可下载的应用版本。许多功能仍在制作中，使用时可能会遇到较多 Bug。',
    en: 'Moonweave is in early development. A downloadable app is not yet available. Many features are still in progress, and bugs may be frequent.',
  },
  follow: { zh: '想获取最新资讯，可以在 Instagram 关注作者', en: 'For the latest updates, follow the creator on Instagram' },
  language: { zh: '界面语言', en: 'App language' },
  continue: { zh: '开始使用', en: 'Get started' },
  instagram: { handle: '@sylunae', url: 'https://www.instagram.com/sylunae/' },
} as const

export const settingsCopy = {
  title: { zh: '设置', en: 'Settings' },
  modules: { zh: '设置模块', en: 'Settings modules' },
  backToPlay: { zh: '返回试玩', en: 'Back to playtest' },
  frameRate: { zh: '应用帧率上限', en: 'App frame rate limit' },
  frameRateDescription: { zh: '限制应用动画帧率以降低性能消耗。', en: 'Limit app animation updates to reduce resource usage.' },
  frameRateOptions: {
    60: { zh: '锁定 60 FPS', en: '60 FPS' },
    120: { zh: '锁定 120 FPS', en: '120 FPS' },
    unlimited: { zh: '不限制', en: 'Unlimited' },
  },
} as const

export const settingsModules = {
  general: { label: { zh: '常规', en: 'General' }, icon: SlidersHorizontal },
  appearance: { label: { zh: '外观', en: 'Appearance' }, icon: Palette },
  play: { label: { zh: '游玩', en: 'Play' }, icon: Gamepad2 },
  about: { label: { zh: '关于', en: 'About' }, icon: Info },
} as const

export const chartImportCopy = {
  withMedia: { zh: '导入 JSON 与媒体', en: 'Import JSON with media' },
} as const

export const youtubeImportCopy = {
  toggle: { zh: '从 YouTube 导入', en: 'Import from YouTube' },
  link: { zh: 'YouTube 视频链接', en: 'YouTube video link' },
  install: { zh: '下载并安装插件', en: 'Download and install plugin' },
  requirements: { zh: '首次导入需安装 yt-mp3 插件（yt-dlp 和 FFmpeg，约 53 MB）。', en: 'First-time import requires the yt-mp3 plugin (yt-dlp and FFmpeg, about 53 MB).' },
  loading: { zh: '正在检查插件…', en: 'Checking plugin…' },
  installing: { zh: '正在安装插件…', en: 'Installing plugin…' },
  installFailed: { zh: '插件安装失败，请检查网络后重试。', en: 'Plugin installation failed. Check your connection and try again.' },
  statusFailed: { zh: '无法检查插件状态。', en: 'Could not check plugin status.' },
  retry: { zh: '重试', en: 'Retry' },
  download: { zh: '导入音频与信息', en: 'Import audio and details' },
  downloading: { zh: '正在读取视频信息并下载 MP3…', en: 'Reading video details and downloading MP3…' },
  errors: {
    link: { zh: '请输入有效的 YouTube 视频链接。', en: 'Enter a valid YouTube video link.' },
    tools: { zh: '请先安装 yt-mp3 插件。', en: 'Install the yt-mp3 plugin first.' },
    busy: { zh: '另一项导入正在运行，请稍后重试。', en: 'Another import is running. Try again shortly.' },
    duration: { zh: '请选择时长不超过一小时、已结束直播或已发布的视频。', en: 'Choose a published video or completed stream up to one hour long.' },
    failed: { zh: '无法导入视频。请检查网络和视频是否可播放后重试。', en: 'Could not import the video. Check your connection and that the video plays, then try again.' },
  },
} as const

export const hitSoundCopy = {
  volume: { zh: '打击音量', en: 'Hit volume' },
  title: { zh: '打击音效', en: 'Hit sound' },
  single: { zh: '单击试听', en: 'Single hit' },
  burst: { zh: '连打试听', en: 'Rapid hits' },
  names: {
    A: { zh: 'A · 晶体爆裂', en: 'A · Crystal burst' },
    B: { zh: 'B · 机械重击', en: 'B · Mechanical punch' },
    E: { zh: 'E · 冰晶碎裂', en: 'E · Ice shards' },
    G: { zh: 'G · 爆裂军鼓', en: 'G · Snare' },
  },
} as const

export const offsetCopy = {
  title: { zh: '游玩偏移', en: 'Play offset' },
  hint: { zh: '正值让音符和判定更晚，负值让它们更早。仅影响游玩。', en: 'Positive values delay notes and judgments. Negative values advance them. Only applies during play.' },
  calibrate: { zh: '节奏校准', en: 'Calibrate timing' },
  guide: { zh: '先听一次重拍，再跟着重拍按空格、轨道键或点按判定线。稳定后自动保存。', en: 'Listen to one accent, then tap the line or press Space or a lane key on each loud beat. Consistent results save automatically.' },
  unstable: { zh: '有效击打不足或偏差过大，已保留原偏移。请跟随重拍重试。', en: 'Offset unchanged. Try again on the accented beats.' },
} as const

export const playSettingsCopy = {
  autoTrackMode: { zh: '自动切换轨道', en: 'Automatic track layout' },
  autoTrackHint: { zh: '手机横屏时使用倾斜轨道，其他情况使用垂直轨道。', en: 'Use a tilted track on phones in landscape and a vertical track otherwise.' },
  trackMode: { zh: '轨道模式', en: 'Track layout' },
  tiltedTrack: { zh: '倾斜轨道', en: 'Tilted track' },
  verticalTrack: { zh: '垂直 4K 轨道', en: 'Vertical 4K track' },
  trackBackgroundDimming: { zh: '轨道背景压暗', en: 'Dim track background' },
  judgmentDisplay: { zh: '判定显示位置', en: 'Judgment display position' },
  judgmentLane: { zh: '音符判定线', en: 'Judgment line' },
  judgmentCenter: { zh: '舞台中央', en: 'Center of stage' },
} as const

export const particleAppearanceCopy = {
  title: { zh: '粒子特效', en: 'Particle effects' },
  description: { zh: '设置游玩时点击和长按音符的特效。', en: 'Choose the effects for tap and hold notes during play.' },
  selected: { zh: '当前外观', en: 'Active appearance' },
  builtIn: { zh: '默认外观', en: 'Default appearance' },
  add: { zh: '添加外观', en: 'Add appearance' },
  rename: { zh: '重命名', en: 'Rename' },
  remove: { zh: '删除外观', en: 'Delete appearance' },
  name: { zh: '外观名称', en: 'Appearance name' },
  tap: { zh: '点击特效', en: 'Tap effect' },
  hold: { zh: '长按特效', en: 'Hold effect' },
  formats: { zh: '支持 GIF 动图或按行排列的 4 × 4 PNG 精灵图，每张文件不超过 8 MB。', en: 'Use an animated GIF or a row-major 4 × 4 PNG sprite sheet. Each file can be up to 8 MB.' },
  renameDescription: { zh: '为这套粒子特效设置新名称。', en: 'Give these particle effects a new name.' },
  removeDescription: { zh: '将删除这套特效并切回默认外观。', en: 'These effects will be deleted and the default appearance will be restored.' },
  save: { zh: '保存', en: 'Save' },
  cancel: { zh: '取消', en: 'Cancel' },
  retry: { zh: '重试', en: 'Retry' },
  loading: { zh: '正在读取外观…', en: 'Loading appearances…' },
  importing: { zh: '正在解析特效…', en: 'Processing effects…' },
  loadFailed: { zh: '无法读取自定义外观。', en: 'Could not load custom appearances.' },
  previewFailed: { zh: '无法加载这套特效，游玩时会使用默认外观。', en: 'These effects could not be loaded. Play will use the default appearance.' },
  saveFailed: { zh: '无法保存更改，请重试。', en: 'Could not save your changes. Please try again.' },
  invalid: { zh: '图片无法解析，请检查文件后重试。', en: 'Could not read this image. Check the file and try again.' },
  format: { zh: '请选择 GIF 动图或正方形 4 × 4 PNG 精灵图。', en: 'Choose an animated GIF or a square 4 × 4 PNG sprite sheet.' },
  limits: { zh: '图片超出导入限制。GIF 最长 15 秒、最多 120 帧、边长不超过 1024 像素。PNG 边长不超过 4096 像素。', en: 'Image exceeds import limits. GIFs can be up to 15 seconds, 120 frames and 1024 pixels per side. PNGs can be up to 4096 pixels per side.' },
} as const

export const improvisationCopy = {
  title: { zh: '即兴制谱', en: 'Improvise' },
  entry: { zh: '从当前位置演奏 · 记录敲击并向上退场', en: 'Play from here · Record taps moving upward' },
  save: { zh: '保存这次即兴演奏？', en: 'Save this performance?' },
  description: { zh: '按当前谱面的节拍网格，根据密度对齐至 1/4、1/8 或 1/16 拍，可撤销。', en: 'Align taps to this chart’s beat grid at 1/4, 1/8 or 1/16 of a beat based on density. You can undo this.' },
  discard: { zh: '不保存并退出', en: 'Discard and exit' },
  confirm: { zh: '保存到制谱器', en: 'Save to editor' },
  cancel: { zh: '继续演奏', en: 'Continue performance' },
  conflict: { zh: '这些位置已有音符', en: 'Notes already occupy these positions' },
  conflictDescription: { zh: '覆盖会替换同轨道重叠的原音符（包含长按）；保留则跳过冲突的新音符，其余敲击仍会保存。', en: 'Overwrite replaces overlapping notes in the same lane, including holds. Keep existing skips conflicting new taps and saves the rest.' },
  overwrite: { zh: '覆盖重叠音符', en: 'Overwrite overlaps' },
  keep: { zh: '保留原音符', en: 'Keep existing' },
  failed: { zh: '保存失败，演奏结果仍保留，请重试', en: 'Save failed. Your recording is retained; retry saving.' },
} as const

export const playtestRateLabel = { zh: '试玩播放速度', en: 'Playtest speed' }
export const editorLaneKeys = ['D', 'F', 'J', 'K'] as const
export const editorShortcutCopy = {
  title: ['键盘制谱', 'Keyboard editing'],
  instructions: ['在判定线落音。长按音符分两次输入，移动到终点后再按同一轨。', 'Place notes at the judgment line. For a HOLD, move to the end and press the same lane again.'],
  commands: [
    [editorLaneKeys.join(' '), '落音 / 选中已有音符', 'Place / select a note'],
    ['1 / 2', '单键 / 长按', 'NOTE / HOLD'],
    ['R', '切换红区', 'Toggle red zones'],
    ['X', '特效面板', 'Effects panel'],
    ['Shift+X', '当前格设置变速', 'Set speed here'],
    ['E', '切换删除工具', 'Toggle eraser'],
    ['A · Enter', '区域 · 标记起止点', 'Region · mark endpoints'],
    ['Esc', '取消操作 / 清空选择', 'Cancel / deselect'],
    ['↑ / ↓', '前进 / 后退一格', 'Next / previous grid line'],
    ['→ / ←', '前进 / 后退一拍', 'Next / previous beat'],
    ['Space / Q', '播放 / 暂停', 'Play / pause'],
    ['[ / ]', '调节分拍', 'Snap precision'],
    ['− / +', '缩放时间轴', 'Zoom timeline'],
    [', / .', '减速 / 加速', 'Slower / faster'],
    ['P', '谱面试玩', 'Playtest'],
    ['B', '设置当前拍 BPM', 'Set BPM here'],
    ['T', 'BPM 变化', 'BPM changes'],
    ['S', '谱面设置', 'Chart settings'],
    ['Shift+↑ ↓', '选中音符移动一格', 'Nudge notes by one grid line'],
    ['Shift+← →', '选中音符移动一轨', 'Move notes one lane'],
    ['M', '镜像选中音符', 'Mirror selection'],
    ['Del', '删除选中音符', 'Delete selected notes'],
    ['Ctrl+A', '全选当前模式音符', 'Select all in mode'],
    ['Ctrl+C / V', '复制 / 粘贴', 'Copy / paste'],
    ['Ctrl+Z / Y', '撤回 / 重做', 'Undo / redo'],
    ['Ctrl+S', '保存', 'Save'],
  ],
} as const

export const editorTraceCopy = { zh: '下载播放同步诊断', en: 'Download playback sync data' } as const

export const shakeCopy = {
  title: ['轨道震动', 'Track shake'],
  add: ['添加震动', 'Add shake'],
  hint: ['点击节拍线或按 Enter 放置一次震动', 'Click a beat line or press Enter to place a shake'],
  presets: {
    kick: ['重击', 'Kick'],
    bounce: ['回弹', 'Bounce'],
    sway: ['横摆', 'Sway'],
    rattle: ['碎震', 'Rattle'],
  },
} as const
export const editorEffects = {
  density: { zh: '音符密集度', en: 'Note density' },
  speedPreview: { zh: '变速预览', en: 'Preview SV' },
  previewHint: { zh: '让轨道跟随变速特效滚动，保留特效标记', en: 'Preview scroll speed changes with effect markers visible' },
  title: { zh: '特效', en: 'Effects' },
  catalog: { zh: '全部特效', en: 'All effects' },
  search: { zh: '搜索特效', en: 'Search effects' },
  noMatches: { zh: '没有匹配的特效', en: 'No matching effects' },
  draw: { zh: '点击瞬变，拖动渐变', en: 'Click for instant, drag for gradual' },
  scrollSpeed: { zh: '变速', en: 'Scroll speed' },
  curves: {
    linear: { zh: '线性', en: 'Linear' },
    easeIn: { zh: '缓入', en: 'Ease in' },
    easeOut: { zh: '缓出', en: 'Ease out' },
    easeInOut: { zh: '缓入缓出', en: 'Ease in out' },
    custom: { zh: '自定义', en: 'Custom' },
  },
  curve: { zh: '渐变曲线', en: 'Transition curve' },
  preview: { zh: '速度曲线预览', en: 'Speed curve preview' },
  start: { zh: '起点', en: 'Start' },
  end: { zh: '终点', en: 'End' },
  pick: { zh: '选节拍线', en: 'Pick beat line' },
  remove: { zh: '删除此段', en: 'Delete effect' },
  previous: { zh: '上一段', en: 'Previous effect' },
  next: { zh: '下一段', en: 'Next effect' },
  changed: { zh: '未保存', en: 'Unsaved changes' },
  discard: { zh: '放弃修改', en: 'Discard changes' },
  keepEditing: { zh: '继续编辑', en: 'Keep editing' },
  discardTitle: { zh: '放弃当前修改？', en: 'Discard current changes?' },
  discardDescription: { zh: '当前变速设置尚未保存。', en: 'These speed settings have not been saved.' },
  control: { zh: '控制点', en: 'Control point' },
  invalidCurve: { zh: '四个控制点坐标均需在 0–1 之间', en: 'All four control coordinates must be between 0 and 1' },
  back: { zh: '点击目标节拍线 · Esc 返回设置', en: 'Choose a beat line · Esc to return to settings' },
} as const

export const audioFileLocationCopy = {
  title: { zh: '音频文件位置', en: 'Audio file location' },
  loading: { zh: '正在查找音频文件…', en: 'Finding the audio file…' },
  unavailable: { zh: '无法定位音频文件。', en: 'Could not locate the audio file.' },
  reveal: { zh: '在文件夹中显示', en: 'Show in folder' },
} as const

export const bpmDetectionCopy = {
  detect: { zh: '检测 BPM', en: 'Detect BPM' },
  detecting: { zh: '正在检测 BPM…', en: 'Detecting BPM…' },
  analyzing: { zh: '音频已导入，正在检测 BPM…', en: 'Audio imported. Detecting BPM…' },
  title: { zh: '应用检测到的 BPM？', en: 'Apply detected BPM?' },
  uncertainTitle: { zh: 'BPM 检测结果不确定', en: 'Uncertain BPM estimate' },
  description: { zh: '仅修改初始 BPM，保留音符、特效、偏移和变速点的时间。可撤销。', en: 'Changes only the initial BPM. Note, effect, offset and tempo-change times are preserved. You can undo this.' },
  uncertain: { zh: '节奏不稳定或可能存在变速，请试听确认。', en: 'The rhythm is unclear or may change tempo. Check by listening.' },
  unavailable: { zh: '未找到稳定节奏，请手动设置 BPM。', en: 'No stable rhythm found. Set the BPM manually.' },
  unsupported: { zh: '已跳过 BPM 分析：支持 8 秒至 10 分钟、32 MB 以内的单声道或立体声音频。', en: 'BPM analysis skipped: supports mono/stereo audio from 8 seconds to 10 minutes, up to 32 MB.' },
  failed: { zh: 'BPM 分析失败：音频读取、解码或分析异常，请手动设置。', en: 'BPM analysis failed while reading, decoding or analyzing the audio. Set it manually.' },
  label: { zh: '初始 BPM（估算）', en: 'Initial BPM (estimate)' },
  half: { zh: '半速', en: 'Half' },
  double: { zh: '倍速', en: 'Double' },
  ignore: { zh: '忽略', en: 'Ignore' },
  apply: { zh: '应用 BPM', en: 'Apply BPM' },
  applied: { zh: '已应用初始 BPM，可撤销', en: 'Initial BPM applied. You can undo this.' },
} as const

export type RouteId = keyof typeof primaryNavigation | 'editor' | 'playtest'

export const noteImportTitle = { zh: '导入音符', en: 'Import notes' }
export const backgroundVideoPreviewCopy = {
  title: { zh: '视频同步预览', en: 'Video sync preview' },
  close: { zh: '关闭视频预览', en: 'Close video preview' },
  muted: { zh: '视频静音', en: 'Video muted' },
  waiting: { zh: '等待视频开始', en: 'Waiting for video to start' },
  videoError: { zh: '无法播放背景视频', en: 'Unable to play background video' },
  audioRequired: { zh: '请先选择谱面音频', en: 'Select chart audio first' },
  position: { zh: '谱面播放位置', en: 'Chart playback position' },
} as const

const primaryNavigation = {
  profile: { label: { zh: '头像', en: 'Profile' }, icon: UserRound },
  manage: { label: { zh: '谱面', en: 'Charts' }, icon: Library },
  community: { label: { zh: '社区', en: 'Community' }, icon: UsersRound },
  settings: { label: settingsCopy.title, icon: Settings },
} as const

export const appConfig = {
  name: import.meta.env.VITE_APP_NAME || '织月制谱',
  englishName: englishAppName,
  shortName: '织月制谱',
  titlebar: `${englishAppName.toUpperCase()} · CHART STUDIO`,
  description: import.meta.env.VITE_APP_DESCRIPTION || '织月制谱（Moonweave Chart Editor）——支持桌面与网页的 4K 下落式谱面编辑和游玩工具。',
  navigation: primaryNavigation,
  navigationLabel: { zh: '主导航', en: 'Main navigation' },
} as const

export function isRouteId(value: string): value is RouteId {
  return Object.hasOwn(primaryNavigation, value) || value === 'editor' || value === 'playtest'
}

export const playHudLabels = { combo: 'COMBO', score: 'SCORE', accuracy: 'ACCURACY' } as const
export const resultCopy = {
  accuracy: { zh: '分段准确率', en: 'Accuracy over time' },
  timing: { zh: '按键偏差', en: 'Hit timing' },
  average: { zh: '平均', en: 'Mean' },
  empty: { zh: '暂无命中', en: 'No hits' },
  rest: { zh: '无判定', en: 'No judgments' },
} as const
export const timingLabels = { Early: 'FAST', Late: 'SLOW' } as const

export const playPauseCopy = {
  pause: { zh: '暂停', en: 'Pause' },
  resume: { zh: '继续', en: 'Resume' },
  restart: { zh: '重头开始', en: 'Restart from beginning' },
  restartFromEntry: { zh: '从试玩起点重试', en: 'Retry from playtest start' },
  leave: { zh: '退出游玩', en: 'Leave play' },
  backToEditor: { zh: '返回编辑器', en: 'Back to editor' },
  openingTrace: { zh: '下载开场诊断', en: 'Download opening trace' },
  preparingAudio: { zh: '正在准备游玩音频…', en: 'Preparing play audio…' },
  audioUnavailable: { zh: '歌曲音频无法加载', en: 'Could not load song audio' },
} as const

export const autoPlayCopy = { zh: '自动演奏', en: 'Auto Play' } as const

export const redZoneCopy = {
  mode: { zh: '红区模式', en: 'Red zones' },
  hit: { zh: '踩中红区', en: 'Red zone' },
} as const
export const editorOverlapCopy = {
  note: ['同轨音符重叠', 'Overlapping notes in this lane'],
  locate: ['定位重叠音符', 'Find overlapping notes'],
} as const
export const notePropertiesCopy = {
  inspector: ['检查器', 'Inspector'],
  title: ['音符属性', 'Note properties'], emptySelection: ['请选择音符', 'Select notes'],
  close: ['关闭音符属性', 'Close note properties'],
  id: ['音符 ID', 'Note ID'],
  role: ['用途', 'Role'], play: ['参与判定', 'Gameplay'], visual: ['仅演出', 'Visual only'],
  status: ['音符状态', 'Note status'], enabled: ['启用', 'Enabled'], disabled: ['已禁用', 'Disabled'],
  base: ['基础滚动倍率 (×)', 'Base scroll speed (×)'],
  effects: ['特效', 'Effects'], preset: ['替换为特效预设', 'Replace with preset'], reset: ['重置特效', 'Reset effects'],
  resetDescription: ['将所选音符的基础滚动倍率恢复为 1×，并清除所有特效关键帧。', 'Restore the base scroll speed to 1× and clear all effect keyframes on the selected notes.'],
  cancel: ['取消', 'Cancel'],
  dive: ['双段俯冲', 'Double dive'], easeOut: ['缓出', 'Ease out'],
  scrollSource: ['全局变速', 'Global speed'], follow: ['跟随', 'Follow'], independent: ['忽略', 'Ignore'],
  screenY: ['距屏幕顶部 (%)', 'From screen top (%)'],
  screenHelp: ['按音符头定位。末帧后按倍率比例走完到判定线的距离，向上位移另行叠加。', 'Positions the head. After the last key, speed ratios divide the remaining distance to judgment. Upward offset is added separately.'],
  slow: ['慢落', 'Slow approach'], brake: ['平滑减速', 'Smooth deceleration'],
  stop: ['半途停顿', 'Hold position'], reverse: ['倒退', 'Reverse'], reveal: ['中途显现', 'Reveal'],
  glitch: ['阶跃抖动', 'Step jitter'], rebound: ['命中回弹', 'Hit rebound'],
  keyframes: ['关键帧', 'Keyframes'],
  templates: ['特效模板', 'Effect templates'], rewind: ['时间倒流', 'Time rewind'],
  quantize: ['量子化', 'Quantization'], refresh: ['位置刷新', 'Position refresh'],
  refreshMode: ['刷新方式', 'Refresh mode'], fixed: ['固定间隔', 'Fixed interval'],
  rhythm: ['跟随音符节奏', 'Follow note rhythm'], manual: ['自定义刷新点', 'Custom points'],
  refreshStart: ['开始拍', 'Start beat'], refreshEnd: ['结束拍', 'End beat'],
  rate: ['每拍刷新次数', 'Updates per beat'], interval: ['间隔（拍）', 'Interval (beats)'],
  unit: ['间隔单位', 'Spacing unit'], guarantee: ['保证判定拍刷新', 'Include judgment beats'],
  taps: ['普通音符', 'Taps'], heads: ['长按头部', 'Hold heads'], tails: ['长按尾部', 'Hold tails'],
  includeVisual: ['包含仅演出音符', 'Include visual notes'],
  extract: ['提取选中音符', 'Extract selection'], cursor: ['添加当前位置', 'Add playhead'],
  points: ['刷新拍（逗号或换行分隔）', 'Refresh beats (comma or line separated)'],
  refreshOrder: ['结束拍须晚于开始拍。', 'End must follow start.'],
  refreshLimit: ['刷新点过密，请增大间隔或缩短区间。', 'Too many points. Increase spacing or shorten the range.'],
  refreshOutside: ['自定义刷新拍须在区间内。', 'Keep custom points within the range.'],
  refreshHelp: ['含首尾拍。仅替换区间内的刷新点，其他属性保留。', 'Includes both ends. Only refresh points in this range are replaced.'],
  refreshCount: ['刷新点', 'Refresh points'], refreshWindow: ['刷新区间', 'Refresh window'],
  clearWindow: ['移除区间', 'Remove window'], refreshPoint: ['刷新拍', 'Refresh beat'],
  refreshConflict: ['刷新拍不能重复或跨入其他区间。', 'Avoid duplicate beats or overlapping windows.'],
  refreshMixed: ['选区的刷新点不同，请分别选择编辑。', 'Select notes with matching refresh points to edit together.'],
  refreshSingle: ['至少两个刷新点才会定格位置。', 'Add a second point to hold position.'],
  rewindStart: ['倒流开始拍', 'Start beat'], rewindTurn: ['折返拍', 'Turn beat'],
  syncBeat: ['恢复正常拍', 'Sync beat'], sourceBeat: ['从哪一拍倒放', 'Rewind from beat'],
  reverseCurve: ['倒流曲线', 'Reverse curve'], returnCurve: ['回落曲线', 'Return curve'],
  easeIn: ['缓入', 'Ease in'], cubicIn: ['三次缓入', 'Cubic in'],
  generate: ['生成关键帧', 'Generate keyframes'],
  rewindHelp: ['仅替换所选音符的视觉时间。屏幕定位优先，已有倍率仍生效。', 'Replaces only visual time. Screen pins take priority and speed settings still apply.'],
  rewindOrder: ['请按开始、折返、恢复的顺序填写，恢复拍不能晚于首个音符。', 'Use start < turn < sync. Sync by the first selected note.'],
  rewindSource: ['倒放起点必须晚于折返时的视觉拍。', 'Start from a visual beat later than the turning point.'],
  visualBeat: ['视觉时间（拍）', 'Visual time (beats)'], targetBeat: ['视觉拍', 'Visual beat'],
  visualHelp: ['至少两帧。仅在首末帧之间按视觉拍滚动，末帧两列填相同拍号可接回正常下落。', 'Use at least two keys. Visual time applies only within their range. Match both beats on the last key to rejoin normal scroll.'],
  speed: ['滚动倍率 (×)', 'Speed (×)'], offset: ['向上位移 (%)', 'Upward offset (%)'], opacity: ['不透明度 (%)', 'Opacity (%)'],
  hitOffset: ['命中向上位移 (%)', 'Hit offset (%)'], hitOpacity: ['命中不透明度 (%)', 'Hit opacity (%)'],
  beat: ['节拍', 'Beat'], ms: ['命中后 (ms)', 'Since hit (ms)'], value: ['数值', 'Value'],
  interpolation: ['插值', 'Interpolation'], step: ['阶跃', 'Step'], linear: ['线性', 'Linear'], smooth: ['平滑', 'Smooth'],
  add: ['添加关键帧', 'Add keyframe'], remove: ['删除关键帧', 'Delete keyframe'],
  previousPage: ['上一页', 'Previous page'], nextPage: ['下一页', 'Next page'],
  noCommonKeys: ['无共同关键帧', 'No shared keyframes'],
  duplicateTime: ['同一属性的关键帧时间不能重复。', 'Keyframes on the same property must have unique times.'],
  invalidNumber: ['请输入范围内的数字。', 'Enter a number within the allowed range.'],
} as const
export const communityCopy = {
  phoneVideoHint: { zh: '背景视频可能导致手机游玩卡顿。建议关闭「背景视频」后再下载。', en: 'Background video may cause stuttering on phones. For smoother play, turn off Video before downloading.' },
  noticeTitle: { zh: '社区谱面上传', en: 'Community chart uploads' },
  noticeBody: { zh: '社区暂不支持用户上传自定义谱面。你可以下载或直接游玩现有谱面。', en: 'Custom chart uploads are not available yet. You can download existing charts or play them directly.' },
  dismissNotice: { zh: '知道了', en: 'Got it' },
  demo: { zh: '示例数据', en: 'Sample data' },
  upload: { zh: '上传谱面', en: 'Upload chart' },
  download: { zh: '下载', en: 'Download' },
  saved: { zh: '已下载', en: 'Downloaded' },
  browse: { zh: '全部曲目', en: 'All songs' },
  search: { zh: '曲名、曲师、@谱师、版本、Lv.19', en: 'Song, artist, @mapper, mix, Lv.19' },
  audio: { zh: '全部音频', en: 'All audio' },
  quality: { zh: '全部状态', en: 'All statuses' },
  stable: { zh: 'Stable · 通过质检', en: 'Stable · Reviewed' },
  alpha: { zh: 'Alpha · 未审核', en: 'Alpha · Unreviewed' },
  original: { zh: '原版音频', en: 'Original audio' },
  uploaded: { zh: '上传', en: 'Uploaded by' },
  more: { zh: '显示更多', en: 'Show more' },
  versions: { zh: '个音频版本', en: 'audio versions' },
  sort: { zh: '谱面排序', en: 'Sort charts' },
  byLevel: { zh: '难度从低到高', en: 'Level ↑' },
  byMapper: { zh: '按谱师', en: 'Mapper' },
  byReview: { zh: 'Stable 优先', en: 'Stable first' },
  level: { zh: '全部难度', en: 'All levels' },
  empty: { zh: '没有匹配的谱面', en: 'No matching charts' },
  reset: { zh: '清除筛选', en: 'Clear filters' },
  mapper: { zh: '谱师', en: 'Mapper' },
  notes: { zh: '音符', en: 'notes' },
} as const
