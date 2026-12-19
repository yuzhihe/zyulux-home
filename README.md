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

Desktop wheel gestures and vertical touch swipes step from full sky to an immersive room (1200 ms), then to the editorial note (900 ms). The same timings apply in reverse, scaled to the remaining distance. Scroll progress advances linearly because the scene tracks already ease the camera and text. Reduced motion jumps to each stop. The intermediate stop covers desktop displays and fits within 94% of each dimension on coarse pointers. Native scroll coordinates still drive the compositor ScrollTimeline, with a transform fallback. Explore returns to the top before opening.

The original cloud footage is blended across its seam and interpolated to 60 fps in assets/cloud-drift.mp4. Playback eases from 1.36x to 0.34x over six visible seconds and loops without restarting the speed ramp. Hidden tabs pause. Reduced motion uses the poster. Decorative media is excluded from selection.

The device clock drives sky and room grading once per minute and on tab return. Reflected light follows a luminance curve sampled from the video at 16-frame intervals. When replacing the loop, update cloudLight in index.html to match. The room is a photograph with a transparent opening and masked pools of reflected light, animated by opacity while the room is visible.

Run the geometry, coverage and lighting tests alongside the menu suite:

```sh
node --test tests/room-pullback.test.cjs tests/menu-motion.test.cjs
```
