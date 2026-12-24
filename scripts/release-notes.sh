#!/usr/bin/env bash
# Prints release notes for a version tag, grouping the commits since the last full release.
# Usage: scripts/release-notes.sh v1.0.1
set -euo pipefail
tag=$1
repository=https://github.com/Bloomy52/electron-media-player
# Only v* tags are app versions; ffmpeg-core-* tags hold source code.
previous=$(git describe --tags --abbrev=0 --match 'v*' --exclude '*-*' "$tag^")

git log --no-merges --format='- %s (%h)' "$previous..$tag" | awk '
  { subject = tolower(substr($0, 3)) }
  subject ~ /^(add|adds|added|feat|feature)([^a-z]|$)/ { features = features $0 "\n"; next }
  subject ~ /^(fix|fixes|fixed|bugfix)([^a-z]|$)/ { fixes = fixes $0 "\n"; next }
  { other = other $0 "\n" }
  END {
    if (features != "") printf "## Features\n\n%s\n", features
    if (fixes != "") printf "## Fixes\n\n%s\n", fixes
    if (other != "") printf "## Other changes\n\n%s\n", other
  }'
cat <<NOTES
## Notes

- These builds are not signed with a paid developer certificate, so macOS and Windows warn you the first time you open the app. The [README]($repository#downloads) explains how to open it.
- The Linux builds have not been tested.
- This software uses code of [FFmpeg](https://ffmpeg.org) licensed under the LGPL version 2.1 or later. Its source code is in the [FFmpeg core source release]($repository/releases/tag/ffmpeg-core-7.1.6).

**Full changelog:** $repository/compare/$previous...$tag
NOTES
