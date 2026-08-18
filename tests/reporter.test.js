jest.mock('fs')
jest.mock('os')
jest.mock('axios')
jest.mock('git-remote-origin-url')
jest.mock('git-url-parse')

const fs = require('fs')
const os = require('os')
const axios = require('axios')
const gitRemoteOriginUrl = require('git-remote-origin-url')
const GitUrlParse = require('git-url-parse')

const LT_PATH = './.reporter/lt.json'
const GITCONFIG = '/home/student/.gitconfig'

const flushPromises = () => new Promise((resolve) => setImmediate(resolve))

function testResult (overrides = {}) {
  return {
    testFilePath: '/repo/02-JS-I/homework/tests/JSI.test.js',
    numPassingTests: 3,
    numPendingTests: 1,
    numFailingTests: 2,
    perfStats: { runtime: 1234, slow: false },
    ...overrides
  }
}

function mockFiles (files) {
  fs.readFileSync.mockImplementation((path) => {
    if (!(path in files)) {
      throw new Error(`ENOENT: ${path}`)
    }
    return Buffer.from(files[path])
  })
}

let report
let exitSpy
let logSpy
let errorSpy

beforeEach(() => {
  jest.clearAllMocks()

  os.type.mockReturnValue('Linux')
  os.homedir.mockReturnValue('/home/student')
  os.userInfo.mockReturnValue({ username: 'student' })

  mockFiles({ [GITCONFIG]: '[user]\n\temail = student@henry.com\n' })
  gitRemoteOriginUrl.mockResolvedValue('git@github.com:student/Prep-Course.git')
  GitUrlParse.mockReturnValue({ name: 'Prep-Course', owner: 'student' })
  axios.post.mockResolvedValue({ status: 200 })

  exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {})
  logSpy = jest.spyOn(console, 'log').mockImplementation(() => {})
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})

  report = require('../.reporter/index.js')
})

afterEach(() => {
  exitSpy.mockRestore()
  logSpy.mockRestore()
  errorSpy.mockRestore()
})

