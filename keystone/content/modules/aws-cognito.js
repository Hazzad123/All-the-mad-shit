/* Keystone content: AWS for Backend Developers → Cognito: Users & Sign-In (module aws-cognito) */

KS.lesson('cog-pools', {
  eli5: 'Amazon Cognito keeps your app’s user accounts for you, signs people in, and hands them signed tokens that your own services check before trusting them.',

  cards: [
    { kind: 'concept', title: 'The ticket that assumes you know Cognito',
      body: `Monday morning at Juniper Health, this lands in your queue. Every second word is jargon, and the ticket writer assumes you know all of it.

        By the end of this lesson you will be able to read every line and say what it means and where in AWS it lives.`,
      code: { lang: 'text', src: `
        ACC-412  Partner portal: sign-in via Cognito
        Create a new app client in the prod user pool
        for the partner portal (no client secret, SRP only).
        orders-api must accept access tokens from it:
        verify via the pool JWKS, check client_id and
        token_use. Partners are in the "partners" group.
        Do NOT change the existing web/mobile clients.`,
        notes: {
          2: 'An **app client** is one "door" into a user pool. One pool usually has several.',
          3: 'No secret, and which sign-in methods this client allows. SRP is a password flow you meet next lesson.',
          4: '`orders-api` is one of Juniper’s Go services. It never signs anyone in; it only **checks** tokens.',
          5: 'The **JWKS** is the pool’s published list of public keys. More on it below.',
          7: 'The most important line: other apps already use this pool. Break them and nobody can sign in.'
        } } },

    { kind: 'metaphor', title: 'A members’ club with several entrances',
      body: `Picture a big members’ club.

        - The **user pool** is the membership register: every member’s name, email and password check live here.
        - The club has several **entrances**: the main door, the car-park door, the staff door. Each has its own rules about who may use it and how they prove themselves. Those are **app clients**.
        - Once you are in, the desk gives you **wristbands**. Every bar and room inside checks the wristband, not your passport. Those are **tokens**.

        The bars never ring the front desk to ask about you. They only check the wristband is genuine and not expired. That is exactly how your Go services treat Cognito tokens.` },

    { kind: 'compare', title: 'User pools vs identity pools',
      body: 'Cognito is really two products with confusingly similar names. Almost every backend ticket means the first one.',
      cols: ['User pool', 'Identity pool'],
      rows: [
        ['Question it answers', 'Who is this person?', 'Which AWS permissions may they have?'],
        ['Gives the app', 'JWTs: ID, access and refresh tokens', 'Temporary AWS credentials tied to an IAM role'],
        ['Used for', 'Sign-up, sign-in, passwords, MFA, your API’s auth', 'Letting an app call AWS directly, e.g. upload to S3'],
        ['Users live here?', 'Yes, it is a user directory', 'No, it trusts a user pool, Google, etc.'],
        ['Also called', '“Cognito”, “the pool”', '“Federated identities”']
      ] },

    { kind: 'concept', title: 'App clients: one pool, many doors',
      body: `An **app client** is a configuration inside a user pool for one kind of caller. Each has a **client ID**, and it decides:

        - which **auth flows** it allows (password, SRP, custom, refresh)
        - how long its tokens last
        - which attributes it may read and write
        - its callback URLs, if it uses the hosted sign-in pages
        - whether it has a **client secret**

        A browser or mobile app cannot keep a secret (anyone can unpack it), so it gets a **public client**: no secret. A back-end service that signs users in from a server can have a **confidential client** with a secret, and must then send a \`SECRET_HASH\` worked out from it with every sign-in call.`,
      note: 'Need a new sign-in flow? Add a **new app client** for it rather than switching on extra flows for clients other apps already depend on.' },

    { kind: 'diagram', title: 'Juniper’s pool and its three clients',
      body: 'One pool, three app clients, one Go API that trusts all of them.',
      nodes: [
        { id: 'web', label: 'Web app client', icon: '🌐', x: 0, y: 0 },
        { id: 'mob', label: 'Mobile app client', icon: '📱', x: 1, y: 0 },
        { id: 'bo', label: 'Back-office client', icon: '🗂️', x: 2, y: 0 },
        { id: 'pool', label: 'User pool (prod)', icon: '🪪', x: 1, y: 1, tone: 'accent' },
        { id: 'jwks', label: 'Pool JWKS (public keys)', icon: '🔑', x: 2, y: 2, tone: 'info' },
        { id: 'api', label: 'orders-api (Go)', icon: '🖥️', x: 1, y: 3, tone: 'good' }
      ],
      edges: [
        { from: 'web', to: 'pool', label: 'sign in' }, { from: 'mob', to: 'pool' }, { from: 'bo', to: 'pool' },
        { from: 'pool', to: 'api', label: 'tokens via clients', dashed: true },
        { from: 'api', to: 'jwks', label: 'fetch + cache keys' }
      ],
      caption: 'The API never sees passwords. It checks token signatures with keys it fetched once and cached.' },

    { kind: 'compare', title: 'Three tokens, three jobs',
      body: 'A successful sign-in returns all three. You met [[ID token]], [[access token]] and [[refresh token]] in the Authentication world; here is the Cognito flavour.',
      cols: ['ID token', 'Access token', 'Refresh token'],
      rows: [
        ['Answers', 'Who signed in', 'What this caller may call', 'Give me new tokens'],
        ['Read by', 'The front end, for name and email', 'Your API, on every request', 'Only Cognito'],
        ['Format', 'JWT you can decode', 'JWT you can decode', 'Opaque: you cannot read it'],
        ['Says who it is for', '`aud` = client ID', '`client_id` = client ID', '–'],
        ['Default lifetime', 'One hour', 'One hour', '30 days'],
        ['`token_use`', '`id`', '`access`', '–']
      ] },

    { kind: 'code', title: 'A decoded ID token',
      body: 'Paste any Cognito ID token into a JWT decoder and the middle part looks like this. **Tap the highlighted lines.**',
      code: { lang: 'json', src: `
        {
          "sub": "7f3c9a2e-1b4d-4c8e-9a6f-2d5e8b1c0a77",
          "iss": "https://cognito-idp.eu-west-2.amazonaws.com/eu-west-2_Ab12Cd34E",
          "aud": "4k2j8h1g0f9e8d7c6b5a4z3y2x",
          "token_use": "id",
          "cognito:username": "7f3c9a2e-1b4d-4c8e-9a6f-2d5e8b1c0a77",
          "email": "sam@example.com",
          "email_verified": true,
          "cognito:groups": ["clinicians"],
          "custom:clinic_id": "clinic-0042",
          "iat": 1765700000,
          "exp": 1765703600
        }`,
        notes: {
          2: '`sub` (subject): the user’s permanent, unique ID in this pool. **Store this** in your own database, not the email.',
          3: '`iss` (issuer): which pool made the token. The last part is the **pool ID**, which starts with the region.',
          4: '`aud` (audience): the **app client ID** the user signed in through.',
          5: '`token_use`: `id` here. An access token says `access`. Always check it.',
          9: 'Groups the user belongs to. Handy for role checks.',
          10: 'A **custom attribute**. Cognito prefixes them with `custom:`.',
          12: '`exp` is one hour after `iat`: the default lifetime. Both are seconds since 1970.'
        } } },

    { kind: 'concept', title: 'Groups and custom attributes',
      body: `A pool stores **standard attributes** (email, phone number, name…) and any **custom attributes** you add, such as \`custom:clinic_id\`. Custom attributes cannot be deleted once added, so name them carefully. By default they appear in the ID token, not the access token.

        **Groups** are labels like \`clinicians\` or \`partners\`. They appear in both tokens as \`cognito:groups\`, so your API can make simple role decisions without a database call. Here is the access token for the same sign-in:`,
      code: { lang: 'json', src: `
        {
          "sub": "7f3c9a2e-1b4d-4c8e-9a6f-2d5e8b1c0a77",
          "client_id": "4k2j8h1g0f9e8d7c6b5a4z3y2x",
          "token_use": "access",
          "scope": "aws.cognito.signin.user.admin",
          "cognito:groups": ["clinicians"],
          "exp": 1765703600
        }`,
        notes: {
          3: 'No `aud` here: access tokens name their app client in `client_id`. A classic gotcha.',
          5: 'The scope that lets the user call Cognito’s own self-service APIs, such as changing their password.'
        } } },

    { kind: 'realworld', title: 'The hosted UI: sign-in pages you did not build',
      body: `Cognito can host ready-made sign-up, sign-in and forgot-password pages on a Cognito domain (\`yourprefix.auth.eu-west-2.amazoncognito.com\`) or your own custom domain. AWS now calls the newer version **managed login**; most people and tickets still say **hosted UI**.

        It speaks standard [[OAuth 2.0]] and [[OpenID Connect]]: your app redirects the user there, and they come back to a **callback URL** with a code your app swaps for tokens. It also handles "Sign in with Google" style federation.

        Many teams skip it and call Cognito’s API from their own screens instead, for full control of the design. That is the route the next two lessons follow.` },

    { kind: 'code', title: 'Verifying a Cognito access token in Go',
      body: 'This uses the popular `golang-jwt/jwt/v5` package. `keys` comes from a library that downloads the pool’s JWKS once and caches it.',
      code: { lang: 'go', src: `
        type Verifier struct {
        	issuer   string      // https://cognito-idp.<region>.amazonaws.com/<poolID>
        	clientID string      // the app client(s) you accept
        	keys     jwt.Keyfunc // picks the public key by the token's "kid"
        }

        func (v *Verifier) Access(raw string) (jwt.MapClaims, error) {
        	claims := jwt.MapClaims{}
        	_, err := jwt.ParseWithClaims(raw, claims, v.keys,
        		jwt.WithValidMethods([]string{"RS256"}),
        		jwt.WithIssuer(v.issuer),
        		jwt.WithExpirationRequired(),
        	)
        	if err != nil {
        		return nil, fmt.Errorf("verify token: %w", err)
        	}
        	if claims["token_use"] != "access" {
        		return nil, errors.New("not an access token")
        	}
        	if claims["client_id"] != v.clientID {
        		return nil, errors.New("token from another app client")
        	}
        	return claims, nil
        }`,
        notes: {
          4: 'The JWKS lives at `<issuer>/.well-known/jwks.json`. Each key has a **kid** (key ID); the token header says which one signed it.',
          10: 'Cognito signs with RS256. Pinning the algorithm stops "alg: none" style tricks.',
          11: 'Rejects tokens from any other pool, including your own dev pool.',
          12: '`exp` must exist and be in the future.',
          17: 'Stops someone sending an ID token where an access token belongs.',
          20: 'Access tokens carry `client_id`, not `aud`. For ID tokens you would check `aud` instead.'
        } } },

    { kind: 'pitfall', title: 'Four ways to verify a token badly',
      body: `- **Decoding without verifying.** Anyone can write a JWT that *says* \`"cognito:groups": ["admins"]\`. Only the signature check proves Cognito wrote it.
        - **Fetching the JWKS on every request.** It is slow and you will get throttled. Fetch once, cache, and refetch only when you meet an unknown \`kid\` (keys do rotate).
        - **Skipping \`token_use\` or \`client_id\`.** Then an ID token, or a token from a client you never meant to trust, walks straight in.
        - **Trusting the issuer in the token.** Compare \`iss\` against *your* configured pool, never build the JWKS URL from whatever the token claims.` },

    { kind: 'tip', title: 'What to search for',
      body: `When a Cognito token ticket lands, these searches get you to the right page fast:

        - \`cognito verify jwt token_use client_id\`
        - \`cognito user pool jwks.json url\`
        - \`cognito id token vs access token claims\`
        - \`golang-jwt v5 keyfunc jwks\`
        - \`cognito app client public vs confidential client secret\`

        Read the **Amazon Cognito Developer Guide**, especially the pages on understanding user pool JSON web tokens and on app clients.`,
      note: 'Pasting a production token into an online decoder sends it to a stranger. Decode locally, or use a dev token.' }
  ],

  activities: [
    { type: 'bucket', after: 2, prompt: 'User pool or identity pool? Sort what each one does.', buckets: ['User pool', 'Identity pool'],
      items: [['Stores users’ emails and password checks', 0], ['Issues ID, access and refresh tokens', 0], ['Hands out temporary AWS credentials', 1], ['Maps signed-in users to an IAM role', 1], ['Runs sign-up, sign-in and forgot-password', 0], ['Lets a mobile app upload straight to S3', 1], ['Puts users into groups such as `partners`', 0]],
      explain: 'A user pool is the **user directory and token issuer**. An identity pool **exchanges** a token (from a user pool, Google and so on) for short-lived AWS credentials. Most API tickets are about user pools.' },

    { type: 'tf', after: 7, statement: 'By default, a Cognito access token carries the user’s custom attributes, such as `custom:clinic_id`.', answer: false,
      explain: 'Custom attributes appear in the **ID token** by default. The access token is lean: `sub`, `client_id`, `token_use`, `scope`, groups and times. Teams that need extra claims there customise tokens with a Lambda trigger, which is beyond this lesson.' },

    { type: 'order', after: 10, prompt: 'Put the checks your Go service makes on an incoming Cognito access token in a sensible order.',
      items: ['Read the `kid` from the token header', 'Find that key in the cached JWKS (refetch if unknown)', 'Verify the RS256 signature with it', 'Check `iss` is your pool and `exp` is in the future', 'Check `token_use` is `access` and `client_id` is one you accept', 'Use the claims, such as `sub` and `cognito:groups`'],
      explain: 'Find the key, prove the signature, *then* trust the contents. Claims read before the signature check are just text anyone could have typed.' },

    { type: 'short', q: 'Which claim tells you whether a Cognito JWT is an ID token or an access token?', accept: ['token_use', 'tokenuse'], hint: 'Its value is either "id" or "access".',
      explain: '`token_use` is `id` or `access`. Checking it stops an ID token being used where an access token belongs, and vice versa.' },

    { type: 'estimate', q: 'By default, how many minutes does a Cognito access token stay valid?', answer: 60, unit: 'minutes', min: 1, max: 10000, tolerance: 2,
      explain: 'One hour by default, the same as the ID token. You can change it per app client. The refresh token defaults to 30 days, which is why users stay signed in for weeks without retyping a password.' },

    { type: 'mcq', q: 'The mobile app calls `GET /orders` on `orders-api`. Which token should it put in the `Authorization: Bearer …` header?',
      options: ['The access token', 'The ID token', 'The refresh token', 'The client secret'],
      answer: 0,
      why: [null, 'The ID token describes the user to the front end. APIs should expect access tokens, and check `token_use` to make sure.', 'The refresh token goes only to Cognito, to get new tokens. Sending it to every API spreads your most powerful credential around.', 'A mobile app is a public client: it has no secret, and a secret must never travel in API calls anyway.'],
      explain: 'Access tokens exist to authorise API calls. They are short-lived, name the app client and carry groups and scopes. The ID token is for the front end to show "Hi, Sam".' },

    { type: 'spot', prompt: 'A colleague’s middleware has a serious hole. Which line?',
      code: { lang: 'go', src: `
        func (m *Auth) Wrap(next http.Handler) http.Handler {
        	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        		raw := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
        		claims := jwt.MapClaims{}
        		_, _, err := jwt.NewParser().ParseUnverified(raw, claims)
        		if err != nil {
        			http.Error(w, "unauthorised", http.StatusUnauthorized)
        			return
        		}
        		ctx := context.WithValue(r.Context(), subKey, claims["sub"])
        		next.ServeHTTP(w, r.WithContext(ctx))
        	})
        }` },
      lines: [5],
      explain: '`ParseUnverified` only decodes. It never checks the signature, issuer, expiry, `token_use` or `client_id`, so anyone can forge a token with any `sub`. Use a verifying parse with the pool’s JWKS.' },

    { type: 'cloze', code: true, text: 'jwksURL := "https://cognito-idp.{{eu-west-2}}.amazonaws.com/" +\n\t"eu-west-2_Ab12Cd34E/.well-known/{{jwks.json}}"\n// ID tokens: check aud; access tokens: check {{client_id}}',
      distractors: ['us-east-1', 'openid-configuration', 'aud', 'kid'],
      explain: 'The JWKS URL is the issuer (region + pool ID) plus `/.well-known/jwks.json`. The region in the host must match the one at the start of the pool ID. Access tokens name their app client in `client_id`.' },

    { type: 'scenario', title: 'ACC-412: the partner portal client', intro: 'You picked up the ticket from the top of this lesson. The partner portal needs sign-in through the existing production user pool.',
      meters: { 'existing sign-ins': 100, 'security': 70 },
      steps: [
        { text: 'First decision: how does the partner portal get a way into the pool?',
          choices: [
            { label: 'Create a new public app client just for the portal', score: 2, effects: { security: 10 }, feedback: 'Right. Its own client ID, its own allowed flows and token lifetimes. The web and mobile clients are untouched.' },
            { label: 'Reuse the web app’s client ID; it is a website too', score: 1, effects: { security: -15 }, feedback: 'It works, but now you cannot tell portal tokens from web tokens, cannot tune them separately, and cannot switch the portal off without breaking the web app.' },
            { label: 'Edit the mobile client to add the portal’s callback URL and flows', score: 0, effects: { 'existing sign-ins': -40 }, feedback: 'Changing a client other apps depend on is how outages start. A typo here logs out every mobile user.' }
          ] },
        { text: 'The front-end dev asks for a client secret "to be extra secure". The portal is a single-page app running in the browser.',
          choices: [
            { label: 'No secret: browser code cannot keep one, so this is a public client', score: 2, effects: { security: 5 }, feedback: 'Correct. A secret shipped in JavaScript is readable by anyone who opens developer tools. Public clients rely on the flow itself, not a secret.' },
            { label: 'Add a secret and put it in the front-end build’s environment variables', score: 0, effects: { security: -25 }, feedback: 'Build-time variables end up inside the JavaScript bundle. You have published the secret.' }
          ] },
        { text: 'Now `orders-api` must accept portal tokens. What changes in the Go verifier?',
          choices: [
            { label: 'Accept the portal’s client ID as well, and only allow the `partners` group on partner routes', score: 2, effects: { security: 10 }, feedback: 'Exactly what the ticket asked: trust the new `client_id`, keep checking `token_use`, and use `cognito:groups` for the role decision.' },
            { label: 'Remove the `client_id` check so any client in the pool works', score: 0, effects: { security: -25 }, feedback: 'Now every current and future app client is trusted by default, including test clients someone forgot about.' },
            { label: 'Call Cognito on every request to ask if the user is a partner', score: 1, effects: { 'existing sign-ins': -10 }, feedback: 'Correct answer, slow route. The groups are already in the signed token; a network call per request adds latency and risks throttling.' }
          ] }
      ],
      outro: 'The pattern: **a new caller gets a new app client**, and your API decides explicitly which clients and groups it trusts.' }
  ],

  flashcards: [
    { q: 'User pool vs identity pool?', a: 'A user pool is a user directory that signs people in and issues JWTs. An identity pool swaps a token for temporary AWS credentials tied to an IAM role.' },
    { q: 'What is a Cognito app client?', a: 'A configuration inside a user pool for one kind of caller (web, mobile, back office), with its own client ID, allowed auth flows, token lifetimes and optional secret.' },
    { q: 'Where does a Cognito token name its app client?', a: 'ID token: `aud`. Access token: `client_id`.' },
    { q: 'What must a Go service check on a Cognito access token?', a: 'Signature (key from the JWKS by `kid`), `iss` is your pool, `exp` not passed, `token_use` is `access`, and `client_id` is one you accept.' },
    { q: 'Which value should your database use to link a row to a Cognito user?', a: 'The `sub` claim: a permanent unique ID. Emails can change.' }
  ],

  glossary: [
    { term: 'User pool', def: 'An Amazon Cognito user directory: it stores users and their attributes, runs sign-up and sign-in, and issues ID, access and refresh tokens.', like: 'A club’s membership register plus the front desk.', aka: ['Cognito user pool'] },
    { term: 'Identity pool', def: 'An Amazon Cognito feature that exchanges a token from a user pool or another identity provider for temporary AWS credentials linked to an IAM role.', like: 'A desk that swaps your membership card for a visitor’s key to the building.', aka: ['Cognito identity pool', 'federated identities'] },
    { term: 'App client', def: 'A configuration inside a Cognito user pool for one application, with its own client ID, allowed auth flows, token lifetimes and optional client secret.', like: 'One entrance to the club, with its own door rules.', aka: ['user pool client', 'client ID'] },
    { term: 'Public client', def: 'An app client with no secret, used by browser and mobile apps that cannot keep a secret hidden.', like: 'A door anyone may knock on; it relies on what you say, not a hidden key.' },
    { term: 'Client secret', def: 'A secret value attached to a confidential app client. Calls through that client must include a SECRET_HASH computed from it.', like: 'A staff door code that only back-office systems know.', aka: ['SECRET_HASH', 'confidential client'] },
    { term: 'JWKS', def: 'JSON Web Key Set: a published list of public keys, each with a key ID (kid), that services use to check JWT signatures.', like: 'The specimen signatures a bank keeps to compare against cheques.', aka: ['JSON Web Key Set', 'jwks.json'] },
    { term: 'Cognito group', def: 'A named set of users in a user pool, listed in tokens as `cognito:groups`, often used for simple role checks.', like: 'A coloured stripe on the wristband.', aka: ['cognito:groups'] },
    { term: 'Hosted UI', def: 'Ready-made sign-up and sign-in pages that Cognito serves on a Cognito or custom domain using OAuth 2.0 and OpenID Connect; the newer version is called managed login.', like: 'A shop using the shopping centre’s shared tills instead of building its own.', aka: ['managed login', 'Cognito hosted UI'] }
  ],

  takeaways: [
    '**User pool** = users and tokens. **Identity pool** = AWS credentials. Tickets nearly always mean the user pool.',
    'One pool, many **app clients**: a new caller or new flow gets its own client so existing ones never change.',
    'APIs take the **access token**. Verify signature (JWKS, by `kid`), `iss`, `exp`, `token_use` and `client_id`.',
    'Key your own data on `sub`, never on email.'
  ],

  links: [
    { label: 'AWS documentation home (find the Amazon Cognito Developer Guide)', url: 'https://docs.aws.amazon.com/' }
  ]
});

