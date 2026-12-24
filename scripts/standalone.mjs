import { build } from 'vite'
import { readFile, writeFile, mkdir } from 'node:fs/promises'

// Bundle without paths or external requests so the game can also run from file://.
const { output } = await build({
  configFile: false,
  build: {
    write: false,
    assetsInlineLimit: () => true,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
const html = output.find((f) => f.fileName === 'index.html').source
const js = output.find((f) => f.type === 'chunk' && f.isEntry).code
const css = output.find((f) => f.fileName.endsWith('.css')).source
const logo = await readFile('public/mark.svg', 'base64')
const notices = await Promise.all(
  ['three', '@fontsource-variable/manrope', '@fontsource-variable/space-grotesk'].map(
    async (pkg) => pkg + '\n' + (await readFile('node_modules/' + pkg + '/LICENSE', 'utf8')),
  ),
)
const standalone = html
  .replaceAll('/mark.svg', 'data:image/svg+xml;base64,' + logo)
  .replace(
    /<script[^>]+src="[^"]+"[^>]*><\/script>/,
    () => '<script type="module">' + js.replaceAll('</script', '<\\/script') + '</script>',
  )
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + css + '</style>')
await mkdir('dist', { recursive: true })
const outputHtml = standalone + '\n<!--\n' + notices.join('\n') + '\n-->'
await writeFile('dist/Infinite-Beat.html', outputHtml)
if (process.argv.includes('--pages')) {
  await mkdir('docs', {recursive:true})
  await writeFile('docs/index.html', outputHtml)
  await writeFile('docs/.nojekyll', '')
}
