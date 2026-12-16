import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Legal } from '@/components/Legal'
import type { Video } from '@/data/videos'

export type ModalContent = { type: 'video'; video: Video; vertical: boolean } | { type: 'legal' }

const ID = /^[A-Za-z0-9_-]{11}$/

/** Native modal dialog: Escape, a click outside and the close button all close it, focus returns to the trigger. */
export function Modal({ content, onClose }: { content: ModalContent | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (content && !d.open) d.showModal()
    if (!content && d.open) d.close()
  }, [content])

  const label = content?.type === 'video' ? content.video.playerTitle : 'Mentions légales et confidentialité'

  return (
    <dialog
      ref={ref}
      className={`modal${content?.type === 'video' && content.vertical ? ' is-vertical' : ''}${content?.type === 'legal' ? ' is-legal' : ''}`}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close()
      }}
    >
      {content?.type === 'video' && ID.test(content.video.id) && (
        <>
          <div className="modal-player">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${content.video.id}?autoplay=1&rel=0`}
              title={content.video.playerTitle}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
          <p className="modal-title">{content.video.title}</p>
        </>
      )}
      {content?.type === 'legal' && <Legal />}
      <div className="modal-actions">
        <Button variant="outline" size="sm" shape="rounded" onClick={() => ref.current?.close()}>
          Fermer
        </Button>
      </div>
    </dialog>
  )
}