KS.lesson('cog-flows', {
  eli5: 'Signing in to Cognito is a short conversation: your app starts it, Cognito may ask follow-up questions such as an MFA code, and a session string links each answer to the right conversation until tokens come back.',

  cards: [
    { kind: 'concept', title: 'Wrong password? No. Something stranger',
      body: `A tester reports that sign-in "hangs" for some users. You find this in the \`accounts-auth\` logs. No error, no tokens. Just a \`ChallengeName\` and a long \`Session\` string.

        That is not a failure. It is Cognito saying **"nearly there, one more question first"**. Sign-in to a user pool is not one call but a small conversation, and your code has to keep talking until tokens arrive.`,
      code: { lang: 'text', src: `
        level=INFO msg="initiate auth" flow=USER_PASSWORD_AUTH
        level=INFO msg="initiate auth result"
          tokens=false challenge=SOFTWARE_TOKEN_MFA
          session_len=920
        level=WARN msg="no tokens returned" user_sub=7f3c…`,
        notes: {
          1: 'The **auth flow**: which kind of sign-in this is. This one sends the username and password.',
          3: 'The password was right. Cognito now wants the code from the user’s authenticator app.',
          4: 'The **session**: an opaque string you must send back with the answer. Good logs record its length, never its value.'
        } } },

    { kind: 'metaphor', title: 'Passport control with a docket',
      body: `At a busy border, the first officer checks your passport. Sometimes that is it: stamp, through you go. Sometimes they say **"take this docket to desk 3"** for an extra check.

        Desk 3 does not know you. It only trusts the docket, which says "this person already passed desk 1". The docket is only valid for a short time, and every desk you visit gives you a fresh one.

        - The first desk is **InitiateAuth**.
        - Each extra desk is a **challenge**, answered with **RespondToAuthChallenge**.
        - The docket is the **session string**.
        - Getting through is getting **tokens**.` },

    { kind: 'concept', title: 'Two calls, two possible answers',
      body: `Nearly every sign-in uses two API calls:

        1. **InitiateAuth** starts it. You say which **auth flow** (for example \`USER_PASSWORD_AUTH\`), the app client ID, and the parameters that flow needs.
        2. **RespondToAuthChallenge** answers a challenge. You send the challenge name, the latest session string and the answer.

        Each call returns **one of two shapes**:

        - \`AuthenticationResult\` with the ID, access and refresh tokens: done.
        - \`ChallengeName\` + \`Session\` + \`ChallengeParameters\`: answer this and call again.

        Your code loops until tokens arrive or Cognito returns an error. Errors such as a wrong password come back as a Go \`error\`, not as a challenge.` },

    { kind: 'sequence', title: 'Password, then an MFA code',
      body: 'A user with an authenticator app signs in through Juniper’s Go service. Step through it.',
      actors: ['User', 'accounts-auth (Go)', 'Cognito'],
      steps: [
        { from: 0, to: 1, label: 'email + password', note: 'The user submits the sign-in form.' },
        { from: 1, to: 2, label: 'InitiateAuth USER_PASSWORD_AUTH', note: 'The Go service starts the flow with the app client ID, `USERNAME` and `PASSWORD`.' },
        { from: 2, to: 1, label: 'SOFTWARE_TOKEN_MFA + Session', dashed: true, note: 'Password correct, but this user has **MFA** (multi-factor authentication) switched on. No tokens yet.' },
        { from: 1, to: 0, label: 'ask for the 6-digit code', dashed: true, note: 'The service keeps the session string for this attempt, for example by returning it to the client.' },
        { from: 0, to: 1, label: '492 071', note: 'The code from their authenticator app.' },
        { from: 1, to: 2, label: 'RespondToAuthChallenge + Session', note: 'Sends `USERNAME`, `SOFTWARE_TOKEN_MFA_CODE` and the **latest** session string.' },
        { from: 2, to: 1, label: 'AuthenticationResult (tokens)', dashed: true, note: 'Code correct. ID, access and refresh tokens arrive.' }
      ] },

    { kind: 'compare', title: 'USER_PASSWORD_AUTH vs SRP',
      body: 'Two ways to check a password. The app client decides which ones are allowed (`ALLOW_USER_PASSWORD_AUTH`, `ALLOW_USER_SRP_AUTH`).',
      cols: ['USER_PASSWORD_AUTH', 'USER_SRP_AUTH'],
      rows: [
        ['What is sent', 'The password itself, over TLS', 'A maths proof; the password never leaves the device'],
        ['First challenge', 'None (or MFA)', '`PASSWORD_VERIFIER`, which the client library answers'],
        ['Effort in Go', 'One simple call', 'Fiddly maths: use a client library'],
        ['Typical use', 'Server-side sign-in, user migration', 'Mobile and browser apps via AWS’s client libraries'],
        ['Risk', 'Password passes through your servers and could leak into logs', 'Fewer places see the password']
      ],
      note: 'SRP is **Secure Remote Password**. How much it adds on top of TLS is debated; many teams use it simply because AWS’s client libraries do by default.' },

    { kind: 'code', title: 'Starting a sign-in from Go',
      body: 'AWS SDK for Go v2, with the package imported as `cip` (short for `cognitoidentityprovider`). **Tap the lines.**',
      code: { lang: 'go', src: `
        out, err := s.cip.InitiateAuth(ctx, &cip.InitiateAuthInput{
        	AuthFlow: types.AuthFlowTypeUserPasswordAuth,
        	ClientId: aws.String(s.clientID),
        	AuthParameters: map[string]string{
        		"USERNAME": email,
        		"PASSWORD": password,
        	},
        })
        if err != nil {
        	return Result{}, fmt.Errorf("initiate auth: %w", err)
        }
        if out.AuthenticationResult != nil {
        	return Result{Tokens: out.AuthenticationResult}, nil
        }
        // No tokens yet: Cognito wants another step.
        return Result{
        	Challenge: out.ChallengeName,
        	Session:   aws.ToString(out.Session),
        }, nil`,
        notes: {
          2: 'Constants for every flow live in the SDK’s `types` package.',
          3: 'The **client ID**, not the pool ID. Public calls never need AWS credentials.',
          9: 'Wrong password, unknown user, disabled user… all arrive here as typed errors. Lesson 4 covers them.',
          12: 'Always check for nil. With MFA on, this field is empty and dereferencing it panics.',
          17: 'For example `types.ChallengeNameTypeSoftwareTokenMfa`.',
          18: 'Hand this back with the answer. It is only valid for a few minutes.'
        } } },

    { kind: 'concept', title: 'The session string: a short-lived docket',
      body: `The \`Session\` value is opaque: you cannot read it and should not try. Rules that save hours of debugging:

        - **Send back the latest one.** Every challenge response comes with a new session; the old one is spent.
        - **It expires after a few minutes.** The app client sets how long. A user who wanders off mid-MFA gets \`NotAuthorizedException\` with a message about an invalid or expired session, and must start again.
        - **It belongs to one sign-in attempt.** Keep it with that attempt, for example returned to the client or in short-lived storage keyed by attempt ID.
        - **Never log it.** Anyone holding it, plus the right answer, can finish the sign-in.`,
      code: { lang: 'go', src: `
        res, err := s.cip.RespondToAuthChallenge(ctx,
        	&cip.RespondToAuthChallengeInput{
        		ClientId:      aws.String(s.clientID),
        		ChallengeName: types.ChallengeNameTypeSoftwareTokenMfa,
        		Session:       aws.String(session),
        		ChallengeResponses: map[string]string{
        			"USERNAME":                email,
        			"SOFTWARE_TOKEN_MFA_CODE": code,
        		},
        	})`,
        notes: { 5: 'The session from the **previous** response, untouched.', 8: 'Each challenge has its own answer key. The Cognito API reference lists them.' } } },

    { kind: 'compare', title: 'Challenges you will meet',
      body: 'Each `ChallengeName` means "ask the user for something". The answer goes in `ChallengeResponses` along with `USERNAME`.',
      cols: ['Ask the user for…', 'Answer key'],
      rows: [
        ['`SOFTWARE_TOKEN_MFA`', 'The code from their authenticator app', '`SOFTWARE_TOKEN_MFA_CODE`'],
        ['`SMS_MFA`', 'The code Cognito texted them', '`SMS_MFA_CODE`'],
        ['`NEW_PASSWORD_REQUIRED`', 'A new password (an admin created them with a temporary one)', '`NEW_PASSWORD`'],
        ['`MFA_SETUP`', 'To set up MFA, because the pool requires it', 'Set up first, then answer'],
        ['`SELECT_MFA_TYPE`', 'Which MFA method to use this time', '`ANSWER`'],
        ['`CUSTOM_CHALLENGE`', 'Whatever your own Lambda asked (next lesson)', '`ANSWER`']
      ],
      note: 'Newer pools can also send sign-in codes by email. Check the current API reference for the newest challenge names.' },

    { kind: 'concept', title: 'The refresh token flow',
      body: `Access tokens last about an hour. Nobody wants to type a password hourly, so the app swaps its **refresh token** for fresh tokens with the same InitiateAuth call and a different flow:`,
      code: { lang: 'go', src: `
        out, err := s.cip.InitiateAuth(ctx, &cip.InitiateAuthInput{
        	AuthFlow: types.AuthFlowTypeRefreshTokenAuth,
        	ClientId: aws.String(s.clientID),
        	AuthParameters: map[string]string{
        		"REFRESH_TOKEN": refreshToken,
        	},
        })`,
        notes: {
          2: 'Needs `ALLOW_REFRESH_TOKEN_AUTH` on the app client. No challenges: you get tokens or an error.',
          3: 'Must be the same app client that issued the refresh token.'
        } },
      note: 'You get new ID and access tokens. Whether a new refresh token comes back depends on the app client’s settings, so keep the old one unless a new one arrives. A revoked or expired refresh token gives `NotAuthorizedException`: send the user to sign in again.' },

    { kind: 'realworld', title: 'Admin APIs: the staff entrance',
      body: `Everything so far is a **public** API: callable by anyone with a client ID, no AWS credentials. Cognito also has **admin** APIs, which take the **pool ID** and need IAM permissions, so only your back end can call them:

        | Call | Used for |
        |---|---|
        | \`AdminCreateUser\` | Create a user from a back-office tool or import |
        | \`AdminGetUser\` | Look up a user’s status and attributes |
        | \`AdminUpdateUserAttributes\` | Change email, set \`custom:\` values |
        | \`AdminAddUserToGroup\` | Grant a role such as \`partners\` |
        | \`AdminDisableUser\` | Lock an account |
        | \`AdminUserGlobalSignOut\` | Revoke a user’s refresh tokens |
        | \`AdminInitiateAuth\` | Sign in from a trusted server |` },

    { kind: 'pitfall', title: 'Mistakes that ship to production',
      body: `- **Assuming tokens always come back.** Reading \`out.AuthenticationResult.AccessToken\` without a nil check panics the first time an MFA user signs in.
        - **Treating a challenge as an error.** Returning 401 on \`ChallengeName\` locks out every MFA user.
        - **Reusing an old session** after a second challenge. Always pass the newest one.
        - **Logging request bodies** in a sign-in handler. Passwords and codes end up in your logs, which many more people can read than your database.
        - **Calling admin APIs from a mobile or browser app.** That needs AWS credentials in the app. Admin calls belong in a back-end service with a narrowly scoped IAM role.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`cognito InitiateAuth ChallengeName Session\`
        - \`cognito RespondToAuthChallenge ChallengeResponses SOFTWARE_TOKEN_MFA_CODE\`
        - \`cognito USER_SRP_AUTH vs USER_PASSWORD_AUTH\`
        - \`cognito REFRESH_TOKEN_AUTH new refresh token\`
        - \`aws-sdk-go-v2 cognitoidentityprovider AdminCreateUser example\`

        Read the **Amazon Cognito API Reference** (InitiateAuth and RespondToAuthChallenge list every flow and answer key) and the \`cognitoidentityprovider\` package docs for the AWS SDK for Go v2 on pkg.go.dev.` }
  ],

  activities: [
    { type: 'tf', after: 2, statement: 'If the username and password are correct, InitiateAuth always returns tokens straight away.', answer: false,
      explain: 'A correct password can still return a **challenge**, such as `SOFTWARE_TOKEN_MFA` or `NEW_PASSWORD_REQUIRED`. Your code must handle both shapes of response.' },

    { type: 'order', after: 3, prompt: 'Put an MFA sign-in in order.',
      items: ['The app calls InitiateAuth with the username and password', 'Cognito returns `SOFTWARE_TOKEN_MFA` and a session string', 'The app asks the user for their authenticator code', 'The app calls RespondToAuthChallenge with the code and that session', 'Cognito returns the ID, access and refresh tokens'],
      explain: 'Start, get challenged, ask the human, answer with the session, receive tokens. The session string is what ties the second call to the first.' },

    { type: 'cloze', after: 6, code: true, text: 'if out.{{AuthenticationResult}} != nil {\n\treturn out.AuthenticationResult, nil\n}\nnext := out.{{ChallengeName}}\nkeep := aws.ToString(out.{{Session}})',
      distractors: ['Tokens', 'AuthFlow', 'ClientId', 'ChallengeParameters'],
      explain: 'Tokens arrive in `AuthenticationResult`. Otherwise `ChallengeName` says what to ask for, and `Session` must be sent back with the answer.' },

    { type: 'match', prompt: 'Match each challenge to what your app should do next.',
      pairs: [['`SOFTWARE_TOKEN_MFA`', 'Ask for the authenticator app code'], ['`SMS_MFA`', 'Ask for the code sent by text message'], ['`NEW_PASSWORD_REQUIRED`', 'Ask the user to choose a new password'], ['`MFA_SETUP`', 'Walk the user through setting up MFA'], ['`CUSTOM_CHALLENGE`', 'Ask whatever your own Lambda trigger asked']] },

    { type: 'bucket', prompt: 'Who should call this? Sort each Cognito operation.', buckets: ['Fine from a public app (client ID only)', 'Back end only (IAM credentials)'],
      items: [['`InitiateAuth`', 0], ['`RespondToAuthChallenge`', 0], ['`SignUp`', 0], ['`AdminCreateUser`', 1], ['`AdminAddUserToGroup`', 1], ['`AdminDisableUser`', 1], ['`AdminInitiateAuth`', 1]],
      explain: 'Operations starting with **Admin** take the pool ID and require IAM permissions. Putting those credentials in an app would let anyone who unpacks it manage your users.' },

    { type: 'short', q: 'Which Cognito API call do you make to answer a challenge such as an MFA code?', accept: ['RespondToAuthChallenge'], hint: 'Respond… to… what?',
      explain: '`RespondToAuthChallenge` takes the challenge name, the answer and the latest session string. The admin version, `AdminRespondToAuthChallenge`, is for trusted back ends.' },

    { type: 'spot', prompt: 'This sign-in handler works in testing but panics in production for some users. Which line?',
      code: { lang: 'go', src: `
        out, err := s.cip.InitiateAuth(ctx, in)
        if err != nil {
        	writeError(w, err)
        	return
        }
        access := aws.ToString(out.AuthenticationResult.AccessToken)
        writeJSON(w, http.StatusOK, signInResponse{AccessToken: access})` },
      lines: [6],
      explain: 'For users with MFA (or a temporary password), Cognito returns a challenge and `AuthenticationResult` is nil, so this dereference panics. Check for nil and return the challenge name and session instead.' },

    { type: 'mcq', q: 'A user enters their password, gets the MFA screen, makes a cup of tea and types the code 20 minutes later. RespondToAuthChallenge fails with `NotAuthorizedException`. What is the most likely cause?',
      options: ['The session string expired, so the sign-in must start again', 'The user’s password was changed while they were away', 'The access token expired before it was issued', 'The app client secret was rotated during the wait'],
      answer: 0,
      why: [null, 'Possible but unlikely, and nothing points to it.', 'No tokens exist yet at this stage of sign-in.', 'Nothing suggests a secret, and the MFA app is probably a public client anyway.'],
      explain: 'The session string links the steps and lasts only a few minutes. After that, Cognito rejects the answer and the user starts over. A friendly "your sign-in timed out, please start again" message beats a generic 500.' },

    { type: 'scenario', title: 'The Monday MFA outage', intro: 'Juniper Health turned on optional MFA for clinicians on Friday. On Monday, support says some clinicians get "Something went wrong" at sign-in. You own `accounts-auth`.',
      meters: { 'clinicians signed in': 60, 'trust in the team': 70 },
      steps: [
        { text: 'Where do you look first?',
          choices: [
            { label: 'The `accounts-auth` logs for the failing sign-ins', score: 2, effects: { 'trust in the team': 5 }, feedback: 'You find a panic: nil pointer dereference on `out.AuthenticationResult`. Every failing user has MFA switched on.' },
            { label: 'Turn MFA back off for everyone', score: 1, effects: { 'clinicians signed in': 20, 'trust in the team': -15 }, feedback: 'Sign-ins recover, but the security team’s Friday work is undone and you still do not know why it broke.' },
            { label: 'Ask the mobile team whether their app is broken', score: 0, effects: { 'clinicians signed in': -10 }, feedback: 'They spend an hour proving it is not. Web users are failing too.' }
          ] },
        { text: 'So InitiateAuth returns `SOFTWARE_TOKEN_MFA` and the handler assumes tokens. What is the fix?',
          choices: [
            { label: 'Return the challenge name and session to the client, then add an endpoint that calls RespondToAuthChallenge', score: 2, effects: { 'clinicians signed in': 35, 'trust in the team': 10 }, feedback: 'That is the conversation Cognito expects: start, challenge, respond. MFA users now see the code screen.' },
            { label: 'Catch the panic in middleware and return 401', score: 0, effects: { 'trust in the team': -15 }, feedback: 'No more crash, but MFA users still cannot sign in. They now see "wrong password" instead.' },
            { label: 'Switch the flow to USER_SRP_AUTH', score: 0, effects: { 'clinicians signed in': -10 }, feedback: 'SRP adds a challenge rather than removing one, and MFA still follows after it.' }
          ] },
        { text: 'In review, a colleague suggests storing the session in the user’s row in Postgres "so it never gets lost".',
          choices: [
            { label: 'Keep it per sign-in attempt and short-lived; it expires within minutes anyway', score: 2, effects: { 'trust in the team': 5 }, feedback: 'A session belongs to one attempt and dies quickly. Returning it to the client, or short-lived storage with a TTL, fits that shape.' },
            { label: 'Agree, and log it too so support can debug', score: 0, effects: { 'trust in the team': -20 }, feedback: 'A session plus the right code finishes a sign-in. Logging it hands that to anyone with log access.' }
          ] }
      ],
      outro: 'Sign-in is a **conversation**: handle both response shapes, carry the latest session, and keep secrets out of logs.' }
  ],

  flashcards: [
    { q: 'What are the two possible results of InitiateAuth or RespondToAuthChallenge?', a: 'Tokens in `AuthenticationResult`, or a `ChallengeName` with a `Session` and `ChallengeParameters` to answer next.' },
    { q: 'What is the Cognito session string?', a: 'An opaque, short-lived value linking the steps of one sign-in. Send the latest one back with each challenge answer; never log it.' },
    { q: 'USER_PASSWORD_AUTH vs USER_SRP_AUTH?', a: 'USER_PASSWORD_AUTH sends the password (over TLS). SRP proves knowledge of it without sending it, using a client library to do the maths.' },
    { q: 'How do you get new tokens without the password?', a: 'InitiateAuth with `REFRESH_TOKEN_AUTH` and the refresh token, through the same app client. A revoked or expired refresh token gives NotAuthorizedException.' },
    { q: 'What makes an Admin API different?', a: 'It takes the pool ID and needs IAM credentials, so it is for back-end services only, never browser or mobile apps.' }
  ],

  glossary: [
    { term: 'InitiateAuth', def: 'The Cognito API call that starts a sign-in with a chosen auth flow; it returns tokens or a challenge.', like: 'The first desk at passport control.', aka: ['AdminInitiateAuth'] },
    { term: 'RespondToAuthChallenge', def: 'The Cognito API call that answers a challenge, sending the answer and the latest session string; it returns tokens or another challenge.', like: 'Handing your docket and answer to the next desk.' },
    { term: 'Auth flow (Cognito)', def: 'The kind of sign-in requested in InitiateAuth, such as USER_PASSWORD_AUTH, USER_SRP_AUTH, REFRESH_TOKEN_AUTH or CUSTOM_AUTH. Each must be allowed on the app client.', like: 'Choosing the passport lane, the e-gate or the crew lane.', aka: ['AuthFlow', 'USER_PASSWORD_AUTH', 'REFRESH_TOKEN_AUTH'] },
    { term: 'Auth challenge (Cognito)', def: 'A follow-up question Cognito asks during sign-in, named by ChallengeName, such as SOFTWARE_TOKEN_MFA or NEW_PASSWORD_REQUIRED.', like: 'Being sent to desk 3 for an extra check.', aka: ['ChallengeName'] },
    { term: 'Auth session string', def: 'An opaque, short-lived value Cognito returns with a challenge that must be sent back with the answer to link the steps of one sign-in.', like: 'The docket that proves you already passed desk 1.', aka: ['Cognito Session', 'session string'] },
    { term: 'Secure Remote Password', def: 'A protocol that proves a user knows their password without sending it. Cognito’s USER_SRP_AUTH flow uses it, usually through a client library.', like: 'Proving you know the safe combination by opening it, without saying the numbers.', aka: ['USER_SRP_AUTH', 'SRP auth'] },
    { term: 'Cognito admin API', def: 'The Admin… operations of a user pool, such as AdminCreateUser, which take the pool ID and require IAM permissions, so only back-end services call them.', like: 'The staff entrance, with a keycard.', aka: ['AdminCreateUser', 'AdminGetUser'] }
  ],

  takeaways: [
    'Sign-in is a loop: **InitiateAuth**, then **RespondToAuthChallenge** until tokens arrive.',
    'A challenge is not an error. Check `AuthenticationResult` for nil every time.',
    'Always send back the **latest session**; it expires in minutes; never log it.',
    'Public calls need a client ID. **Admin** calls need IAM credentials and belong in the back end.'
  ]
});

