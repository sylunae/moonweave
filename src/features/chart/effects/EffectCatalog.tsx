import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Plus, Search, Trash2, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/app/i18n'
import { editorEffects } from '@/config/app'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import type { ChartEffect } from './scrollSpeed'

interface EffectModule {
  type: ChartEffect['type']
  title: string
  icon: LucideIcon
  count: number
  addLabel: string
  add(): void
  empty: string
  item(index: number): { id: string; edit(): void; content: ReactNode }
}

const pageSize = 30

export function EffectCatalog({ open, onOpenChange, modules, remove }: {
  open: boolean
  onOpenChange(open: boolean): void
  modules: EffectModule[]
  remove(id: string): void
}) {
  const { text } = useI18n()
  const [selected, setSelected] = useState<EffectModule['type'] | null>(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const previous = useRef<EffectModule['type'] | null>(null)
  const active = modules.find(module => module.type === selected)
  const pages = Math.max(1, Math.ceil((active?.count ?? 0) / pageSize))
  const current = Math.min(page, pages - 1)
  const results = modules.filter(module => module.title.toLowerCase().includes(query.trim().toLowerCase()))
  const search = text(editorEffects.search.zh, editorEffects.search.en)
  const all = text(editorEffects.catalog.zh, editorEffects.catalog.en)
  const back = () => setSelected(null)
  const catalogRef = useRef<HTMLElement>(null)
  const backRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) {
      setSelected(null)
      setQuery('')
      previous.current = null
      return
    }
    if (selected) backRef.current?.focus()
    else if (previous.current) catalogRef.current?.querySelector<HTMLButtonElement>('[data-effect="' + previous.current + '"]')?.focus()
    previous.current = selected
  }, [open, selected])

  return <Sheet open={open} onOpenChange={onOpenChange} onMobileBack={active ? back : undefined}>
    <SheetContent className="editor-sheet" onEscapeKeyDown={event => {
      if (active) { event.preventDefault(); back() }
    }}>
      <SheetHeader>
        {active && <Button ref={backRef} size="sm" variant="ghost" className="effect-back" onClick={back}><ChevronLeft />{all}</Button>}
        <SheetTitle>{active?.title ?? text(editorEffects.title.zh, editorEffects.title.en)}</SheetTitle>
        <SheetDescription>{active ? text('已添加 ' + active.count + ' 个', active.count + ' added') : text('谱面视觉特效', 'Chart visual effects')}</SheetDescription>
      </SheetHeader>
      {active ? <>
        <Button className="effect-add" onClick={active.add}><Plus />{active.addLabel}</Button>
        <section key={active.type + current} className="editor-sheet-scroll effects-section" data-scroll-region>
          <div className="tempo-change-list">
            {Array.from({ length: Math.min(pageSize, active.count - current * pageSize) }, (_, i) => {
              const item = active.item(current * pageSize + i)
              return <div key={item.id}>
                <button onClick={item.edit}>{item.content}</button>
                <Button size="icon-sm" variant="ghost" aria-label={text('删除特效', 'Delete effect')} onClick={() => remove(item.id)}><Trash2 /></Button>
              </div>
            })}
            {!active.count && <p>{active.empty}</p>}
          </div>
          {pages > 1 && <div className="effects-pagination">
            <Button variant="outline" disabled={!current} onClick={() => setPage(current - 1)}>{text('上一页', 'Previous')}</Button>
            <span>{current + 1} / {pages}</span>
            <Button variant="outline" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>{text('下一页', 'Next')}</Button>
          </div>}
        </section>
      </> : <>
        <div className="effect-search"><Search /><Input type="search" aria-label={search} placeholder={search}
          value={query} onChange={event => setQuery(event.target.value)} /></div>
        <nav ref={catalogRef} aria-label={all} className="editor-sheet-scroll effect-catalog" data-scroll-region>
          {results.map(({ type, icon: Icon, title, count }) =>
            <Button key={type} data-effect={type} variant="ghost" aria-label={title} onClick={() => { setPage(0); setSelected(type) }}>
              <Icon /><span>{title}</span><small>{count}</small><ChevronRight />
            </Button>)}
          {!results.length && <p role="status">{text(editorEffects.noMatches.zh, editorEffects.noMatches.en)}</p>}
        </nav>
      </>}
    </SheetContent>
  </Sheet>
}
