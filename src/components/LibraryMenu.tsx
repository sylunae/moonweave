import { Ellipsis, FileUp, FolderOpen } from 'lucide-react'
import { chartImportCopy } from '@/config/app'
import { useI18n } from '@/app/i18n'
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from './ui/dropdown-menu'
import { GameButton } from './ui/game-controls'

export function LibraryMenu({ onStorage, onImportWithMedia }: { onStorage(): void; onImportWithMedia?(): void }) {
  const { text, language } = useI18n()
  return <DropdownMenu><DropdownMenuTrigger asChild><GameButton size="icon" aria-label={text('更多谱面操作', 'More chart actions')}><Ellipsis /></GameButton></DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      {onImportWithMedia && <DropdownMenuItem onSelect={onImportWithMedia}><FileUp />{chartImportCopy.withMedia[language]}</DropdownMenuItem>}
      <DropdownMenuItem onSelect={onStorage}><FolderOpen />{text('存储位置', 'Storage location')}</DropdownMenuItem>
    </DropdownMenuContent></DropdownMenu>
}