KS.lesson('cog-custom-auth', {
  eli5: 'Passwordless sign-in with Cognito means three small Lambda functions you write: one decides what happens next, one emails a one-time code, and one checks the code the user typed.',

  cards: [
    { kind: 'concept', title: 'A ticket full of words you have half-heard',
      body: `This is the ticket that made Cognito feel impossible. Read it once now; by the end of the lesson every line will make sense.`,
      code: { lang: 'text', src: `
        ACC-388  Passwordless sign-in for the patient app
        As a patient I want to sign in with a code sent
        to my email, so I don't need a password.
        AC1: 6-digit OTP, emailed, valid for one sign-in
        AC2: max 3 wrong attempts, then start again
        AC3: existing web/mobile password sign-in unchanged
        Tech: CUSTOM_AUTH via Define/Create/Verify Auth
        Challenge triggers; new app client "patient-otp"`,
        notes: {
          4: '**AC** = acceptance criterion: a testable condition for "done". **OTP** = one-time password: a code that works once.',
          5: 'An attempt limit. You will implement it in the Define trigger.',
          6: 'This is why the ticket asks for a **new app client**.',
          7: '`CUSTOM_AUTH` is the auth flow where *your* Lambda functions, called **triggers**, run the challenge.',
          8: 'A dedicated app client that alone is allowed to use the custom flow.'
        } } },

    { kind: 'metaphor', title: 'A pub quiz with three staff',
      body: `Imagine getting into a private party by answering a question at the door. Three people run it:

        - The **host** decides what happens next: "ask them a question", "let them in", or "that’s three wrong, off you go". The host never writes questions or marks answers.
        - The **question writer** writes a question, hands you the question, and seals the answer in an envelope.
        - The **marker** opens the envelope and compares it with what you said: right or wrong.

        Cognito is the doorman who just follows the host’s instructions. The three staff are your three Lambda triggers: **Define**, **Create** and **Verify**.` },

    { kind: 'concept', title: 'CUSTOM_AUTH: Cognito lets you run the checks',
      body: `In the flows from the last lesson, Cognito decides the challenges. In the \`CUSTOM_AUTH\` flow, it hands those decisions to three **user pool triggers**: AWS Lambda functions that Cognito calls at set moments.

        What you need:

        - The three triggers **attached to the user pool**. Triggers belong to the pool, not to an app client.
        - An app client with \`ALLOW_CUSTOM_AUTH\` switched on.
        - The user must **already exist** in the pool. The custom flow signs people in; it does not create them.

        Your app calls InitiateAuth with \`AuthFlow: CUSTOM_AUTH\` and only a \`USERNAME\`. No password at all. Then it is the same InitiateAuth → challenge → RespondToAuthChallenge conversation you already know.` },

    { kind: 'compare', title: 'The three triggers',
      body: 'Each is a Lambda function receiving an event from Cognito and returning it with the response filled in.',
      cols: ['Runs when', 'You fill in'],
      rows: [
        ['**Define** Auth Challenge', 'At the start, and after every answer', '`challengeName`, or `issueTokens`, or `failAuthentication`'],
        ['**Create** Auth Challenge', 'When Define asks for a custom challenge', 'Public and private challenge parameters, plus metadata'],
        ['**Verify** Auth Challenge Response', 'When the user answers', '`answerCorrect`: true or false'],
        ['What Define sees', 'Every earlier round', '`session`: a list of each challenge and whether it was answered correctly']
      ] },

    { kind: 'sequence', title: 'One passwordless sign-in, end to end',
      body: 'Step through the whole round trip. The app only ever talks to Cognito.',
      actors: ['Patient app', 'Cognito', { name: 'Lambda triggers', icon: 'λ' }, { name: 'Email', icon: '📧' }],
      steps: [
        { from: 0, to: 1, label: 'InitiateAuth CUSTOM_AUTH (USERNAME)', note: 'No password. The app client must allow `ALLOW_CUSTOM_AUTH`.' },
        { from: 1, to: 2, label: 'Define: session [] → CUSTOM_CHALLENGE', note: 'Nothing has happened yet, so Define asks for a custom challenge.' },
        { from: 1, to: 2, label: 'Create Auth Challenge', note: 'Cognito asks Create to build that challenge.' },
        { from: 2, to: 3, label: 'send code 482913', note: 'Create generates a random 6-digit code and emails it, for example through Amazon SES (next module) or a notifications service.' },
        { from: 2, to: 1, label: 'public {delivery} · private {code}', dashed: true, note: 'The code goes in the **private** parameters. Only a safe hint goes in the public ones.' },
        { from: 1, to: 0, label: 'CUSTOM_CHALLENGE + Session + public', dashed: true, note: 'The app gets the challenge name, a session string and the public parameters. Never the code.' },
        { from: 0, to: 1, label: 'RespondToAuthChallenge ANSWER=482913', note: 'The patient types the code; the app sends it with the session.' },
        { from: 1, to: 2, label: 'Verify: answer vs private code → true', note: 'Verify compares the answer with the private parameter and sets `answerCorrect`.' },
        { from: 1, to: 2, label: 'Define: session [true] → issueTokens', note: 'Define runs again, sees a correct answer in the session, and says "issue tokens".' },
        { from: 1, to: 0, label: 'AuthenticationResult (tokens)', dashed: true, note: 'Signed in, with no password anywhere.' }
      ] },

    { kind: 'code', title: 'Define: the host who decides',
      body: 'Go Lambda functions use the event types from the `aws-lambda-go` package. The aliases keep lines short.',
      code: { lang: 'go', src: `
        type defineEvent = events.CognitoEventUserPoolsDefineAuthChallenge

        const maxAttempts = 3

        func define(ctx context.Context, e defineEvent) (defineEvent, error) {
        	s := e.Request.Session
        	switch {
        	case len(s) > 0 && s[len(s)-1].ChallengeResult:
        		e.Response.IssueTokens = true
        	case len(s) >= maxAttempts:
        		e.Response.FailAuthentication = true
        	default:
        		e.Response.ChallengeName = "CUSTOM_CHALLENGE"
        	}
        	return e, nil
        }

        func main() { lambda.Start(define) }`,
        notes: {
          6: 'The history of this sign-in: one entry per challenge so far, with `ChallengeResult` true or false.',
          8: 'The last answer was right: tokens.',
          10: 'Three rounds, all wrong: stop. Cognito returns `NotAuthorizedException` to the app.',
          13: 'Otherwise: ask (again).',
          18: 'Each trigger is usually its own small Lambda function with its own `main`.'
        } } },

    { kind: 'code', title: 'Create: write the question, seal the answer',
      body: 'On a retry, reuse the code from the previous round so the patient is not flooded with emails.',
      code: { lang: 'go', src: `
        func create(ctx context.Context, e createEvent) (createEvent, error) {
        	code := ""
        	if n := len(e.Request.Session); n > 0 {
        		code = e.Request.Session[n-1].ChallengeMetadata
        	}
        	if code == "" {
        		var err error
        		if code, err = newCode(); err != nil {
        			return e, err
        		}
        		email := e.Request.UserAttributes["email"]
        		if err := sendCode(ctx, email, code); err != nil {
        			return e, err
        		}
        	}
        	e.Response.PrivateChallengeParameters = map[string]string{"code": code}
        	e.Response.PublicChallengeParameters = map[string]string{"delivery": "email"}
        	e.Response.ChallengeMetadata = code
        	return e, nil
        }`,
        notes: {
          4: 'A wrong answer earlier in this sign-in: pick up the code from that round’s metadata.',
          8: '`newCode` must use `crypto/rand`. See the practice round.',
          12: 'Never log the code. Returning an error fails the sign-in, which is better than a challenge nobody received.',
          16: 'Only Verify ever sees this. It never reaches the app.',
          17: 'Shown to the app, e.g. to display "We emailed you a code".',
          18: 'Metadata is passed to later rounds through the session list, which is how the retry reuses the code.'
        } } },

    { kind: 'concept', title: 'Private vs public, and the marker',
      body: `| Parameter | Who sees it | Put in it |
        |---|---|---|
        | Public | The app, in \`ChallengeParameters\` | A hint: "email", a masked address |
        | Private | Only the Verify trigger | The expected answer |
        | Metadata | Later Define and Create rounds | A label or the code, for retries |

        Verify is then tiny. Compare in constant time, so response timing leaks nothing:`,
      code: { lang: 'go', src: `
        func verify(ctx context.Context, e verifyEvent) (verifyEvent, error) {
        	answer, _ := e.Request.ChallengeAnswer.(string)
        	want := e.Request.PrivateChallengeParameters["code"]
        	e.Response.AnswerCorrect = want != "" &&
        		subtle.ConstantTimeCompare([]byte(answer), []byte(want)) == 1
        	return e, nil
        }`,
        notes: { 2: 'The `ANSWER` the app sent in RespondToAuthChallenge.', 4: 'Guard against an empty expected code ever matching an empty answer.' } } },

    { kind: 'concept', title: 'Limiting attempts, and other abuse',
      body: `A 6-digit code has a million possibilities. Three guesses gives an attacker a 3-in-a-million chance per sign-in, which is fine *only* if guesses are truly limited:

        - **Wrong answers:** Define counts the \`session\` entries and sets \`failAuthentication\` at the limit. The user must start a fresh InitiateAuth.
        - **Code lifetime:** the session string expires within minutes, which bounds the code too. For a stricter limit, store an expiry time in the private parameters and check it in Verify.
        - **Fresh starts:** every new InitiateAuth sends a new email. Without a limit, someone can bomb a patient’s inbox. Rate-limit sign-in starts per user and per IP address in your service or at the API in front of it.
        - **Unknown users:** with user-existence protection on, triggers may run with \`userNotFound: true\`. Behave the same way, so attackers cannot tell which emails have accounts.` },

    { kind: 'concept', title: 'Why the ticket wants a new app client',
      body: `Triggers are pool-wide, but only app clients with \`ALLOW_CUSTOM_AUTH\` can start the custom flow. A dedicated client such as \`patient-otp\` means:

        - **Nothing changes for existing clients.** Web and mobile keep SRP exactly as before (AC3).
        - **Safe edits.** Updating an existing client through the API resets any setting you leave out to its default. Easy to break a working client by accident.
        - **Its own settings**: session length, token lifetimes, allowed flows.
        - **Easy rollback**: disable or delete the new client and everything else carries on.
        - **Clear signals.** Triggers receive the caller’s client ID in \`callerContext\`, and tokens carry it too, so logs and metrics can tell OTP sign-ins apart.`,
      note: 'If the pool already had other custom-auth triggers, your Define must branch on the client ID. Check before you overwrite a trigger.' },

    { kind: 'pitfall', title: 'Ways to ship a broken OTP',
      body: `- **Code in the public parameters.** The app, and anyone watching its traffic, can read it. Sign-in without an inbox.
        - **\`math/rand\` for the code.** It is predictable. Use \`crypto/rand\`.
        - **A new code on every retry.** Three wrong guesses means three emails, and the user is never sure which code is current.
        - **No attempt limit in Define.** Unlimited guesses against a million codes is only a matter of time.
        - **Slow triggers.** Cognito waits only a few seconds for each trigger (check the docs for the exact limit). A slow email call makes sign-in fail at random.
        - **Logging the event.** Logging a whole Create or Verify event prints the code into CloudWatch.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`cognito custom auth flow define create verify auth challenge\`
        - \`cognito passwordless email otp lambda\`
        - \`cognito ALLOW_CUSTOM_AUTH app client\`
        - \`aws-lambda-go CognitoEventUserPoolsDefineAuthChallenge\`
        - \`cognito challengeMetadata retry same code\`
        - \`cognito UpdateUserPoolClient resets settings default\`

        Read the **Amazon Cognito Developer Guide** sections on custom authentication challenge Lambda triggers, and the \`events\` package docs for \`aws-lambda-go\` on pkg.go.dev.` }
  ],

  activities: [
    { type: 'match', after: 3, prompt: 'Match each trigger (or part) to its job.',
      pairs: [['Define Auth Challenge', 'Decides: challenge again, issue tokens, or fail'], ['Create Auth Challenge', 'Generates and sends the code'], ['Verify Auth Challenge Response', 'Compares the answer with the expected code'], ['Private challenge parameters', 'Where the expected answer is kept'], ['Public challenge parameters', 'What the app may show, such as "check your email"']] },

    { type: 'order', after: 4, prompt: 'Put the passwordless round trip in order.',
      items: ['App calls InitiateAuth with `CUSTOM_AUTH` and the username', 'Define returns `CUSTOM_CHALLENGE`', 'Create generates a code, emails it and stores it privately', 'App receives the challenge, session and public parameters', 'App calls RespondToAuthChallenge with the code and session', 'Verify sets `answerCorrect`', 'Define sees a correct answer and issues tokens'],
      explain: 'Define always has the first and last word. Create runs only when Define asks for a challenge; Verify runs only after an answer.' },

    { type: 'tf', after: 9, statement: 'Lambda triggers are attached to an app client, so a new app client comes with its own set of triggers.', answer: false,
      explain: 'Triggers belong to the **user pool**. A new app client isolates who may start the custom flow and its settings; the triggers can tell callers apart using the client ID in `callerContext`.' },

    { type: 'mcq', q: 'Your Define trigger allows three attempts. A patient types the wrong code once. What does RespondToAuthChallenge return?',
      options: ['Another `CUSTOM_CHALLENGE` with a new session string', '`CodeMismatchException`, and the sign-in must restart', 'Tokens, because one mistake is allowed', '`UserNotFoundException`'],
      answer: 0,
      why: [null, 'In the custom flow, a wrong answer is just a session entry with `challengeResult: false`. Define decides what happens next, and it asks again.', 'Tokens only come when Define sets `issueTokens`, which it does for a correct answer.', 'The user exists; they simply answered wrongly.'],
      explain: 'Verify records the wrong answer, Define sees one failed round (below the limit) and asks again. The app must use the **new** session for the next attempt.' },

    { type: 'cloze', code: true, text: 'switch {\ncase len(s) > 0 && s[len(s)-1].ChallengeResult:\n\te.Response.{{IssueTokens}} = true\ncase len(s) >= maxAttempts:\n\te.Response.{{FailAuthentication}} = true\ndefault:\n\te.Response.ChallengeName = "{{CUSTOM_CHALLENGE}}"\n}',
      distractors: ['AnswerCorrect', 'PrivateChallengeParameters', 'SOFTWARE_TOKEN_MFA', 'ChallengeMetadata'],
      explain: 'Define’s three possible decisions: issue tokens, fail, or set the next challenge name. `AnswerCorrect` belongs to Verify, and the private parameters to Create.' },

    { type: 'ab', q: 'Two versions of `newCode`. Which should generate sign-in codes?',
      a: { lang: 'go', label: 'math/rand', src: `
        func newCode() (string, error) {
        	n := rand.IntN(1_000_000) // math/rand/v2
        	return fmt.Sprintf("%06d", n), nil
        }` },
      b: { lang: 'go', label: 'crypto/rand', src: `
        func newCode() (string, error) {
        	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
        	if err != nil {
        		return "", err
        	}
        	return fmt.Sprintf("%06d", n.Int64()), nil
        }` },
      answer: 'b',
      explain: '`crypto/rand` draws from the operating system’s secure random source. `math/rand` is built for speed and simulations, not secrets. `%06d` keeps leading zeros, so 4821 becomes `004821`.' },

    { type: 'spot', prompt: 'This Create trigger lets anyone sign in without access to the inbox. Which line?',
      code: { lang: 'go', src: `
        code, err := newCode()
        if err != nil {
        	return e, err
        }
        if err := sendCode(ctx, email, code); err != nil {
        	return e, err
        }
        e.Response.PublicChallengeParameters = map[string]string{"code": code}
        e.Response.ChallengeMetadata = "EMAIL_CODE"
        return e, nil` },
      lines: [8],
      explain: 'Public challenge parameters go back to the app in the InitiateAuth response, so the code is readable by whoever started the sign-in. It belongs in `PrivateChallengeParameters`, which only Verify sees.' },

    { type: 'estimate', q: 'An attacker gets 3 guesses at a random 6-digit code. Roughly 1 in how many attempts will they get lucky?', answer: 333333, unit: 'attempts', min: 100, max: 100000000, tolerance: 3,
      explain: 'A million possible codes divided by three guesses is about one success in 333,000 sign-in attempts. That is why the attempt limit, and a rate limit on starting new sign-ins, both matter.' },

    { type: 'scenario', title: 'ACC-388: shipping passwordless', intro: 'You are building the passwordless ticket from the top of this lesson. The tech lead is around but busy.',
      meters: { 'existing sign-ins': 100, 'security': 70, 'patient happiness': 60 },
      steps: [
        { text: 'How do you let the patient app start a `CUSTOM_AUTH` sign-in?',
          choices: [
            { label: 'Create a new app client `patient-otp` with only `ALLOW_CUSTOM_AUTH` and refresh', score: 2, effects: { security: 10 }, feedback: 'Isolated, easy to roll back, and the web and mobile clients are untouched, just as AC3 demands.' },
            { label: 'Update the mobile client to add `ALLOW_CUSTOM_AUTH`', score: 0, effects: { 'existing sign-ins': -40 }, feedback: 'The update call leaves out the callback URLs, which reset to empty. Mobile sign-in breaks at 4pm on a Friday.' },
            { label: 'Use the hosted UI instead', score: 1, effects: { 'patient happiness': -10 }, feedback: 'A real option for some products, but not what the ticket asked for, and it does not provide this custom email-code flow.' }
          ] },
        { text: 'A patient types the wrong code. Product asks: "should we send a new one?"',
          choices: [
            { label: 'No: reuse the same code within this sign-in via challenge metadata; a fresh sign-in sends a new one', score: 2, effects: { 'patient happiness': 15 }, feedback: 'One sign-in, one code. The patient is never confused about which email is current.' },
            { label: 'Yes: Create sends a new code every round', score: 1, effects: { 'patient happiness': -10 }, feedback: 'It works, but three typos means three emails and a confused patient typing an old code.' }
          ] },
        { text: 'Security review asks how guessing is prevented.',
          choices: [
            { label: 'Define fails after 3 rounds; sign-in starts are rate-limited per user and IP', score: 2, effects: { security: 20 }, feedback: 'Both doors closed: limited guesses per sign-in, and limited sign-ins per user.' },
            { label: 'The code is 6 digits, so guessing is unrealistic', score: 0, effects: { security: -25 }, feedback: 'Without a limit, a script tries all million codes in an afternoon.' },
            { label: 'Define fails after 3 rounds; nothing else is needed', score: 1, effects: { security: 5, 'patient happiness': -5 }, feedback: 'Half the job. An attacker can simply start a new sign-in, and the patient gets an email every time.' }
          ] }
      ],
      outro: 'Passwordless done well: **a dedicated app client, the code kept private, one code per sign-in, and limits on both guesses and starts**.' },

    { type: 'explain', prompt: 'A new teammate asks: "Why can’t the app just check the code itself? Why all these Lambdas?" Explain the roles of Define, Create and Verify.',
      model: 'The app can’t be trusted with the answer, so the code must never reach it. Cognito calls Define to decide the next step (ask a challenge, issue tokens or fail), Create to generate and send the code and keep it in private parameters, and Verify to compare the user’s answer with that private code. Cognito only issues tokens when Define says so.',
      keywords: ['Define', 'Create', 'Verify', 'private', 'issue tokens', 'never reaches the app'] }
  ],

  flashcards: [
    { q: 'What do the three custom auth triggers do?', a: 'Define decides the next step (challenge, issue tokens, fail). Create makes the challenge, e.g. emails a code. Verify checks the answer and sets answerCorrect.' },
    { q: 'Private vs public challenge parameters?', a: 'Public ones go to the app (a hint like "email"). Private ones go only to the Verify trigger and hold the expected answer.' },
    { q: 'Where do you limit OTP attempts in CUSTOM_AUTH?', a: 'In Define: count the session entries and set failAuthentication at the limit. Also rate-limit new sign-in starts.' },
    { q: 'Why add a new app client for a passwordless flow?', a: 'Only clients with ALLOW_CUSTOM_AUTH can start it, so existing clients stay unchanged, settings are separate and rollback is simple.' },
    { q: 'Are triggers set per app client?', a: 'No, per user pool. Triggers can read the caller’s client ID from callerContext to tell clients apart.' }
  ],

  glossary: [
    { term: 'Custom authentication flow', def: 'The Cognito CUSTOM_AUTH flow, in which your Define, Create and Verify Lambda triggers decide the challenges, for example to sign in with an emailed code.', like: 'A party door where your own staff set the questions.', aka: ['CUSTOM_AUTH', 'CUSTOM_CHALLENGE', 'custom auth'] },
    { term: 'User pool trigger', def: 'A Lambda function that Cognito calls at a set moment, such as before sign-up, after confirmation or during custom auth. Triggers are configured on the user pool.', like: 'A rule that rings your phone whenever a certain door opens.', aka: ['Cognito Lambda trigger'] },
    { term: 'Define Auth Challenge trigger', def: 'The custom-auth Lambda that looks at the sign-in history so far and decides: present a challenge, issue tokens, or fail.', like: 'The party host.' },
    { term: 'Create Auth Challenge trigger', def: 'The custom-auth Lambda that builds a challenge, for example generating and emailing a code, and returns public and private parameters.', like: 'The question writer who seals the answer in an envelope.' },
    { term: 'Verify Auth Challenge Response trigger', def: 'The custom-auth Lambda that compares the user’s answer with the private challenge parameters and sets answerCorrect.', like: 'The marker opening the envelope.', aka: ['Verify Auth Challenge trigger'] },
    { term: 'Private challenge parameters', def: 'Values from the Create trigger that only the Verify trigger receives, such as the expected code.', like: 'The sealed answer envelope.' },
    { term: 'Public challenge parameters', def: 'Values from the Create trigger that Cognito returns to the app as ChallengeParameters; safe hints only.', like: 'The question read out loud.' },
    { term: 'One-time password', def: 'A short code that is valid for a single sign-in or action, sent by email or text or generated by an app.', like: 'A raffle ticket that works once.', aka: ['OTP', 'one-time code'] }
  ],

  takeaways: [
    '`CUSTOM_AUTH` = your three triggers run the challenge: **Define** decides, **Create** asks, **Verify** marks.',
    'The expected code lives in **private** challenge parameters. Never in public ones, never in logs.',
    'Limit guesses in Define, reuse the code on retries, and rate-limit new sign-ins.',
    'A new flow gets a **new app client**; triggers are pool-wide, clients are not.'
  ]
});

