# Scan of snyk-labs/nodejs-goof

Risk: **critical**. Open findings: 173 (8 critical, 85 high, 20 medium, 60 low). False positives: 16.

The repository has 166 confirmed findings, mostly vulnerable dependencies in the lock file, and several directly exploitable application flaws. The most serious is user input reaching a shell command in routes/index.js, which allows command injection by any user of the create-todo endpoint.

## Fix first

1. **Shell command built from a variable**<br>routes/index.js:168-174 takes req.body.content, extracts an http.\* capture group, and concatenates it into exec('identify ' + url) with no shell-metacharacter filtering, so any user of the create-todo endpoint can run commands on the server.<br>Fix: Replace exec with execFile or spawn using an argument array, and validate the URL against a strict allowlist of schemes and characters before use.
2. **Server-side template injection: query parameter interpolated into Dust cond expression**<br>views/about\_new.dust:4 interpolates the unauthenticated req.query.device value (routes/index.js:317, app.js:65) inside a quoted Dust @if cond expression, so attacker-controlled text is evaluated as part of the template expression.<br>Fix: Stop building template expressions from request data: pass device as a plain context value and compare it in code, never inside the cond string.
3. **Request data passed straight into a database query**<br>routes/index.js:52 passes req.body.password directly into User.find() with no type check, so a JSON body with an operator object such as {"$ne": null} can be used as a Mongo query operator to bypass the password check.<br>Fix: Require password to be a string (for example with a type check or validator) and sanitize or reject object values before any query.

## Next steps

1. Fix the hardcoded session secret at app.js:43 and move it to an environment variable, then invalidate existing sessions.
2. Add CSRF protection (token or SameSite cookie attribute plus Origin checks) to the state-changing routes in app.js and routes/index.js.
3. Upgrade the critical dependencies first (mongoose, lodash, ejs, express-fileupload, typeorm, body-parser, adm-zip), retesting upload, import, and login paths after each change.
4. Validate zip entry names before extraction at routes/index.js:270 and restrict the /import route to authenticated users.
5. Run npm audit on the production tree and remove or pin the transitive packages that are not marked dev in package-lock.json.

## Confirmed in code and configuration

| Severity | Finding | Place | Found by |
| --- | --- | --- | --- |
| critical | Shell command built from a variable | routes/index.js:174 | scanner |
| critical | Server-side template injection: query parameter interpolated into Dust cond expression | views/about\_new.dust:4 | agent |
| high | Request data passed straight into a database query | routes/index.js:52 | scanner |
| high | Request data deep-merged into an object | routes/index.js:360 | scanner |
| high | Hardcoded session signing secret | app.js:43 | agent |
| high | Zip-slip: archive entries extracted without path validation | routes/index.js:270 | agent |
| high | Reflected XSS: unescaped redirectPage in admin view | views/admin.ejs:17 | agent |
| high | No CSRF protection on any state-changing route | app.js:60 | agent |
| high | Outdated marked 0.3.5 on a user-content rendering path, with known ReDoS and XSS advisories | package.json:35 | agent |
| high | MongoDB 3 published on all host interfaces with no authentication | docker-compose.yml:19 | agent |
| high | Path traversal via encoded dot segments in st 0.2.4 static middleware (read-only file disclosure outside ./public) | app.js:72 | agent |
| medium | Math.random() used for a security value | routes/index.js:330 | scanner |
| medium | Container runs as root | Dockerfile | scanner |
| medium | Session cookie missing secure flag | app.js:45 | agent |
| medium | Login endpoint has no rate limiting | app.js:55 | agent |
| medium | State-changing todo routes reachable without authentication, including GET delete | app.js:61 | agent |
| medium | Open redirect via redirectPage on login | routes/index.js:74 | agent |
| medium | Unauthenticated user creation with attacker-controlled role (mass assignment) | routes/users.js:34 | agent |
| medium | User creation endpoint has no authentication | routes/users.js:26 | agent |
| medium | Unauthenticated read of a user record with a hardcoded id | routes/users.js:8 | agent |
| medium | Passwords compared in plaintext, and the chat auth check accepts a hardcoded password | routes/index.js:339 | agent |
| medium | Bulk import route has no authentication | app.js:64 | agent |
| medium | Development error handler enabled by default, exposing stack traces to clients | app.js:79 | agent |
| medium | No upload size limit on express-fileupload middleware | app.js:49 | agent |
| medium | Unbounded number of Todo documents created from one CSV upload | routes/index.js:298 | agent |
| low | Hardcoded password or secret | mongoose-db.js:52 | scanner |
| low | Third-party action not pinned to a commit | .github/workflows/codeql-analysis.yml:46 | scanner |
| low | Base image pinned by tag only, not digest; npm update unpinned | Dockerfile:2 | agent |
| low | Hardcoded secret token printed to console | app.js:83 | agent |
| low | Session not regenerated on login (session fixation) | routes/index.js:68 | agent |
| low | User-supplied CSV locale passed to moment.locale() (dynamic module load) | routes/index.js:292 | agent |
| low | Runtime dependencies pinned to 'latest' in package.json | package.json:36 | agent |
| low | Login with non-string username throws unhandled error; development error handler returns stack trace | routes/index.js:51 | agent |
| low | Repeated multipart importFile field makes the import route throw an unhandled TypeError | routes/index.js:262 | agent |
| low | No .dockerignore: whole build context copied into image (fixtures, sarif, tests, possibly .git) | Dockerfile:6 | agent |
| low | Hardcoded database root password in docker-compose | docker-compose.yml:24 | agent |

