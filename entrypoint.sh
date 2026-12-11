#!/bin/sh
set -eu

cd /app
if [ "$(id -u)" = 0 ]; then
    # Run as the owner of the saves folder. A folder Docker just created (root) is given to the
    # owner of the game folder, so the saves stay yours to copy, or to the game's user.
    if [ "$(stat -c %u /profile)" = 0 ]; then
        owner=$(stat -c %u:%g /game-data)
        [ "${owner%%:*}" != 0 ] || owner=10001:10001
        chown "$owner" /profile || true
    fi
    uid=$(stat -c %u /profile) gid=$(stat -c %g /profile)
    [ "$uid" != 0 ] || { uid=10001; gid=10001; }
    [ "$(stat -c %u /work)" = "$uid" ] || chown -R "$uid:$gid" /work
    exec setpriv --reuid="$uid" --regid="$gid" --clear-groups sh "$0" "$@"
fi
until ./ngu-prepare verify /game-data && [ -s /game-data/UnityPlayer.dll ]; do
    echo "Waiting for a complete, supported Steam Windows 1.260 installation."
    sleep 10
done

key=$(cat .engine-key)
cache="/work/build-$key"
mkdir -p "$cache"
exec 9>"$cache/build.lock"
flock 9
# Each image version prepares the game in its own folder: drop the folders of earlier versions (about 270 MB each).
find /work -mindepth 1 -maxdepth 1 -name 'build-*' ! -path "$cache" -exec rm -rf {} +

# The cached copy of the game is only checked against NGUIdle_Data. If UnityPlayer.dll was copied
# while it was still arriving (or the game folder changed), prepare everything again from the folder.
if [ -e "$cache/game-data" ] && ! cmp -s /game-data/UnityPlayer.dll "$cache/game-data/UnityPlayer.dll"; then
    echo "The game files changed since the last preparation. Preparing them again."
    rm -rf "$cache/game-data" "$cache/assets" "$cache/game.pak" "$cache/game.pak.gz"
fi
if [ ! -s "$cache/game.pak" ] || [ ! -s "$cache/game.pak.gz" ]; then
    ./ngu-prepare web /game-data "$cache"
    if [ "${NGU_FETCH_MILESTONE_ICONS:-1}" = 1 ]; then
        timeout 90 python tools/fetch-achievement-icons.py "$cache/assets" ||
            echo "Milestone icons were unavailable. The game will show their names."
    fi
    python web/pack_assets.py "$cache/assets" "$cache/game-data/NGUIdle_Data/Managed/Assembly-CSharp.dll" "$cache/game.pak.pending"
    mv "$cache/game.pak.pending.gz" "$cache/game.pak.gz"
    mv "$cache/game.pak.pending" "$cache/game.pak"
fi
if [ ! -s "$cache/runtime.wasm" ]; then
    cp /app/runtime.wasm "$cache/runtime.wasm.pending"
    mv "$cache/runtime.wasm.pending" "$cache/runtime.wasm"
fi
exec 9>&-

exec python web/server.py --host 0.0.0.0 --port 8080 --published-host "${NGU_BIND_ADDRESS:-0.0.0.0}" \
    --build "$cache" --assets "$cache/assets" --save /profile
