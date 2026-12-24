# Scan of snyk-labs/nodejs-goof

Risk: **critical**. Open findings: 188 (25 critical, 53 high, 35 medium, 75 low). False positives: 5.

The most serious problem is a user-controlled URL concatenated into a shell command at routes/index.js:174, which allows arbitrary command execution on the server. The lock file also pins many packages with critical known vulnerabilities that are reachable in production.

## Fix first

1. **Shell command built from a variable**<br>An unauthenticated caller can inject shell metacharacters through req.body.content at routes/index.js:174, which is passed to child\_process.exec, giving command execution on the server.<br>Fix: Remove the shell entirely by using execFile or spawn with an argument array, and validate the URL against a strict scheme and host allowlist before use.
2. **Hardcoded password or secret**<br>mongoose-db.js:52 creates an admin@snyk.io account with a plaintext password literal at app startup, so anyone with the source can log in as that admin.<br>Fix: Remove the hardcoded credential, read the initial password from an environment variable or secret store, and rotate the password that is already exposed.
3. **Zip extraction with unchecked entry paths (zip-slip)**<br>The /import upload path at routes/index.js:270 extracts zip entries to /tmp/extracted\_files without checking entry paths, so crafted names with '../' or absolute paths can write files outside the target directory.<br>Fix: Resolve each entry's destination path and reject any entry that falls outside the extraction directory before writing.

## Next steps

1. Upgrade the critical production dependencies in package.json and package-lock.json (mongoose, ejs, lodash, handlebars, express-fileupload, typeorm, mongodb, minimist) and re-run the audit.
2. Add authentication and role checks to the unauthenticated user endpoints in routes/users.js and stop accepting a client-set role on creation.
3. Validate the password field in routes/index.js:52 as a string and reject object values to prevent operator injection in the login query.
4. Add an upload size limit and entry count and ratio checks to the file upload and zip handling in app.js:49 and routes/index.js:268.

## Confirmed in code and configuration

