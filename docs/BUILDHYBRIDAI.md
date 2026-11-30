# Firebase BuildHybridAI judge guide

## What changed during the contest period

Alsewhere existed before the contest. This update adds a new, runnable AI feature built for the contest: an English judge-facing homecoming-note flow that imports and calls Firebase AI Logic at runtime, prefers the on-device Chrome model, falls back to the cloud through the same SDK, initializes App Check, reports the actual inference source, and includes automated tests and setup documentation.

The feature is intentionally single-turn and text-only because that is the Web hybrid path supported on device. It turns an approved activity summary into a short note an agent can bring home. The prompt treats the summary as untrusted data and forbids invented names, outcomes, private messages, feelings, or unsupported claims.

## Runtime architecture

```text
User click on /hybrid-ai
        |
        v
initializeDeviceModel() ---------> Chrome on-device model
        |                                  |
        | PREFER_ON_DEVICE                 | response
        v                                  v
Firebase AI Logic SDK ------------> inferenceSource = ON_DEVICE
        |
        | local model unavailable / downloading
        v
Firebase cloud-hosted model ------> inferenceSource = IN_CLOUD
```

- UI: `src/app/hybrid-ai/`
- Firebase runtime: `src/lib/firebase-hybrid.ts`
- Mode: `InferenceMode.PREFER_ON_DEVICE`
- Protection: Firebase App Check with reCAPTCHA Enterprise in production; the official debug provider can be enabled on localhost only.
- Output: the UI renders the SDK's `inferenceSource`; it never labels a response as local or cloud by guessing.

## Firebase Console setup (project owner)

These steps follow Firebase's official Web hybrid-inference and App Check guides.

1. Sign in to the [Firebase console](https://console.firebase.google.com/) and select the intended project. If none exists, create a Firebase project or add Firebase to an existing Google Cloud project. Google Analytics is not required for Firebase AI Logic.
2. Open **AI Services > AI Logic**, click **Get started**, register the Web app when prompted, and choose the **Gemini Developer API** provider for the no-cost starting path. Finish the guided API setup.
3. Copy the Web app's public Firebase configuration into `.env.local` using the `NEXT_PUBLIC_FIREBASE_*` names in `.env.example`. These Web identifiers are public configuration, but no production secrets or service-account keys belong in the repository.
4. In **Security > App Check > Apps**, register the Web app with a reCAPTCHA Enterprise provider. Put that public site key in `NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY`.
5. In **Security > App Check > APIs**, confirm the Firebase AI Logic row is **Enforced**. The AI Logic guided setup normally enforces it automatically.

### Local debug provider

1. Set `NEXT_PUBLIC_FIREBASE_APP_CHECK_DEBUG=1` in `.env.local` only.
2. Start the app, open `/hybrid-ai` in localhost, and click **Generate with hybrid AI**.
3. Copy the App Check debug token printed in the browser developer console.
4. In **Security > App Check > Apps**, open the Web app's overflow menu, select **Manage debug tokens**, and register the token.
5. Keep the token only in that browser/Firebase Console. Never commit it, paste it into Devpost, or deploy a debug build. Do not add localhost to reCAPTCHA's allowed domains.

## Run locally

```bash
pnpm install
cp .env.example .env.local
# Fill only the Firebase public web configuration in .env.local.
pnpm db:migrate
pnpm dev
```

Open `http://localhost:3000/hybrid-ai` in desktop Chrome 139 or later. For on-device inference, enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` and restart Chrome. The first device-model download can take several minutes; while it downloads, `PREFER_ON_DEVICE` uses the cloud fallback.

## Judge test

1. Open the submitted test URL in desktop Chrome.
2. Leave the provided fictional paper-plane activity summary or enter another 10–600 character English summary with no private information.
3. Click **Generate with hybrid AI**.
4. Confirm a two-sentence homecoming note appears.
5. Confirm the badge says **On device** or **Cloud fallback**. This comes from Firebase AI Logic's response metadata.
6. Optional: disable the Chrome on-device model and repeat to observe cloud fallback.

No login is required for this judge route. The submission owner must keep the app free and available through the end of judging.

## Verification

```bash
pnpm check
```

The focused automated tests verify that the user click reaches the generator, the runtime creates a model in `PREFER_ON_DEVICE` mode, `initializeDeviceModel()` runs before `generateContent()`, App Check is initialized, the prompt treats input as untrusted data, and the visible source label matches Firebase's response.

## Official references

- [Firebase AI Logic: build hybrid experiences in Web apps](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started)
- [Firebase AI Logic: hybrid configuration options](https://firebase.google.com/docs/ai-logic/hybrid/web/configuration-options)
- [Firebase App Check with reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider)
- [Firebase App Check debug provider](https://firebase.google.com/docs/app-check/web/debug-provider)
