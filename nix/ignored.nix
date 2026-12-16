# True for a path that .gitignore keeps out of a checkout: dev state, build
# outputs, caches, local secrets. nixpkgs' cleanSourceFilter plus the common
# names below.
{ lib }:
path: type:
!(lib.cleanSourceFilter path type)
|| builtins.elem (baseNameOf path) [
  ".direnv"
  ".env"
  ".venv"
  "node_modules"
  "__pycache__"
]
|| lib.hasPrefix ".devenv" (baseNameOf path)
