import shaka from 'shaka-player'

import { PlayerIcons } from '../../../../constants'
import {
  buildCompactMenuPlan,
  buildVideoQualityLabels,
  buildVideoQualityTooltip,
  getCodecSortRank,
  getNormalizedHeight
} from '../../../helpers/player/videoQuality'
import { MIME_TYPE_CODECS_REGEX } from '../../../helpers/utils'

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

    const trackMetadata = sortedLegacyFormats.map(format => ({
      width: format.width ?? null,
      height: format.height ?? null,
      codecs: format.mimeType?.match(MIME_TYPE_CODECS_REGEX)?.[1] ?? null,
      frameRate: format.fps ?? null,
      bandwidth: format.bitrate ?? null,
      qualityLabel: format.qualityLabel ?? null,
      itag: format.itag ?? null,
      active: format === activeLegacyFormat
    }))
    const fullLabels = buildVideoQualityLabels(trackMetadata)
    const compactPlan = buildCompactMenuPlan(trackMetadata)
    /** @private */
    this.trackMetadata_ = trackMetadata
    /** @private */
    this.fullLabels_ = fullLabels
    /** @private */
    this.compactPlan_ = compactPlan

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
        (a.normHeight <= 1080 ? (a.isPrimary - b.isPrimary) : 0) ||
        (a.codecRank - b.codecRank) ||
        (b.fps - a.fps) ||
        (b.bandwidth - a.bandwidth)
      )
    const visualOrder = new Map()
    sortedOrder.forEach((entry, order) => {
      visualOrder.set(entry.index, order)
    })

    sortedLegacyFormats.forEach((format, index) => {
      const groupKey = compactPlan.groupKeys[index]
      const group = groupKey ? compactPlan.groups.get(groupKey) : null
      const isPrimary = compactPlan.primaryIndices.has(index)
      const isCollapsiblePrimary = Boolean(group && group.childIndices.length > 0 && isPrimary)
      const isChild = Boolean(group && !isPrimary)

      const button = document.createElement('button')
      button.role = 'menuitemradio'
      button.ariaChecked = 'false'
      button.classList.add('legacy-resolution')
      button.classList.toggle('ft-resolution-child', isChild)

      const tooltip = buildVideoQualityTooltip(trackMetadata[index])
      if (tooltip) {
        button.title = tooltip
      }

      this.eventManager.listen(button, 'click', () => {
        this.onFormatSelected_(format)
      })

      const span = document.createElement('span')
      span.textContent = fullLabels[index]
      button.appendChild(span)

      const order = String(visualOrder.get(index) ?? index)
      if (isCollapsiblePrimary) {
        const row = document.createElement('div')
        row.className = 'ft-resolution-row'
        row.style.order = order
        row.appendChild(button)

        const expandBtn = document.createElement('button')
        expandBtn.type = 'button'
        expandBtn.className = 'ft-expand-group-btn'
        expandBtn.dataset.groupKey = groupKey
        this.eventManager.listen(expandBtn, 'click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          if (this.expandedGroups_.has(groupKey)) {
            this.expandedGroups_.delete(groupKey)
          } else {
            this.expandedGroups_.add(groupKey)
          }
          this.applyCompactView_()
        })
        row.appendChild(expandBtn)
        this.menu.appendChild(row)
      } else {
        button.style.order = order
        this.menu.appendChild(button)
      }
    })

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

  /** @private */
  applyCompactView_() {
    const buttons = this.menu.querySelectorAll('.legacy-resolution')
    buttons.forEach((button, index) => {
      const groupKey = this.compactPlan_.groupKeys[index]
      const group = groupKey ? this.compactPlan_.groups.get(groupKey) : null
      const isPrimary = this.compactPlan_.primaryIndices.has(index)
      const isActive = this.legacyFormats_[index] === this.activeLegacyFormat_
      if (isActive && groupKey && !isPrimary) {
        this.expandedGroups_.add(groupKey)
      }
      const isExpanded = Boolean(groupKey && this.expandedGroups_.has(groupKey))
      const isChild = Boolean(group && !isPrimary)

      button.hidden = isChild && !isExpanded
      const span = button.querySelector('span')
      if (span) {
        span.textContent = this.fullLabels_[index]
      }
    })

    this.menu.querySelectorAll('.ft-expand-group-btn').forEach(expandBtn => {
      const groupKey = expandBtn.dataset.groupKey
      const group = this.compactPlan_.groups.get(groupKey)
      const isExpanded = this.expandedGroups_.has(groupKey)
      expandBtn.textContent = isExpanded ? '▴' : '▾'
      expandBtn.setAttribute('aria-expanded', String(isExpanded))
      expandBtn.setAttribute('aria-label', isExpanded ? 'Hide other codecs' : 'Show other codecs')
      const count = group?.childIndices.length ?? 0
      expandBtn.title = isExpanded ? 'Hide other codecs' : `Show ${count} more codec option${count === 1 ? '' : 's'}`
    })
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

    // remove previous selection

    const previousSpan = this.menu.querySelector('.shaka-chosen-item')
    if (previousSpan) {
      previousSpan.classList.remove('shaka-chosen-item')

      const button = previousSpan.parentElement
      button.ariaChecked = 'false'
      this._checkmarkIcon.remove()
    }

    // current selection

    const index = this.legacyFormats_.indexOf(this.activeLegacyFormat_)

    this.applyCompactView_()

    const button = this.menu.querySelectorAll('.legacy-resolution')[index]
    const span = button.querySelector('span')

    button.ariaChecked = 'true'

    span.classList.add('shaka-chosen-item')

    button.appendChild(this._checkmarkIcon)

    this.currentSelection.textContent = span.textContent

    this.button.setAttribute('shaka-status', span.textContent)

    button.focus()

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
