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
    /** @private */
    this.showAllCodecs_ = false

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
        codecRank: getCodecSortRank(meta.codecs),
        fps: meta.frameRate || 0,
        bandwidth: meta.bandwidth || 0
      }))
      .sort((a, b) =>
        (b.normHeight - a.normHeight) ||
        (a.codecRank - b.codecRank) ||
        (b.fps - a.fps) ||
        (b.bandwidth - a.bandwidth)
      )
    const visualOrder = new Map()
    sortedOrder.forEach((entry, order) => {
      visualOrder.set(entry.index, order)
    })

    sortedLegacyFormats.forEach((format, index) => {
      const button = document.createElement('button')
      button.role = 'menuitemradio'
      button.ariaChecked = 'false'
      button.classList.add('legacy-resolution')
      button.style.order = String(visualOrder.get(index) ?? index)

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

      this.menu.appendChild(button)
    })

    /** @private {HTMLButtonElement | null} */
    this.toggleAllButton_ = null
    if (compactPlan.hiddenCount > 0) {
      const toggleButton = document.createElement('button')
      toggleButton.type = 'button'
      toggleButton.className = 'ft-toggle-all-codecs'
      this.eventManager.listen(toggleButton, 'click', (event) => {
        event.stopPropagation()
        this.showAllCodecs_ = !this.showAllCodecs_
        this.applyCompactView_()
      })
      this.menu.appendChild(toggleButton)
      this.toggleAllButton_ = toggleButton
    }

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
      const isPrimary = this.compactPlan_.primaryIndices.has(index)
      const isAlwaysExpanded = this.compactPlan_.alwaysExpandedIndices.has(index)
      const isActive = this.legacyFormats_[index] === this.activeLegacyFormat_
      button.hidden = !this.showAllCodecs_ && !isPrimary && !isActive

      const span = button.querySelector('span')
      if (span) {
        span.textContent = (this.showAllCodecs_ || isAlwaysExpanded || (isActive && !isPrimary))
          ? this.fullLabels_[index]
          : this.compactPlan_.simpleLabels[index]
      }
    })

    if (this.toggleAllButton_) {
      this.toggleAllButton_.textContent = this.showAllCodecs_
        ? 'Simple view ▴'
        : `Show all codecs (${this.compactPlan_.hiddenCount}) ▸`
      this.toggleAllButton_.setAttribute('aria-expanded', String(this.showAllCodecs_))
    }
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
