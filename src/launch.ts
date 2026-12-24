import type { Transport } from './audio'

// A bundled master, when present, starts alongside the built-in effects.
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
  if (master) status.textContent = 'Musique et bruitages intégrés'

  button.onclick = async () => {
    if (button.disabled) return
    button.disabled = true
    label.textContent = 'Chargement…'
    status.classList.remove('error')
    status.textContent = 'Préparation du son'
    try {
      // Unlock during a click for browsers that restrict autoplay.
      await clock.prepare()
      if (master && !clock.loaded) {
        const response = await fetch(master)
        if (!response.ok) throw new Error()
        const blob = await response.blob()
        await clock.load(0, [new File([blob], 'Infinite Beat', { type: blob.type })])
      }
      await resume()
      clock.effect('start')
      document.body.classList.remove('intro')
    } catch {
      label.textContent = 'Réessayer'
      status.classList.add('error')
      status.textContent = 'Son indisponible. Vérifiez la lecture audio et réessayez.'
    } finally {
      button.disabled = false
    }
  }
}
