# The showreel, and the phone and tablet tests

Both drive Google Chrome (or Edge) from this computer: headless (no window), with a fresh profile of its own that is
deleted afterwards (none of your browsing data, nothing signed in), on a local server that only this computer can
reach. Nothing is downloaded and nothing leaves the computer.

## Making the video

```
node tools/record/record.mjs
```

makes `showreel/inner-voyage-showreel-1920x1080.mp4` (H.264, 30 frames a second, about 90 seconds, no sound) in a few
minutes. Options: `--size 1080x1080` (a square video for phones), `--fps 60`, `--name file.mp4`, `--stills folder`
(a picture every 1.5 s of film, to look over), `--check showreel/file.mp4` (only read a finished video back: its
length, size and a few decoded frames).

How: the site is opened with `?go&showreel` and plays the film in `showreel.js` (captions, a pointer showing what is
pressed, the scenes in order) on its own clock: each step moves everything on by exactly one frame, however long the
computer takes to draw it, so the video is perfectly smooth on any computer. After each frame Chrome takes the picture
and `encoder.html` turns the pictures into H.264 with the browser's own encoder; `mp4.js` writes the MP4 file. To
change the film, edit `film()` in `showreel.js`. To watch it in real time instead, open the site with `?go&showreel`
and run `import('/tools/record/showreel.js').then((m) => m.setup(30, { live: true }))` in the console.

## Testing phones and tablets

```
node tools/record/devices.mjs --shots folder
```

opens the site as seven devices (small Android phone, iPhone, Android phone, a phone turned sideways, iPad upright and
sideways, Android tablet): their screen sizes and pixel densities, a touch screen and a phone browser's name. It drives
each with real touch events (a tap to bring the bar back, pause, the tools, a one-finger turn, a two-finger pinch, a
tap on a part, the settings, the sections, the atlas), checks that each panel fits the screen and keeps clear of the
bar, that buttons are big enough to touch and that nothing goes wrong, and saves a picture of each step.

This is emulation: it checks the layout and the touch handling, but not a real phone's speed, memory or its
browser's quirks (Safari on an iPhone is a different engine from Chrome). Try it on a real phone before relying on it.
