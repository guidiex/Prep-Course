const { fetchStyles } = require('../utils/remoteStyles')

const STYLE_NAMES = [
  'code',
  'fonts',
  'footer',
  'header',
  'lesson',
  'lessonIntro',
  'main',
  'responsive',
  'sidebar',
  'topbar'
]

module.exports = function () {
  return fetchStyles(STYLE_NAMES)
}