KS.lesson('cog-in-practice', {
  eli5: 'In a real company Cognito holds the sign-in details while your own database holds everything else, so most bugs come from the two disagreeing, and most of the work is keeping them in step.',

  cards: [
    { kind: 'concept', title: 'Signed in, yet “account not found”',
      body: `A bug lands from support. A patient signs in successfully, then every screen says "We couldn’t find your account". Here are the logs:`,
      code: { lang: 'text', src: `
        ACC-503  Signed-in user gets 404 on /me
        accounts-auth  msg="sign in ok" sub=3b9e…c21
        accounts-api   msg="GET /me" sub=3b9e…c21 status=404
        accounts-api   msg="no account row for cognito_sub"
        Support note: user registered on 2 Dec, the day
        of the database failover.`,
        notes: {
          2: 'Cognito says yes: valid user, valid code, tokens issued.',
          4: 'Juniper’s own database has never heard of this person.',
          5: 'A clue. Registration wrote to two places, and one write failed.'
        } },
      note: 'This is the most common real-world Cognito bug, and it is not a Cognito bug at all.' },

    { kind: 'metaphor', title: 'The key-card system and the guest book',
      body: `A hotel has two systems that both know about guests.

        - The **key-card system** decides who can open doors. It knows a name and a card, nothing else.
        - The **guest book** at reception holds the booking, the room, the bill and the dietary notes.

        If reception issues a key card but the booking is never written down, you get a guest who can walk into the building but whose room "doesn’t exist". If a booking is cancelled but the card still works, you get the opposite.

        Cognito is the key-card system. Your database is the guest book. Neither one fixes the other by magic.` },

    { kind: 'diagram', title: 'Where Juniper’s user data lives',
      body: 'Several stores, one shared key: the Cognito `sub`.',
      nodes: [
        { id: 'pool', label: 'Cognito user pool', icon: '🪪', x: 0, y: 0, tone: 'accent' },
        { id: 'auth', label: 'accounts-auth (Go)', icon: '🖥️', x: 1, y: 1 },
        { id: 'db', label: 'accounts DB', icon: '🗄️', x: 2, y: 0, tone: 'good' },
        { id: 'pros', label: 'prospects table (TTL)', icon: '⏳', x: 2, y: 2, tone: 'warn' },
        { id: 'orders', label: 'orders-api', icon: '📦', x: 0, y: 2 }
      ],
      edges: [
        { from: 'auth', to: 'pool', label: 'Admin APIs' }, { from: 'auth', to: 'db', label: 'row per sub' },
        { from: 'auth', to: 'pros', label: 'pre-registration' }, { from: 'orders', to: 'db', label: 'reads by sub', dashed: true }
      ],
      caption: 'Cognito proves who you are. The accounts database says what you are to Juniper.' },

    { kind: 'concept', title: 'Who owns what',
      body: `Decide, per piece of data, which store is the [[source of truth]]:

        | Data | Owner |
        |---|---|
        | Password, MFA settings, verified email | Cognito |
        | Groups used for access checks | Cognito |
        | Profile, consents, address, preferences | Your database |
        | Orders, appointments, history | Your database |
        | The link between them | \`sub\`, stored in your database |

        Copy as little as possible. Each field copied into both stores is a field that can disagree. Email is the usual exception: both need it, so decide which side changes it first and how the other finds out.` },

    { kind: 'concept', title: 'Keeping two stores in sync',
      body: `Writing to Cognito and to your database is two writes with no shared transaction, so one can succeed while the other fails. Defences, best used together:

        - **Idempotent "ensure account".** On sign-in, or the first API call, upsert the account row by \`sub\`. Running it twice is harmless; running it after a failure repairs the gap.
        - **Retry with the same key.** If the database write fails after \`AdminCreateUser\` succeeds, retry the database write rather than creating the Cognito user again.
        - **Post-confirmation trigger.** A Lambda that Cognito calls after a user confirms, which creates the row. Handy, but if it fails, the user sees a sign-up error.
        - **A reconciliation job.** Regularly compare pool users with database rows and report or fix the gaps.` },

    { kind: 'sequence', title: 'A prospect becomes a registered user',
      body: 'A **prospect** has proved they own an email address but has no account yet. Juniper keeps them out of Cognito until registration finishes.',
      actors: ['Browser', 'accounts-auth (Go)', 'Cognito', { name: 'Accounts DB', icon: '🗄️' }],
      steps: [
        { from: 0, to: 1, label: 'POST /prospects {email}', note: 'Step 1 of sign-up: just an email address.' },
        { at: 1, label: 'store prospect + emailed code', note: 'A prospect record with a short TTL, and a code emailed by the notifications service.' },
        { from: 0, to: 1, label: 'POST /prospects/verify {code}', note: 'The person proves they own the inbox.' },
        { from: 1, to: 0, label: 'registration token (15 min)', dashed: true, note: 'Not a Cognito token: a short-lived JWT **signed by accounts-auth** that says "this email is verified, for registration only".' },
        { from: 0, to: 1, label: 'POST /registrations + token', note: 'Name, date of birth, consents… sent with the registration token.' },
        { from: 1, to: 2, label: 'AdminCreateUser (email_verified)', note: 'Now, and only now, the user goes into Cognito. Message suppressed: Juniper sends its own welcome email.' },
        { from: 1, to: 3, label: 'insert account (cognito_sub)', note: 'The account row, keyed by the new `sub`. If this fails, retry it; do not create the Cognito user twice.' },
        { from: 1, to: 0, label: '201 Created: now sign in', dashed: true, note: 'From here, normal Cognito sign-in, for example the passwordless flow.' }
      ] },

    { kind: 'code', title: 'Signing your own short-lived token',
      body: 'The registration token is a JWT that `accounts-auth` signs itself. It must never be mistaken for a Cognito token, or the other way round.',
      code: { lang: 'go', src: `
        type RegClaims struct {
        	Email string \`json:"email"\`
        	jwt.RegisteredClaims
        }

        func (s *Signer) RegistrationToken(prospectID, email string) (string, error) {
        	now := time.Now()
        	claims := RegClaims{
        		Email: email,
        		RegisteredClaims: jwt.RegisteredClaims{
        			Issuer:    "accounts-auth",
        			Audience:  jwt.ClaimStrings{"registration"},
        			Subject:   prospectID,
        			IssuedAt:  jwt.NewNumericDate(now),
        			ExpiresAt: jwt.NewNumericDate(now.Add(15 * time.Minute)),
        		},
        	}
        	t := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
        	return t.SignedString(s.key)
        }`,
        notes: {
          11: 'A different issuer from the Cognito pool, so the Cognito verifier rejects it automatically.',
          12: 'The audience says what it is for. The registration endpoint must require exactly this.',
          15: 'Short-lived: long enough to fill in a form, no longer.',
          18: 'HS256 uses one shared secret, kept in a secrets store. If other services must verify these tokens, an asymmetric key (RS256 or ES256) is the usual choice instead; teams differ.'
        } },
      note: 'Verify it with `jwt.WithValidMethods`, `jwt.WithIssuer("accounts-auth")`, `jwt.WithAudience("registration")` and `jwt.WithExpirationRequired()`.' },

    { kind: 'concept', title: 'Migrating users into Cognito',
      body: `Moving from an old login system, you have two routes, often combined:

        - **Bulk import.** Cognito can import users from a CSV file. Passwords cannot be imported, so imported users must reset their password before first sign-in.
        - **The user migration trigger.** A Lambda that runs when someone signs in (or resets a password) and is *not* in the pool yet. It checks the password against the old system and, if it matches, returns their attributes; Cognito creates the user with that password. Users never notice. It needs a flow where Cognito sees the password: \`USER_PASSWORD_AUTH\` or the admin equivalent, not SRP.

        Either way, migrated users get a **new \`sub\`**. Store a mapping from old user IDs to new subs before you switch.` },

    { kind: 'concept', title: 'The errors you will see, and what to return',
      body: `| Exception | Usually means |
        |---|---|
        | \`NotAuthorizedException\` | Wrong password, bad session, revoked refresh token, disabled user |
        | \`UserNotFoundException\` | No such user (hidden when user-existence protection is on) |
        | \`CodeMismatchException\` | Wrong confirmation, reset or MFA code |
        | \`ExpiredCodeException\` | The code was right but too old |
        | \`UsernameExistsException\` | Sign-up or create for an existing user |
        | \`UserNotConfirmedException\` | Signed up, never confirmed |
        | \`TooManyRequestsException\` | Your calls are being throttled |
        | \`LimitExceededException\` | Too many attempts, e.g. password resets |`,
      code: { lang: 'go', src: `
        var notAuth *types.NotAuthorizedException
        var notFound *types.UserNotFoundException
        var throttled *types.TooManyRequestsException
        switch {
        case errors.As(err, &notAuth), errors.As(err, &notFound):
        	return http.StatusUnauthorized // same answer for both
        case errors.As(err, &throttled):
        	return http.StatusServiceUnavailable
        }`,
        notes: { 5: 'Answering the same way for both stops attackers learning which emails have accounts.', 7: 'The caller did nothing wrong; *your* service hit Cognito’s limit. Retry with backoff, and alert if it persists.' } } },

    { kind: 'pitfall', title: 'Limits and habits that bite',
      body: `- **Calling Cognito on every request.** \`AdminGetUser\` per API call burns your request quota and adds latency. Trust the verified token, and read profile data from your own database.
        - **Assuming quotas are huge.** Cognito API calls have per-second quotas per category (sign-in, user creation, user reads…). A bulk script can throttle real sign-ins. Check the current quotas page before running one.
        - **Searching users as a database.** \`ListUsers\` can filter on a few standard attributes only. Lookups by your own fields belong in your database.
        - **Keying on email.** Emails change and are reused. The \`sub\` does not change.
        - **Leaking existence.** "No account with that email" is a gift to attackers. Keep user-existence protection on and give one message for both cases.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`cognito user exists in cognito but not in database\`
        - \`cognito post confirmation trigger create user record\`
        - \`cognito user migration lambda trigger USER_PASSWORD_AUTH\`
        - \`cognito prevent user existence errors NotAuthorizedException\`
        - \`cognito api request rate quotas TooManyRequestsException\`
        - \`golang-jwt v5 RegisteredClaims WithAudience\`

        Read the **Amazon Cognito Developer Guide** pages on importing users, the user migration trigger and quotas, plus the errors section of each operation in the **Amazon Cognito API Reference**.` }
  ],

  activities: [
    { type: 'bucket', after: 3, prompt: 'Which store should own each piece of data?', buckets: ['Cognito', 'Your database'],
      items: [['Password and MFA settings', 0], ['Whether the email is verified', 0], ['The `partners` group for access checks', 0], ['Delivery address', 1], ['Marketing consent and its timestamp', 1], ['Order history', 1], ['The Cognito `sub` for each account', 1]],
      explain: 'Cognito owns **credentials and identity**; your database owns **everything the business knows** about the person, including the `sub` that links the two.' },

    { type: 'tf', after: 4, statement: 'If `AdminCreateUser` succeeds and the database insert then fails, the person can sign in but the app has no account for them.', answer: true,
      explain: 'That is exactly ACC-503. Two writes, no shared transaction. Retrying the insert, an idempotent "ensure account" on sign-in, and a reconciliation job each close the gap.' },

    { type: 'order', after: 5, prompt: 'Put the prospect-to-user journey in order.',
      items: ['Store a prospect and email a code', 'Prospect submits the code', 'Service issues a 15-minute registration token it signed itself', 'Prospect submits registration details with the token', 'Service calls AdminCreateUser', 'Service inserts the account row keyed by the new `sub`'],
      explain: 'The prospect only enters Cognito once registration is complete, so the pool never fills up with half-finished sign-ups.' },

    { type: 'match', prompt: 'Match each Cognito error to its usual meaning.',
      pairs: [['`NotAuthorizedException`', 'Wrong password, expired session or revoked token'], ['`CodeMismatchException`', 'The code typed was wrong'], ['`ExpiredCodeException`', 'The code was right but too old'], ['`UsernameExistsException`', 'That user already exists'], ['`TooManyRequestsException`', 'Your service is being throttled']] },

    { type: 'short', q: 'A user types the wrong 6-digit code when confirming their sign-up. Which exception does Cognito return?', accept: ['CodeMismatchException', 'CodeMismatch'], hint: 'The code does not… match.',
      explain: '`CodeMismatchException` means the code was wrong. A correct but old code gives `ExpiredCodeException` instead, which needs a "send a new code" button rather than "try again".' },

    { type: 'ab', q: 'Both run on a user’s first API call to create their account row if it is missing. Which is safer?',
      a: { lang: 'go', label: 'Upsert', src: `
        _, err := db.ExecContext(ctx, \`
        	INSERT INTO accounts (cognito_sub, email)
        	VALUES ($1, $2)
        	ON CONFLICT (cognito_sub) DO NOTHING\`,
        	sub, email)` },
      b: { lang: 'go', label: 'Check then insert', src: `
        var n int
        _ = db.QueryRowContext(ctx,
        	"SELECT count(*) FROM accounts WHERE cognito_sub = $1",
        	sub).Scan(&n)
        if n == 0 {
        	_, err = db.ExecContext(ctx,
        		"INSERT INTO accounts (cognito_sub, email) VALUES ($1, $2)",
        		sub, email)
        }` },
      answer: 'a',
      explain: 'The upsert is one atomic, idempotent statement backed by a unique constraint. Check-then-insert races when two requests arrive together, and it ignores the error from the check.' },

    { type: 'spot', prompt: 'This registration-token verifier would accept something it should not. Which line is missing a check?',
      code: { lang: 'go', src: `
        claims := &RegClaims{}
        _, err := jwt.ParseWithClaims(raw, claims, s.keyFunc,
        	jwt.WithValidMethods([]string{"HS256"}),
        	jwt.WithIssuer("accounts-auth"),
        	jwt.WithExpirationRequired(),
        )
        if err != nil {
        	return RegClaims{}, err
        }
        return *claims, nil` },
      lines: [3, 4, 5],
      explain: 'There is no `jwt.WithAudience("registration")`. If `accounts-auth` ever signs another kind of token with the same key, such as a password-reset link token, it would be accepted here. Check the audience (purpose) every time.' },

    { type: 'mcq', q: 'Why does Cognito’s user migration trigger need `USER_PASSWORD_AUTH` (or the admin equivalent) rather than SRP?',
      options: ['The trigger must see the password to check it against the old system', 'SRP cannot be used by any user who already has MFA set up', 'SRP only works for users created by the hosted UI', 'The trigger runs before the app client is known'],
      answer: 0,
      why: [null, 'MFA is unrelated to which password flow is used.', 'SRP works for any user; the issue is what the trigger receives.', 'The client is known; triggers even receive its ID.'],
      explain: 'With SRP the password never leaves the device, so Cognito would have nothing to pass to the trigger. The migration trigger receives the password, validates it with the old system, and Cognito stores it for the new user.' },

    { type: 'scenario', title: 'ACC-503: the missing accounts', intro: 'You picked up the "signed in but account not found" bug from the top of this lesson.',
      meters: { 'affected patients': 40, 'confidence in the fix': 50 },
      steps: [
        { text: 'How do you find out how many people are affected?',
          choices: [
            { label: 'Compare users created in the pool around 2 December with account rows by `sub`', score: 2, effects: { 'confidence in the fix': 15 }, feedback: 'You find 37 pool users with no account row, all created during the database failover window.' },
            { label: 'Wait for more support tickets', score: 0, effects: { 'affected patients': -20 }, feedback: 'Most affected patients simply give up and never file a ticket.' },
            { label: 'Call AdminGetUser for every account row', score: 1, effects: { 'confidence in the fix': -5 }, feedback: 'You would only find users who *have* rows; the missing ones are the ones without. And it burns quota.' }
          ] },
        { text: 'What do you change so it cannot happen again?',
          choices: [
            { label: 'Retry the insert on failure, plus an idempotent ensure-account upsert on first API call', score: 2, effects: { 'affected patients': 30, 'confidence in the fix': 20 }, feedback: 'Two layers: the write path retries, and anyone who slips through is repaired the next time they use the app.' },
            { label: 'Delete the Cognito user if the insert fails', score: 1, effects: { 'confidence in the fix': -5 }, feedback: 'Tidy on paper, but the delete can fail too, and the user still sees an error they then repeat.' },
            { label: 'Store the whole profile in Cognito custom attributes instead', score: 0, effects: { 'confidence in the fix': -20 }, feedback: 'Custom attributes cannot be removed, are not built for querying, and orders still need a database. You have moved the problem, not solved it.' }
          ] },
        { text: 'Your tech lead asks how you will catch the next gap you did not predict.',
          choices: [
            { label: 'A scheduled reconciliation job that reports mismatches both ways, with an alert', score: 2, effects: { 'confidence in the fix': 15 }, feedback: 'The safety net. It also catches the opposite case: account rows whose Cognito user was deleted.' },
            { label: 'Add a comment in the code explaining the risk', score: 0, effects: { 'confidence in the fix': -10 }, feedback: 'Comments do not page anyone at 2am.' }
          ] }
      ],
      outro: 'Two stores, no shared transaction: **make writes retryable, make repair idempotent, and check regularly**.' }
  ],

  flashcards: [
    { q: 'Why do users sometimes exist in Cognito but not in the app database?', a: 'Creating a user means two writes with no shared transaction. If the database write fails after Cognito succeeds, the user can sign in but has no account.' },
    { q: 'What is a prospect?', a: 'Someone who has verified an email but not finished registering. They are kept out of Cognito and given a short-lived registration token signed by your own service.' },
    { q: 'What must a self-signed registration token include and be checked for?', a: 'Its own issuer, an audience naming its purpose, a short expiry and a fixed algorithm, all checked on every use.' },
    { q: 'Two ways to migrate users into Cognito?', a: 'Bulk CSV import (no passwords, users reset) or the user migration trigger (checks the old password at first sign-in). Migrated users get new subs.' },
    { q: 'NotAuthorizedException vs UserNotFoundException in your API?', a: 'Return the same response for both, so attackers cannot learn which accounts exist.' }
  ],

  glossary: [
    { term: 'Prospect', def: 'Someone who has verified an email address but not yet completed registration, so has no user account.', like: 'A guest who has rung ahead but not yet checked in.', aka: ['pre-registration user'] },
    { term: 'Registration token', def: 'A short-lived JWT signed by your own service, proving a prospect verified their email and allowing only the registration step.', like: 'A visitor sticker that only gets you to reception.', aka: ['pre-registration token'] },
    { term: 'Reconciliation job', def: 'A scheduled task that compares two stores that should agree, such as a user pool and an accounts table, and reports or fixes the differences.', like: 'Checking the till against the receipts at closing time.' },
    { term: 'User migration trigger', def: 'A Cognito Lambda trigger that runs when an unknown user signs in, checks their password against the old system and lets Cognito create them.', like: 'Swapping an old membership card for a new one at the door.' },
    { term: 'Post confirmation trigger', def: 'A Cognito Lambda trigger that runs after a user confirms sign-up, often used to create their record in the app’s database.', like: 'A welcome pack handed out when membership is confirmed.' },
    { term: 'User-existence protection', def: 'A user pool setting that makes sign-in and recovery errors look the same whether or not the user exists, to stop account enumeration.', like: 'A receptionist who says “I can’t confirm who is staying here.”', aka: ['prevent user existence errors'] },
    { term: 'NotAuthorizedException', def: 'The Cognito error for failed authentication: wrong password, expired session, revoked refresh token or disabled user.', like: 'The door simply staying shut.' },
    { term: 'CodeMismatchException', def: 'The Cognito error returned when a confirmation, password-reset or MFA code is wrong. A correct but old code gives ExpiredCodeException instead.', like: 'Typing the wrong PIN at a cash machine.' }
  ],

  takeaways: [
    'Cognito owns **credentials**; your database owns **everything else**; `sub` links them.',
    'Two writes, no transaction: retry, upsert by `sub`, and reconcile on a schedule.',
    'Prospects stay out of Cognito; a **self-signed, short-lived, single-purpose** token carries them to registration.',
    'Map errors deliberately, answer unknown users like wrong passwords, and respect Cognito’s quotas.'
  ]
});

