import { Fragment } from 'react'

/**
 * Text split into letters so each one can drift on its own (breath of the cursor, gathering, dispersal).
 * Words stay unbreakable; screen readers get the plain text.
 */
export function Split({ text }: { text: string }) {
  const words = text.split(' ')
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((w, i) => (
          <Fragment key={i}>
            <span className="w">
              {[...w].map((ch, j) => (
                <span key={j} className="c">
                  {ch}
                </span>
              ))}
            </span>
            {i < words.length - 1 && ' '}
          </Fragment>
        ))}
      </span>
    </>
  )
}
