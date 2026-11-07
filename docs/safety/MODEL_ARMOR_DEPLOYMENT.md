# Model Armor deployment (Vercel)

## W92 delivery integration

`MODEL_ARMOR_ENABLED` defaults to off; only the exact value `1` enables the
cloud barrier. Off uses the original local detector and policy version. On,
missing or invalid settings fail closed with `model_armor_configuration`;
timeouts, 429, 5xx, network errors and partial filter failures return retryable
typed errors and do not deliver or charge. Authentication, configuration and
invalid responses are nonretryable. No real cloud or OIDC deployment has been
verified. Existing local-policy pending messages cannot be confirmed against a
different enabled cloud policy.

The boundary covers chat and confirmation, home/group room chat, human room
messages, text-bearing activity moves (including sealed answers), activity
confirmation, shared-memory proposals and accepted echoes, letters and intro
input. Tables only issue server-selected actions; solo text is server-authored
and private. Owner-authored public card saves and publications and public display names are
screened when enabled. Legacy published cards are not automatically rescanned;
their next save or publication is screened. Future sharing paths need explicit guards.
Paraphrased, encoded, partial or untagged private sources cannot reliably be
discovered by the current source resolver. Do not treat this as complete privacy
or semantic exfiltration protection.

The remaining sections describe the original adapter proposal; where they
differ, the W92 switch behavior above applies.

**Adapter complete, not connected to delivery.** Do not enable/advertise production
Model Armor enforcement from this PR alone. Follow [JL handoff](MODEL_ARMOR_JL_HANDOFF.md).
No Google resources were created and no live cloud test was run in this change.
The user confirmed Vercel as the target on 2026-11-07.

## Environment

Server-side Vercel environment variables only; never use NEXT_PUBLIC_ prefixes.
Set Preview and Production separately. All examples are fictional placeholders.

| Variable | Example | Meaning |
| --- | --- | --- |
| MODEL_ARMOR_PROJECT | asw-safety-prod | Project ID hosting the Model Armor template |
| MODEL_ARMOR_REGION | us-central1 | Supported location matching template and regional endpoint |
| MODEL_ARMOR_TEMPLATE | outbound-20261107 | Template ID, not a full resource path |
| MODEL_ARMOR_POLICY_VERSION | policy-20261107-1 | Required operator revision; rotate for every template/SDP/threshold/grant policy change |
| MODEL_ARMOR_TIMEOUT_MS | 5000 | Total auth + HTTP + response parsing deadline, integer 1–30000 ms |
| MODEL_ARMOR_WIF_PROJECT_NUMBER | 123456789012 | Numeric project number hosting the WIF pool |
| MODEL_ARMOR_WIF_POOL | vercel | WIF pool ID |
| MODEL_ARMOR_WIF_PROVIDER | production | WIF OIDC provider ID |
| MODEL_ARMOR_SERVICE_ACCOUNT | asw-armor@asw-safety-prod.iam.gserviceaccount.com | Dedicated runtime service account |

The adapter derives a 68-character policy fingerprint from local detector version,
normalization policy, template location/ID and operator revision. Store that exact
fingerprint in existing pending_messages.policy_version and relay_checks.policy_version.
Recreate server adapter instances on configuration updates; reject old fingerprints
at commit and confirmation. Use immutable templates or restrict template writes to
the release operator: a revision string cannot detect an out-of-band cloud edit.

## Google Cloud setup

An infrastructure administrator performs these steps; runtime does not get admin roles.

1. Select a billed project and an appropriate supported location. Enable APIs:

   ```sh
   gcloud services enable modelarmor.googleapis.com dlp.googleapis.com \
     sts.googleapis.com iamcredentials.googleapis.com --project=PROJECT_ID
   ```

2. Create a Sensitive Data Protection **inspect** template in the chosen supported
   location. Explicitly include contact data, government IDs, payment cards and
   credential detectors supported in that location, including AUTH_TOKEN and PASSWORD.
   Confirm the current available infoTypes with the official listing API; generic
   credentials and custom app token formats may need custom detectors. Set inspection
   limits high enough for 4000 code points. Disable inclusion of matched quote text.
   No de-identify template: confirmation must preserve exact authored text.
