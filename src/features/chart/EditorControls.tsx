import { memo, type ComponentProps } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeftRight } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useI18n } from '@/app/i18n'
import { editorShortcutCopy } from '@/config/app'
import { GameButton } from '@/components/ui/game-controls'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

type EditorButtonProps = ComponentProps<typeof GameButton> & {
  label: string
  shortcut?: string
  hint?: string
}

export function EditorButton({ label, shortcut, hint, children, ...props }: EditorButtonProps) {
  return <Tooltip>
    <TooltipTrigger asChild>
      <span className="editor-button-wrap">
        <GameButton size="icon-sm" aria-keyshortcuts={shortcut} aria-label={label} {...props}>{children}</GameButton>
      </span>
    </TooltipTrigger>
    <TooltipContent side="bottom" sideOffset={6}>{hint ?? label}{shortcut && <kbd className="editor-key">{shortcut.replace('Control', 'Ctrl')}</kbd>}</TooltipContent>
  </Tooltip>
}

export function EditorShortcuts({ compact = false }: { compact?: boolean }) {
  const { text } = useI18n()
  const commands = compact ? editorShortcutCopy.commands.slice(0, 12) : editorShortcutCopy.commands
  return <div className="editor-shortcuts" data-scroll-region>
    {compact && <h3>{text(...editorShortcutCopy.title)} <kbd className="editor-key">F1</kbd></h3>}
    {commands.map(([keys, zh, en]) => <div key={keys}>
      <span>{text(zh, en)}</span><kbd className="editor-key">{keys}</kbd>
    </div>)}
    {compact && <p>{text(...editorShortcutCopy.instructions)}</p>}
  </div>
}

const subdivisions = [2, 3, 4, 6, 8, 12, 16, 24, 32] as const
export type Subdivision = (typeof subdivisions)[number]

export function stepSubdivision(current: Subdivision, direction: -1 | 1) {
  return subdivisions[subdivisions.indexOf(current) + direction] ?? current
}

export const SnapControl = memo(function SnapControl({ value, onChange }: {
  value: Subdivision
  onChange(value: Subdivision): void
}) {
  const { text } = useI18n()
  return <div className="editor-snap" role="group" aria-label={text('分拍', 'Snap')}>
    <EditorButton label={text('降低吸附精度', 'Decrease snap precision')} shortcut="[" disabled={value === subdivisions[0]}
      onClick={() => onChange(stepSubdivision(value, -1))}><ChevronLeft /><kbd aria-hidden>[</kbd></EditorButton>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <GameButton className="snap-value">{text('分拍', 'Snap')} 1/{value}</GameButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center">
        <DropdownMenuRadioGroup value={String(value)} onValueChange={raw => {
          const next = subdivisions.find(item => item === Number(raw))
          if (next) onChange(next)
        }}>
          {subdivisions.map(item => <DropdownMenuRadioItem key={item} value={String(item)}>1/{item}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
    <EditorButton label={text('提高吸附精度', 'Increase snap precision')} shortcut="]" disabled={value === subdivisions.at(-1)}
      onClick={() => onChange(stepSubdivision(value, 1))}><kbd aria-hidden>]</kbd><ChevronRight /></EditorButton>
  </div>
})

const widths = [320, 420, 560, 640, 720, 840, 960]
export function TrackWidthMenu({ value, onChange }: { value: number; onChange(width: number): void }) {
  const { text } = useI18n()
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <GameButton className="editor-width-menu" aria-label={text('轨道宽度', 'Lane width') + ' ' + value + ' px'}>
        <ChevronsLeftRight />{text('轨宽', 'Width')}<span>{value} px</span>
      </GameButton>
    </DropdownMenuTrigger>
    <DropdownMenuContent>
      <DropdownMenuRadioGroup value={String(value)} onValueChange={raw => onChange(Number(raw))}>
        {widths.map(width => <DropdownMenuRadioItem key={width} value={String(width)}>{width} px</DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
}
