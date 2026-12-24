import type { Transport } from './audio'

// A bundled, authorized master takes priority when the project includes one.
// Vite inlines it in standalone builds, and serves the asset locally on the site.
const masters = import.meta.glob<string>('./soundtrack/base.{wav,mp3,ogg,m4a,flac}', {
  eager: true,
  query: '?url',
  import: 'default',
})
const master = Object.values(masters)[0]

export function setupLaunch(clock: Transport, resume: () => Promise<void>) {
  const button = document.querySelector<HTMLButtonElement>('#begin')!
  const label = button.querySelector('span')!
  const status = document.querySelector<HTMLElement>('#audioStatus')!
  const input = document.querySelector<HTMLInputElement>('#song')!
  let bundled = Boolean(master)
  if (bundled) {
    label.textContent = 'Jouer avec le son'
    status.textContent = 'Bande-son · Infinite Beat'
  }

  async function begin(file?: File) {
    if (button.disabled) return
    button.disabled = true
    label.textContent = 'Chargement…'
    status.classList.remove('error')
    status.textContent = 'Préparation de la piste'
    try {
      // The audio context must be unlocked inside the user's gesture on mobile.
      await clock.unlock()
      if (!file && bundled && !clock.loaded) {
        const response = await fetch(master)
        if (!response.ok) throw new Error()
        const blob = await response.blob()
        file = new File([blob], 'Infinite Beat', { type: blob.type })
      }
      if (file) await clock.load(0, [file])
      await resume()
      document.body.classList.remove('intro')
    } catch {
      bundled = false
      label.textContent = clock.loaded ? 'Lancer la musique' : 'Choisir ma musique'
      status.classList.add('error')
      status.textContent = clock.loaded
        ? 'Autorisez la lecture audio et réessayez.'
        : 'Lecture impossible. Essayez un fichier MP3 ou WAV valide.'
    } finally {
      button.disabled = false
      input.value = ''
    }
  }

  button.onclick = () => {
    if (bundled || clock.loaded) void begin()
    else {
      void clock.unlock().catch(() => {})
      input.click()
    }
  }
  input.onchange = () => {
    const file = input.files?.[0]
    if (file) void begin(file)
  }
}
