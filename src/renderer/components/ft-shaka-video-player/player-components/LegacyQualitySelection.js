import shaka from 'shaka-player'

import { PlayerIcons } from '../../../../constants'
import {
  buildCompactMenuPlan,
  buildDrawerCodecLabels,
  buildVideoQualityLabels,
  buildVideoQualityTooltip,
  getCodecSortRank,
  getDisplayVideoCodec,
  getNormalizedHeight
} from '../../../helpers/player/videoQuality'
import { MIME_TYPE_CODECS_REGEX } from '../../../helpers/utils'

const CHECK_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
const CHEVRON_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>'

export class LegacyQualitySelection extends shaka.ui.SettingsMenu {
  /**
   * @param {object} activeLegacyFormat
   * @param {object[]} legacyFormats
   * @param {EventTarget} events
   * @param {!HTMLElement} parent
   * @param {!shaka.ui.Controls} controls
   */
  constructor(activeLegacyFormat, legacyFormats, events, parent, controls) {
    super(parent, controls, PlayerIcons.TUNE_FILLED)

    this.button.classList.add('legacy-quality-button', 'shaka-tooltip-status')
    this.menu.classList.add('legacy-qualities')

    /** @type {SVGElement} */
    const checkmarkIcon = new shaka.ui.Icon(null, PlayerIcons.DONE_FILLED).getSvgElement()
    checkmarkIcon.classList.add('shaka-chosen-item')
    checkmarkIcon.ariaHidden = 'true'

    /** @private */
    this._checkmarkIcon = checkmarkIcon

    /** @private */
    this.events_ = events
    /** @private */
    this.activeLegacyFormat_ = activeLegacyFormat

    const sortedLegacyFormats = [...legacyFormats]

    if (legacyFormats.length > 0) {
      const isPortrait = legacyFormats[0].height > legacyFormats[0].width
      sortedLegacyFormats.sort((a, b) => isPortrait ? b.width - a.width : b.height - a.height)
    }

    /** @private */
    this.legacyFormats_ = sortedLegacyFormats
    /** @private {Set<string>} */
    this.expandedGroups_ = new Set()

    // listeners

    this.eventManager.listen(events, 'localeChanged', () => {
      this.updateLocalisedStrings_()
    })

    this.eventManager.listen(events, 'setLegacyFormat', (/** @type {CustomEvent} */ event) => {
      this.activeLegacyFormat_ = event.detail.format
      this.updateResolutionSelection_()
    })

    this.updateResolutionSelection_()
  }

  /** @overide */
  checkAvailability() {
    if (this.isSubMenuOpened) {
      this.button.classList.add('shaka-hidden')
    } else {
      this.button.classList.remove('shaka-hidden')
    }
  }

