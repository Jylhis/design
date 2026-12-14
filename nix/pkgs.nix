# The nixpkgs this project builds against: the revision pinned in ../flake.lock,
# fetched by rev+narHash so `nix-build` needs no flake command and no
# experimental features.
{
  system ? builtins.currentSystem,
}:
let
  locked = (builtins.fromJSON (builtins.readFile ../flake.lock)).nodes.nixpkgs.locked;
  src = builtins.fetchTarball {
    url = "https://github.com/${locked.owner}/${locked.repo}/archive/${locked.rev}.tar.gz";
    sha256 = locked.narHash;
  };
in
import src { inherit system; }
