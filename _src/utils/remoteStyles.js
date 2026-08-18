const Cache = require('@11ty/eleventy-cache-assets')

const BASE_URL = 'https://d31uz8lwfmyn8g.cloudfront.net/Styles'

const CACHE_OPTIONS = {
  duration: '1d',
  type: 'txt',
  directory: '_cache'
}

function fetchStyle (name) {
  return Cache(`${BASE_URL}/${name}.css`, CACHE_OPTIONS)
}

async function fetchStyles (names) {
  const styles = await Promise.all(names.map(fetchStyle))
  return names.reduce((result, name, index) => {
    result[name] = styles[index]
    return result
  }, {})
}

module.exports = { fetchStyle, fetchStyles }
