import { families, flows, type Game, type Mode } from './game.ts'
import type { Settings } from './save'
import type { Transport } from './audio'

type Page = 'pause' | 'help' | 'settings' | 'audio' | 'restart'
const headings = {
  pause: 'Pause',
  settings: 'Réglages',
  help: 'Comment jouer',
  audio: 'Musique et tempo',
  restart: 'Nouvelle partie',
}

export function setupMenu(
  clock: Transport,
  prefs: Settings,
  actions: {
    capture: () => string
    game: () => Game
    record: () => number
    apply: () => void
    pause: () => void
    resume: () => Promise<void>
    restart: (mode: Mode) => void
    save: () => boolean
  },
) {
  const dialog = document.querySelector('dialog')!
  const panel = document.querySelector<HTMLElement>('#panel')!
  const back = document.querySelector<HTMLButtonElement>('#back')!
  let page: Page = 'pause'
  let target: Mode = 'Journey'
  let loading = false
  const close = async () => {
    if (loading || !dialog.open) return
    loading = true
    try {
      await actions.resume()
      dialog.close()
      document.querySelector<HTMLCanvasElement>('#play')!.focus({ preventScroll: true })
    } catch (error) {
      loading = false
      display('audio')
      const warning = info(error instanceof Error ? error.message : 'Audio indisponible.', 'error')
      panel.prepend(warning)
    } finally {
      loading = false
    }
  }
  function button(label: string, click: () => void, primary = false) {
    const btn = document.createElement('button')
    btn.textContent = label
    btn.className = 'menu-button' + (primary ? ' primary' : '')
    btn.onclick = click
    panel.append(btn)
    return btn
  }
  function info(text: string, cls = '') {
    const p = document.createElement('p')
    p.textContent = text
    p.className = cls
    panel.append(p)
    return p
  }
  function setting(key: keyof Settings, name: string, min = 0, max = 1, unit = '') {
    const row = document.createElement('div')
    row.className = 'row'
    const label = document.createElement('label')
    label.textContent = name
    label.htmlFor = 'setting-' + key
    const input = document.createElement('input')
    input.id = label.htmlFor
    row.append(label, input)
    if (typeof prefs[key] === 'boolean') {
      input.type = 'checkbox'
      input.checked = !!prefs[key]
      input.onchange = () => {
        Object.assign(prefs, { [key]: input.checked })
        actions.apply()
      }
    } else {
      const factor = key === 'master' || key === 'effects' ? 100 : 1
      const value = document.createElement('output')
      value.htmlFor.add(input.id)
      row.append(value)
      input.type = 'range'
      input.min = String(min)
      input.max = String(max)
      input.value = String(Number(prefs[key]) * factor)
      value.textContent = input.value + unit
      input.oninput = () => {
        Object.assign(prefs, { [key]: Number(input.value) / factor })
        value.textContent = input.value + unit
        actions.apply()
      }
    }
    panel.append(row)
  }
  function audioPanel() {
    setting('bpm', 'Tempo', 120, 145, ' BPM')
    setting('master', 'Volume général', 0, 100, ' %')
    setting('effects', 'Bruitages', 0, 100, ' %')
    info(
      'Les six directions, les rotations et les passages ont leurs propres bruitages.',
      'note',
    )
    button('Reprendre', close, true)
    const details = document.createElement('details')
    details.innerHTML = '<summary>Pistes musicales facultatives</summary>'
    panel.append(details)
    const status = info(
      clock.loaded ? 'Audio en mémoire pour cette session.' : 'Vous pouvez ajouter une boucle et six couches directionnelles.',
    )
    details.append(status)
    details.open = clock.loaded
    clock.tracks.forEach((s, i) => {
      const row = document.createElement('div')
      row.className = 'channel'
      const name = ['Base', ...families][i]
      row.innerHTML = '<div>' + name + '<small></small></div>'
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'audio/*'
      input.multiple = i !== 0
      input.hidden = true
      input.onchange = async () => {
        if (!input.files?.length || loading) return
        loading = true
        status.textContent = 'Décodage en cours…'
        try {
          await clock.load(i, Array.from(input.files))
          loading = false
          display('audio')
        } catch {
          status.textContent = 'Lecture impossible. Essayez un fichier WAV ou MP3 valide.'
          status.className = 'error'
          input.value = ''
          loading = false
        }
      }
      const add = document.createElement('button')
      add.className = 'import'
      add.textContent = s.files.length ? 'Changer' : 'Importer'
      add.setAttribute('aria-label', add.textContent + ' · ' + name)
      add.onclick = () => {
        if (!loading) input.click()
      }
      row.append(input, add)
      if (s.files.length) {
        row.querySelector('small')!.textContent = s.files.map((f) => f.name).join(' · ')
        const remove = document.createElement('button')
        remove.className = 'remove'
        remove.textContent = '×'
        remove.ariaLabel = 'Retirer · ' + name
        remove.onclick = () => {
          if (!loading) {
            clock.clear(i)
            display('audio')
          }
        }
        const mix = document.createElement('div')
        mix.className = 'mix'
        mix.innerHTML =
          '<label><input type="checkbox"> Active</label><input type="range" min="0" max="100">'
        const [toggle, vol] = mix.querySelectorAll('input')
        toggle.checked = s.on
        toggle.onchange = () => (s.on = toggle.checked)
        vol.value = String(s.volume * 100)
        vol.ariaLabel = 'Volume · ' + name
        vol.oninput = () => (s.volume = Number(vol.value) / 100)
        row.append(remove, mix)
      }
      details.append(row)
    })
    details.append(info(
      'Fichiers locaux uniquement. Choisissez plusieurs variantes par direction si nécessaire. Un import recale le premier temps à la reprise. Le tempo ne modifie pas la vitesse des fichiers.',
      'note',
    ))
  }
  function display(next: Page) {
    if (loading || document.body.classList.contains('intro')) return
    if (!dialog.open) {
      actions.pause()
      dialog.showModal()
    }
    page = next
    if (page === 'pause') dialog.focus()
    panel.replaceChildren()
    const game = actions.game()
    document.querySelector('#title')!.textContent = headings[page]
    back.style.visibility = page === 'pause' ? 'hidden' : 'visible'
    dialog.scrollTop = 0
    if (page === 'pause') {
      const stats = document.createElement('div')
      stats.className = 'stats'
      stats.innerHTML =
        '<strong>' +
        game.mode +
        '</strong><p>' +
        game.world.name +
        ' · Profondeur ' +
        (game.root.depth + 1) +
        ' · ' +
        flows[game.level] +
        '</p>'
      if (game.mode === 'Journey') {
        stats.innerHTML +=
          '<p>Score ' +
          game.score +
          ' · Record ' +
          actions.record() +
          '</p><p>Combo max ' +
          game.bestCombo +
          ' · Réussite ' +
          Math.round((100 * game.hits) / Math.max(1, game.attempts)) +
          ' %</p>'
      }
      panel.append(stats)
      if (game.discoveries.length) info('Motifs · ' + game.discoveries.join(', '))
      button('Reprendre', close, true)
      button('Comment jouer', () => display('help'))
      button('Musique et tempo', () => display('audio'))
      button('Réglages', () => display('settings'))
      button('Changer de mode', () => {
        target = game.mode === 'Journey' ? 'Freestyle' : 'Journey'
        display('restart')
      })
      button('Capturer la structure', () => {
        const link = document.createElement('a')
        link.href = actions.capture()
        link.download = 'InfiniteBeat-' + game.world.name + '-' + (game.root.depth + 1) + '.png'
        link.click()
      })
      button('Recommencer', () => {
        target = game.mode
        display('restart')
      })
      info(
        actions.save() ? 'Partie enregistrée sur cet appareil.' : 'Sauvegarde locale indisponible.',
        'note',
      )
    } else if (page === 'restart') {
      info(
        target === 'Journey'
          ? 'Journey · Suivez les pulsations du noyau pour marquer des points et augmenter votre combo.'
          : 'Freestyle · Explorez à votre rythme, sans score ni pénalité.',
      )
      if (game.attempts) info('Votre construction actuelle sera remplacée. Le record sera conservé.')
      button(
        'Commencer · ' + target,
        () => {
          actions.restart(target)
          close()
        },
        true,
      )
      button('Annuler', () => display('pause'))
    } else if (page === 'settings') {
      panel.innerHTML =
        '<div class="row"><label for="quality">Qualité 3D</label><select id="quality"><option>Économique</option><option>Standard</option><option>Haute</option></select></div>'
      const select = panel.querySelector('select')!
      select.selectedIndex = prefs.quality
      select.onchange = () => {
        prefs.quality = select.selectedIndex
        actions.apply()
      }
      setting('latency', 'Décalage', -200, 200, ' ms')
      info('Si vos gestes arrivent systématiquement 60 ms en retard, réglez sur +60 ms.', 'note')
      setting('freePass', 'Sans pénalité')
      setting('haptics', 'Vibrations')
      setting('left', 'Commandes à gauche')
      setting('reduced', 'Mouvements réduits')
      setting('dim', 'Lumière atténuée')
      setting('strong', 'Pulsations renforcées')
      setting('contrast', 'Contraste élevé')
      button('Musique et tempo', () => display('audio'))
      button('Reprendre', close, true)
    } else if (page === 'audio') audioPanel()
    else {
      info(
        'Glissez au moment où le noyau brille. Le geste compte dès le début du glissement. Toutes les directions sont possibles, les points lumineux rapportent un bonus.',
      )
      info(
        'Trois impulsions dans la même direction font apparaître un anneau. Glissez à nouveau vers cette branche et maintenez 0,7 s pour y entrer.',
      )
      info(
        'Un geste long renforce la branche. Tracez un arc autour du noyau pour tourner la couronne. Variez les directions pour découvrir des motifs.',
      )
      info('Clavier · 1 à 6 dans le sens horaire à partir du haut. Espace pour la pause.', 'note')
      const list = document.createElement('div')
      list.innerHTML = families
        .map(
          (name, i) =>
            '<div class="row"><b>' +
            (i + 1) +
            ' &nbsp; ' +
            ['↑', '↗', '↘', '↓', '↙', '↖'][i] +
            '</b>' +
            name +
            '</div>',
        )
        .join('')
      panel.append(list)
      info(
        'Le mode Freestyle se trouve dans Pause → Changer de mode. Changez de morceau dans Musique et tempo.',
        'note',
      )
      button('Reprendre', close, true)
    }
  }
  back.onclick = () => display('pause')
  document.querySelector<HTMLButtonElement>('#close')!.onclick = close
  dialog.oncancel = (e) => {
    e.preventDefault()
    if (page === 'pause') close()
    else display('pause')
  }
  for (const name of ['pause', 'settings', 'audio'] as const) {
    document.querySelector<HTMLButtonElement>('#' + name)!.onclick = () => display(name)
  }
  window.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('intro')) return
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
    if (!dialog.open && (e.code === 'Space' || e.code === 'Escape')) {
      e.preventDefault()
      display('pause')
    } else if (dialog.open && e.code === 'Space' && page === 'pause' && document.activeElement === dialog) {
      e.preventDefault()
      close()
    }
  })
  clock.onInterruption = () => {
    if (!dialog.open) display('pause')
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !dialog.open) display('pause')
  })
}
