'use strict';

(() => {
  // Foto, middelpunt (x,y), breedte in bronpixels en hoek van de uitsnede.
  // Het album en de originele foto's blijven onaangeroerd.
  const shots = [
    [5, 1253, 626, 414, 4],
    [7, 1060, 1180, 664, -19],
    [2, 698, 584, 426, 8],
    [13, 310, 466, 434, 29],
    [16, 1241, 551, 242, 7],
    [3, 891, 1400, 580, -34]
  ];
  const key = 'patrick-holidays.welkom.2';
  let seen = false;
  try { seen = localStorage.getItem(key) === 'ja'; } catch { /* privésessie */ }

  window.patrickWelkom = function (force = false) {
    if ((!force && seen) || !document.querySelector('#main') || document.querySelector('.ph-welkom')) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const box = document.createElement('dialog');
    box.className = 'ph-welkom';
    box.setAttribute('aria-label', 'Wie is Patrick? Een zeester met zes vakantiegezichten.');
    box.innerHTML = `
      <div class="ph-oceaan" aria-hidden="true">
        <svg viewBox="0 0 1200 220" preserveAspectRatio="none">
          <path fill="#fff3cd" d="M0 55 Q150 8 300 67T600 67T900 67T1200 67V220H0Z"/>
          <path fill="#57c3c4" d="M0 70 Q150 18 300 77T600 77T900 77T1200 77V220H0Z"/>
          <path fill="#138b9f" d="M0 130 Q165 181 350 125T700 116T1050 120T1400 117V220H0Z"/>
          <path fill="#0c536d" d="M0 181 Q115 222 280 183T620 183T1050 173T1370 191V220H0Z"/>
        </svg>
        <i></i><i></i><i></i><i></i><i></i><i></i>
      </div>
      <div class="ph-programma">
        <div class="ph-post"><span>Patrick Holidays</span></div>
        <h2>Wie is Patrick?</h2>
        <div class="ph-duiker" aria-hidden="true">
          <img alt="" src="assets/zeester.svg">
          <div class="ph-venster"></div>
        </div>
        <div class="ph-balk" aria-hidden="true">${'<i></i>'.repeat(shots.length)}</div>
        <div class="ph-balkknoppen">
          <button type="button" class="btn ph-skip" autofocus>Overslaan
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h14m-6-6 6 6-6 6"/></svg>
          </button>
          <button type="button" class="ph-freeze">Pauze</button>
          <button type="button" class="ph-again">Nog eens</button>
        </div>
      </div>`;
    document.body.append(box);
    box.showModal();
    seen = true;
    try { localStorage.setItem(key, 'ja'); } catch { /* Alleen voor deze pagina. */ }

    const windowFrame = box.querySelector('.ph-venster');
    const title = box.querySelector('h2');
    const freeze = box.querySelector('.ph-freeze');
    const pips = [...box.querySelectorAll('.ph-balk i')];
    const portraits = shots.map(([id, x, y, width, degrees]) => {
      const face = document.createElement('div');
      const img = new Image();
      img.alt = '';
      img.onload = () => {
        img.style.width = img.naturalWidth / width * 100 + '%';
        img.style.transform = `translate(${-100*x/img.naturalWidth}%,${-100*y/img.naturalHeight}%)`;
        face.style.transform = `rotate(${degrees}deg)`;
        if (id === 13) img.style.filter = 'brightness(1.23) contrast(1.18)';
        face.append(img);
      };
      img.src = '?do=media&id=' + id;
      return face;
    });

    let timer, paused, step, waited;
    function tick() {
      if (paused || !box.open) return;
      if (step === portraits.length) {
        title.textContent = 'Allemaal Patrick!';
        windowFrame.replaceChildren();
        timer = setTimeout(() => box.close(), 1100);
        step++;
        return;
      }
      if (step > portraits.length) return box.close();
      const face = portraits[step];
      // Toon de zeester terwijl een langzame verbinding de foto's binnenhaalt.
      if (!face.firstChild && waited < 2400) {
        waited += 100;
        timer = setTimeout(tick, 100);
        return;
      }
      if (face.firstChild) windowFrame.replaceChildren(face);
      pips[step++].classList.add('ph-actief');
      timer = setTimeout(tick, face.firstChild ? (reduced ? 920 : 680) : 100);
    }
    function playAgain() {
      clearTimeout(timer);
      step = waited = 0;
      paused = false;
      box.classList.remove('ph-stil');
      title.textContent = 'Wie is Patrick?';
      windowFrame.replaceChildren();
      freeze.textContent = 'Pauze';
      pips.forEach(pip => pip.classList.remove('ph-actief'));
      timer = setTimeout(tick, 660);
    }
    freeze.onclick = () => {
      paused = !paused;
      box.classList.toggle('ph-stil', paused);
      clearTimeout(timer);
      freeze.textContent = paused ? 'Verder' : 'Pauze';
      if (!paused) timer = setTimeout(tick, 680);
    };
    box.querySelector('.ph-skip').onclick = () => box.close();
    box.querySelector('.ph-again').onclick = playAgain;
    box.onclose = () => { clearTimeout(timer); box.remove(); };
    playAgain();
  };
})();
