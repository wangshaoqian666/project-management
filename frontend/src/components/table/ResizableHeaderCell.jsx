import { useRef } from 'react'

function ResizableHeaderCell({ width, onResize, style, children, ...restProps }) {
  const pointerDownRef = useRef(null)

  const handlePointerDown = (e) => {
    if (typeof onResize !== 'function' || typeof width !== 'number') return
    e.preventDefault()
    e.stopPropagation()

    const startX = e.clientX
    const startWidth = width
    pointerDownRef.current = { startX, startWidth }

    const handlePointerMove = (ev) => {
      const state = pointerDownRef.current
      if (!state) return
      onResize(state.startWidth + (ev.clientX - state.startX))
    }

    const handlePointerUp = () => {
      pointerDownRef.current = null
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
  }

  return (
    <th {...restProps} style={{ ...style, width, position: 'relative' }}>
      {children}
      <div
        onPointerDown={handlePointerDown}
        style={{
          position: 'absolute',
          top: 0,
          right: -4,
          height: '100%',
          width: 8,
          cursor: 'col-resize',
          userSelect: 'none',
          touchAction: 'none',
          zIndex: 1
        }}
      />
    </th>
  )
}

export default ResizableHeaderCell