KS.boss('aws-cognito', {
  title: 'The Gatekeeper of the User Pool',
  intro: 'The Gatekeeper hands out wristbands to anyone who answers its riddles, and it has heard every excuse. Prove you can read its tokens, run its challenges and keep its register in step with yours.',
  questions: [
    { type: 'mcq', q: 'Your Go verifier checks `aud` on every incoming access token and rejects all of them, though the tokens look valid. Why?',
      options: ['Cognito access tokens name the app client in `client_id`, not `aud`', 'Access tokens are signed with a different key from ID tokens', 'The `aud` claim only appears after the token is refreshed', 'Access tokens must be decrypted before their claims can be read'],
      answer: 0,
      why: [null, 'Both are signed with the pool’s keys from the same JWKS.', 'Refreshing does not add an `aud` claim to access tokens.', 'Cognito access tokens are signed JWTs, readable once decoded.'],
      explain: 'ID tokens carry `aud`; access tokens carry `client_id`. Check whichever matches the token type, and check `token_use` too.' },

    { type: 'tf', statement: 'Lambda triggers such as Define Auth Challenge are configured on the user pool, so every app client in the pool shares them.', answer: true,
      explain: 'Triggers are pool-wide. App clients control who may *start* a flow; the trigger can tell callers apart using the client ID in `callerContext`.' },

    { type: 'tf', statement: 'A refresh token can only be exchanged for new tokens through the same app client that issued it.', answer: true,
      explain: 'Refresh tokens are tied to their app client. Using another client ID fails with `NotAuthorizedException`.' },

    { type: 'tf', statement: 'Once your service has decoded a Cognito JWT and read a sensible-looking `sub`, it can trust the claims.', answer: false,
      explain: 'Decoding is not verifying. Anyone can write a JWT. Only after checking the signature against the pool’s JWKS, plus `iss`, `exp`, `token_use` and the client, are the claims trustworthy.' },

    { type: 'multi', q: 'Which checks belong in a Go middleware that accepts Cognito access tokens? Pick all that apply.',
      options: ['Verify the RS256 signature with the JWKS key matching `kid`', '`iss` equals your user pool’s issuer URL', '`token_use` is `access`', '`client_id` is one of the app clients you accept', 'Call AdminGetUser to confirm the user exists', '`email_verified` is true'],
      answers: [0, 1, 2, 3],
      explain: 'Signature, issuer, expiry, token type and client are the checks. A Cognito call per request wastes quota, and access tokens do not carry `email_verified`.' },

    { type: 'order', prompt: 'In a successful one-round passwordless sign-in, put the trigger calls in order.',
      items: ['Define Auth Challenge (empty session)', 'Create Auth Challenge', 'Verify Auth Challenge Response', 'Define Auth Challenge (sees the correct answer)'],
      explain: 'Define opens and closes. Create runs because Define asked for `CUSTOM_CHALLENGE`; Verify runs because the user answered; Define then issues tokens.' },

    { type: 'bucket', prompt: 'Where should each value go when your Create trigger builds an email-code challenge?', buckets: ['Public challenge parameters', 'Private challenge parameters', 'Nowhere: never return it'],
      items: [['"delivery": "email"', 0], ['A masked address like `s***@example.com`', 0], ['The 6-digit code to compare against', 1], ['An expiry time for Verify to check', 1], ['The SES or notifications API key', 2], ['The user’s Cognito refresh token', 2]],
      explain: 'Public parameters reach the app; private ones reach only Verify. Secrets and credentials belong in neither: triggers fetch them from a secrets store.' },

    { type: 'spot', prompt: 'This Create trigger leaks every sign-in code to anyone with log access. Which line?',
      code: { lang: 'go', src: `
        code, err := newCode()
        if err != nil {
        	return e, err
        }
        email := e.Request.UserAttributes["email"]
        slog.Info("sending sign-in code", "email", email, "code", code)
        if err := sendCode(ctx, email, code); err != nil {
        	return e, err
        }
        e.Response.PrivateChallengeParameters = map[string]string{"code": code}` },
      lines: [6],
      explain: 'The code is a credential. Logging it puts it in CloudWatch, readable by far more people than the user’s inbox. Log that a code was sent, never the code.' },

    { type: 'cloze', code: true, text: 'out, err := c.InitiateAuth(ctx, &cip.InitiateAuthInput{\n\tAuthFlow: types.AuthFlowType{{CustomAuth}},\n\tClientId: aws.String(otpClientID),\n\tAuthParameters: map[string]string{"{{USERNAME}}": email},\n})\n// later: ChallengeResponses: {"USERNAME": email, "{{ANSWER}}": code}',
      distractors: ['UserPasswordAuth', 'PASSWORD', 'SOFTWARE_TOKEN_MFA_CODE', 'SESSION'],
      explain: 'Passwordless starts with `CUSTOM_AUTH` and just a `USERNAME`. Custom challenges are answered with the `ANSWER` key, plus the session string from the previous response.' },

    { type: 'match', prompt: 'Match each situation to the Cognito tool for it.',
      pairs: [['A new sign-in flow for one app', 'A new app client'], ['A mobile app uploading straight to S3', 'An identity pool'], ['Verified email, not registered yet', 'A self-signed registration token'], ['Users from an old login system', 'The user migration trigger'], ['A quick role check in your API', 'The `cognito:groups` claim']] },

    { type: 'short', q: 'Which claim should your database store to link an account row to its Cognito user?', accept: ['sub', 'subject'], hint: 'Three letters, short for "subject".',
      explain: '`sub` is unique and permanent within the pool. Emails change, and `cognito:username` may not be what you expect. Remember migrated users get a new `sub`.' },

    { type: 'ab', q: 'Two ways to answer a failed sign-in. Which is better?',
      a: { lang: 'go', label: 'Specific messages', src: `
        case errors.As(err, &notFound):
        	writeErr(w, 404, "no account with that email")
        case errors.As(err, &notAuth):
        	writeErr(w, 401, "wrong password")` },
      b: { lang: 'go', label: 'One message', src: `
        case errors.As(err, &notFound), errors.As(err, &notAuth):
        	writeErr(w, 401, "email or password is incorrect")` },
      answer: 'b',
      explain: 'Different answers tell an attacker which emails have accounts, so they can target them. One response for both, ideally with user-existence protection on in the pool too.' },

    { type: 'estimate', q: 'By default, for how many days does a Cognito refresh token stay valid?', answer: 30, unit: 'days', min: 1, max: 3650, tolerance: 2,
      explain: '30 days by default, configurable per app client. Access and ID tokens default to one hour, which is why apps refresh quietly in the background.' }
  ]
});

