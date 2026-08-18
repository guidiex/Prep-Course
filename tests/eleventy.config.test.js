/**
 * @jest-environment node
 */

// cheerio, a transitive dependency of the toc plugin, cannot be loaded inside jest
jest.mock('eleventy-plugin-toc', () => jest.fn())

const eleventyConfigFactory = require('../.eleventy.js')

function createEleventyConfig () {
  return {
    setLibrary: jest.fn(),
    addPlugin: jest.fn(),
    addLinter: jest.fn(),
    addPassthroughCopy: jest.fn(),
    addNunjucksFilter: jest.fn()
  }
}

let eleventyConfig
let result

beforeEach(() => {
  eleventyConfig = createEleventyConfig()
  result = eleventyConfigFactory(eleventyConfig)
})

describe('eleventy configuration', () => {
  it('tells eleventy where the layouts, the data and the build output live', () => {
    expect(result).toEqual({
      dir: {
        layouts: '/_src/layouts',
        data: '/_src/data',
        output: '_dist'
      }
    })
  })

  it('renders markdown with a library that supports anchors and highlighting', () => {
    expect(eleventyConfig.setLibrary).toHaveBeenCalledTimes(1)

    const [language, markdownLibrary] = eleventyConfig.setLibrary.mock.calls[0]
    expect(language).toBe('md')
    expect(markdownLibrary.render('# Título\n\n`const a = 1`')).toContain(
      'anchor-link'
    )
  })

  it('renders soft line breaks and html embedded in the lessons', () => {
    const [, markdownLibrary] = eleventyConfig.setLibrary.mock.calls[0]

    const html = markdownLibrary.render('primera\nsegunda\n\n<kbd>Enter</kbd>')
    expect(html).toContain('<br>')
    expect(html).toContain('<kbd>Enter</kbd>')
  })

  it('registers the navigation, reading time, reader bar, highlight and toc plugins', () => {
    expect(eleventyConfig.addPlugin).toHaveBeenCalledTimes(5)

    const tocCall = eleventyConfig.addPlugin.mock.calls.find(
      ([, options]) => options !== undefined
    )
    expect(tocCall[1]).toEqual({ tags: ['h2', 'h3'], ul: true })
  })

  it('copies the assets and the local styles to the build output', () => {
    expect(eleventyConfig.addPassthroughCopy.mock.calls.flat()).toEqual([
      '_src/assets',
      '_src/localStyles'
    ])
  })

  it('exposes the bootstrap navigation as a nunjucks filter', () => {
    const [name, filter] = eleventyConfig.addNunjucksFilter.mock.calls[0]
    expect(name).toBe('bootstrapNav')
    expect(typeof filter).toBe('function')
  })

  describe('spelling linter', () => {
    let linter
    let warnSpy

    beforeEach(() => {
      const [name, fn] = eleventyConfig.addLinter.mock.calls[0]
      expect(name).toBe('Spelling check')
      linter = fn
      warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
    })

    afterEach(() => {
      warnSpy.mockRestore()
    })

    it('warns about a common typo found in a lesson', () => {
      linter('Usa array.lenght para saber el largo', 'lesson.md', 'lesson.html')

      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(warnSpy.mock.calls[0][0]).toContain('lesson.md')
      expect(warnSpy.mock.calls[0][0]).toContain('lenght')
    })

    it('ignores the case of the typo', () => {
      linter('Usa .RIGTH', 'lesson.md', 'lesson.html')

      expect(warnSpy).toHaveBeenCalledTimes(1)
    })

    it('stays quiet when the lesson has no typos', () => {
      linter('Usa array.length para saber el largo', 'lesson.md', 'lesson.html')

      expect(warnSpy).not.toHaveBeenCalled()
    })

    it('only checks markdown files', () => {
      linter('array.lenght', 'homework.js', 'homework.js')

      expect(warnSpy).not.toHaveBeenCalled()
    })
  })
})
