jest.mock('@11ty/eleventy-cache-assets')

const Cache = require('@11ty/eleventy-cache-assets')

const STYLES = {
  code: 'code.css',
  fonts: 'fonts.css',
  footer: 'footer.css',
  header: 'header.css',
  lesson: 'lesson.css',
  lessonIntro: 'lessonIntro.css',
  main: 'main.css',
  responsive: 'responsive.css',
  sidebar: 'sidebar.css',
  topbar: 'topbar.css'
}

beforeEach(() => {
  jest.clearAllMocks()
  Cache.mockResolvedValue('body { margin: 0 }')
})

describe('layout data', () => {
  it('renders every lesson with the lesson layout', () => {
    expect(require('../_src/data/layout.js')).toBe('lesson.njk')
  })
})

describe('style data', () => {
  it.each(Object.entries(STYLES))(
    'downloads the %s stylesheet',
    async (name, file) => {
      const style = await require(`../_src/data/styles/${name}.js`)()

      expect(style).toBe('body { margin: 0 }')
      expect(Cache).toHaveBeenCalledWith(
        `https://d31uz8lwfmyn8g.cloudfront.net/Styles/${file}`,
        { duration: '1d', type: 'txt', directory: '_cache' }
      )
    }
  )

  it('caches every stylesheet for a day as plain text', () => {
    const options = Object.keys(STYLES).map((name) => {
      require(`../_src/data/styles/${name}.js`)()
      return Cache.mock.calls.pop()[1]
    })

    expect(options).toHaveLength(Object.keys(STYLES).length)
    options.forEach((option) => {
      expect(option).toEqual({
        duration: '1d',
        type: 'txt',
        directory: '_cache'
      })
    })
  })
})
