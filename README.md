# ⏳ CHRONOS

**The Scientific Time Machine: real-time tracking of existence's exponential self-complexification.**

From the Big Bang to this second, CHRONOS puts the whole history of the universe, Earth and humanity on live, ticking clocks and zoomable timelines. It runs in your browser, with no sign-up and no install, and works offline.

[Sections](#-sections) · [Features](#-features) · [Run it](#-run-it-locally) · [Deploy](#-deploy-for-free) · [Structure](#-project-structure)

---

## 🧭 Sections

### 🕰 Cosmological Clock
Three live panels, **Universe** (13.8 billion years), **Earth** (4.54 billion years) and **Humanity** (~300,000 years). Each card shows what share of its panel's span a milestone has existed, ticking every instant. Tap a card for details.

### 📈 Timelines
Zoomable tracks for **Cosmos**, **Life**, **Civilizations**, **Science & inventions** and **Earth geology**.
- Scroll or pinch to zoom, drag to pan
- Logarithmic or linear scale
- Tap any event for a summary, image and scale comparisons

### ⚖️ Compare
- Stack two timelines on one ruler to see how they line up
- **Measure the gap:** drop in any two events and see the time between them

### 📅 Cosmic Calendar
The 13.8-billion-year universe squeezed into one year. Each day is about 37.8 million years and each second about 437 years, with December 31 shown hour by hour and the last minute in detail.

### 📰 Today
"On this day" events live from Wikipedia, placed on the Humanity timeline and refreshed automatically each day.

---

## ✨ Features

- **Live ticking math.** Whole-number arithmetic on microseconds (BigInt), so the trailing digits are exact for the dates used
- **Detail sheets** with Wikipedia summaries, images and scale comparisons: the event's date on the Cosmic Calendar, its time if Earth's or humanity's history were one day, and its spot on a 1 km walk from the Big Bang
- **Shareable tabs** through the URL
- **Installable and offline-ready (PWA).** Works offline once loaded, except for live details
- **Touch and mouse friendly**, on phones, tablets and desktops
- **Private.** No accounts, no tracking, no cookies. The only network requests go to Wikipedia and Wikimedia.

---

## 🧮 How the clock works

For each milestone:

```
share = (now − milestone) ÷ (now − panel start)
```

The panel start is the Big Bang, the formation of Earth or the first modern humans. Both values grow every instant, so the digits keep ticking.

---

## 🚀 Run it locally

No build step and no dependencies.

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly also works, but offline mode needs the app to be served over HTTP.

---

## 🌐 Deploy for free

The app is fully static, so any static host works.

**GitHub Pages**
1. Create a public repository and upload all files in this folder.
2. Go to **Settings → Pages**, choose *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. The site goes live at `https://<username>.github.io/<repo-name>/`.

**Netlify or Cloudflare Pages:** drag and drop the folder, no settings needed.

---

## 🗂 Project structure

```
index.html      layout and all views
app.css         styles and responsive layout
app.js          time model, clock, timelines, compare, calendar, live content
data.js         panels, timeline tracks, events and icons
manifest.json   app manifest
sw.js           service worker (shell cache, network-first for live data)
```

To add an event, edit `data.js`: use `a` for years before 2000 CE, or `y` for a calendar year (negative for BCE) with optional `m` and `d`.

**Tech stack:** HTML, CSS and vanilla JavaScript · SVG and Canvas · Service Worker. No frameworks and no external libraries.

---

## 📚 Sources

- Cosmic and geological dates: standard scientific estimates (NASA, Planck collaboration, International Commission on Stratigraphy)
- Historical dates: widely cited consensus figures; prehistoric dates carry wide error bars
- Summaries, images and "On this day": [Wikipedia](https://www.wikipedia.org) (CC BY-SA)

> ⚠️ All dates are approximate scientific or historical estimates.