## Proposed fixes

<details>
<summary>Shell command built from a variable (routes/index.js:174)</summary>

The image-URL path in create() passed user-controlled input into a shell command via exec('identify ' + url), which allows command injection. It now calls execFile('identify', \[url\]), which runs without a shell and passes the URL as a single argument. The child\_process import on line 11 was changed from exec to execFile so the call resolves; the Mongoose .exec calls are unaffected. The URL always starts with "http" because of the existing regex, so it cannot be parsed as a command option. Developers should test: creating a todo with a normal image markdown still saves, a crafted content string containing shell metacharacters is stored as plain text without running commands, and identify errors are still logged. The change was not executed here.

~~~~diff
--- a/routes/index.js
+++ b/routes/index.js
@@ -7,9 +7,9 @@
 var ms = require('ms');
 var streamBuffers = require('stream-buffers');
 var readline = require('readline');
 var moment = require('moment');
-var exec = require('child_process').exec;
+var execFile = require('child_process').execFile;
 var validator = require('validator');
 
 // zip-slip
 var fileType = require('file-type');
@@ -170,9 +170,11 @@
   if (typeof (item) == 'string' && item.match(imgRegex)) {
     var url = item.match(imgRegex)[1];
     console.log('found img: ' + url);
 
-    exec('identify ' + url, function (err, stdout, stderr) {
+    // execFile passes the URL as a single argument without a shell,
+    // so shell metacharacters in user input are not interpreted
+    execFile('identify', [url], function (err, stdout, stderr) {
       console.log(err);
       if (err !== null) {
         console.log('Error (' + err + '):' + stderr);
       }
~~~~

</details>

<details>
<summary>bson@0.4.23 has 2 known vulnerabilities (package-lock.json)</summary>

Sets bson to 1.1.4 or later with "overrides" in package.json, also for the packages that ask for the old version. package-lock.json is updated too.

~~~~diff
--- a/package.json
+++ b/package.json
@@ -52,6 +52,9 @@
     "browserify": "^13.1.1",
     "nodemon": "^2.0.7",
     "snyk": "^1.244.0"
   },
-  "license": "Apache-2.0"
+  "license": "Apache-2.0",
+  "overrides": {
+    "bson@0.4.23": "^1.1.4"
+  }
 }
~~~~

</details>

<details>
<summary>Request data passed straight into a database query (routes/index.js:52)</summary>

The login handler in routes/index.js passed req.body.password straight into User.find(), so a JSON object such as {"$ne": null} would be treated as a query operator. The condition now also requires the password to be a string, and any other value gets the same 401 response as a failed login. A developer should test a normal login with a correct and an incorrect password, and a login with a JSON object as the password, which should now return 401.

~~~~diff
--- a/routes/index.js
+++ b/routes/index.js
@@ -47,9 +47,9 @@
     });
 };
 
 exports.loginHandler = function (req, res, next) {
-  if (validator.isEmail(req.body.username)) {
+  if (validator.isEmail(req.body.username) && typeof req.body.password === 'string') {
     User.find({ username: req.body.username, password: req.body.password }, function (err, users) {
       if (users.length > 0) {
         const redirectPage = req.body.redirectPage
         const session = req.session
~~~~

</details>

<details>
<summary>Hardcoded session signing secret (app.js:43)</summary>

The express-session signing secret was the hardcoded, publicly documented literal 'keyboard cat', which lets anyone forge connect.sid cookies. app.js now reads the secret from process.env.SESSION\_SECRET and throws at startup if it is unset. Developers must set SESSION\_SECRET to a long random value in every environment before starting the app, and existing sessions signed with the old secret will be invalid after deployment. The startup check and session behaviour still need to be tested in a running environment.

~~~~diff
--- a/app.js
+++ b/app.js
@@ -38,10 +38,13 @@
 app.set('views', path.join(__dirname, 'views'));
 app.set('view engine', 'ejs');
 app.use(logger('dev'));
 app.use(methodOverride());
+if (!process.env.SESSION_SECRET) {
+  throw new Error('SESSION_SECRET environment variable must be set');
+}
 app.use(session({
-  secret: 'keyboard cat',
+  secret: process.env.SESSION_SECRET,
   name: 'connect.sid',
   cookie: { path: '/' }
 }))
 app.use(bodyParser.json());
~~~~

</details>

## Retest plan

<details>
<summary>34 checks</summary>

| Endpoint | Parameter | Login | After the fix |
| --- | --- | --- | --- |
| POST /create | body.content | none | When content contains an image markdown link whose URL includes shell metacharacters, the server does not run a shell command. The request is rejected with 400, or the URL is passed as a single argument without shell interpretation, and no side effect outside the image check occurs. Response is 302 for valid todo text. |
| GET /about\_new | query.device | none | A device value containing quote or template-syntax characters is rendered as escaped literal text and is never evaluated as a template or JavaScript expression. The page returns 200 and the value appears only as text. Values 'Desktop' and 'Mobile' render the expected branch. |
| POST /login | body.username and body.password | none | A username or password sent as a JSON object or array instead of a string is rejected with 400 or 401 and does not match any user. Only string credentials are passed to the lookup. A valid string email and password pair still logs in and redirects. |
| PUT /chat | body.message | none | A message object containing keys such as \_\_proto\_\_, constructor or prototype is rejected or the keys are ignored. Global object prototypes are unchanged after the request. A normal message with icon and text fields is stored with the server-set id, timestamp and userName. |
| GET /admin | cookie connect.sid | logged-in user | A connect.sid cookie whose signature was not produced by the configured secret is rejected and the request is redirected to /. The signing secret is read from an environment variable or secret store, not from source, and a session from before the rotation is no longer accepted. |
| POST /import | body.importFile (multipart file) | none | A zip archive whose entry names contain parent-directory segments or absolute paths does not write any file outside the extraction directory. Such entries are skipped or the request is rejected with 400, and no file is created outside the extraction folder. A plain text CSV import still returns a redirect to /. |
| GET /login | query.redirectPage | none | A redirectPage query value containing HTML special characters is HTML-escaped in the admin page's hidden input, so the page renders it as text and no script runs. The rendered value attribute contains only escaped characters. |
| POST /create | cross-site form post with session cookie (no CSRF token or Origin header) | logged-in user | A state-changing request sent with a cross-site Origin or Referer header, or without a valid CSRF token, is rejected with 403 and no todo is created. The same-origin form submission still succeeds. Session cookie carries SameSite=Lax or Strict. |
| POST /update/:id | cross-site form post with session cookie (no CSRF token or Origin header) | logged-in user | A cross-site POST without a valid CSRF token or matching Origin is rejected with 403 and the todo content is unchanged. A same-origin update with a valid token succeeds. |
| POST /login | cross-site form post (no CSRF token or Origin header) | none | A cross-site POST to /login without a valid CSRF token or matching Origin is rejected with 403 and no session is created. |
| POST /account\_details | cross-site form post with session cookie (no CSRF token or Origin header) | logged-in user | A cross-site POST to /account\_details without a valid CSRF token or matching Origin is rejected with 403 and the profile is not rendered as updated. |
| PUT /chat | cross-site request (no CSRF token or Origin header) | none | A cross-site PUT to /chat without a valid CSRF token or matching Origin is rejected with 403 and no message is stored. |
| DELETE /chat | cross-site request (no CSRF token or Origin header) | none | A cross-site DELETE to /chat without a valid CSRF token or matching Origin is rejected with 403 and no message is removed. |
| POST /import | cross-site form post (no CSRF token or Origin header) | none | A cross-site POST to /import without a valid CSRF token or matching Origin is rejected with 403 and no todos are created. |
| GET /public/\* | request URL path | none | Requests under /public with encoded dot segments or encoded path separators do not return files outside the ./public directory. They return 400 or 404. Normal static file requests such as an existing file under /public still return 200 with the file contents. |
| PUT /chat | body.auth.password | none | The admin chat account cannot be authenticated with a guessed or predictable password. A password value that is not a cryptographically generated secret returns 403 with { ok: false }. The admin password is generated with a cryptographic random source, or the admin account is not created from a predictable value. |
| GET / | Set-Cookie response header for connect.sid | none | The connect.sid Set-Cookie header includes the Secure attribute and HttpOnly. Over plain HTTP the cookie is not issued with Secure, and the header is present on the HTTPS response. |
| POST /login | body.password (repeated attempts from one client) | none | After a set number of failed login attempts from the same client within a window, further POST /login requests return 429 for the rest of the window. A successful login from a client under the limit still redirects. |
| GET /destroy/:id | path parameter id | none | An unauthenticated GET to /destroy/:id does not delete the todo. The request is redirected to / or returns 401 or 403, and the todo still exists. A logged-in delete still works. |
| POST /update/:id | path parameter id and body.content | none | An unauthenticated POST to /update/:id is redirected to / or returns 401 or 403, and the todo content is unchanged. |
| POST /create | body.content | none | An unauthenticated POST to /create is redirected to / or returns 401 or 403, and no todo is created. |
| POST /login | body.redirectPage | none | A redirectPage value pointing to an external host (absolute URL or protocol-relative URL) is ignored or rejected, and the user is redirected to /admin. A local path such as /admin or /account\_details is still honored. |
| GET /login | query.redirectPage | none | The login form does not carry an external redirectPage value forward. An external URL in the query is dropped or replaced with the default /admin on the subsequent login. |
| POST /users | body.role | none | A request to POST /users that includes a role value is not allowed to set an elevated role. The role is set to the server default or the request is rejected with 400 or 403. Response is 200 only for valid name and address fields. |
| POST /users | body.name, body.address | none | An unauthenticated POST to /users is rejected with 401 or 403 and no user record is created. A request from an authenticated administrator still creates the record. |
| GET /users | none (no user input; returns record for fixed id) | none | An unauthenticated GET to /users returns 401 or 403 and no account data. An authenticated request returns only the record owned by the caller and omits role and other fields not needed by the caller. |
| PUT /chat | body.auth.name and body.auth.password | none | A chat request with a plaintext password matching a stored value is not accepted by comparing plaintext. Credentials are verified against a salted hash, and a wrong password returns 403 with { ok: false }. A request with a non-string password is rejected with 400 or 403. |
| POST /login | body.password | none | Login succeeds only when the password matches the stored hash. A wrong password returns 401 with an empty body. Response time for wrong usernames and wrong passwords does not differ measurably. |
| POST /import | body.importFile (multipart file) | none | An unauthenticated POST to /import is rejected with 401 or 403 and no todos are written. An authenticated import with a valid file still creates the todos and redirects to /. |
| POST /create | body.content | none | When the server hits an internal error, the response body does not contain a stack trace, file paths or error internals. The response is a generic 500 page in every environment, including when NODE\_ENV is unset. |
| POST /import | body.importFile (multipart file size) | none | An upload larger than the configured limit is rejected with 413 before the full body is buffered. The limit is set explicitly in the fileUpload options. A file under the limit is accepted. |
| POST /import | body.importFile (CSV line count) | none | A CSV upload with more lines than the configured maximum is rejected with 400 or 413 and no todos are created past the cap. A CSV within the limit creates one todo per non-blank line. |
| POST /login | body.username and body.password, with a pre-set session cookie | none | After a successful login, the session identifier differs from the identifier sent before login. A session ID set before login is not accepted as logged in afterward. |
| POST /import | body.importFile (CSV locale field) | none | A CSV line whose locale field is not a known locale code does not load any module from the server filesystem. The line is imported with the default locale or rejected with 400, and no error reveals file paths. A line with a valid locale code such as en is formatted as before. |

</details>

## The rest

<details>
<summary>Packages with known vulnerabilities (136)</summary>

| Severity | Package | Dependency | Fixed in | Verdict |
| --- | --- | --- | --- | --- |
| critical | ejs@1.0.0 | direct | 3.1.10 | Confirmed |
| critical | ejs@0.8.8 | transitive | 3.1.10 | Confirmed |
| critical | express-fileupload@0.0.5 | direct | 1.1.9 | Confirmed |
| critical | lodash@4.17.4 | direct | 4.18.0 | Confirmed |
| critical | mongoose@4.2.4 | direct | 8.9.5 | Confirmed |
| critical | typeorm@0.2.24 | direct | 0.3.31 | Confirmed |
| high | adm-zip@0.4.7 | direct | 0.6.1 | Confirmed |
| high | ajv@6.10.2 | transitive | 8.18.0 | Confirmed |
| high | body-parser@1.9.0 | direct | 2.4.0 | Confirmed |
| high | brace-expansion@1.1.11 | transitive | 5.0.12 | Confirmed |
| high | bson@0.4.23 | transitive | 1.1.4 | Confirmed |
| high | ansi-regex@5.0.0 | transitive | 6.0.1 | Confirmed |
| high | y18n@4.0.0 | transitive |  | Confirmed |
| high | ini@1.3.5 | transitive | 1.3.6 | Confirmed |
| high | cross-spawn@4.0.2 | transitive | 7.1.1 | Confirmed |
| high | debug@4.1.1 | transitive |  | Confirmed |
| high | dicer@0.3.0 | transitive |  | Confirmed |
| high | diff@1.4.0 | transitive | 8.0.3 | Confirmed |
| high | dustjs-linkedin@2.5.0 | direct | 3.0.0 | Confirmed |
| high | debug@2.2.0 | transitive | 3.1.0 | Confirmed |
| high | ms@0.7.1 | transitive | 2.0.0 | Confirmed |
| high | negotiator@0.5.3 | transitive | 0.6.1 | Confirmed |
| high | qs@2.4.2 | transitive | 6.16.0 | Confirmed |
| high | form-data@2.3.3 | transitive | 2.5.6 | Confirmed |
| high | fresh@0.2.4 | transitive | 0.5.2 | Confirmed |
| high | handlebars@4.0.14 | transitive | 4.7.10 | Confirmed |
| high | async@2.6.3 | transitive | 3.2.2 | Confirmed |
| high | lodash@4.17.21 | transitive | 4.18.0 | Confirmed |
| high | ms@0.6.2 | transitive | 2.0.0 | Confirmed |
| high | ini@1.1.0 | transitive | 1.3.6 | Confirmed |
| high | ansi-regex@4.1.0 | transitive | 6.0.1 | Confirmed |
| high | jquery@2.2.4 | direct | 3.5.0 | Confirmed |
| high | js-yaml@3.13.1 | transitive | 4.3.2 | Confirmed |
| high | json-schema@0.2.3 | transitive | 0.4.0 | Confirmed |
| high | kerberos@0.0.24 | transitive | 1.0.0 | Unsure |
| high | marked@0.3.5 | direct | 4.0.10 | Confirmed |
| high | mime@1.3.4 | transitive | 2.0.3 | Confirmed |
| high | minimatch@3.0.4 | transitive | 10.2.3 | Confirmed |
| high | minimist@1.2.0 | transitive | 1.2.6 | Confirmed |
| high | moment@2.15.1 | direct | 2.29.2 | Confirmed |
| high | bl@2.2.0 | transitive |  | Confirmed |
| high | mongodb@2.0.46 | transitive | 3.1.13 | Confirmed |
| high | mpath@0.1.1 | transitive | 0.8.4 | Confirmed |
| high | mquery@1.6.3 | transitive | 3.2.3 | Confirmed |
| high | ms@0.7.3 | direct | 2.0.0 | Confirmed |
| high | negotiator@0.4.9 | transitive | 0.6.1 | Confirmed |
| high | semver@1.1.4 | transitive | 5.7.3 | Confirmed |
| high | babel-traverse@6.26.0 | transitive |  | Confirmed |
| high | kind-of@6.0.2 | transitive | 6.0.3 | Confirmed |
| high | braces@2.3.2 | transitive | 3.0.3 | Confirmed |
| high | decode-uri-component@0.2.0 | transitive | 0.5.1 | Confirmed |
| high | cross-spawn@5.1.0 | transitive | 7.1.1 | Confirmed |
| high | handlebars@4.0.11 | transitive | 4.7.10 | Confirmed |
| high | hosted-git-info@2.6.0 | transitive | 2.8.9 | Confirmed |
| high | lodash@4.17.10 | transitive | 4.18.0 | Confirmed |
| high | mem@1.1.0 | transitive | 4.0.0 | Confirmed |
| high | micromatch@3.1.10 | transitive | 4.0.8 | Confirmed |
| high | minimist@0.0.8 | transitive | 1.2.6 | Confirmed |
| high | mixin-deep@1.3.1 | transitive | 1.3.2 | Confirmed |
| high | path-parse@1.0.5 | transitive | 1.0.7 | Confirmed |
| high | semver@5.5.0 | transitive | 7.5.2 | Confirmed |
| high | set-value@2.0.0 | transitive | 4.0.1 | Confirmed |
| high | ansi-regex@3.0.0 | transitive | 6.0.1 | Confirmed |
| high | set-value@0.4.3 | transitive | 4.0.1 | Confirmed |
| high | y18n@3.2.1 | transitive | 3.2.2 | Confirmed |
| high | yargs-parser@8.1.0 | transitive | 13.1.2 | Confirmed |
| high | yargs-parser@9.0.2 | transitive | 13.1.2 | Confirmed |
| high | minimist@0.0.10 | transitive | 1.2.6 | Confirmed |
| high | path-to-regexp@0.1.3 | transitive | 1.9.0 | Confirmed |
| high | qs@2.2.4 | transitive | 6.14.1 | Confirmed |
| high | request@2.88.0 | transitive |  | Confirmed |
| high | qs@6.5.2 | transitive | 6.16.0 | Confirmed |
| high | semver@5.7.0 | transitive | 7.5.2 | Confirmed |
| high | sha.js@2.4.11 | transitive | 2.4.12 | Confirmed |
| high | st@0.2.4 | direct | 1.2.2 | Confirmed |
| high | mime@1.2.11 | transitive | 2.0.3 | Confirmed |
| high | negotiator@0.2.8 | transitive | 0.6.1 | Confirmed |
| high | tough-cookie@2.4.3 | transitive | 4.1.3 | Confirmed |
| high | minimist@1.2.5 | transitive | 1.2.6 | Confirmed |
| high | underscore@1.9.1 | transitive | 1.13.8 | Confirmed |
| high | uuid@3.3.2 | transitive | 11.1.1 | Confirmed |
| high | xml2js@0.4.23 | transitive | 0.5.0 | Confirmed |
| medium | express@4.12.4 | direct | 4.20.0 | Confirmed |
| medium | figlet@1.5.0 | transitive | 1.11.3 | Unsure |
| medium | hbs@4.0.4 | direct |  | Unsure |
| medium | highlight.js@9.18.1 | transitive | 10.4.1 | Unsure |
| medium | morgan@1.10.0 | direct | 1.12.1 | Unsure |
| medium | validator@13.5.2 | direct | 13.15.22 | Unsure |
| low | lodash@4.17.15 | transitive, dev | 4.18.0 | Confirmed |
| low | semver@6.3.0 | transitive, dev | 7.5.2 | Confirmed |
| low | @snyk/snyk-cocoapods-plugin@2.0.1 | transitive, dev | 2.5.3 | Confirmed |
| low | bl@3.0.0 | transitive, dev |  | Confirmed |
| low | bn.js@4.11.8 | transitive, dev | 4.12.3 | Confirmed |
| low | braces@3.0.2 | transitive, dev | 3.0.3 | Confirmed |
| low | browserify-sign@4.0.4 | transitive, dev | 4.2.2 | Confirmed |
| low | cached-path-relative@1.0.2 | transitive, dev | 1.1.0 | Confirmed |
| low | cipher-base@1.0.4 | transitive, dev | 1.0.5 | Confirmed |
| low | degenerator@1.0.4 | transitive, dev | 3.0.1 | Confirmed |
| low | dot-prop@4.2.0 | transitive, dev | 4.2.1 | Confirmed |
| low | xml2js@0.4.19 | transitive, dev | 0.5.0 | Confirmed |
| low | elliptic@6.4.1 | transitive, dev | 6.6.1 | Confirmed |
| low | cross-spawn@6.0.5 | transitive, dev | 7.1.1 | Confirmed |
| low | got@6.7.1 | transitive, dev | 12.1.0 | Confirmed |
| low | hosted-git-info@2.8.5 | transitive, dev | 2.8.9 | Confirmed |
| low | http-cache-semantics@4.1.0 | transitive, dev | 4.3.0 | Confirmed |
| low | debug@3.2.6 | transitive, dev |  | Confirmed |
| low | ip@1.1.5 | transitive, dev | 2.0.1 | Confirmed |
| low | jszip@3.2.2 | transitive, dev | 3.8.0 | Confirmed |
| low | lodash.set@4.3.2 | transitive, dev |  | Confirmed |
| low | nconf@0.10.0 | transitive, dev | 0.11.4 | Confirmed |
| low | netmask@1.0.6 | transitive, dev | 2.0.1 | Confirmed |
| low | got@9.6.0 | transitive, dev | 12.1.0 | Confirmed |
| low | semver@5.7.1 | transitive, dev | 7.5.2 | Confirmed |
| low | on-headers@1.0.2 | transitive | 1.1.0 | Confirmed |
| low | pac-resolver@3.0.0 | transitive, dev | 5.0.0 | Confirmed |
| low | parse-path@4.0.1 | transitive, dev | 5.0.0 | Confirmed |
| low | parse-url@5.0.1 | transitive, dev | 8.1.0 | Confirmed |
| low | path-parse@1.0.6 | transitive, dev | 1.0.7 | Confirmed |
| low | pbkdf2@3.0.17 | transitive, dev | 3.1.7 | Confirmed |
| low | picomatch@2.3.0 | transitive, dev | 4.0.4 | Confirmed |
| low | send@0.12.3 | transitive | 0.19.0 | Confirmed |
| low | serve-static@1.9.3 | transitive | 1.16.0 | Confirmed |
| low | shell-quote@1.6.1 | transitive, dev | 1.9.0 | Confirmed |
| low | snyk@1.278.1 | direct, dev | 1.1297.3 | Confirmed |
| low | snyk-docker-plugin@1.33.1 | transitive, dev | 5.6.5 | Confirmed |
| low | snyk-go-plugin@1.11.1 | transitive, dev | 1.19.1 | Confirmed |
| low | snyk-gradle-plugin@3.2.2 | transitive, dev | 4.5.0 | Confirmed |
| low | snyk-mvn-plugin@2.7.0 | transitive, dev | 2.31.3 | Confirmed |
| low | tmp@0.1.0 | transitive, dev | 0.2.6 | Confirmed |
| low | snyk-php-plugin@1.7.0 | transitive, dev | 1.10.0 | Confirmed |
| low | snyk-python-plugin@1.16.0 | transitive, dev | 1.24.2 | Confirmed |
| low | snyk-sbt-plugin@2.11.0 | transitive, dev | 2.16.2 | Confirmed |
| low | diff@4.0.2 | transitive, dev | 8.0.3 | Confirmed |
| low | tmp@0.0.33 | transitive, dev | 0.2.6 | Confirmed |
| low | toml@3.0.0 | transitive, dev | 5.0.1 | Confirmed |
| low | word-wrap@1.2.3 | transitive, dev | 1.2.4 | Confirmed |

</details>

<details>
<summary>Unsure (1)</summary>

| Severity | Finding | Place | Found by |
| --- | --- | --- | --- |
| low | Hardcoded password or secret | sarif.json:517 | scanner |

</details>

<details>
<summary>False positives (16)</summary>

| Finding | Place | Why |
| --- | --- | --- |
| cookie@0.1.2 has 1 known vulnerability | package-lock.json | cookie 0.1.2 and 0.4.1 are express dependencies. The advisory is about serializing cookie names, paths, or domains that contain out-of-bounds characters. The app never serializes user-controlled cookie names, paths, or domains (no res.cookie with user input), so the path is not reachable. Upgrading express is still recommended. |
| cookie@0.4.1 has 1 known vulnerability | package-lock.json | cookie 0.1.2 and 0.4.1 are express dependencies. The advisory is about serializing cookie names, paths, or domains that contain out-of-bounds characters. The app never serializes user-controlled cookie names, paths, or domains (no res.cookie with user input), so the path is not reachable. Upgrading express is still recommended. |
| mongodb@3.5.9 has 1 known vulnerability | package-lock.json | mongodb 3.5.9 is a direct dependency, but the only connection strings in the code are mongodb:// (mongoose-db.js:26, 28). The SRV redirect advisory needs mongodb+srv URIs, which are not used, so this path is not reachable. Upgrading the driver is still recommended. |
| npmconf@0.0.24 has 1 known vulnerability | package-lock.json | npmconf 0.0.24 is declared in package.json but never required in the code (grep found only the declaration). The vulnerable code is not reached. Fix: remove the unused dependency from package.json, which removes the finding. |
| Hardcoded password or secret | README.md:88 | Documentation and example aliases showing the login flow for the deliberately vulnerable demo app (README.md:88,116,121; exploits/nosql-exploits.sh:10,13). The 'wrong password' case is an intentional failed-login example. Not a credential used by production code. The same demo password is real in mongoose-db.js (see the separate confirmed finding), so rotate it there, not here. History: the value is already public in git history; no rewrite needed for demo use. |
| Hardcoded password or secret | README.md:116 | Documentation and example aliases showing the login flow for the deliberately vulnerable demo app (README.md:88,116,121; exploits/nosql-exploits.sh:10,13). The 'wrong password' case is an intentional failed-login example. Not a credential used by production code. The same demo password is real in mongoose-db.js (see the separate confirmed finding), so rotate it there, not here. History: the value is already public in git history; no rewrite needed for demo use. |
| Hardcoded password or secret | README.md:121 | Documentation and example aliases showing the login flow for the deliberately vulnerable demo app (README.md:88,116,121; exploits/nosql-exploits.sh:10,13). The 'wrong password' case is an intentional failed-login example. Not a credential used by production code. The same demo password is real in mongoose-db.js (see the separate confirmed finding), so rotate it there, not here. History: the value is already public in git history; no rewrite needed for demo use. |
| Hardcoded password or secret | exploits/nosql-exploits.sh:10 | Documentation and example aliases showing the login flow for the deliberately vulnerable demo app (README.md:88,116,121; exploits/nosql-exploits.sh:10,13). The 'wrong password' case is an intentional failed-login example. Not a credential used by production code. The same demo password is real in mongoose-db.js (see the separate confirmed finding), so rotate it there, not here. History: the value is already public in git history; no rewrite needed for demo use. |
| Hardcoded password or secret | exploits/nosql-exploits.sh:13 | Documentation and example aliases showing the login flow for the deliberately vulnerable demo app (README.md:88,116,121; exploits/nosql-exploits.sh:10,13). The 'wrong password' case is an intentional failed-login example. Not a credential used by production code. The same demo password is real in mongoose-db.js (see the separate confirmed finding), so rotate it there, not here. History: the value is already public in git history; no rewrite needed for demo use. |
| Hardcoded password or secret | sarif.json:1128 | Test fixture values. tests/authentication.component.spec.js:11 sets a dummy password for a component test. sarif.json:1128 is a copy of a test-fixture line (user 'UserOne', password 'password') inside a scan-results artifact. Neither is a credential for a real service. Consider removing the sarif.json report from the repository, since it is a generated artifact that embeds code snippets. |
| Hardcoded password or secret | tests/authentication.component.spec.js:11 | Test fixture values. tests/authentication.component.spec.js:11 sets a dummy password for a component test. sarif.json:1128 is a copy of a test-fixture line (user 'UserOne', password 'password') inside a scan-results artifact. Neither is a credential for a real service. Consider removing the sarif.json report from the repository, since it is a generated artifact that embeds code snippets. |
| Stored XSS: todo content rendered unescaped after marked() | views/index.ejs:20 | The output is not raw HTML. app.js:75 calls marked.setOptions({ sanitize: true }) before any render, and app.js:76 exposes the same global marked to templates. views/index.ejs:20 calls marked(new String(todo.content)) with no options, so it inherits the global sanitize setting. In marked, sanitize:true escapes inline HTML instead of passing it through, which is what the claim says is missing. Note: marked 0.3.5 is not installed in the repo, so I could not read its escape code directly. Residual link-protocol bypass risk in old marked versions is a separate question and not what this finding asserts. |
| Runtime dependency morgan pinned to 'latest' in package.json | package.json:40 | Duplicate of the morgan part of 81ea4895dcfe. package.json:40 pins morgan to "latest" and the same Dockerfile:9 'npm update' applies. It should be merged into the 81ea4895dcfe finding and not reported separately. |
| Chat PUT and DELETE routes have no authentication | app.js:68 | The claim that PUT and DELETE /chat have no authorization is wrong. routes/index.js:347-353 (chat.add) calls findUser(req.body.auth) and returns 403 when no user matches. routes/index.js:369-375 (chat.delete) requires a matching user with canDelete === true, so only the admin account, whose password is random at line 330, can delete. The routes are reachable without a session cookie, but they are gated by credential checks. The separate hazard is that chat.add passes req.body.message into \_.merge (routes/index.js:360), which is a prototype-pollution concern and not a missing-auth issue. |
| Request body passed as template render options (layout override) | routes/index.js:120 | routes/index.js:104-120 passes the whole req.body object to res.render('account.hbs', profile). The view file path is fixed by the call and resolved by Express from the 'views' setting (app.js:38), not from the options object. The engine for .hbs is hbs (app.js:36, hbs.\_\_express), and the view (views/account.hbs) contains no layout or partial directives that would read a body key. hbs does not implement a 'layout' option, so the README's layout PoC does not apply to this engine. Extra body keys only become template locals, and the template only reads firstname/lastname/etc. The extra keys are sloppy but do not demonstrate file inclusion. Caveat: node\_modules is not present, so hbs internals were not read directly; a partial or settings key is not ruled out in principle, but nothing in the repo shows a path to it. The hygiene point (copy only validated fields) is still worth fixing. |
| Node inspector port 9229 published and exposed, a remote code execution risk if --inspect is enabled | docker-compose.yml:10 | package.json:12 sets start to "NODE\_OPTIONS=--openssl-legacy-provider node app.js" with no --inspect flag, and Dockerfile:13 runs npm start. No inspector listens today, so 9229 publishing (docker-compose.yml:10) and EXPOSE 9229 (Dockerfile:12) expose nothing active. The claim depends on a future change to the start script. It is a hygiene item at most, not a current vulnerability. |

</details>
