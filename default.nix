# Flakeless entry point: `nix-build` builds every theme file against the nixpkgs
# pinned in flake.lock (nix/pkgs.nix).
# The modules, overlay and per-target packages live in nix/exports.nix.
{
  system ? builtins.currentSystem,
}:
(import ./nix/pkgs.nix { inherit system; }).callPackage ./package.nix { }