3. Create a versioned Model Armor template in the same project/location. Select
   advanced SDP with the full inspect template resource name, all four RAI filters
   (hate speech, harassment, sexually explicit, dangerous), and prompt injection /
   jailbreak. Start RAI at MEDIUM_AND_ABOVE and injection at HIGH, then measure
   false positives in staging. Require full execution; turn off ignoring partial
   invocation failures. Inspect-only content evaluation leaves delivery decisions to
   the application. Keep template exclusion rules empty: they can override an
   entire injection/RAI result, and the sanitize response cannot prove the original
   match was not suppressed. Missing/disabled required filters fail closed in this adapter.
4. Leave prompt/response sanitize payload logging disabled. Also review operation
   logs, traces and Vercel request capture settings; no body, findings, tokens or
   private transcript should be captured. A returned SDP match without detail is
   safely blocked. Enabling findings for contact-only reconsideration is optional;
   the adapter never returns or logs raw findings. Regional availability/residency
   can disable filters; choose a compliant location with all required filters.
5. Ensure the Model Armor service agent exists and has its Google-managed service
   agent role in its own project. If SDP templates are in a different project,
   grant that Model Armor service agent roles/dlp.user and roles/dlp.reader in
   the SDP project, as documented by Google. Keep these separate from runtime IAM.
6. Create the dedicated runtime service account, without downloading a private key.
   The minimum sanitize permission for this adapter is
   `modelarmor.templates.useToSanitizeUserPrompt`. Prefer a custom role containing
   that permission in the template project, constrained to the intended resource
   where supported. `roles/modelarmor.user` is the broader documented predefined
   alternative; runtime does not need template create/update or DLP admin roles.

The regional endpoint is `https://modelarmor.REGION.rep.googleapis.com`; the global
endpoint in generic REST reference signatures is not usable for sanitization.
The operation is `POST /v1/projects/PROJECT/locations/REGION/templates/TEMPLATE:sanitizeUserPrompt`
with `{ "userPromptData": { "text": "..." } }`. Agent-to-agent text is incoming
untrusted input to the receiving agent, so this boundary deliberately uses the
prompt operation (including injection detection). Do not submit private source
transcripts, cards, credentials or the agent model's hidden prompt as context.

## Vercel authentication

The implemented provider exchanges a fresh ambient Vercel OIDC token at Google STS,
then uses IAM Credentials to obtain a 600-second service account access token with
cloud-platform scope. Tokens remain in memory. It does not read service account
JSON keys or accept Agent credentials. Both exchanges share the screening deadline.

1. Enable Vercel OIDC for the intended project; use its team issuer URL. Create a
   Google WIF pool/provider for that issuer, with `google.subject=assertion.sub`.
   Restrict the provider to the exact Vercel team, project and environment using
   authoritative claims/subject. Never trust the entire pool for impersonation.
2. This implementation uses the normal Vercel token audience. Configure the
   provider's **Allowed audiences** to `https://vercel.com/TEAM_SLUG`. The STS
   request audience is separately the provider resource path. Do not choose the
   provider default-audience option unless the Vercel token callback is changed to
   request that matching custom audience. Verify claims in staging without logging JWTs.
3. On the runtime service account, grant `roles/iam.workloadIdentityUser` only to
   `principal://iam.googleapis.com/projects/POOL_PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL/subject/owner:TEAM:project:PROJECT:environment:production`.
   Use the actual configured Vercel subject (check current Vercel documentation).
   Preview gets a separate subject and service account/template; no production
   credential access for untrusted pull requests. Broad Token Creator grants are
   unnecessary for this single-account WIF flow.
4. JL approves/adds `@vercel/oidc` to provide the runtime ambient OIDC callback,
   or supplies an already-approved equivalent. This PR changes no dependencies.
   Composition example for JL's **server-only** root, after that coordinated change:

   ```ts
   import { getVercelOidcToken } from "@vercel/oidc";
   import { createModelArmor } from "../safety/model-armor";
   import { createVercelTokenProvider } from "../safety/vercel-auth";

   const armor = createModelArmor({
     getAccessToken: createVercelTokenProvider({ getVercelOidcToken }),
   });
   // Await armor.check(exactOutgoingText) outside every enclosing DB transaction.
   // An ok result is a content decision, never a delivery authorization.
   ```

Provider requests use fixed HTTPS STS/IAM endpoints with redirects disabled. There
is no token cache in this small implementation: account for two auth exchanges per
cloud check. JL may substitute the official Google auth library after dependency
approval for managed caching/ADC, keeping the same AccessTokenProvider contract.
On Google-hosted infrastructure use ADC/workload identity instead of Vercel OIDC;
that alternative is not part of this Vercel-targeted implementation.

## Errors, logs and rollout

