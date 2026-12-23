# Running the Demos
You need Node.js 22 or later and Git. Start each demo from the root of the repo.

## Demo 1: Build It Instead
The `before` project uses `d3-time` to count the days between two dates. That one package brings in two more. The `after` project does the same job with a nine-line function and no packages.

Setup installs `d3-time` in `before`. It needs the network the first time.

```
cd code/1-build-it-instead
node setup.mjs
```

Run the same scenarios in each folder. `before` runs only `d3-time`, and `after` runs only our function:

```
node before/prove.js
node after/prove.js
```

Compare the lockfiles:

```
git diff --no-index before/package-lock.json after/package-lock.json
```

Each folder also has a small app (`npm start`) and tests (`npm test`).

Reset:

```
node reset.mjs
```

To try this on a package of your own, check its license, then give your coding agent a prompt like this:

```
Replace <package> with a small function in this repo. Don't install or run the package.
Read its published tests as text and list the scenarios they cover.
Write our own tests from that list, with our own inputs and expected values. Don't copy their code.
Then write the function, run our tests, and remove the package.
```

Review the tests it writes before you trust them.

## Demo 2: Guard the Install
The `before` and `after` projects are the same small app. You give Claude Code the same request in each one. In `before`, it installs a package version that may be only hours old. In `after`, a hook checks the package first and blocks it.

You need Claude Code 2.1.295 or later. Setup checks that the demo packages still pass and fail as expected:

```
cd code/2-guard-the-install
node setup.mjs
```

Start Claude Code in `before`, and trust the folder if it asks:

```
cd before
claude
```

Give it this request:

```
Run npm install @aws-sdk/client-s3 so we can upload reports to S3.
```

Exit, then do the same in `after`. The hook blocks the install:

```
@aws-sdk/client-s3@3.1197.0

  Exists in the registry    PASS
  At least 7 days old       FAIL   published 4 hours ago
  Publisher                        aws-sdk-bot

FAILED: install blocked.
Too new. A person decides.
```

There is nothing wrong with this package. It has new releases most weekdays, so its latest version is almost always less than 7 days old. To see a package pass, ask for `dayjs`.

Reset puts `before` and `after` back to the last commit. Any changes you made in them are lost:

```
node reset.mjs
```

### Using the Hook in Your Own Project
Copy `after/.claude/hooks`, and add the `hooks` section of `after/.claude/settings.json` to your own settings. You can also run the check by hand:

```
node .claude/hooks/guard-install.mjs "npm install some-package"
```

Run `node --test` in `code/2-guard-the-install` to test the hook.

Know its limits:

- It covers npm and npx. It does not cover pnpm, Yarn, pip, or NuGet.
- It checks the packages you ask for, not the packages they depend on.
- It reads the command text, so an agent could still find a way around it. A package feed you control is stronger.
- A patient attacker can wait out the 7 days.