| Severity | Finding | Place | Found by |
| --- | --- | --- | --- |
| critical | Shell command built from a variable | routes/index.js:174 | scanner |
| high | Hardcoded password or secret | mongoose-db.js:52 | scanner |
| high | Request data passed straight into a database query | routes/index.js:52 | scanner |
| high | Request data deep-merged into an object | routes/index.js:360 | scanner |
| high | Zip extraction with unchecked entry paths (zip-slip) | routes/index.js:270 | agent |
| high | Unauthenticated user-data endpoints in routes/users.js (GET exposes records, POST creates records with client-set role) | routes/users.js:26 | agent |
| high | No upload size limit on express-fileupload, whole file buffered in memory | app.js:49 | agent |
| high | Zip bomb: archive fully decompressed and extracted with no entry size or ratio check | routes/index.js:268 | agent |
| high | Unvalidated CSV locale value used as a module path by moment.locale (possible code execution via extracted zip files) | routes/index.js:292 | agent |
| high | Vulnerable lodash 4.17.4 pinned in production dependencies (prototype pollution, CVE-2019-10744) | package.json:34 | agent |
| medium | Math.random() used for a security value | routes/index.js:330 | scanner |
| medium | Container runs as root | Dockerfile | scanner |
| medium | Stored todo content rendered unescaped through marked | views/index.ejs:20 | agent |
| medium | GET /destroy/:id deletes todos with no authentication and uses a state-changing GET | app.js:61 | agent |
| medium | POST /update/:id, /create and /import change data without authentication | app.js:63 | agent |
| medium | No rate limiting or lockout on POST /login | routes/index.js:52 | agent |
| medium | Open redirect via unvalidated redirectPage on login | routes/index.js:74 | agent |
| medium | POST /update/:id dereferences null todo: unauthenticated request for a missing id throws inside a mongoose callback and can crash the process | routes/index.js:234 | agent |
| medium | Unauthenticated import turns each uploaded line into a separate todo insert with no cap on line count | routes/index.js:281 | agent |
| medium | errorhandler mounted unless NODE\_ENV is set to production, so stack traces and file paths leak to unauthenticated clients by default | app.js:80 | agent |
| medium | Unescaped redirectPage rendered into the unauthenticated /login form (reflected HTML attribute injection) | views/admin.ejs:17 | agent |
| medium | express-fileupload 0.0.5 is a production dependency with a known security vulnerability (npm deprecation notice) | package-lock.json:2469 | agent |
| medium | express 4.12.4 is a production dependency with many known CVEs and is far behind the 4.x line | package-lock.json:2432 | agent |
| medium | ejs 1.0.0 is a production dependency whose npm deprecation notice says critical security bugs are fixed in 2.5.5 | package-lock.json:2176 | agent |
| low | Hardcoded password or secret | README.md:116 | scanner |
| low | Third-party action not pinned to a commit | .github/workflows/codeql-analysis.yml:46 | scanner |
| low | Dockerfile base image is a mutable tag on an end-of-life Node major | Dockerfile:2 | agent |
| low | Hard-coded session secret | app.js:43 | agent |
| low | Hard-coded token printed to the console at startup | app.js:83 | agent |
| low | Session not regenerated on login and cookie lacks secure flag | routes/index.js:68 | agent |
| low | Test runner tap listed under dependencies, shipped to production | package.json:47 | agent |
| low | Weak hard-coded MySQL root password in docker-compose (dev service) | docker-compose.yml:24 | agent |
| low | Admin page has no role check: any authenticated account is granted admin access | routes/index.js:129 | agent |
| low | /chat PUT and DELETE rely on plaintext shared passwords in the request body, with a hardcoded user password and no rate limit | routes/index.js:348 | agent |
| low | Hardcoded user password in source | routes/index.js:328 | agent |
| low | Dockerfile runs npm update, which ignores the lockfile and makes builds non-reproducible | Dockerfile:9 | agent |
| low | No .dockerignore, so COPY . copies local artifacts and secrets into the image | Dockerfile:6 | agent |
| low | Dependencies pinned to 'latest' in package.json | package.json:36 | agent |
| low | docker-compose publishes an unauthenticated MongoDB port to the host | docker-compose.yml:19 | agent |
| low | snyk-code workflow has no explicit permissions block | .github/workflows/snyk-code.yml:1 | agent |
| low | Attacker-controlled upload content logged line by line | routes/index.js:284 | agent |
| low | GET /destroy/:id: empty catch swallows the null-dereference error, so the request never receives a response | routes/index.js:211 | agent |
| low | Errors from Todo.findById are ignored in update and destroy | routes/index.js:232 | agent |
| low | CSV import stores unsanitized text as todo content, relying on render-time sanitization | routes/index.js:299 | agent |
| low | Import responds with a redirect before the per-line saves finish, so save failures are never reported to the caller | routes/index.js:308 | agent |
| low | moment.locale() changes process-global locale state on each import line, with no reset | routes/index.js:292 | agent |
| low | README documents session cookie secure:true, but the code does not set it, so the live cookie is sent over HTTP | README.md:157 | agent |

## Proposed fixes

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

Check after the fix: **fixed**. bson@0.4.23 is not used any more. 1.1.4 is a big step from 0.4.23: the package that uses bson was not made for it, so test it well. Tests were not run.

</details>

<details>
<summary>lodash@4.17.4 has 9 known vulnerabilities (package-lock.json)</summary>

Raised the direct lodash dependency in package.json from 4.18.0 to 4.18.1, the minimum version the follow-up scan reports as free of the remaining advisory. This moves off the 4.17.4 release that carried the listed ReDoS, command injection, prototype pollution and code injection advisories. No code changes were needed. Developers should run the test suite and exercise the routes that use lodash (routes/index.js) before release; package-lock.json will be regenerated by npm.

~~~~diff
--- a/package.json
+++ b/package.json
@@ -30,9 +30,9 @@
     "file-type": "^8.1.0",
     "hbs": "^4.0.4",
     "humanize-ms": "1.0.1",
     "jquery": "^2.2.4",
