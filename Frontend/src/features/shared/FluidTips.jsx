import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion, useSpring, useTransform, useVelocity } from 'framer-motion'

/*
 * Hover labels that flow. Render <FluidTips /> once, then mark up buttons:
 *   <div data-tips="right">                        a group, and the side its labels are on
 *     <button data-tip="Library" data-keys="...">  the label, and its shortcut
 * The labels of a group lie on one strip, and a single dark pill is a window onto it:
 * going from button to button it glides along, stretches to fit, and the labels in
 * between run past. A data-tip outside any group gets a pill of its own.
 */

const PILL = 34
const GAP = 10 // between button and pill
const OPEN_AFTER = 260
const CLOSE_AFTER = 110
const SPRING = { stiffness: 620, damping: 44, mass: 0.7 }

const textOf = (el) => `${el.dataset.tip}|${el.dataset.keys || ''}`

export default function FluidTips() {
  const [tips, setTips] = useState(null) // { group, side, labels: [{ el, text, keys }], at }
  const stripRef = useRef(null)
  const shownRef = useRef(null) // what the pill is on now; null while hidden
  const vertical = tips?.side === 'right'

  const x = useSpring(0, SPRING)
  const y = useSpring(0, SPRING)
  const width = useSpring(0, SPRING)
  const strip = useSpring(0, SPRING)
  const back = useTransform(strip, (v) => -v)
  // labels dim while they run past, and come up as the pill settles
  const speed = useVelocity(strip)
  const ink = useTransform(speed, (v) => 1 - Math.min(0.62, Math.abs(v) / 900))

  useEffect(() => {
    let timer
    let current = null
    const show = (el) => {
      const group = el.closest('[data-tips]') || el
      const buttons = group === el ? [el] : [...group.querySelectorAll('[data-tip]')].filter((b) => b.offsetParent)
      setTips({
        group,
        side: group.dataset.tips || 'top',
        labels: buttons.map((b) => ({ el: b, text: b.dataset.tip, keys: b.dataset.keys })),
        at: buttons.indexOf(el),
      })
    }
    const hide = () => { clearTimeout(timer); current = null; shownRef.current = null; setTips(null) }
    const aim = (el, wait) => {
      clearTimeout(timer)
      if (el === current) return
      if (!el) { timer = setTimeout(hide, CLOSE_AFTER); return }
      if (el.getAttribute('aria-expanded') === 'true') return hide() // its menu is open
      const go = () => { current = el; show(el) }
      if (shownRef.current || !wait) go()
      else timer = setTimeout(go, OPEN_AFTER)
    }

    const onOver = (e) => { if (e.pointerType !== 'touch') aim(e.target.closest?.('[data-tip]') || null, true) }
    const onLeavePage = () => aim(null)
    const onFocus = (e) => { if (e.target.matches?.('[data-tip]:focus-visible')) aim(e.target, false) }
    const onBlur = (e) => { if (e.target === current) aim(null) }
    const onKey = (e) => { if (e.key === 'Escape') hide() }
    // what a button does can change while it is pointed at: "Dictate" becomes "Stop dictation"
    const observer = new MutationObserver(() => {
      if (!current) return
      if (!current.isConnected || current.getAttribute('aria-expanded') === 'true') hide()
      else if (textOf(current) !== shownRef.current?.text) show(current)
    })
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-tip', 'data-keys', 'aria-expanded'] })
    document.addEventListener('pointerover', onOver)
    document.documentElement.addEventListener('pointerleave', onLeavePage)
    document.addEventListener('focusin', onFocus)
    document.addEventListener('focusout', onBlur)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      clearTimeout(timer)
      observer.disconnect()
      document.removeEventListener('pointerover', onOver)
      document.documentElement.removeEventListener('pointerleave', onLeavePage)
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('focusout', onBlur)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [])

  useLayoutEffect(() => {
    if (!tips) return
    const { group, side, labels, at } = tips
    const nodes = [...stripRef.current.children]
    const widths = nodes.map((n) => n.offsetWidth)
    const boxes = labels.map((l) => l.el.getBoundingClientRect())
    const middle = (b) => b.top + b.height / 2
    const box = boxes[at]
    const w = widths[at]

    // Beside a column each label lies level with its button. Above a row the buttons are
    // closer together than their labels are wide, so there the labels queue end to end.
    let end = 0
    const places = side === 'right'
      ? boxes.map((b) => middle(b) - middle(boxes[0]))
      : widths.map((each) => { const start = end; end += each; return start })
    nodes.forEach((n, i) => { n.style.transform = `translate${side === 'right' ? 'Y' : 'X'}(${places[i]}px)` })

    const left = side === 'right'
      ? group.getBoundingClientRect().right + GAP - 4
      : Math.max(8, Math.min(box.left + box.width / 2 - w / 2, window.innerWidth - w - 8))
    const top = { right: middle(box) - PILL / 2, bottom: box.bottom + GAP }[side] ?? box.top - GAP - PILL

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const glide = shownRef.current?.group === group && !reduce
    const move = (value, to) => (glide ? value.set(to) : value.jump(to))
    move(x, left)
    move(y, top)
    move(width, w)
    move(strip, places[at])
    shownRef.current = { group, text: textOf(labels[at].el) }
  }, [tips, x, y, width, strip])

  if (!tips) return null
  return (
    <motion.div aria-hidden="true" className="fluid-tip" style={{ x, y, width, height: PILL }}>
      <motion.div
        ref={stripRef}
        key={tips.side}
        style={vertical ? { y: back, opacity: ink } : { x: back, opacity: ink }}
        className="absolute inset-0"
      >
        {tips.labels.map((l, i) => (
          <span key={i} className="fluid-tip-label">{l.text}{l.keys && <kbd>{l.keys}</kbd>}</span>
        ))}
      </motion.div>
    </motion.div>
  )
}
