import React from 'react'

/**
 * Round button with a liquid-metal ring and sign: silver by day, gold-lit steel at
 * night. `sign` is 'plus', 'mic' or 'mic-off'; the look is in index.css (.metal-btn).
 */
export default function MetalButton({ sign, ...props }) {
  return (
    <button type="button" data-sign={sign} {...props} className="metal-btn">
      <span className="metal-btn-ring" />
      <span className="metal-btn-sign" />
    </button>
  )
}
