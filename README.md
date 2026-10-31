# zyulux-home

Personal homepage served at https://zyulux.com.

Single static page (`index.html` + `assets/`), no build step. Hosted on AWS Amplify (us-west-2), connected to this repo: anything merged into `master` deploys to production automatically.

## Hosting

- Amplify app `d20vfoli9q7ahl` (us-west-2), branch `master` = production, auto-build on push.
- Domain: `zyulux.com` (apex) and `www.zyulux.com` (301 to apex). DNS is on Cloudflare (DNS only, not proxied).

## Menu animation

The enhanced path keeps the photo at a fixed layout size and animates its uniform transform and a rounded clipping window. Cover cropping, the separate 880 ms card / 1050 ms zoom timings, and CSS transition reversal shortening are preserved. Keyframes are prepared at input time with a subpixel interpolation tolerance; there is no JavaScript frame loop or layout read on menu toggles. Layout is measured only at initialization and when viewport/image dimensions change.

Filter and navigation transitions remain native CSS. Reduced-motion preferences and browsers without the required APIs use the original CSS animation. If the image loads during a fallback transition, enhancement waits until that transition has finished.

Run the dependency-free regression tests with Node.js 18 or later:

```sh
node --test tests/menu-motion.test.cjs
```

Tests cover cover-crop geometry at multiple viewport sizes and pixel ratios, rapid reversals, delayed playback, resize/source changes, cleanup, late image loading, reduced motion, and native fallback. For visual changes, also compare intermediate frames and endpoints with the previous revision in a browser. A cloud/background browser's throttled frame intervals do not establish real-device FPS.
