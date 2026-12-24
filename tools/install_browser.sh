#!/usr/bin/env bash
# Installs a Playwright browser on a GitHub machine: tools/install_browser.sh chromium|webkit|firefox
# The download sometimes hangs, so each try gets 4 minutes and there are three tries.
# Only for GitHub's throwaway machines: it force-stops the system's package installer.
set -u
[ "${GITHUB_ACTIONS:-}" = true ] || { echo "Only for GitHub Actions. On your computer: python3 -m playwright install $1"; exit 1; }
pip install playwright || exit 1
echo 'Acquire::Retries "3"; Acquire::http::Timeout "20"; Acquire::https::Timeout "20";' | sudo tee /etc/apt/apt.conf.d/99-dont-hang >/dev/null
for try in 1 2 3; do
  # A stopped try can leave the package installer running, which blocks the next one.
  sudo pkill -9 -x apt-get; sudo pkill -9 -x dpkg; sleep 1
  sudo dpkg --configure -a
  sudo timeout 120 apt-get -y -q --fix-broken install   # finish anything left half installed
  timeout -k 10 240 python -m playwright install --with-deps "$1" && exit 0
  echo "Try $try didn't finish."
done
exit 1
