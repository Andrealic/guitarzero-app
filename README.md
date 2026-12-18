# GuitarZero

Learn guitar one song at a time, on your computer, in Chrome. Pick a song, loop the hard bars, and let the tempo rise when they are clean. The app listens through the microphone and recognises the chords you play.

Free, open source, and made to be changed: songs are text files, and everything runs on your computer.

What happens to your data, with or without an account, is in the [privacy policy](https://guitarzero.app/app/privacy.html) (`public/privacy.html`).

## Start

You need [Node](https://nodejs.org) 22.12 or newer (20.19 also works) and Chrome.

```sh
git clone https://github.com/Andrealic/guitarzero-app.git
cd guitarzero-app
npm install
npm start
```

Chrome opens at `http://localhost:5273`. Allow the microphone, and the camera if you want to see your hands.

### Put it online

Every push to `main` publishes the app on GitHub Pages, through `.github/workflows/pages.yml`. To turn it on in your own copy, open the repository's Settings → Pages and set Source to "GitHub Actions". `npm run build` makes the same site in `dist/`, which any static host can serve: the landing page from `site/` at the root, and the app in `app/`. `npm run preview` serves it. The public copy is at [guitarzero.app](https://guitarzero.app). Progress is saved in the browser, so the online copy starts from zero.

## Read the score

The first song you open starts with a short tour of the screen. The **Tutorial** button, or **T**, starts it again.

The **Guide** page explains every symbol and key. While you practise, press **H** for the legend: click a sign to see what it means and hear it.

The keys you need most: **Space** plays and stops, **←** and **→** move along the song, **B** goes back one bar, **↑** and **↓** change speed.

## On a Mac: use your iPhone as camera and microphone

macOS does this by itself with Continuity Camera. There is nothing to install.

1. Use macOS 13 or later and iOS 16 or later, with the same Apple Account on both.
2. Keep the iPhone close, locked and still, or connect it with a cable.
3. In GuitarZero open **Camera & mic** and pick the iPhone from the lists.

If it does not show up, check that Continuity Camera is on in the iPhone settings under General, AirPlay & Handoff. With the iPhone microphone, choose **Standard** from the microphone menu in the Mac menu bar: Voice Isolation removes the guitar.

## What works today

- Two songs, Smoke on the Water and Wonderwall, from first listen to full tempo
- Loops on any bars, at three speeds that rise after clean laps
- Chord and note recognition, with a short microphone check
- A six-unit course, a tuner, a metronome and a guide guitar
- English and Italian: the app follows your browser, and you can change language at the bottom of the menu
- A light and a dark theme: the app follows your system, and you can pick one at the bottom of the menu
- Stars, daily goal and a ball of fire that grows with your streak, saved in your browser
- A detailed record of each session, kept on your computer, to download and study with `npm run data`

The coach is a demo: its advice and chat answers are prepared in advance. The camera is only a mirror. Video never leaves your computer. Sound leaves it only if you sign in and choose to share your sessions.

Made for classical guitar. Electric is coming later.

## Change it

[CUSTOMIZE.md](CUSTOMIZE.md) explains how to add a song, change the colours, add a language, and tune the recognition. [DATA.md](DATA.md) describes the session records and how to study them. [DESIGN.md](DESIGN.md) describes the design system: colours, type and components, in a light and a dark theme. While the app runs, `http://localhost:5273/styleguide/` shows them all. If you use Claude Code or another assistant, open it in this folder and ask: the project has instructions for it.

## Songs and rights

The code is under the [MIT licence](LICENSE). The licence does not cover the songs, which belong to their authors. The files in `songs/` are simplified arrangements made for study, without lyrics or recordings. If you hold the rights to one of them and want it removed, open an issue.

Tempo and rhythm were written from memory. Corrections are welcome.