KS.sheet('aws-cognito', {
  title: 'Amazon Cognito cheat sheet',
  sections: [
    { title: 'Pools and app clients', md: `| Thing | What it is |
      |---|---|
      | User pool | User directory + sign-in + JWTs. Pool ID like \`eu-west-2_Ab12Cd34E\` |
      | Identity pool | Swaps a token for temporary AWS credentials (IAM role) |
      | App client | One door into the pool: client ID, allowed flows, token lifetimes |
      | Public client | No secret: browsers and mobile apps |
      | Confidential client | Has a secret: send \`SECRET_HASH\` |
      | Hosted UI / managed login | Cognito’s own sign-in pages, OAuth 2.0 + OIDC |

      New flow or new caller → **new app client**. Do not edit clients others depend on.` },
    { title: 'Tokens and verifying them in Go', md: `| | ID | Access | Refresh |
      |---|---|---|---|
      | For | Front end | Your API | Cognito only |
      | Client claim | \`aud\` | \`client_id\` | – |
      | \`token_use\` | \`id\` | \`access\` | – |
      | Default life | 1 h | 1 h | 30 days |

      JWKS: \`https://cognito-idp.<region>.amazonaws.com/<poolID>/.well-known/jwks.json\`. Cache it; refetch on unknown \`kid\`.

      Check: RS256 signature → \`iss\` → \`exp\` → \`token_use\` → \`client_id\`. Key your data on \`sub\`.` },
    { title: 'Auth flows and challenges', md: `- **InitiateAuth** (flow + client ID) → tokens **or** \`ChallengeName\` + \`Session\`.
      - **RespondToAuthChallenge** (name + answer + **latest** session) → tokens or another challenge.
      - Flows: \`USER_PASSWORD_AUTH\`, \`USER_SRP_AUTH\`, \`REFRESH_TOKEN_AUTH\`, \`CUSTOM_AUTH\`; admin: \`ADMIN_USER_PASSWORD_AUTH\`.

      | Challenge | Answer key |
      |---|---|
      | \`SOFTWARE_TOKEN_MFA\` | \`SOFTWARE_TOKEN_MFA_CODE\` |
      | \`SMS_MFA\` | \`SMS_MFA_CODE\` |
      | \`NEW_PASSWORD_REQUIRED\` | \`NEW_PASSWORD\` |
      | \`CUSTOM_CHALLENGE\` | \`ANSWER\` |

      Session expires in minutes. Never log it. Nil-check \`AuthenticationResult\`.` },
    { title: 'Passwordless with CUSTOM_AUTH', md: `| Trigger | Job |
      |---|---|
      | Define | Next step: \`CUSTOM_CHALLENGE\`, \`issueTokens\` or \`failAuthentication\` |
      | Create | Generate code (\`crypto/rand\`), send it, set parameters |
      | Verify | Compare answer to private code → \`answerCorrect\` |

      - Public params → app (hints only). Private → Verify only (the code).
      - Reuse the code on retries via \`challengeMetadata\`.
      - Limit attempts in Define; rate-limit new starts.
      - Triggers are **pool-wide**; clients need \`ALLOW_CUSTOM_AUTH\`.` },
    { title: 'Cognito in a real system', md: `- Cognito owns credentials; your DB owns everything else; link by \`sub\`.
      - Two writes, no transaction: retry the DB write, upsert by \`sub\` on first use, reconcile on a schedule.
      - **Prospects** stay out of Cognito; give them a self-signed token: own \`iss\`, purpose \`aud\`, ~15 min \`exp\`, fixed algorithm.
      - Migrate by CSV import (no passwords) or the user migration trigger (needs \`USER_PASSWORD_AUTH\`). New \`sub\`s: keep a mapping.
      - Admin APIs need IAM; back end only.` },
    { title: 'Errors to recognise', md: `| Exception | Meaning → response |
      |---|---|
      | \`NotAuthorizedException\` | Bad password/session/token → 401 |
      | \`UserNotFoundException\` | Treat exactly like the one above |
      | \`CodeMismatchException\` | Wrong code → let them retry |
      | \`ExpiredCodeException\` | Old code → offer a new one |
      | \`UsernameExistsException\` | Already registered → 409 |
      | \`UserNotConfirmedException\` | Needs to confirm sign-up |
      | \`TooManyRequestsException\` | You are throttled → back off, 503 |
      | \`LimitExceededException\` | Too many attempts → wait |

      Use \`errors.As\` with the SDK’s \`types\` package.` }
  ]
});
