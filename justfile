set shell := ["bash", "-uc"]

default:
    @just --list --justfile {{ justfile() }}

# === check ===

# Regenerate every platform target from the token sources
build: generate

generate:
    bun scripts/generate.mjs

# Determinism gate: two runs from sources must agree byte-for-byte.
generate-check:
    #!/usr/bin/env bash
    set -euo pipefail
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    bun scripts/generate.mjs --out "$tmp/a" >/dev/null
    bun scripts/generate.mjs --out "$tmp/b" >/dev/null
    diff -r "$tmp/a" "$tmp/b"

check-bundle:
    #!/usr/bin/env bash
    set -euo pipefail
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    bun scripts/make-bundle.mjs --out "$tmp/x.js" >/dev/null
    bun scripts/make-bundle.mjs --out "$tmp/y.js" >/dev/null
    cmp "$tmp/x.js" "$tmp/y.js"

validate-tokens: generate
    bun scripts/validate-tokens.mjs

validate-a11y-html:
    bun scripts/validate-a11y-html.mjs

validate-a11y-css:
    bun scripts/validate-a11y-css.mjs

validate-cli-conventions:
    bun scripts/validate-cli-conventions.mjs

validate-artifact-export:
    bun scripts/validate-artifact-export.mjs

# One runner owns determinism and the validator set.
validate:
    bun scripts/validate.mjs

# Every test suite: determinism, bundle, validators, script and component tests, browser tests, parity.
test: generate-check check-bundle validate test-guard test-components test-browser palette-parity

# nix/palette.nix and the JS token reader give the same hexes in all four contexts
palette-parity:
    bash scripts/check-nix-palette.sh

# Unit tests of the scripts: token guard, loader, generator, importer, solver, validators
test-guard:
    bun test scripts/*.test.ts

# Install the test-only dependencies (React, happy-dom) into node_modules. Skipped while
# node_modules/.install-stamp is newer than package.json and the lockfile.
test-deps:
    #!/usr/bin/env bash
    set -euo pipefail
    stamp=node_modules/.install-stamp
    if [ -f "$stamp" ] && [ "$stamp" -nt package.json ] \
        && { [ ! -e bun.lock ] || [ "$stamp" -nt bun.lock ]; }; then
        exit 0
    fi
    bun install --frozen-lockfile
    touch "$stamp"

# Component behaviour in happy-dom, run against the dependencies test-deps installed
test-components *filter: test-deps
    #!/usr/bin/env bash
    set -euo pipefail
    for m in react react-dom @happy-dom/global-registrator; do
        if [ ! -d "node_modules/$m" ]; then
            echo "test-components: node_modules/$m is missing; run 'bun install' in $(pwd)" >&2
            exit 1
        fi
    done
    bun scripts/test-components.mjs {{ filter }}

# Layout, focus and top-layer tests in a real Chrome or Chromium; skipped without one
test-browser *filter: test-deps generate
    bun scripts/test-browser.mjs {{ filter }}

# Static analysis: the validators are this project's linters, and the
# determinism gate is what keeps generated output honest.
lint: generate-check

# The local pre-commit gate
check: lint test

# Generated output is not hand-formatted, so `fmt` regenerates it from the
# token sources.
fmt: generate

# === nix ===

# Build every package nix/exports.nix exposes (all themes, each target, ghostty)
nix-build:
    #!/usr/bin/env bash
    set -euo pipefail
    nix-build --no-out-link -E '
      let pkgs = import ./nix/pkgs.nix { };
      in (import ./nix/exports.nix { inherit (pkgs) lib; }).packagesFor pkgs
    '

# Build the Nix checks in package.nix (passthru.tests): generated, validate, palette,
# fonts, hyprland, charm and parsers
nix-check:
    nix-build --no-out-link -A tests

# === artifact ===

# Apply token edits from the Design System artifact (its project/tokens.json)
tokens-import file:
    bun scripts/tokens-import.mjs '{{ file }}'
    bun scripts/generate.mjs
    bun scripts/validate.mjs

# Build the Design System artifact's files into .artifact/project (needs mandoc)
artifact:
    bun scripts/artifact-export.mjs

# Rebuild the web fonts from nixpkgs (nix/webfonts.nix) into fonts/
fonts:
    #!/usr/bin/env bash
    set -euo pipefail
    out=$(nix-build --no-out-link -E '
      ((import ./nix/pkgs.nix { }).callPackage ./package.nix { }).webfonts
    ')
    rm -f fonts/*
    cp --no-preserve=mode,ownership "$out"/* fonts/
    chmod u+w fonts/*

# Render components/*/preview.html to full-height PNGs in /tmp (needs Chrome); see --help
[positional-arguments]
previews *ARGS:
    bash scripts/render-previews.sh "$@"

# === housekeeping ===

clean:
    rm -rf .artifact result result-*

info:
    @python3 -c "import json; print('design', json.load(open('package.json'))['version'])"