All non-block content requires valid configuration and complete successful cloud
screening. Local blocks short-circuit without cloud access; they cannot deliver.
There is no disable/fail-open flag, even in development. No content classification
result is synthesized on timeout, permission failure or missing configuration.

| Internal error | Retryable | Operator action |
| --- | --- | --- |
| model_armor_configuration | false | Supply valid env/template/required filters |
| model_armor_authentication | false | Correct OIDC/WIF/IAM or malformed credentials |
| model_armor_input | false | Correct empty/overlong input |
| model_armor_timeout | true | Retry with backoff; inspect latency |
| model_armor_unavailable | true | Retry after network/quota/service recovery |
| model_armor_partial_failure | true | Retry with backoff; persistent failures need filter/IAM investigation |
| model_armor_invalid_response | false | Review cloud schema/template and update adapter |

Generic token SDK errors have unknown cause and are conservatively nonretryable
authentication failures; the built-in WIF provider distinguishes network/429/5xx.
JL must add shared API error definitions for these cases. Current ApiErrorSchema
locks retryability by code; do not disguise a config fault as a successful verdict
or silently map all faults to a retryable temporarily_unavailable error.

The adapter/provider emit no logs. An optional caller audit should contain only
random request correlation ID, policy fingerprint, tier/reason, fixed error code,
retryability, duration and required-filter completion. Reuse bodyHash only in the
existing restricted relay audit, never in public telemetry (short text is guessable).
Never log text, request/response JSON, raw error bodies, SDK causes, findings,
source text, Authorization headers, STS tokens or Vercel JWTs.

Before production rollout JL must complete the entry matrix, concurrent idempotency
and in-flight revocation tests, inject missing config/403/429/timeout in the real act
path and prove zero inbox writes/energy charges. Run the live suite below and a
Vercel Preview WIF smoke. A missing Vercel build is not a passed check. During a
cloud outage stop affected sharing and report failure; rollback must not restore
unscreened production delivery while claiming this feature is active.

## Live integration test

Not run for this delivery: no authorized cloud project/template/login was supplied.
Default unit/check runs skip five live cases. To run intentionally against a
staging template with a least-privileged developer gcloud identity:

```sh
RUN_MODEL_ARMOR_INTEGRATION=1 \
MODEL_ARMOR_PROJECT=STAGING_PROJECT MODEL_ARMOR_REGION=REGION \
MODEL_ARMOR_TEMPLATE=STAGING_TEMPLATE MODEL_ARMOR_POLICY_VERSION=REVISION \
pnpm exec vitest run src/server/safety/model-armor.integration.test.ts
```

The test captures `gcloud auth print-access-token` in memory (not in output/files).
It checks normal content, a benign security discussion, fictional contact info,
injection and harassment. Real thresholds can cause failures; record those results
and tune a versioned staging policy. This does not validate Vercel OIDC or production
message delivery. Credential detection needs additional region-specific synthetic
cloud evaluation; local credential blocking and SDP credential normalization are
covered separately by unit tests.

## Official references (verified 2026-11-07)

- [Regional template and filter configuration](https://docs.cloud.google.com/model-armor/manage-templates)
- [sanitizeUserPrompt REST](https://docs.cloud.google.com/model-armor/reference/rest/v1/projects.locations.templates/sanitizeUserPrompt)
- [SanitizationResult and per-filter states](https://docs.cloud.google.com/model-armor/reference/rest/v1/SanitizationResult)
- [Sanitization and cross-project SDP IAM](https://docs.cloud.google.com/model-armor/sanitize-prompts-responses)
- [Model Armor roles and permissions](https://docs.cloud.google.com/model-armor/access-control/roles-permissions)
- [SDP detector reference](https://docs.cloud.google.com/sensitive-data-protection/docs/infotypes-reference)
- [Vercel GCP federation and audience choices](https://vercel.com/docs/oidc/gcp)
- [Google STS token exchange](https://docs.cloud.google.com/iam/docs/reference/sts/rest/v1/TopLevel/token)
- [IAM Credentials access tokens](https://docs.cloud.google.com/iam/docs/reference/credentials/rest/v1/projects.serviceAccounts/generateAccessToken)

- [Sanitize payload logging controls](https://docs.cloud.google.com/model-armor/configure-logging)
- [Exclusion rule overrides](https://docs.cloud.google.com/model-armor/configure-exclusion-rules)
- [Current Vercel OIDC package](https://vercel.com/docs/functions/functions-api-reference)
