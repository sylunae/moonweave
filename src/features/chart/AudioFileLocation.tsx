import { useEffect, useState } from 'react'
import { FolderOpen } from 'lucide-react'
import { useI18n } from '@/app/i18n'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { audioFileLocationCopy as copy } from '@/config/app'
import type { MoonweaveAPI } from '@/shared/electron'

export function AudioFileLocation({ chartId, locate }: {
  chartId: string
  locate: MoonweaveAPI['audioFileLocation']
}) {
  const { text } = useI18n()
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<string | null>()

  useEffect(() => {
    if (!open) return
    let current = true
    void locate(chartId, false).catch(() => null).then((path) => {
      if (current) setFile(path)
    })
    return () => { current = false }
  }, [chartId, locate, open])

  const reveal = async () => {
    setFile(await locate(chartId, true).catch(() => null))
  }

  return <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (next) setFile(undefined) }}>
    <DialogTrigger asChild>
      <Button type="button" variant="outline" size="sm" className="mt-2"><FolderOpen />{text(copy.title.zh, copy.title.en)}</Button>
    </DialogTrigger>
    <DialogContent size="md">
      <DialogHeader>
        <DialogTitle>{text(copy.title.zh, copy.title.en)}</DialogTitle>
        <DialogDescription className="select-text break-all" aria-live="polite">{file === undefined
          ? text(copy.loading.zh, copy.loading.en)
          : file ?? text(copy.unavailable.zh, copy.unavailable.en)}</DialogDescription>
      </DialogHeader>
      {file && <DialogFooter><Button type="button" onClick={() => void reveal()}><FolderOpen />{text(copy.reveal.zh, copy.reveal.en)}</Button></DialogFooter>}
    </DialogContent>
  </Dialog>
}