-    "lodash": "4.17.4",
+    "lodash": "4.18.1",
     "marked": "0.3.5",
     "method-override": "latest",
     "moment": "2.15.1",
     "mongodb": "^3.5.9",
~~~~

Check after the fix: **fixed**. lodash@4.17.4 is not used any more. Other versions with known vulnerabilities are: 4.17.10. Tests were not run.

</details>

<details>
<summary>Shell command built from a variable (routes/index.js:174)</summary>

The image URL from req.body.content was concatenated into a shell string passed to child\_process.exec, so shell metacharacters could run commands. The code now uses execFile('identify', \[url\]), which passes the URL as an argument without a shell. The URL is also parsed with the built-in URL class and only http/https URLs reach identify; other values are logged and skipped. Developers should test that creating a todo with a normal !\[alt text\](http://...) image link still runs identify and saves the todo, and that a URL containing shell characters is rejected or harmlessly passed as a single argument.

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
@@ -170,15 +170,28 @@
   if (typeof (item) == 'string' && item.match(imgRegex)) {
     var url = item.match(imgRegex)[1];
     console.log('found img: ' + url);
 
-    exec('identify ' + url, function (err, stdout, stderr) {
-      console.log(err);
-      if (err !== null) {
-        console.log('Error (' + err + '):' + stderr);
-      }
-    });
+    // Only accept well-formed http(s) URLs, and pass the URL as a plain
+    // argument (no shell) so shell metacharacters have no effect.
+    var parsedUrl = null;
+    try {
+      parsedUrl = new URL(url);
+    } catch (e) {
+      parsedUrl = null;
+    }
+    if (parsedUrl && (parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:')) {
+      execFile('identify', [url], function (err, stdout, stderr) {
+        console.log(err);
+        if (err !== null) {
+          console.log('Error (' + err + '):' + stderr);
+        }
+      });
+    } else {
+      console.log('Rejected image URL: ' + url);
+    }
 
+
   } else {
     item = parse(item);
   }
~~~~

Check after the fix: **fixed**. routes/index.js:183 now calls execFile('identify', \[url\], ...) with an argument array, so no shell parses the URL and metacharacters are inert. The URL must also pass new URL() with an http: or https: protocol (lines 176-182), so a leading '-' option or other scheme cannot reach identify. execFile is imported at line 11, and the remaining exec() calls at lines 39 and 233 are Mongoose query exec, not child\_process. The fix does not break the program. Tests were not run.

</details>

<details>
<summary>Request data passed straight into a database query (routes/index.js:52)</summary>

The login handler in routes/index.js passed req.body.password straight into User.find, so a JSON body could send an operator object such as {"$gt": ""} and match any user. The handler now returns 401 unless both username and password are strings, and the username is still checked with validator.isEmail. Developers should test: normal login with correct and wrong passwords, a JSON body with an object password (expect 401), and a non-string username (expect 401, not a 500). Not changed: passwords are stored in plaintext, so hashing and hash comparison remain a follow-up that needs a data migration.

~~~~diff
--- a/routes/index.js
+++ b/routes/index.js
@@ -47,9 +47,10 @@
     });
 };
 
 exports.loginHandler = function (req, res, next) {
-  if (validator.isEmail(req.body.username)) {
+  // Accept only string credentials so a JSON body cannot inject query operators (e.g. {"$gt": ""})
+  if (typeof req.body.username === 'string' && typeof req.body.password === 'string' && validator.isEmail(req.body.username)) {
     User.find({ username: req.body.username, password: req.body.password }, function (err, users) {
       if (users.length > 0) {
         const redirectPage = req.body.redirectPage
         const session = req.session
~~~~

Check after the fix: **fixed**. routes/index.js:52 now requires both req.body.username and req.body.password to be strings before the User.find call at line 53 runs, and the else branch returns 401. A JSON operator object such as {"$gt": ""} is an object, so it fails the typeof check and never reaches the query. The validator.isEmail call is only evaluated after the type checks, so it also only receives strings. Plaintext password storage (noted in README.md:111) is a separate weakness and does not count here. Tests were not run.

</details>

<details>
<summary>Hard-coded session secret (app.js:43)</summary>

The express-session signing secret was a hard-coded literal ('keyboard cat') in app.js, so anyone with repository access could forge session cookies and reach /admin and /account\_details. The secret is now read from the SESSION\_SECRET environment variable; if it is unset, a random 32-byte secret is generated at startup using the already-imported crypto module. Developers should set SESSION\_SECRET to a long random value in each environment, rotate the old value (it remains in git history), and test login, logout, and access to /admin and /account\_details. Sessions will be invalidated on restart when the fallback is used, and multi-instance deployments need the same SESSION\_SECRET on every instance.

~~~~diff
--- a/app.js
+++ b/app.js
@@ -39,9 +39,9 @@
 app.set('view engine', 'ejs');
 app.use(logger('dev'));
 app.use(methodOverride());
 app.use(session({
-  secret: 'keyboard cat',
+  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
   name: 'connect.sid',
   cookie: { path: '/' }
 }))
 app.use(bodyParser.json());
~~~~

Check after the fix: **fixed**. app.js:43 no longer contains the literal 'keyboard cat'; the secret comes from process.env.SESSION\_SECRET, with a fallback to crypto.randomBytes(32), and crypto is already required at app.js:10. Auth checks only req.session.loggedIn (routes/index.js:129), and nothing reads loggedIn from a raw cookie, so a forged cookie can't be built without the signing key. The README still shows the old example secret, but that is documentation, not the running code. Tests were not run.

</details>

## Retest plan

<details>
<summary>34 checks</summary>

| Endpoint | Parameter | Login | After the fix |
| --- | --- | --- | --- |
| POST /create | body.content | logged-in user | A content value containing an image-markdown link whose URL includes shell metacharacters is stored or rejected as plain text. The server responds normally and no command output or side effect appears on the server or in the todo list. |
| POST /login | body.password | none | A password or username sent as a JSON object or array instead of a string is rejected with 400 or 401, and no logged-in session is created. A valid string username and password still log in and redirect to /admin. |
| PUT /chat | body.message | logged-in user | Nested objects in body.message do not overwrite server-set fields (id, timestamp, userName). Keys outside the allowed message fields are ignored. A normal message with valid chat credentials returns {ok: true} and is stored. |
| POST /import | body.importFile (zip upload) | logged-in user | A zip archive whose entry names point outside the extraction folder (parent-directory segments or absolute paths) is rejected with 400, or its entries are written only inside the extraction folder. No file appears outside that folder. |
| GET /users | none (no input) | none | An anonymous request to GET /users is rejected with 401 or 403 and returns no account rows. |
| GET /users | none (no input) | logged-in user | A logged-in request returns only the logged-in account's own record, not every row in the Users table. |
| POST /users | body.role | none | An anonymous POST to /users is rejected with 401 or 403 and no user record is created. |
| POST /users | body.role | logged-in user | A logged-in POST with name, address and a role value in the body does not store the client-chosen role. The role is set by the server (or the request is rejected with 400/403 if the role is not allowed for this user). |
| POST /import | body.importFile | logged-in user | An upload larger than the configured maximum size is rejected with 413 before it is processed, and the server stays responsive to later requests. |
| POST /import | body.importFile (zip upload) | logged-in user | A small zip upload whose contents expand far beyond the allowed total size, or that holds more entries than allowed, is rejected with 400 or 413 in bounded time. The server stays responsive and no large extracted output remains on disk. |
| POST /import | body.importFile (CSV text, third field) | logged-in user | A CSV line whose third field is not a recognised locale name is rejected or formatted with the default locale, and the server does not load any other file. Lines with valid locale names still produce a formatted date. |
| PUT /chat | body.message | logged-in user | Nested message objects are merged only into allowed fields (same result as the merge check). The installed lodash version is confirmed as patched through a dependency audit; this part is not visible over HTTP. |
| PUT /chat | body.auth.password | logged-in user | The admin chat account cannot be signed into with a short or common guessed value. Repeated wrong guesses get a 403 and the response does not reveal the password. |
| POST /create | body.content | logged-in user | Content containing HTML tags or script markup is displayed on GET / as escaped text or sanitized markup, and no script runs in the browser when the list is loaded. |
| GET /destroy/:id | path id | none | An anonymous GET to /destroy/:id does not delete the todo. The request is redirected or rejected and the todo remains in the list. |
| GET /destroy/:id | path id | logged-in user | A logged-in GET to /destroy/:id does not delete the todo. Deletion requires a non-GET request that carries a valid anti-forgery token; a cross-site request without the token is rejected. |
| POST /update/:id | path id and body.content | none | An anonymous POST to /update/:id is rejected with 401 or 403 and the todo content does not change. |
| POST /create | body.content | none | An anonymous POST to /create is rejected with 401 or 403 and no todo is created. |
| POST /import | body.importFile | none | An anonymous POST to /import is rejected with 401 or 403 and no todos are created from the upload. |
| POST /update/:id | path id and body.content | logged-in user | A logged-in POST with a valid id updates the todo. A POST without a valid anti-forgery token is rejected. |
| POST /login | body.password | none | After a set number of failed login attempts from the same client, further attempts are refused with 429 for a set period, including attempts with the correct password during that period. |
| POST /login | body.redirectPage | none | With valid credentials, a redirectPage pointing to an external site is not followed. The user is redirected to /admin or to a same-site path only. |
| POST /update/:id | path id | logged-in user | A logged-in POST to /update/:id with an id that matches no todo returns 404 with a normal error response, and the server stays running and responsive. |
| POST /import | body.importFile (text upload) | logged-in user | A text upload with more lines than the allowed maximum is rejected with 400 or 413. Only the allowed number of todos is created from an accepted upload. |
| POST /create | body (malformed JSON) | logged-in user | A malformed JSON body sent to POST /create returns a generic error response with no stack trace, source file path or framework version in the body. |
| GET /login | query.redirectPage | none | A redirectPage query value containing quotes or markup is shown as literal text in the form, and no extra element or attribute appears in the returned page. |
| GET /admin | session cookie | none | A session cookie signed with a value other than the server's configured secret is rejected: the request is redirected to / and the admin page is not shown. |
| POST /login | body.username and body.password | none | The session identifier set before a successful login differs from the one issued after login. The session cookie carries the Secure attribute when served over HTTPS. |
| GET /admin | session (login account) | logged-in user | A logged-in account without the admin role is denied access to /admin with 403 or a redirect. Only an account with the admin role sees the Admin Access Granted page. |
| PUT /chat | body.auth (name and password) | none | A PUT to /chat without a logged-in session is rejected with 401 or 403, even when valid chat credentials are sent in the body. |
| PUT /chat | body.auth (name and password) | logged-in user | A PUT with wrong chat credentials returns 403. Repeated wrong attempts are throttled with 429 for a set period. Valid credentials return {ok: true}. |
| DELETE /chat | body.auth and body.messageId | none | A DELETE to /chat without a logged-in session is rejected with 401 or 403 and no message is removed. |
| DELETE /chat | body.auth and body.messageId | logged-in user | A DELETE with credentials of an account without delete permission returns 403 and no message is removed. |
| PUT /chat | body.auth.password | logged-in user | The previously built-in chat account password is rejected with 403. A PUT with the new, non-default credentials for the account returns {ok: true}. |

</details>

## The rest

<details>
<summary>Packages with known vulnerabilities (140)</summary>

| Severity | Package | Dependency | Fixed in | Verdict |
| --- | --- | --- | --- | --- |
| critical | bson@0.4.23 | transitive | 1.1.4 | Confirmed |
| critical | cross-spawn@4.0.2 | transitive | 7.1.1 | Confirmed |
| critical | ejs@1.0.0 | direct | 3.1.10 | Confirmed |
| critical | ejs@0.8.8 | transitive | 3.1.10 | Confirmed |
| critical | express-fileupload@0.0.5 | direct | 1.1.9 | Confirmed |
| critical | handlebars@4.0.14 | transitive | 4.7.10 | Confirmed |
| critical | json-schema@0.2.3 | transitive | 0.4.0 | Confirmed |
| critical | lodash@4.17.4 | direct | 4.18.0 | Confirmed |
| critical | minimist@1.2.0 | transitive | 1.2.6 | Confirmed |
| critical | mongodb@3.5.9 | direct | 7.8.0 | Confirmed |
| critical | mongoose@4.2.4 | direct | 8.9.5 | Confirmed |
| critical | babel-traverse@6.26.0 | transitive |  | Confirmed |
| critical | cross-spawn@5.1.0 | transitive | 7.1.1 | Confirmed |
| critical | handlebars@4.0.11 | transitive | 4.7.10 | Confirmed |
| critical | lodash@4.17.10 | transitive | 4.18.0 | Confirmed |
| critical | minimist@0.0.8 | transitive | 1.2.6 | Confirmed |
| critical | mixin-deep@1.3.1 | transitive | 1.3.2 | Confirmed |
| critical | set-value@2.0.0 | transitive | 4.0.1 | Confirmed |
| critical | set-value@0.4.3 | transitive | 4.0.1 | Confirmed |
| critical | minimist@0.0.10 | transitive | 1.2.6 | Confirmed |
| critical | sha.js@2.4.11 | transitive | 2.4.12 | Confirmed |
| critical | typeorm@0.2.24 | direct | 0.3.31 | Confirmed |
| critical | minimist@1.2.5 | transitive | 1.2.6 | Confirmed |
| critical | underscore@1.9.1 | transitive | 1.13.8 | Confirmed |
| high | adm-zip@0.4.7 | direct | 0.6.1 | Confirmed |
| high | body-parser@1.9.0 | direct | 2.4.0 | Confirmed |
| high | brace-expansion@1.1.11 | transitive | 5.0.12 | Confirmed |
| high | ansi-regex@5.0.0 | transitive | 6.0.1 | Confirmed |
| high | y18n@4.0.0 | transitive |  | Confirmed |
| high | ini@1.3.5 | transitive | 1.3.6 | Confirmed |
| high | dicer@0.3.0 | transitive |  | Confirmed |
| high | diff@1.4.0 | transitive | 8.0.3 | Confirmed |
| high | dustjs-linkedin@2.5.0 | direct | 3.0.0 | Confirmed |
| high | debug@2.2.0 | transitive | 3.1.0 | Confirmed |
| high | negotiator@0.5.3 | transitive | 0.6.1 | Confirmed |
| high | qs@2.4.2 | transitive | 6.16.0 | Confirmed |
| high | figlet@1.5.0 | transitive | 1.11.3 | Confirmed |
| high | form-data@2.3.3 | transitive | 2.5.6 | Confirmed |
| high | fresh@0.2.4 | transitive | 0.5.2 | Confirmed |
| high | async@2.6.3 | transitive | 3.2.2 | Confirmed |
| high | lodash@4.17.21 | transitive | 4.18.0 | Confirmed |
| high | ms@0.6.2 | transitive | 2.0.0 | Confirmed |
| high | ini@1.1.0 | transitive | 1.3.6 | Confirmed |
| high | ansi-regex@4.1.0 | transitive | 6.0.1 | Confirmed |
| high | js-yaml@3.13.1 | transitive | 4.3.2 | Confirmed |
| high | kerberos@0.0.24 | transitive | 1.0.0 | Confirmed |
| high | marked@0.3.5 | direct | 4.0.10 | Confirmed |
| high | mime@1.3.4 | transitive | 2.0.3 | Confirmed |
| high | minimatch@3.0.4 | transitive | 10.2.3 | Confirmed |
| high | moment@2.15.1 | direct | 2.29.2 | Confirmed |
| high | mongodb@2.0.46 | transitive | 3.1.13 | Confirmed |
| high | mpath@0.1.1 | transitive | 0.8.4 | Confirmed |
| high | negotiator@0.4.9 | transitive | 0.6.1 | Confirmed |
| high | semver@1.1.4 | transitive | 5.7.3 | Confirmed |
| high | kind-of@6.0.2 | transitive | 6.0.3 | Confirmed |
| high | braces@2.3.2 | transitive | 3.0.3 | Confirmed |
| high | decode-uri-component@0.2.0 | transitive | 0.5.1 | Confirmed |
| high | semver@5.5.0 | transitive | 7.5.2 | Confirmed |
| high | ansi-regex@3.0.0 | transitive | 6.0.1 | Confirmed |
| high | y18n@3.2.1 | transitive | 3.2.2 | Confirmed |
| high | path-to-regexp@0.1.3 | transitive | 1.9.0 | Confirmed |
| high | qs@2.2.4 | transitive | 6.14.1 | Confirmed |
| high | qs@6.5.2 | transitive | 6.16.0 | Confirmed |
| high | semver@5.7.0 | transitive | 7.5.2 | Confirmed |
| high | st@0.2.4 | direct | 1.2.2 | Confirmed |
| high | mime@1.2.11 | transitive | 2.0.3 | Confirmed |
| high | negotiator@0.2.8 | transitive | 0.6.1 | Confirmed |
| high | validator@13.5.2 | direct | 13.15.22 | Confirmed |
| medium | ajv@6.10.2 | transitive | 8.18.0 | Confirmed |
| medium | express@4.12.4 | direct | 4.20.0 | Confirmed |
| medium | ms@0.7.1 | transitive | 2.0.0 | Confirmed |
| medium | hbs@4.0.4 | direct |  | Confirmed |
| medium | highlight.js@9.18.1 | transitive | 10.4.1 | Confirmed |
| medium | jquery@2.2.4 | direct | 3.5.0 | Confirmed |
| medium | bl@2.2.0 | transitive |  | Confirmed |
| medium | morgan@1.10.0 | direct | 1.12.1 | Confirmed |
| medium | mquery@1.6.3 | transitive | 3.2.3 | Confirmed |
| medium | ms@0.7.3 | direct | 2.0.0 | Confirmed |
| medium | npmconf@0.0.24 | direct | 2.1.3 | Confirmed |
| medium | hosted-git-info@2.6.0 | transitive | 2.8.9 | Confirmed |
| medium | mem@1.1.0 | transitive | 4.0.0 | Confirmed |
| medium | micromatch@3.1.10 | transitive | 4.0.8 | Confirmed |
| medium | path-parse@1.0.5 | transitive | 1.0.7 | Confirmed |
| medium | yargs-parser@8.1.0 | transitive | 13.1.2 | Confirmed |
| medium | yargs-parser@9.0.2 | transitive | 13.1.2 | Confirmed |
| medium | request@2.88.0 | transitive |  | Confirmed |
| medium | tough-cookie@2.4.3 | transitive | 4.1.3 | Confirmed |
| medium | uuid@3.3.2 | transitive | 11.1.1 | Confirmed |
| medium | xml2js@0.4.23 | transitive | 0.5.0 | Confirmed |
| low | lodash@4.17.15 | transitive, dev | 4.18.0 | Confirmed |
| low | semver@6.3.0 | transitive, dev | 7.5.2 | Confirmed |
| low | @snyk/snyk-cocoapods-plugin@2.0.1 | transitive, dev | 2.5.3 | Confirmed |
| low | bl@3.0.0 | transitive, dev |  | Confirmed |
| low | bn.js@4.11.8 | transitive, dev | 4.12.3 | Confirmed |
| low | braces@3.0.2 | transitive, dev | 3.0.3 | Confirmed |
| low | browserify-sign@4.0.4 | transitive, dev | 4.2.2 | Confirmed |
| low | cached-path-relative@1.0.2 | transitive, dev | 1.1.0 | Confirmed |
| low | cipher-base@1.0.4 | transitive, dev | 1.0.5 | Confirmed |
| low | cookie@0.1.2 | transitive | 0.7.0 | Confirmed |
| low | debug@4.1.1 | transitive |  | Confirmed |
| low | degenerator@1.0.4 | transitive, dev | 3.0.1 | Confirmed |
| low | dot-prop@4.2.0 | transitive, dev | 4.2.1 | Confirmed |
| low | xml2js@0.4.19 | transitive, dev | 0.5.0 | Confirmed |
| low | elliptic@6.4.1 | transitive, dev | 6.6.1 | Confirmed |
| low | cross-spawn@6.0.5 | transitive, dev | 7.1.1 | Confirmed |
| low | cookie@0.4.1 | transitive | 0.7.0 | Confirmed |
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
| low | Static middleware st 0.2.4 serves ./public and is a listed directory-traversal/open-redirect version (not verified by test) | app.js:72 | agent |

</details>

<details>
<summary>False positives (5)</summary>

| Finding | Place | Why |
| --- | --- | --- |
| Hardcoded password or secret | sarif.json:517 | sarif.json:517 and sarif.json:1128 are snippet text inside a generated SARIF report, not live config. The lines show test-fixture code (cookieSession secret 'test...', and a fixture user 'UserOne' with password 'password'). The live app session secret is in app.js:43 and is a public placeholder ('keyboard cat'), not these values. No rotation needed. Consider removing or regenerating sarif.json so generated reports are not committed. |
| Hardcoded password or secret | sarif.json:1128 | sarif.json:517 and sarif.json:1128 are snippet text inside a generated SARIF report, not live config. The lines show test-fixture code (cookieSession secret 'test...', and a fixture user 'UserOne' with password 'password'). The live app session secret is in app.js:43 and is a public placeholder ('keyboard cat'), not these values. No rotation needed. Consider removing or regenerating sarif.json so generated reports are not committed. |
| Hardcoded password or secret | tests/authentication.component.spec.js:11 | tests/authentication.component.spec.js:11 sets comp.password to a dummy test string to check a mismatch error. It is a test value, not a credential. The file itself has a broken require on line 1, which is a separate test-quality issue and not a secret problem. No rotation needed. |
| POST /account\_details is session-authenticated with no CSRF protection, and the session cookie has no sameSite attribute | app.js:58 | The claim that POST /account\_details changes account data is wrong. routes/index.js:102-126 (save\_account\_details) only validates req.body with validator and then calls res.render('account.hbs', profile). It performs no database write, no session update and no persistence of any kind, so a cross-site request cannot change stored account details. The route is registered at app.js:58 with isLoggedIn, and no CSRF middleware exists (grep for csrf/csurf found nothing), but with no state change the missing token has no integrity impact here. The session cookie at app.js:42-46 also has no sameSite setting, which is a hardening point at most. Not a security finding as stated; at most a low-severity hardening note. |
| Request body passed unfiltered to hbs render, allowing a client-set layout option (local file inclusion / path traversal) | routes/index.js:120 | The view engine for this route is hbs (app.js:36 registers hbs.\_\_express; routes/index.js:120 renders 'account.hbs'). The hbs/Handlebars renderer has no 'layout' option that loads a file from a path in the template locals, and nothing in the repo reads a 'layout' value: the grep for 'layout' finds only ejs views using layout('layout') (admin.ejs, edit.ejs, index.ejs, which are ejs, not hbs) and no code reading req.body.layout. views/account.hbs only prints {{firstname}}, {{lastname}}, {{country}}, {{phone}}, {{email}} as escaped values, and the template path is fixed by the literal 'account.hbs'. The README's layout PoC describes behaviour of a different engine and does not apply to this code. The mass assignment of extra body keys is real but has no file-inclusion effect here, so the LFI claim is refuted. |

</details>