  /** @private */
  updateResolutionSelection_() {
    if (!this.activeLegacyFormat_) {
      return
    }

    // Clear previous items while keeping the back button intact.
    this.menu.querySelectorAll('.legacy-resolution, .ft-resolution-row, .ft-resolution-drawer').forEach(el => el.remove())

    const trackMetadata = this.legacyFormats_.map(format => ({
      width: format.width ?? null,
      height: format.height ?? null,
      codecs: format.mimeType?.match(MIME_TYPE_CODECS_REGEX)?.[1] ?? null,
      frameRate: format.fps ?? null,
      bandwidth: format.bitrate ?? null,
      qualityLabel: format.qualityLabel ?? null,
      itag: format.itag ?? null,
      active: format === this.activeLegacyFormat_
    }))
    const fullLabels = buildVideoQualityLabels(trackMetadata)
    const compactPlan = buildCompactMenuPlan(trackMetadata)

    /** @type {Map<string, Map<number, string>>} */
    const groupCodecLabels = new Map()
    for (const [groupKey, group] of compactPlan.groups.entries()) {
      const allIndices = [group.primaryIndex, ...group.childIndices]
      const labels = buildDrawerCodecLabels(allIndices.map(idx => trackMetadata[idx]))
      const labelMap = new Map()
      allIndices.forEach((idx, pos) => {
        labelMap.set(idx, labels[pos])
      })
      groupCodecLabels.set(groupKey, labelMap)
    }

    const sortedOrder = trackMetadata
      .map((meta, index) => ({
        index,
        normHeight: meta.width && meta.height ? getNormalizedHeight(meta) : (parseInt(meta.qualityLabel, 10) || 0),
        isPrimary: compactPlan.primaryIndices.has(index) ? 0 : 1,
        codecRank: getCodecSortRank(meta.codecs),
        fps: meta.frameRate || 0,
        bandwidth: meta.bandwidth || 0
      }))
      .sort((a, b) =>
        (b.normHeight - a.normHeight) ||
        (a.isPrimary - b.isPrimary) ||
        (a.codecRank - b.codecRank) ||
        (b.fps - a.fps) ||
        (b.bandwidth - b.bandwidth)
      )
    const visualOrder = new Map()
    sortedOrder.forEach((entry, order) => {
      visualOrder.set(entry.index, order)
    })

    let activeRowButton = null

    this.legacyFormats_.forEach((format, index) => {
      const meta = trackMetadata[index]
      const groupKey = compactPlan.groupKeys[index]
      const group = groupKey ? compactPlan.groups.get(groupKey) : null
      const isPrimary = compactPlan.primaryIndices.has(index)
      if (!isPrimary) {
        return
      }

      const isCollapsiblePrimary = Boolean(group && group.childIndices.length > 0)
      const isExpanded = Boolean(groupKey && this.expandedGroups_.has(groupKey))

      const button = document.createElement('button')
      button.role = 'menuitemradio'
      button.ariaChecked = String(meta.active)
      button.classList.add('legacy-resolution')

      const tooltip = buildVideoQualityTooltip(meta)
      if (tooltip) {
        button.title = tooltip
      }

      this.eventManager.listen(button, 'click', () => {
        this.onFormatSelected_(format)
      })

      const span = document.createElement('span')
      span.textContent = compactPlan.simpleLabels[index] || fullLabels[index]
      button.appendChild(span)

      if (meta.active) {
        span.classList.add('shaka-chosen-item')
        button.appendChild(this._checkmarkIcon)
        const hintText = groupCodecLabels.get(groupKey)?.get(index) || getDisplayVideoCodec(meta.codecs)
        if (hintText && hintText !== 'Unknown') {
          const codecHint = document.createElement('span')
          codecHint.className = 'ft-active-codec-hint'
          codecHint.textContent = hintText
          button.appendChild(codecHint)
        }
        this.currentSelection.textContent = fullLabels[index]
        this.button.setAttribute('shaka-status', fullLabels[index])
        activeRowButton = button
      }

      const baseOrder = (visualOrder.get(index) ?? index) * 2
      if (isCollapsiblePrimary) {
        const row = document.createElement('div')
        row.className = 'ft-resolution-row'
        row.classList.toggle('ft-group-open', isExpanded)
        row.style.order = String(baseOrder)
        row.appendChild(button)

        const divider = document.createElement('span')
        divider.className = 'ft-group-divider'
        divider.setAttribute('aria-hidden', 'true')
        row.appendChild(divider)

        const expandBtn = document.createElement('button')
        expandBtn.type = 'button'
        expandBtn.className = 'ft-expand-group-btn'
        expandBtn.setAttribute('aria-expanded', String(isExpanded))
        expandBtn.setAttribute('aria-label', isExpanded ? 'Hide codecs' : 'Show codecs')
        const totalCodecs = group.childIndices.length + 1
        expandBtn.title = isExpanded ? 'Hide codecs' : `Show all ${totalCodecs} codec options`
        expandBtn.innerHTML = CHEVRON_SVG
        this.eventManager.listen(expandBtn, 'click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          if (this.expandedGroups_.has(groupKey)) {
            this.expandedGroups_.delete(groupKey)
          } else {
            this.expandedGroups_.add(groupKey)
          }
          this.updateResolutionSelection_()
        })
        row.appendChild(expandBtn)
        this.menu.appendChild(row)

        const drawer = document.createElement('div')
        drawer.className = 'ft-resolution-drawer'
        drawer.dataset.groupKey = groupKey
        drawer.hidden = !isExpanded
        drawer.style.order = String(baseOrder + 1)

        const allGroupIndices = [group.primaryIndex, ...group.childIndices].sort((a, b) => {
          const metaA = trackMetadata[a]
          const metaB = trackMetadata[b]
          return (getCodecSortRank(metaA.codecs) - getCodecSortRank(metaB.codecs)) ||
            ((metaB.frameRate || 0) - (metaA.frameRate || 0)) ||
            ((metaB.bandwidth || 0) - (metaA.bandwidth || 0))
        })

        const labelMap = groupCodecLabels.get(groupKey)
        allGroupIndices.forEach(optionIdx => {
          const optionMeta = trackMetadata[optionIdx]
          const optionFormat = this.legacyFormats_[optionIdx]
          const isSelected = optionMeta.active

          const optionBtn = document.createElement('button')
          optionBtn.type = 'button'
          optionBtn.role = 'menuitemradio'
          optionBtn.ariaChecked = String(isSelected)
          optionBtn.className = 'ft-drawer-option' + (isSelected ? ' ft-drawer-option-active' : '')

          const optionTooltip = buildVideoQualityTooltip(optionMeta)
          if (optionTooltip) {
            optionBtn.title = optionTooltip
          }

          const checkEl = document.createElement('span')
          checkEl.className = 'ft-drawer-check'
          if (isSelected) {
            checkEl.innerHTML = CHECK_SVG
          }
          optionBtn.appendChild(checkEl)

          const textEl = document.createElement('span')
          textEl.textContent = labelMap?.get(optionIdx) || getDisplayVideoCodec(optionMeta.codecs) || 'Unknown'
          optionBtn.appendChild(textEl)

          const codecShort = optionMeta.codecs?.split('.', 1)[0]?.toLowerCase()
          if (codecShort) {
            const tag = document.createElement('span')
            tag.className = 'ft-child-codec-tag'
            tag.textContent = codecShort
            optionBtn.appendChild(tag)
          }

          this.eventManager.listen(optionBtn, 'click', (event) => {
            event.preventDefault()
            event.stopPropagation()
            if (!isSelected) {
              this.onFormatSelected_(optionFormat)
            }
          })

          drawer.appendChild(optionBtn)
        })

        this.menu.appendChild(drawer)
      } else {
        button.style.order = String(baseOrder)
        this.menu.appendChild(button)
      }
    })

    activeRowButton?.focus()
    this.updateLocalisedStrings_()
  }

  /** @private */
  async onFormatSelected_(format) {
    if (format === this.activeLegacyFormat_) {
      return
    }

    const playbackPosition = this.player.getMediaElement().currentTime

    const activeCaptionIndex = this.player.getTextTracks().findIndex(caption => caption.active)
    let restoreCaptionIndex = null

    if (activeCaptionIndex >= 0) {
      restoreCaptionIndex = activeCaptionIndex

      // hide captions before switching as shaka/the browser doesn't clean up the displayed captions
      // when switching away from the legacy formats
      this.player.selectTextTrack(null)
    }

    this.events_.dispatchEvent(new CustomEvent('setLegacyFormat', {
      detail: {
        format,
        playbackPosition,
        restoreCaptionIndex
      }
    }))
  }

  /** @private */
  updateLocalisedStrings_() {
    const resolutionText = this.localization.resolve('RESOLUTION')

    this.button.ariaLabel = resolutionText
    this.backButton.ariaLabel = resolutionText
    this.backSpan.textContent = resolutionText
    this.nameSpan.textContent = resolutionText
  }
}
