{
  description = "Jylhis design system — tokens-driven themes for terminals, editors, desktops";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/f13cc2263db2091fb4650f8029eb334455cbde33";

  outputs =
    { nixpkgs, ... }:
    let
      exports = import ./nix/exports.nix { inherit (nixpkgs) lib; };
      systems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      eachSystem = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      # packages.<system>.default         all themes (alias: jylhis-themes)
      # packages.<system>.<target>        one target (e.g. .#waybar)
      # packages.<system>.ghostty-jylhis  Ghostty wrapper with the themes built in
      # packages.<system>.design          the themes with the test suite in passthru.tests
      packages = eachSystem (pkgs: exports.packagesFor pkgs // { design = pkgs.callPackage ./package.nix { }; });

      inherit (exports)
        homeManagerModules
        homeModules
        nixosModules
        overlays
        lib
        ;
    };
}