describe('report()', () => {
  it('returns the jest results untouched so jest can keep using them', () => {
    const data = { testResults: [testResult()] }
    expect(report(data)).toBe(data)
  })

  it('posts the results of a test file that has no previous run', async () => {
    const data = { testResults: [testResult()] }

    report(data)
    await flushPromises()

    expect(axios.post).toHaveBeenCalledTimes(1)
    expect(axios.post).toHaveBeenCalledWith(
      'https://proxy.soyhenry.com:3001/m0/grade',
      {
        pending: 1,
        passing: 3,
        failed: 2,
        runtime: 1234,
        slow: false,
        file: 'JSI.test.js',
        repo: 'Prep-Course',
        github: 'student',
        username: 'student@henry.com',
        tries: 0
      }
    )
  })

  it('persists the reported run, resetting tries for a first submission', async () => {
    report({ testResults: [testResult()] })
    await flushPromises()

    expect(fs.writeFileSync).toHaveBeenCalledTimes(1)
    const [path, contents] = fs.writeFileSync.mock.calls[0]
    expect(path).toBe(LT_PATH)
    expect(JSON.parse(contents)).toEqual({
      '/repo/02-JS-I/homework/tests/JSI.test.js': { passing: 3, tries: 1 }
    })
  })

  it('posts again when the amount of passing tests changed since the last run', async () => {
    mockFiles({
      [GITCONFIG]: '[user]\n\temail = student@henry.com\n',
      [LT_PATH]: JSON.stringify({
        '/repo/02-JS-I/homework/tests/JSI.test.js': { passing: 1, tries: 4 }
      })
    })

    report({ testResults: [testResult({ numPassingTests: 3 })] })
    await flushPromises()

    expect(axios.post).toHaveBeenCalledTimes(1)
    expect(axios.post.mock.calls[0][1]).toMatchObject({ passing: 3, tries: 4 })
    expect(JSON.parse(fs.writeFileSync.mock.calls[0][1])).toEqual({
      '/repo/02-JS-I/homework/tests/JSI.test.js': { passing: 3, tries: 1 }
    })
  })

  it('only counts a try when the amount of passing tests did not change', async () => {
    mockFiles({
      [GITCONFIG]: '[user]\n\temail = student@henry.com\n',
      [LT_PATH]: JSON.stringify({
        '/repo/02-JS-I/homework/tests/JSI.test.js': { passing: 3, tries: 2 }
      })
    })

    report({ testResults: [testResult({ numPassingTests: 3 })] })
    await flushPromises()

    expect(axios.post).not.toHaveBeenCalled()
    expect(JSON.parse(fs.writeFileSync.mock.calls[0][1])).toEqual({
      '/repo/02-JS-I/homework/tests/JSI.test.js': { passing: 3, tries: 3 }
    })
  })

  it('reports every test file of the run', async () => {
    const data = {
      testResults: [
        testResult(),
        testResult({
          testFilePath: '/repo/03-JS-II/homework/tests/JSII.test.js',
          numPassingTests: 7
        })
      ]
    }

    report(data)
    await flushPromises()

    expect(axios.post).toHaveBeenCalledTimes(2)
    expect(axios.post.mock.calls.map(([, body]) => body.file)).toEqual([
      'JSI.test.js',
      'JSII.test.js'
    ])
  })

  it('starts from scratch when the stored last run is not valid JSON', async () => {
    mockFiles({
      [GITCONFIG]: '[user]\n\temail = student@henry.com\n',
      [LT_PATH]: 'not json'
    })

    report({ testResults: [testResult()] })
    await flushPromises()

    expect(axios.post.mock.calls[0][1]).toMatchObject({ tries: 0 })
  })

  it('reads the git email from the gitconfig of the current platform', async () => {
    os.type.mockReturnValue('Windows_NT')
    mockFiles({
      'C:\\Users\\student\\.gitconfig': '[user]\n\temail = win@henry.com\n'
    })

    report({ testResults: [testResult()] })
    await flushPromises()

    expect(axios.post.mock.calls[0][1]).toMatchObject({
      username: 'win@henry.com'
    })
  })

  it('reads the git email from the gitconfig of a mac', async () => {
    os.type.mockReturnValue('Darwin')
    mockFiles({ [GITCONFIG]: '[user]\n\temail = mac@henry.com\n' })

    report({ testResults: [testResult()] })
    await flushPromises()

    expect(axios.post.mock.calls[0][1]).toMatchObject({
      username: 'mac@henry.com'
    })
  })

  it('asks the student to install git when the gitconfig cannot be read', () => {
    mockFiles({})

    report({ testResults: [testResult()] })

    expect(exitSpy).toHaveBeenCalled()
    expect(logSpy.mock.calls[0][0]).toContain('Tienes que instalar git')
  })

  it('asks the student to configure git when the gitconfig has no email', () => {
    mockFiles({ [GITCONFIG]: '[core]\n\tautocrlf = true\n' })

    report({ testResults: [testResult()] })

    expect(exitSpy).toHaveBeenCalled()
  })

  it('does not throw when the results cannot be sent', async () => {
    gitRemoteOriginUrl.mockRejectedValue(new Error('not a git repository'))

    const data = { testResults: [testResult()] }
    expect(report(data)).toBe(data)
    await flushPromises()

    expect(axios.post).not.toHaveBeenCalled()
    expect(fs.writeFileSync).not.toHaveBeenCalled()
    expect(logSpy).toHaveBeenCalled()
  })

  it('does not throw when the git remote cannot be read at all', () => {
    gitRemoteOriginUrl.mockImplementation(() => {
      throw new Error('git is not installed')
    })

    const data = { testResults: [testResult()] }
    expect(report(data)).toBe(data)

    expect(errorSpy).toHaveBeenCalled()
    expect(axios.post).not.toHaveBeenCalled()
  })

  it('does not throw when jest passes results without test files', async () => {
    expect(() => report({})).not.toThrow()
    await flushPromises()

    expect(axios.post).not.toHaveBeenCalled()
    expect(fs.writeFileSync).not.toHaveBeenCalled()
  })
})
