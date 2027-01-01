# Changelog

## 0.5.2 (2027-01-01)


### Bug Fixes

* terraform export skips components without a check (ENG-247)

## 0.5.1 (2026-12-23)


### Bug Fixes

* apply edits a monitor's url and interval in place, keeping its id and history (REA-2179)

## 0.5.0 (2026-12-22)


### Features

* **release:** publish-cli-go --verify checks the published binaries, signature and Homebrew formula (REA-1174)


### Bug Fixes

* **deps:** golang.org/x/net 0.65.0 and vite 8.3.8 clear the gate's advisories (REA-2163)

## 0.4.0 (2026-11-13)


### Features

* **cli:** source-map upload sends the account API key and prints the server's warning

## 0.3.1 (2026-11-12)


### Bug Fixes

* **ci:** retry tool downloads in the gate
* **release:** release PRs carry the CLI install docs; the formula follows the publish
