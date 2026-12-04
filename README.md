# zyulux-home

Personal homepage served at https://zyulux.com.

Static frontend hosted on AWS Amplify (us-west-2). Anything merged into `master` deploys to production automatically.

## Hosting

- Amplify app `d20vfoli9q7ahl` (us-west-2), branch `master` = production, auto-build on push.
- Domain: `zyulux.com` (apex) and `www.zyulux.com` (301 to apex). DNS is on Cloudflare (DNS only, not proxied).

## Menu animation

The enhanced path keeps the photo and video at a fixed layout size. Four Web Animations tracks move the card center, scale the media to cover, zoom around the moving center, and clip the rounded card. The browser evaluates `cubic-bezier(.22,1,.36,1)` for the separate 420 ms card and 500 ms zoom. The cover track adds a keyframe when the limiting dimension switches between width and height. Reversals shorten as in CSS transitions, and a resize during playback preserves the remainder of the same easing curve. Layout is measured at initialization and when viewport or image dimensions change. Menu toggles perform no layout reads or per-frame JavaScript.

Filter and navigation transitions remain native CSS. Reduced-motion preferences and browsers without the required APIs use the original CSS animation. If the image loads during a fallback transition, enhancement waits until that transition has finished.

Run the dependency-free regression tests with Node.js 18 or later:

```sh
node --test tests/menu-motion.test.cjs
```

Tests cover cover-crop geometry at multiple viewport sizes and pixel ratios, rapid reversals, delayed playback, resize/source changes, cleanup, late image loading, reduced motion, and native fallback. For visual changes, also compare intermediate frames and endpoints with the previous revision in a browser. A cloud/background browser's throttled frame intervals do not establish real-device FPS.

## Frames

The public archive is at `/frames.html`. The two initial works use the existing Mount Temple and Isle of Skye photographs. The gallery works as a static page before the AWS API is connected. The Studio button in its footer opens the password prompt once the API is configured.

The SAM template in `frames-api/template.yml` creates an HTTP API, a Lambda function, a private S3 bucket for images, and a DynamoDB archive. The Lambda verifies the owner password and issues a 30-minute upload session held in browser memory. It converts photographs to WebP for the archive and removes embedded metadata. Uploaded photographs are public once published.

### Connect Studio to Amplify

With the AWS CLI and AWS SAM CLI configured for the Amplify account, create a Secrets Manager secret in `us-west-2`. In Bash, enter the password at the hidden prompt. The command writes the derived password hash and session signing key straight to Secrets Manager.

```bash
read -rs -p 'Studio password (at least 16 characters): ' studio_password
printf '\n'
printf '%s' "$studio_password" | node frames-api/make-secret.mjs |
  aws secretsmanager create-secret --region us-west-2 --name zyulux/frames/studio \
    --secret-string file:///dev/stdin --query ARN --output text
unset studio_password
```

From the repository root, build and deploy the stack using the secret ARN returned above. The container build uses the Lambda platform for the native image dependency. For an Amplify preview on another domain, deploy a separate stack with `SiteOrigin` set to that preview origin.

```bash
sam build --use-container --template-file frames-api/template.yml
sam deploy --guided --region us-west-2 --stack-name zyulux-frames
```

Set the Amplify branch environment variable `FRAMES_API_URL` to the stack's `FramesApiUrl` output, then run a new Amplify build. The URL is public configuration. Keep the password and signing key in Secrets Manager. To rotate them, generate a fresh secret payload with the same helper and update the existing secret. The function refreshes the secret within one minute.

Run the API tests after installing its dependencies:

```bash
npm ci --prefix frames-api
node --test tests/frames-api.test.mjs
```

## Room pull-back

Native scrolling moves the camera from the original cover crop to a centered room on ink (`72svh` on fine-pointer desktop, `140svh` on touch devices). The room finishes at 50vw, or 86vw on phones in portrait, capped at its source width and 76% of the stage height. A smoothstep in log scale controls the dolly. A separate transform keeps the distant sky behind the narrowing cutout, with a small bleed under the reveal. The existing landscape and media elements retain ownership of the Explore card and zoom.

The room loads after the poster or on first scroll intent. The night and halftone acts mix in 88% and 24% of a registered, unlit room photograph respectively. This mix, the cool exposure and the gold spill follow the exterior sky mask through the first 30% of travel. The exposure veil, gold spill, and darkroom wall wash are baked once into offscreen canvases after image decode, and four solid-color GPU matte bars frame the room outside the aperture, so scrolling mutates only `transform` and `opacity` with zero mask, `border-radius`, or `clip-path` repaints. When `ScrollTimeline` is supported, all transform and opacity tracks run directly on the browser compositor thread with precomputed keyframes (falling back automatically to the rAF path when unavailable or under reduced motion) while the cloud-sea `<video>` stays live throughout scroll. During video loop transitions, the window opening fades to pure black while the unlit room replaces the sunset artwork and the rim and wall wash fade out. Mobile toolbar height changes refresh the scroll tracks after 180 ms of idle time. Explore returns to the top before opening and locks the scroll position until closed; user wheel/touch input or Escape cancels an in-progress return cleanly.

The final third of the pull-back reveals a 2px photographic cut, a fine top-lit rim and a faint warm wash on the wall. Another `42svh` on desktop (`80svh` on touch) of scroll lifts the room and its live sky together to reveal a two-sentence editorial note. Reduced motion switches between settled compositions with a short fade. The 404 page shares the darkroom wall, with a charcoal pool behind the Macintosh.

Run the geometry, coverage and lighting tests alongside the menu suite:

```sh
node --test tests/room-pullback.test.cjs tests/menu-motion.test.cjs
```
