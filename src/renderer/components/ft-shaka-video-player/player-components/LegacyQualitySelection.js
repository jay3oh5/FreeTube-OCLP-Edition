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
        (a.isPrimary - b.isPrimary) ||
        (a.codecRank - b.codecRank) ||
        (b.fps - a.fps) ||
        (b.bandwidth - a.bandwidth)
      )
    const visualOrder = new Map()
    sortedOrder.forEach((entry, order) => {
      visualOrder.set(entry.index, order)
    })

    const chevronSvg = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>'
    /** @type {Map<string, HTMLDivElement>} */
    const childDrawers = new Map()
    for (const [groupKey, group] of compactPlan.groups.entries()) {
      if (group.childIndices.length === 0) {
        continue
      }
      const drawer = document.createElement('div')
      drawer.className = 'ft-resolution-drawer'
      drawer.dataset.groupKey = groupKey
      childDrawers.set(groupKey, drawer)
    }

    /** @private {HTMLButtonElement[]} */
    this.formatButtons_ = []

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
      this.formatButtons_[index] = button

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
        row.dataset.groupKey = groupKey
        row.style.order = order
        row.appendChild(button)

        const divider = document.createElement('span')
        divider.className = 'ft-group-divider'
        divider.setAttribute('aria-hidden', 'true')
        row.appendChild(divider)

        const expandBtn = document.createElement('button')
        expandBtn.type = 'button'
        expandBtn.className = 'ft-expand-group-btn'
        expandBtn.dataset.groupKey = groupKey
        expandBtn.innerHTML = chevronSvg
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

        const drawer = childDrawers.get(groupKey)
        if (drawer) {
          drawer.style.order = String((visualOrder.get(index) ?? index) + 1)
          this.menu.appendChild(drawer)
        }
      } else if (isChild) {
        const codecShort = trackMetadata[index].codecs?.split('.', 1)[0]?.toLowerCase()
        if (codecShort) {
          const tag = document.createElement('span')
          tag.className = 'ft-child-codec-tag'
          tag.textContent = codecShort
          button.appendChild(tag)
        }
        button.style.order = order
        const drawer = childDrawers.get(groupKey)
        if (drawer) {
          drawer.appendChild(button)
        } else {
          this.menu.appendChild(button)
        }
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
    const activeIndex = this.legacyFormats_.indexOf(this.activeLegacyFormat_)
    if (activeIndex >= 0) {
      const activeKey = this.compactPlan_.groupKeys[activeIndex]
      const activeGroup = activeKey ? this.compactPlan_.groups.get(activeKey) : null
      const token = activeKey || ''
      if (this.lastAutoExpandedGroupKey_ !== token) {
        this.expandedGroups_.clear()
        if (activeGroup && activeGroup.childIndices.length > 0) {
          this.expandedGroups_.add(activeKey)
        }
        this.lastAutoExpandedGroupKey_ = token
      }
    }

    this.menu.querySelectorAll('.ft-resolution-row').forEach(row => {
      const groupKey = row.dataset.groupKey
      row.classList.toggle('ft-group-open', this.expandedGroups_.has(groupKey))
    })

    this.menu.querySelectorAll('.ft-resolution-drawer').forEach(drawer => {
      const groupKey = drawer.dataset.groupKey
      drawer.hidden = !this.expandedGroups_.has(groupKey)
    })

    this.menu.querySelectorAll('.ft-expand-group-btn').forEach(expandBtn => {
      const groupKey = expandBtn.dataset.groupKey
      const group = this.compactPlan_.groups.get(groupKey)
      const isExpanded = this.expandedGroups_.has(groupKey)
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

    const button = this.formatButtons_[index]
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
