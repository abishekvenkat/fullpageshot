# fullpage shot

A Chrome extension that screenshots a whole web page, top to bottom, and saves it as a PNG or PDF.

## What it does

You click the icon and hit capture. The extension scrolls the page from top to bottom, grabbing each viewport as it goes, then stitches everything into one tall image. A preview opens in a new tab with PNG and PDF download buttons.

Sticky headers and cookie banners are hidden after the first viewport so they don't repeat down the page. The page scrollbar is hidden during capture too, so the final image looks clean.

## Install (developer mode)

1. Clone this repo.
2. Open chrome://extensions in Chrome.
3. Turn on Developer mode in the top right.
4. Click Load unpacked and pick the project folder.
5. Pin the icon so it's easy to reach.

## How to use

1. Open the page you want to grab.
2. Click the fullpage shot icon.
3. Hit capture. The progress bar fills as the page scrolls.
4. A preview opens in a new tab. Pick PNG or PDF.

## Permissions

- activeTab: read the current tab when you click the icon
- scripting: scroll the page and measure its size
- downloads: save the file you ask for

The extension does not request host permissions and does not call any remote code. Everything stays in your browser.
