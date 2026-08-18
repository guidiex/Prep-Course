const gitRemoteOriginUrl = require("git-remote-origin-url");
const GitUrlParse = require("git-url-parse");
const fs = require('fs');
const os = require('os');
const axios = require('axios');
const path = require('path');

const WINDOWS = 'Windows_NT';
const MACOS = 'Darwin';
const LINUX = 'Linux';
const USERNAME = os.userInfo().username;
const WINDOWS_PATH = `C:\\Users\\${USERNAME}\\.gitconfig`;
const MACOS_PATH = `${os.homedir()}/.gitconfig`;
const LINUX_PATH = `${os.homedir()}/.gitconfig`;
const LT_PATH = './.reporter/lt.json';
const GIT_INSTALL_URL = 'https://git-scm.com/book/es/v2/Inicio---Sobre-el-Control-de-Versiones-Instalaci%C3%B3n-de-Git';
const GIT_CONFIG_URL = 'https://git-scm.com/book/es/v2/Personalizaci%C3%B3n-de-Git-Configuraci%C3%B3n-de-Git';

function getGitEmail() {
  switch (os.type()) {
    case WINDOWS:
      return getEmail(WINDOWS_PATH);
    case MACOS:
      return getEmail(MACOS_PATH);
    case LINUX:
      return getEmail(LINUX_PATH);
    default:
      throw new Error(`Sistema operativo no soportado por el reporter: ${os.type()}`);
  }
}
function searchEmail(str) {
  var re = /(([^<>()[\]\\.,;:\s@\"]+(\.[^<>()[\]\\.,;:\s@\"]+)*)|(\".+\"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))/;
  return re.exec(str);
}
function getEmail(PATH) {
  let content;
  try {
    content = fs.readFileSync(PATH).toString();
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(
        `No se encontró el archivo de configuración de git (${PATH}). Tienes que instalar y configurar git: ${GIT_INSTALL_URL}`
      );
    }
    throw new Error(`No se pudo leer ${PATH}: ${error.message}`);
  }

  const email = searchEmail(content);
  if (!email) {
    throw new Error(
      `No se encontró un email en ${PATH}. Configura tu cuenta de git por favor: ${GIT_CONFIG_URL}`
    );
  }
  return email[0];
}

function readLastRun() {
  let content;
  try {
    content = fs.readFileSync(LT_PATH);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return {};
    }
    throw new Error(`No se pudo leer ${LT_PATH}: ${error.message}`);
  }

  try {
    return JSON.parse(content);
  } catch (error) {
    console.warn(`[reporter] ${LT_PATH} está corrupto (${error.message}), se reinicia el historial de intentos.`);
    return {};
  }
}

function writeLastRun(lastRun) {
  try {
    fs.writeFileSync(LT_PATH, JSON.stringify(lastRun));
  } catch (error) {
    console.warn(`[reporter] No se pudo guardar ${LT_PATH}: ${error.message}. El próximo intento se contará desde cero.`);
  }
}

function describeError(error) {
  if (error.response) {
    return `HTTP ${error.response.status} ${JSON.stringify(error.response.data)}`;
  }
  if (error.request) {
    return `sin respuesta del servidor (${error.code || error.message})`;
  }
  return error.message;
}

module.exports = function report(data) {
  try {
    const lastRun = readLastRun();
    const username = getGitEmail();
    gitRemoteOriginUrl()
      .then((remote) => {
        const { name: repo, owner: github } = GitUrlParse(remote);
        const pedidos = data.testResults.map(test => {
          if (!lastRun[test.testFilePath]) {
            lastRun[test.testFilePath] = {
              passing: test.numPassingTests,
              tries: 0,
            }
          }
          if (lastRun[test.testFilePath].passing != test.numPassingTests || lastRun[test.testFilePath].tries == 0) {
            const tries = lastRun[test.testFilePath].tries;
            lastRun[test.testFilePath].passing = test.numPassingTests;
            lastRun[test.testFilePath].tries = 1;
            return axios.post('https://proxy.soyhenry.com:3001/m0/grade', {
              "pending": test.numPendingTests,
              "passing": test.numPassingTests,
              "failed": test.numFailingTests,
              "runtime": test.perfStats.runtime,
              "slow": test.perfStats.slow,
              "file": path.basename(test.testFilePath),
              "repo": repo,
              "github": github,
              "username": username,
              "tries": tries
            }).then(() => ({ file: test.testFilePath }))
              .catch((error) => {
                throw new Error(`${path.basename(test.testFilePath)}: ${describeError(error)}`);
              });
          } else {
            lastRun[test.testFilePath].tries++;
            lastRun[test.testFilePath].passing = test.numPassingTests;
            return Promise.resolve({ file: test.testFilePath });
          }
        });
        return Promise.allSettled(pedidos);
      })
      .then((results) => {
        writeLastRun(lastRun);
        const failed = results.filter((result) => result.status === 'rejected');
        if (failed.length) {
          console.warn(
            `[reporter] No se pudieron enviar ${failed.length} de ${results.length} resultados:\n` +
            failed.map((result) => `  - ${result.reason.message}`).join('\n')
          );
        }
      })
      .catch((error) => {
        console.warn(`[reporter] No se pudieron enviar los resultados: ${describeError(error)}`);
      });
  } catch (error) {
    console.warn(`[reporter] No se pudieron enviar los resultados: ${error.message}`);
  }
  return data;
};
