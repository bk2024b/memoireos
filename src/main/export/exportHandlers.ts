import { BrowserWindow, dialog, ipcMain } from 'electron'
import { promises as fs } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

/**
 * Impression PDF : le HTML paginé reçu de l'interface est affiché dans une fenêtre cachée,
 * puis converti par le moteur d'affichage lui-même (même rendu que l'écran).
 */
async function htmlToPdf(html: string): Promise<Buffer> {
  const file = join(tmpdir(), `memoireos-export-${Date.now()}.html`)
  await fs.writeFile(file, html, 'utf8')
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } })
  try {
    await win.loadFile(file)
    await win.webContents.executeJavaScript('document.fonts.ready.then(() => true)')
    return await win.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      preferCSSPageSize: true
    })
  } finally {
    win.destroy()
    void fs.unlink(file).catch(() => undefined)
  }
}

export function registerExportHandlers(): void {
  ipcMain.handle('export:pdf', async (_event, html: string, defaultName: string) => {
    const pdf = await htmlToPdf(html)
    const { canceled, filePath } = await dialog.showSaveDialog({
      defaultPath: defaultName,
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    if (canceled || !filePath) return { canceled: true }
    await fs.writeFile(filePath, pdf)
    return { canceled: false, path: filePath }
  })

  ipcMain.handle(
    'file:save',
    async (_event, bytes: Uint8Array, defaultName: string, filterName: string, ext: string) => {
      const { canceled, filePath } = await dialog.showSaveDialog({
        defaultPath: defaultName,
        filters: [{ name: filterName, extensions: [ext] }]
      })
      if (canceled || !filePath) return { canceled: true }
      await fs.writeFile(filePath, Buffer.from(bytes))
      return { canceled: false, path: filePath }
    }
  )
}
